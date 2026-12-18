import mongoose from 'mongoose';

// Public-key credential only. No fingerprint/face data ever reaches the server.
const schema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    credentialId: { type: String, required: true, unique: true }, // base64url
    publicKey: { type: Buffer, required: true },
    counter: { type: Number, required: true, default: 0 },
    transports: [{ type: String }],
    deviceType: { type: String }, // singleDevice | multiDevice
    backedUp: { type: Boolean },
    label: { type: String, maxlength: 80 },
    userAgent: { type: String, maxlength: 200 },
    lastUsedAt: Date,
  },
  { timestamps: true }
);

export const WebAuthnCredential = mongoose.model('WebAuthnCredential', schema);
