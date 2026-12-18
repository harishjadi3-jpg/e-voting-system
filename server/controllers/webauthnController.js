import { z } from 'zod';
import {
  generateRegistrationOptions, verifyRegistrationResponse,
  generateAuthenticationOptions, verifyAuthenticationResponse,
} from '@simplewebauthn/server';
import { env } from '../config/env.js';
import { Challenge } from '../models/Challenge.js';
import { WebAuthnCredential } from '../models/WebAuthnCredential.js';
import { VotingSession } from '../models/VotingSession.js';
import { HttpError } from '../utils/HttpError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { audit } from '../utils/audit.js';
import { objectId } from '../utils/validate.js';
import { assertCanVote } from '../services/votingService.js';

const CHALLENGE_TTL_MS = 2 * 60 * 1000;
const FRESH_MS = 10 * 60 * 1000;
const MAX_CREDENTIALS = 5;

export const registerVerifySchema = z.object({ response: z.object({ id: z.string() }).passthrough(), label: z.string().trim().max(80).optional() }).strict();
export const authOptionsSchema = z.object({ electionId: objectId }).strict();
export const authVerifySchema = z.object({ electionId: objectId, response: z.object({ id: z.string() }).passthrough() }).strict();

const saveChallenge = (userId, type, challenge, electionId) =>
  Challenge.findOneAndUpdate(
    { userId, type, ...(electionId ? { electionId } : { electionId: { $exists: false } }) },
    { $set: { challenge, expiresAt: new Date(Date.now() + CHALLENGE_TTL_MS) } },
    { upsert: true }
  );
// Atomic consume => a challenge can be used exactly once (replay protection)
const consumeChallenge = (userId, type, electionId) =>
  Challenge.findOneAndDelete({ userId, type, expiresAt: { $gt: new Date() }, ...(electionId ? { electionId } : { electionId: { $exists: false } }) });

export const registerOptions = asyncHandler(async (req, res) => {
  const creds = await WebAuthnCredential.find({ userId: req.user._id }).lean();
  if (creds.length >= MAX_CREDENTIALS) throw new HttpError(409, `Maximum ${MAX_CREDENTIALS} devices per account`, 'TOO_MANY_DEVICES');
  const options = await generateRegistrationOptions({
    rpName: env.WEBAUTHN_RP_NAME,
    rpID: env.WEBAUTHN_RP_ID,
    userName: req.user.email,
    userDisplayName: req.user.name,
    userID: new TextEncoder().encode(String(req.user._id)),
    attestationType: 'none',
    excludeCredentials: creds.map((c) => ({ id: c.credentialId, transports: c.transports })),
    authenticatorSelection: { residentKey: 'preferred', userVerification: 'required', authenticatorAttachment: 'platform' },
  });
  await saveChallenge(req.user._id, 'registration', options.challenge);
  res.json({ success: true, options });
});

export const registerVerify = asyncHandler(async (req, res) => {
  const ch = await consumeChallenge(req.user._id, 'registration');
  if (!ch) throw new HttpError(400, 'Registration challenge expired. Start again.', 'CHALLENGE_EXPIRED');
  let verification;
  try {
    verification = await verifyRegistrationResponse({
      response: req.body.response,
      expectedChallenge: ch.challenge,
      expectedOrigin: env.WEBAUTHN_ORIGINS,
      expectedRPID: env.WEBAUTHN_RP_ID,
      requireUserVerification: true,
    });
  } catch (e) {
    await audit(req, 'WEBAUTHN_REGISTER_FAILED', { metadata: { reason: e.message?.slice(0, 120) } });
    throw new HttpError(400, 'Device registration could not be verified', 'WEBAUTHN_REGISTER_FAILED');
  }
  if (!verification.verified || !verification.registrationInfo) throw new HttpError(400, 'Device registration failed', 'WEBAUTHN_REGISTER_FAILED');
  const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo;
  await WebAuthnCredential.create({
    userId: req.user._id,
    credentialId: credential.id,
    publicKey: Buffer.from(credential.publicKey),
    counter: credential.counter,
    transports: req.body.response.response?.transports ?? credential.transports ?? [],
    deviceType: credentialDeviceType,
    backedUp: credentialBackedUp,
    label: req.body.label || 'This device',
    userAgent: req.get('user-agent')?.slice(0, 200),
  });
  await audit(req, 'WEBAUTHN_REGISTERED');
  res.status(201).json({ success: true, message: 'Device registered' });
});

export const credentialsStatus = asyncHandler(async (req, res) => {
  const creds = await WebAuthnCredential.find({ userId: req.user._id }).select('label deviceType createdAt lastUsedAt').lean();
  res.json({ success: true, credentials: creds });
});

async function requireFreshFace(userId, electionId) {
  if (!env.FACE_REQUIRED) return; // face factor not enabled in this milestone (never simulated)
  const s = await VotingSession.findOne({ userId, electionId, used: false, faceVerifiedAt: { $gte: new Date(Date.now() - FRESH_MS) } });
  if (!s) throw new HttpError(403, 'Complete face verification first', 'FACE_REQUIRED');
}

export const authenticateOptions = asyncHandler(async (req, res) => {
  const { electionId } = req.body;
  await assertCanVote(req.user, electionId);
  await requireFreshFace(req.user._id, electionId);
  const creds = await WebAuthnCredential.find({ userId: req.user._id }).lean();
  if (!creds.length) throw new HttpError(409, 'Register this device first', 'NO_DEVICE');
  const options = await generateAuthenticationOptions({
    rpID: env.WEBAUTHN_RP_ID,
    userVerification: 'required',
    allowCredentials: creds.map((c) => ({ id: c.credentialId, transports: c.transports })),
  });
  await saveChallenge(req.user._id, 'authentication', options.challenge, electionId);
  res.json({ success: true, options });
});

export const authenticateVerify = asyncHandler(async (req, res) => {
  const { electionId, response } = req.body;
  await assertCanVote(req.user, electionId);
  await requireFreshFace(req.user._id, electionId);

  const ch = await consumeChallenge(req.user._id, 'authentication', electionId);
  if (!ch) throw new HttpError(400, 'Authentication challenge expired. Start again.', 'CHALLENGE_EXPIRED');
  const cred = await WebAuthnCredential.findOne({ credentialId: response.id, userId: req.user._id });
  if (!cred) throw new HttpError(400, 'Unknown device', 'UNKNOWN_CREDENTIAL');

  let verification;
  try {
    verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge: ch.challenge,
      expectedOrigin: env.WEBAUTHN_ORIGINS,
      expectedRPID: env.WEBAUTHN_RP_ID,
      credential: { id: cred.credentialId, publicKey: new Uint8Array(cred.publicKey), counter: cred.counter, transports: cred.transports },
      requireUserVerification: true,
    }); // library rejects a non-increasing signature counter (cloned authenticator / replay)
  } catch (e) {
    await audit(req, 'WEBAUTHN_AUTH_FAILED', { targetType: 'Election', targetId: electionId, metadata: { reason: e.message?.slice(0, 120) } });
    throw new HttpError(401, 'Device verification failed', 'WEBAUTHN_AUTH_FAILED');
  }
  if (!verification.verified) throw new HttpError(401, 'Device verification failed', 'WEBAUTHN_AUTH_FAILED');

  await WebAuthnCredential.updateOne({ _id: cred._id }, { $set: { counter: verification.authenticationInfo.newCounter, lastUsedAt: new Date() } });
  const now = new Date();
  const filter = { userId: req.user._id, electionId, used: false };
  if (env.FACE_REQUIRED) {
    filter.faceVerifiedAt = { $gte: new Date(now - FRESH_MS) };
    const s = await VotingSession.findOneAndUpdate(filter, { $set: { webauthnVerifiedAt: now } });
    if (!s) throw new HttpError(403, 'Face verification expired. Start again.', 'FACE_REQUIRED');
  } else {
    // WebAuthn is the only factor: this step creates the election-specific session.
    await VotingSession.findOneAndUpdate(
      { userId: req.user._id, electionId },
      { $set: { webauthnVerifiedAt: now, used: false, expiresAt: new Date(now.getTime() + 15 * 60 * 1000) }, $unset: { jti: 1 } },
      { upsert: true }
    );
  }
  await audit(req, 'WEBAUTHN_AUTH_SUCCESS', { targetType: 'Election', targetId: electionId });
  res.json({ success: true, message: 'Device verified' });
});
