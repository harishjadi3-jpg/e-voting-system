import { z } from 'zod';
import { User } from '../models/User.js';
import { VotingSession } from '../models/VotingSession.js';
import { HttpError } from '../utils/HttpError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { audit } from '../utils/audit.js';
import { objectId } from '../utils/validate.js';
import { assertCanVote } from '../services/votingService.js';
import { verifyFace } from '../services/faceVerificationService.js';
import { env } from '../config/env.js';

const frame = z.string().max(1_500_000).regex(/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/, 'Frame must be a base64 JPEG/PNG data URL');
export const faceVerifySchema = z.object({ electionId: objectId, frames: z.array(frame).length(3) }).strict();

export const verify = asyncHandler(async (req, res) => {
  if (!env.FACE_REQUIRED)
    throw new HttpError(501, 'Face verification is not enabled in this deployment.', 'FACE_NOT_ENABLED');
  const { electionId, frames } = req.body;
  await assertCanVote(req.user, electionId); // published, window (server time), assigned, not voted, not admin

  const user = await User.findById(req.user._id).select('+profileImage.data');
  if (!user.profileImage?.data) throw new HttpError(409, 'No official ID photo on file. Contact the administrator.', 'NO_REFERENCE_PHOTO');

  const result = await verifyFace({
    frames: frames.map((f) => f.split(',')[1]),
    referenceImage: user.profileImage.data,
  }); // throws 503 (fail closed) if the AI service is down/invalid

  if (!result.ok) {
    await audit(req, 'FACE_VERIFY_FAILED', { targetType: 'Election', targetId: electionId, metadata: { reason: result.reason } });
    const fallbackMsg = {
      NO_FACE: 'No face detected. Face the camera in good light.',
      LIVENESS_FAILED: 'Blink detection failed. Please blink naturally and try again.',
      NO_MATCH: 'Face did not match the official ID photo.',
    }[result.reason] || 'Face verification failed.';
    throw new HttpError(401, result.detail || fallbackMsg, `FACE_${result.reason}`);
  }

  const now = new Date();
  await VotingSession.findOneAndUpdate(
    { userId: req.user._id, electionId },
    { $set: { faceVerifiedAt: now, expiresAt: new Date(now.getTime() + 15 * 60 * 1000), used: false }, $unset: { webauthnVerifiedAt: 1, jti: 1 } },
    { upsert: true }
  );
  await audit(req, 'FACE_VERIFY_SUCCESS', { targetType: 'Election', targetId: electionId });
  res.json({
    success: true,
    confidence: result.confidence,
    message: 'Face verified. Continue with device verification.',
  });
});
