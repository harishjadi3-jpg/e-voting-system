// Pure-logic tests. No database needed.
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

process.env.MONGO_URI ||= 'mongodb://placeholder/unused';
process.env.JWT_SECRET ||= 'x'.repeat(48);
process.env.BALLOT_ENCRYPTION_KEY ||= crypto.randomBytes(32).toString('hex');
process.env.CLIENT_URL ||= 'http://localhost:5173';
process.env.WEBAUTHN_RP_ID ||= 'localhost';
process.env.WEBAUTHN_ORIGIN ||= 'http://localhost:5173';

let getPhase, encryptBallot, decryptBallot;
before(async () => {
  ({ getPhase } = await import('../utils/electionTime.js'));
  ({ encryptBallot, decryptBallot } = await import('../services/ballotEncryptionService.js'));
});

const T = (iso) => new Date(iso);
const election = (over = {}) => ({ status: 'published', startTime: T('2026-01-01T09:00:00Z'), endTime: T('2026-01-01T11:00:00Z'), ...over });

describe('getPhase (server-time election window)', () => {
  it('is draft / cancelled regardless of time', () => {
    assert.equal(getPhase(election({ status: 'draft' }), T('2026-01-01T10:00:00Z')), 'draft');
    assert.equal(getPhase(election({ status: 'cancelled' }), T('2026-01-01T10:00:00Z')), 'cancelled');
  });
  it('is upcoming before start, active inside, completed after end', () => {
    assert.equal(getPhase(election(), T('2026-01-01T08:59:59Z')), 'upcoming');
    assert.equal(getPhase(election(), T('2026-01-01T10:00:00Z')), 'active');
    assert.equal(getPhase(election(), T('2026-01-01T11:00:01Z')), 'completed');
  });
  it('start is inclusive and end is exclusive', () => {
    assert.equal(getPhase(election(), T('2026-01-01T09:00:00Z')), 'active');
    assert.equal(getPhase(election(), T('2026-01-01T11:00:00Z')), 'completed');
  });
  it('two elections on the same day have independent phases', () => {
    const e1 = election();
    const e2 = election({ startTime: T('2026-01-01T13:00:00Z'), endTime: T('2026-01-01T15:00:00Z') });
    const now = T('2026-01-01T10:00:00Z');
    assert.equal(getPhase(e1, now), 'active');
    assert.equal(getPhase(e2, now), 'upcoming');
  });
});

describe('ballot encryption (AES-256-GCM)', () => {
  const eid = '64b000000000000000000001';
  it('round-trips and stores no plaintext choice', () => {
    const enc = encryptBallot({ candidateId: 'cand-123' }, eid);
    assert.deepEqual(decryptBallot(enc, eid), { candidateId: 'cand-123' });
    assert.ok(!JSON.stringify(enc).includes('cand-123'));
    assert.deepEqual(Object.keys(enc).sort(), ['authTag', 'ciphertext', 'iv', 'keyVersion']);
  });
  it('uses a fresh IV for every ballot', () => {
    const a = encryptBallot({ candidateId: 'x' }, eid), b = encryptBallot({ candidateId: 'x' }, eid);
    assert.notEqual(a.iv, b.iv);
    assert.notEqual(a.ciphertext, b.ciphertext);
  });
  it('rejects a tampered ciphertext', () => {
    const enc = encryptBallot({ candidateId: 'x' }, eid);
    const buf = Buffer.from(enc.ciphertext, 'base64'); buf[0] ^= 0xff;
    assert.throws(() => decryptBallot({ ...enc, ciphertext: buf.toString('base64') }, eid));
  });
  it('rejects a tampered auth tag', () => {
    const enc = encryptBallot({ candidateId: 'x' }, eid);
    const tag = Buffer.from(enc.authTag, 'base64'); tag[0] ^= 0xff;
    assert.throws(() => decryptBallot({ ...enc, authTag: tag.toString('base64') }, eid));
  });
  it('cannot be replayed into a different election (election id is AAD)', () => {
    const enc = encryptBallot({ candidateId: 'x' }, eid);
    assert.throws(() => decryptBallot(enc, '64b000000000000000000002'));
  });
  it('fails clearly for an unconfigured key version', () => {
    const enc = encryptBallot({ candidateId: 'x' }, eid);
    assert.throws(() => decryptBallot({ ...enc, keyVersion: 99 }, eid), /not configured/);
  });
});
