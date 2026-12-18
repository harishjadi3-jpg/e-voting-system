import crypto from 'crypto';
import { env } from '../config/env.js';

function getKey(version) {
  const hex = version === 1 ? process.env.BALLOT_ENCRYPTION_KEY : process.env[`BALLOT_ENCRYPTION_KEY_V${version}`];
  if (!hex || !/^[0-9a-fA-F]{64}$/.test(hex)) throw new Error(`Ballot key version ${version} is not configured`);
  return Buffer.from(hex, 'hex');
}

// AES-256-GCM. The election id is bound as Additional Authenticated Data, so a ballot cannot be
// moved to another election without failing authentication.
export function encryptBallot(payload, electionId) {
  const version = env.BALLOT_KEY_VERSION;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getKey(version), iv);
  cipher.setAAD(Buffer.from(String(electionId)));
  const ct = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()]);
  return {
    ciphertext: ct.toString('base64'),
    iv: iv.toString('base64'),
    authTag: cipher.getAuthTag().toString('base64'),
    keyVersion: version,
  };
}

export function decryptBallot(enc, electionId) {
  const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(enc.keyVersion), Buffer.from(enc.iv, 'base64'));
  decipher.setAAD(Buffer.from(String(electionId)));
  decipher.setAuthTag(Buffer.from(enc.authTag, 'base64'));
  const pt = Buffer.concat([decipher.update(Buffer.from(enc.ciphertext, 'base64')), decipher.final()]);
  return JSON.parse(pt.toString('utf8'));
}
