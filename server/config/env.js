import 'dotenv/config';

const required = ['MONGO_URI', 'JWT_SECRET', 'BALLOT_ENCRYPTION_KEY', 'CLIENT_URL', 'WEBAUTHN_RP_ID', 'WEBAUTHN_ORIGIN'];
const missing = required.filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`Missing required environment variables: ${missing.join(', ')}`);
  process.exit(1);
}
if (process.env.JWT_SECRET.length < 32) {
  console.error('JWT_SECRET must be at least 32 characters.');
  process.exit(1);
}
if (!/^[0-9a-fA-F]{64}$/.test(process.env.BALLOT_ENCRYPTION_KEY)) {
  console.error('BALLOT_ENCRYPTION_KEY must be 64 hex characters (32 bytes).');
  process.exit(1);
}

// Face verification is enabled by default (set FACE_VERIFICATION_REQUIRED=false only to disable).
const FACE_REQUIRED = String(process.env.FACE_VERIFICATION_REQUIRED ?? 'true').toLowerCase() === 'true';
const FACE_API_URL = (process.env.FACE_API_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
const FACE_API_SECRET = process.env.FACE_API_SECRET || '';

if (FACE_REQUIRED && (!FACE_API_URL || !FACE_API_SECRET)) {
  console.error('FACE_VERIFICATION_REQUIRED=true but FACE_API_URL / FACE_API_SECRET are not set. Refusing to start (fail closed).');
  process.exit(1);
}
const list = (v) => v.split(',').map((s) => s.trim()).filter(Boolean);

export const env = {
  PORT: Number(process.env.PORT || 5000),
  NODE_ENV: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  MONGO_URI: process.env.MONGO_URI,
  JWT_SECRET: process.env.JWT_SECRET,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '2h',
  CLIENT_URLS: list(process.env.CLIENT_URL),
  FACE_REQUIRED,
  FACE_API_URL,
  FACE_API_SECRET,
  FACE_DISTANCE_THRESHOLD: Number(process.env.FACE_DISTANCE_THRESHOLD || 0.3),
  BALLOT_KEY_VERSION: Number(process.env.BALLOT_KEY_VERSION || 1),
  VOTING_TOKEN_TTL_SECONDS: Number(process.env.VOTING_TOKEN_TTL_SECONDS || 300),
  WEBAUTHN_RP_ID: process.env.WEBAUTHN_RP_ID,
  WEBAUTHN_RP_NAME: process.env.WEBAUTHN_RP_NAME || 'Secure Voting System',
  WEBAUTHN_ORIGINS: list(process.env.WEBAUTHN_ORIGIN),
};
