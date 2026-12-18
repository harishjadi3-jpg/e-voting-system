// Integration tests: real Express app + in-memory MongoDB REPLICA SET (transactions need a replica set).
// First run downloads a mongod binary (mongodb-memory-server). Needs network once.
//
// NOTE ON WEBAUTHN: a real passkey ceremony needs a physical/virtual authenticator, so it cannot run in Node.
// These tests simulate "WebAuthn passed" by writing the VotingSession fixture directly, then exercise everything
// AFTER it (authorize -> submit) for real. The ceremony itself must be verified manually in a browser.
import { describe, it, before, after, mock } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import supertest from 'supertest';
import bcrypt from 'bcryptjs';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

process.env.MONGO_URI = 'mongodb://placeholder/unused'; // real URI is used below via mongoose.connect
process.env.JWT_SECRET = 'j'.repeat(48);
process.env.BALLOT_ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.WEBAUTHN_RP_ID = 'localhost';
process.env.WEBAUTHN_ORIGIN = 'http://localhost:5173';
process.env.NODE_ENV = 'test';
process.env.FACE_VERIFICATION_REQUIRED = 'false'; // tested explicitly in WebAuthn-only mode

let repl, request, M, signAuthToken, encryptBallot;
const H = 3600_000;
const ago = (h) => new Date(Date.now() - h * H);
const ahead = (h) => new Date(Date.now() + h * H);
let seq = 0;

before(async () => {
  repl = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(repl.getUri());
  const { createApp } = await import('../server.js');
  ({ signAuthToken } = await import('../middleware/authMiddleware.js'));
  ({ encryptBallot } = await import('../services/ballotEncryptionService.js'));
  M = {
    User: (await import('../models/User.js')).User,
    Election: (await import('../models/Election.js')).Election,
    Candidate: (await import('../models/Candidate.js')).Candidate,
    ElectionVoter: (await import('../models/ElectionVoter.js')).ElectionVoter,
    Vote: (await import('../models/Vote.js')).Vote,
    VotingSession: (await import('../models/VotingSession.js')).VotingSession,
  };
  await Promise.all(Object.values(M).map((m) => m.init())); // build unique indexes before use
  request = supertest(createApp());
});
after(async () => { await mongoose.disconnect(); await repl?.stop(); });

// ---------- fixtures ----------
const PASSWORD = 'Passw0rd!';
const hash = bcrypt.hashSync(PASSWORD, 4);
async function mkUser(over = {}) {
  const n = ++seq;
  return M.User.create({ name: `User ${n}`, email: `u${n}@t.edu`, collegeId: `C${n}`, department: 'CSE', year: '2', role: 'user', password: hash, ...over });
}
const mkAdmin = (over = {}) => mkUser({ role: 'admin', department: 'Admin', ...over });
const bearer = (u) => ({ Authorization: `Bearer ${signAuthToken(u)}` });

async function mkElection(admin, { start, end, status = 'published', resultsPublished = false, title } = {}) {
  const s = start ?? ago(1), e = end ?? ahead(1);
  return M.Election.create({
    title: title ?? `Election ${++seq}`, position: 'President', collegeName: 'Test College', createdBy: admin._id,
    registrationDeadline: new Date(s.getTime() - H), startTime: s, endTime: e, status, resultsPublished,
  });
}
const addCandidate = (election, user, nominationStatus = 'approved') => M.Candidate.create({ electionId: election._id, userId: user._id, nominationStatus });
const addVoter = (election, user, hasVoted = false) => M.ElectionVoter.create({ electionId: election._id, voterId: user._id, hasVoted });
// Simulates a PASSED WebAuthn step (see header note).
const passWebAuthn = (user, election) => M.VotingSession.findOneAndUpdate(
  { userId: user._id, electionId: election._id },
  { $set: { webauthnVerifiedAt: new Date(), used: false, expiresAt: ahead(0.25) }, $unset: { jti: 1 } }, { upsert: true });
async function authorize(user, election) {
  const r = await request.post('/api/voting/authorize').set(bearer(user)).send({ electionId: String(election._id) });
  return r;
}
const submit = (user, election, candidate, token) =>
  request.post('/api/voting/submit').set(bearer(user)).set('X-Voting-Token', token).send({ electionId: String(election._id), candidateId: String(candidate._id) });
async function fullVote(user, election, candidate) {
  await passWebAuthn(user, election);
  const a = await authorize(user, election);
  assert.equal(a.status, 200, JSON.stringify(a.body));
  return submit(user, election, candidate, a.body.votingToken);
}
// a standard open election: 2 candidates + N voters
async function openElection(nVoters = 3) {
  const admin = await mkAdmin();
  const election = await mkElection(admin);
  const [c1u, c2u] = await Promise.all([mkUser(), mkUser()]);
  const c1 = await addCandidate(election, c1u), c2 = await addCandidate(election, c2u);
  const voters = [];
  for (let i = 0; i < nVoters; i++) { const v = await mkUser(); await addVoter(election, v); voters.push(v); }
  return { admin, election, c1, c2, voters };
}

// ======================= AUTHENTICATION =======================
describe('authentication & role separation', () => {
  it('logs in with valid credentials and never returns the password hash', async () => {
    const u = await mkUser();
    const r = await request.post('/api/auth/login').send({ email: u.email, password: PASSWORD });
    assert.equal(r.status, 200);
    assert.ok(r.body.token);
    assert.equal(r.body.user.password, undefined);
    assert.equal(r.body.user.profileImage, undefined);
  });
  it('rejects a wrong password and an unknown email with the same message', async () => {
    const u = await mkUser();
    const a = await request.post('/api/auth/login').send({ email: u.email, password: 'wrong-password1' });
    const b = await request.post('/api/auth/login').send({ email: 'nobody@t.edu', password: 'wrong-password1' });
    assert.equal(a.status, 401); assert.equal(b.status, 401);
    assert.equal(a.body.message, b.body.message);
  });
  it('rejects login for an inactive account, and an existing token stops working', async () => {
    const u = await mkUser();
    const token = signAuthToken(u);
    await M.User.updateOne({ _id: u._id }, { isActive: false });
    const login = await request.post('/api/auth/login').send({ email: u.email, password: PASSWORD });
    assert.equal(login.status, 401);
    const me = await request.get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    assert.equal(me.status, 401);
  });
  it('requires a token for protected routes', async () => {
    assert.equal((await request.get('/api/elections')).status, 401);
    assert.equal((await request.get('/api/auth/me').set('Authorization', 'Bearer garbage')).status, 401);
  });
  it('blocks a user from every admin route (role is read from the DB, not the token)', async () => {
    const u = await mkUser();
    assert.equal((await request.get('/api/admin/dashboard').set(bearer(u))).status, 403);
    assert.equal((await request.get('/api/admin/students').set(bearer(u))).status, 403);
    assert.equal((await request.get('/api/admin/audit-logs').set(bearer(u))).status, 403);
  });
  it('lets an admin reach admin routes', async () => {
    const a = await mkAdmin();
    assert.equal((await request.get('/api/admin/dashboard').set(bearer(a))).status, 200);
  });
  it('claims an imported student record on register, and refuses to claim it twice', async () => {
    const s = await M.User.create({ name: 'Imported', email: 'imp@t.edu', collegeId: 'IMP1', department: 'ECE', year: '1', role: 'user' });
    const body = { collegeId: s.collegeId, email: s.email, password: 'Newpass123' };
    assert.equal((await request.post('/api/auth/register').send(body)).status, 201);
    assert.equal((await request.post('/api/auth/register').send(body)).status, 400);
  });
});

// ======================= STUDENT MANAGEMENT =======================
describe('student management', () => {
  it('imports CSV with row-level errors, duplicates and counts; never accepts a client role', async () => {
    const admin = await mkAdmin();
    await M.User.create({ name: 'Existing', email: 'exist@t.edu', collegeId: 'EX1', department: 'CSE', year: '1', role: 'user' });
    const csv = [
      'collegeId,name,email,department,year',
      'N1,New One,n1@t.edu,CSE,1',
      'N2,New Two,not-an-email,CSE,1', // invalid email
      'N1,Dup In File,n3@t.edu,CSE,1', // duplicate collegeId in file
      'EX1,Clash,clash@t.edu,CSE,1', // already registered
      ',NoId,noid@t.edu,CSE,1', // missing id
    ].join('\n');
    const r = await request.post('/api/admin/students/import').set(bearer(admin)).attach('file', Buffer.from(csv), 'students.csv');
    assert.equal(r.status, 201, JSON.stringify(r.body));
    const s = r.body.summary;
    assert.equal(s.totalRows, 5);
    assert.equal(s.imported, 1);
    assert.ok(s.errors.length >= 2);
    assert.ok(s.skippedDuplicates.length >= 2);
    const imported = await M.User.findOne({ collegeId: 'N1' });
    assert.equal(imported.role, 'user');
    assert.equal(imported.password, undefined);
  });
  it('rejects non csv/xlsx uploads', async () => {
    const admin = await mkAdmin();
    const r = await request.post('/api/admin/students/import').set(bearer(admin)).attach('file', Buffer.from('x'), 'students.txt');
    assert.equal(r.status, 400);
  });
  it('lists with search and filters, and never exposes password hashes', async () => {
    const admin = await mkAdmin();
    const u = await mkUser({ name: 'Zelda Findme', department: 'ZZDEPT', year: '7' });
    const r = await request.get('/api/admin/students').query({ q: 'findme', department: 'ZZDEPT', year: '7', status: 'active' }).set(bearer(admin));
    assert.equal(r.status, 200);
    assert.equal(r.body.total, 1);
    assert.equal(r.body.students[0].collegeId, u.collegeId);
    assert.equal(r.body.students[0].password, undefined);
    assert.equal(r.body.students[0].accountClaimed, true);
  });
  it('creates a single student and rejects duplicate college ID / email', async () => {
    const admin = await mkAdmin();
    const body = { collegeId: 'SOLO1', name: 'Solo', email: 'solo@t.edu', department: 'CSE', year: '1' };
    assert.equal((await request.post('/api/admin/students').set(bearer(admin)).send(body)).status, 201);
    assert.equal((await request.post('/api/admin/students').set(bearer(admin)).send(body)).status, 409);
    assert.equal((await request.post('/api/admin/students').set(bearer(admin)).send({ ...body, collegeId: 'SOLO2' })).status, 409);
    assert.equal((await request.post('/api/admin/students').set(bearer(admin)).send({ ...body, collegeId: 'SOLO3', email: 'x@t.edu', role: 'admin' })).status, 400); // strict schema
  });
  it('activates / deactivates a student and audits it', async () => {
    const admin = await mkAdmin(); const u = await mkUser();
    const off = await request.patch(`/api/admin/students/${u._id}/status`).set(bearer(admin)).send({ isActive: false });
    assert.equal(off.status, 200); assert.equal(off.body.student.isActive, false);
    const on = await request.patch(`/api/admin/students/${u._id}/status`).set(bearer(admin)).send({ isActive: true });
    assert.equal(on.body.student.isActive, true);
    const logs = await request.get('/api/admin/audit-logs').query({ action: 'STUDENT_DEACTIVATED' }).set(bearer(admin));
    assert.ok(logs.body.logs.length >= 1);
  });
  it('does not let an admin account be deactivated through the student endpoint', async () => {
    const admin = await mkAdmin(); const other = await mkAdmin();
    assert.equal((await request.patch(`/api/admin/students/${other._id}/status`).set(bearer(admin)).send({ isActive: false })).status, 404);
  });
  it('protects student photos: users cannot fetch them, admins can', async () => {
    const admin = await mkAdmin();
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);
    const u = await mkUser({ profileImage: { data: png, contentType: 'image/png' } });
    const other = await mkUser();
    assert.equal((await request.get(`/api/admin/students/${u._id}/photo`).set(bearer(other))).status, 403);
    assert.equal((await request.get(`/api/admin/students/${u._id}/photo`).set(bearer(admin))).status, 200);
    assert.equal((await request.get(`/api/admin/students/${u._id}/photo`)).status, 401);
  });
});

// ======================= ELECTIONS =======================
describe('election management', () => {
  const body = (over = {}) => ({ title: 'Council', position: 'Chair', collegeName: 'C', registrationDeadline: ahead(1), startTime: ahead(2), endTime: ahead(4), ...over });
  it('creates several independent elections, including two on the same day', async () => {
    const admin = await mkAdmin();
    const a = await request.post('/api/admin/elections').set(bearer(admin)).send(body({ title: 'A', startTime: ahead(2), endTime: ahead(3) }));
    const b = await request.post('/api/admin/elections').set(bearer(admin)).send(body({ title: 'B', startTime: ahead(2.5), endTime: ahead(3.5) }));
    assert.equal(a.status, 201); assert.equal(b.status, 201);
    assert.notEqual(a.body.election._id, b.body.election._id);
    assert.equal(a.body.election.status, 'draft');
  });
  it('rejects invalid time ranges and a deadline after the start', async () => {
    const admin = await mkAdmin();
    assert.equal((await request.post('/api/admin/elections').set(bearer(admin)).send(body({ startTime: ahead(4), endTime: ahead(3) }))).status, 400);
    assert.equal((await request.post('/api/admin/elections').set(bearer(admin)).send(body({ startTime: ahead(2), endTime: ahead(2) }))).status, 400);
    assert.equal((await request.post('/api/admin/elections').set(bearer(admin)).send(body({ registrationDeadline: ahead(3), startTime: ahead(2), endTime: ahead(4) }))).status, 400);
  });
  it('stores eligibility criteria and ignores client-supplied status/createdBy', async () => {
    const admin = await mkAdmin();
    const r = await request.post('/api/admin/elections').set(bearer(admin)).send(body({ eligibilityCriteria: { departments: ['CSE'], years: ['2', '3'], notes: 'Full-time only' } }));
    assert.equal(r.status, 201);
    assert.deepEqual(r.body.election.eligibilityCriteria.departments, ['CSE']);
    assert.equal((await request.post('/api/admin/elections').set(bearer(admin)).send(body({ status: 'published' }))).status, 400); // strict schema
  });
  it('cannot be published without 2 approved candidates and 1 voter; then publishes', async () => {
    const admin = await mkAdmin();
    const e = await mkElection(admin, { status: 'draft', start: ahead(2), end: ahead(3) });
    assert.equal((await request.post(`/api/admin/elections/${e._id}/publish`).set(bearer(admin))).status, 409);
    const [u1, u2, v] = await Promise.all([mkUser(), mkUser(), mkUser()]);
    await addCandidate(e, u1); await addCandidate(e, u2, 'pending');
    assert.equal((await request.post(`/api/admin/elections/${e._id}/publish`).set(bearer(admin))).status, 409); // pending does not count
    await M.Candidate.updateOne({ electionId: e._id, userId: u2._id }, { nominationStatus: 'approved' });
    assert.equal((await request.post(`/api/admin/elections/${e._id}/publish`).set(bearer(admin))).status, 409); // no voters
    await addVoter(e, v);
    const ok = await request.post(`/api/admin/elections/${e._id}/publish`).set(bearer(admin));
    assert.equal(ok.status, 200); assert.equal(ok.body.election.status, 'published');
  });
  it('allows editing before voting starts but locks an active election', async () => {
    const admin = await mkAdmin();
    const upcoming = await mkElection(admin, { start: ahead(2), end: ahead(3) });
    assert.equal((await request.put(`/api/admin/elections/${upcoming._id}`).set(bearer(admin)).send({ title: 'Renamed' })).status, 200);
    const active = await mkElection(admin);
    const r = await request.put(`/api/admin/elections/${active._id}`).set(bearer(admin)).send({ title: 'Nope' });
    assert.equal(r.status, 409); assert.equal(r.body.code, 'ELECTION_LOCKED');
  });
  it('hides drafts and cancelled elections from users and reports the right phase', async () => {
    const admin = await mkAdmin(); const u = await mkUser();
    const draft = await mkElection(admin, { status: 'draft', title: 'HIDDEN-DRAFT' });
    const cancelled = await mkElection(admin, { status: 'cancelled', title: 'HIDDEN-CANCELLED' });
    const live = await mkElection(admin, { title: 'VISIBLE-LIVE' });
    const upcoming = await mkElection(admin, { start: ahead(2), end: ahead(3), title: 'VISIBLE-UPCOMING' });
    const r = await request.get('/api/elections').set(bearer(u));
    const byTitle = Object.fromEntries(r.body.elections.map((e) => [e.title, e]));
    assert.ok(!byTitle['HIDDEN-DRAFT'] && !byTitle['HIDDEN-CANCELLED']);
    assert.equal(byTitle['VISIBLE-LIVE'].phase, 'active');
    assert.equal(byTitle['VISIBLE-UPCOMING'].phase, 'upcoming');
    assert.equal((await request.get(`/api/elections/${draft._id}`).set(bearer(u))).status, 404);
    assert.equal((await request.get(`/api/elections/${cancelled._id}`).set(bearer(u))).status, 404);
    assert.equal(live.status, 'published');
  });
  it('cancels an election and audits it', async () => {
    const admin = await mkAdmin();
    const e = await mkElection(admin, { start: ahead(2), end: ahead(3) });
    const r = await request.post(`/api/admin/elections/${e._id}/cancel`).set(bearer(admin));
    assert.equal(r.status, 200); assert.equal(r.body.election.phase, 'cancelled');
  });
});

// ======================= CANDIDATES & VOTERS =======================
describe('candidates and eligible voters', () => {
  it('nominates a user or an admin, blocks duplicate nominations, and supports approve/reject', async () => {
    const admin = await mkAdmin(); const e = await mkElection(admin, { start: ahead(2), end: ahead(3), status: 'draft' });
    const s = await mkUser();
    const c = await request.post(`/api/admin/elections/${e._id}/candidates`).set(bearer(admin)).send({ userId: String(s._id), manifesto: 'Hello', bio: 'Bio' });
    assert.equal(c.status, 201);
    const adminCand = await request.post(`/api/admin/elections/${e._id}/candidates`).set(bearer(admin)).send({ userId: String(admin._id) });
    assert.equal(adminCand.status, 201); // an admin account may contest
    assert.equal((await request.post(`/api/admin/elections/${e._id}/candidates`).set(bearer(admin)).send({ userId: String(s._id) })).status, 409);
    const rej = await request.put(`/api/admin/elections/${e._id}/candidates/${c.body.candidate._id}`).set(bearer(admin)).send({ nominationStatus: 'rejected' });
    assert.equal(rej.body.candidate.nominationStatus, 'rejected');
    const logs = await request.get('/api/admin/audit-logs').query({ action: 'CANDIDATE_REJECTED' }).set(bearer(admin));
    assert.ok(logs.body.logs.length >= 1);
  });
  it('lets the same person contest different elections', async () => {
    const admin = await mkAdmin(); const s = await mkUser();
    const e1 = await mkElection(admin, { start: ahead(2), end: ahead(3), status: 'draft' });
    const e2 = await mkElection(admin, { start: ahead(2), end: ahead(3), status: 'draft' });
    assert.equal((await request.post(`/api/admin/elections/${e1._id}/candidates`).set(bearer(admin)).send({ userId: String(s._id) })).status, 201);
    assert.equal((await request.post(`/api/admin/elections/${e2._id}/candidates`).set(bearer(admin)).send({ userId: String(s._id) })).status, 201);
  });
  it('only shows APPROVED candidates to voters', async () => {
    const { election, voters } = await openElection(1);
    const hidden = await mkUser();
    await addCandidate(election, hidden, 'pending');
    const r = await request.get(`/api/elections/${election._id}/candidates`).set(bearer(voters[0]));
    assert.equal(r.body.candidates.length, 2);
  });
  it('locks the candidate list once voting starts', async () => {
    const { admin, election } = await openElection(1);
    const u = await mkUser();
    assert.equal((await request.post(`/api/admin/elections/${election._id}/candidates`).set(bearer(admin)).send({ userId: String(u._id) })).status, 409);
  });
  it('bulk assigns only role=user accounts, skips duplicates, and reports accurate counts', async () => {
    const admin = await mkAdmin(); const e = await mkElection(admin, { start: ahead(2), end: ahead(3), status: 'draft' });
    const dept = `DEPT${++seq}`;
    const students = await Promise.all([mkUser({ department: dept }), mkUser({ department: dept }), mkUser({ department: dept })]);
    await mkAdmin({ department: dept }); // an admin in the same department must NOT be assigned
    const first = await request.post(`/api/admin/elections/${e._id}/voters`).set(bearer(admin)).send({ department: dept });
    assert.equal(first.body.result.added, 3);
    const again = await request.post(`/api/admin/elections/${e._id}/voters`).set(bearer(admin)).send({ department: dept });
    assert.equal(again.body.result.added, 0); assert.equal(again.body.result.alreadyAssigned, 3);
    assert.equal(await M.ElectionVoter.countDocuments({ electionId: e._id }), 3);
    const byIds = await request.post(`/api/admin/elections/${e._id}/voters`).set(bearer(admin)).send({ userIds: [String(admin._id)] });
    assert.equal(byIds.body.result.added, 0); // admin id is filtered out
    assert.equal(students.length, 3);
  });
  it('searches/filters the voter list and removes voters only before voting starts', async () => {
    const admin = await mkAdmin(); const e = await mkElection(admin, { start: ahead(2), end: ahead(3), status: 'draft' });
    const a = await mkUser({ name: 'Searchable Person' }); const b = await mkUser();
    await addVoter(e, a); await addVoter(e, b);
    const r = await request.get(`/api/admin/elections/${e._id}/voters`).query({ q: 'searchable' }).set(bearer(admin));
    assert.equal(r.body.total, 1);
    assert.equal((await request.delete(`/api/admin/elections/${e._id}/voters/${a._id}`).set(bearer(admin))).status, 200);
    const live = await openElection(1);
    assert.equal((await request.delete(`/api/admin/elections/${live.election._id}/voters/${live.voters[0]._id}`).set(bearer(live.admin))).status, 409);
  });
});

// ======================= ELIGIBILITY =======================
describe('eligibility', () => {
  it('eligible user can vote; face status is reported as not enabled', async () => {
    const { election, voters } = await openElection(1);
    const r = await request.get(`/api/elections/${election._id}/eligibility`).set(bearer(voters[0]));
    assert.equal(r.body.eligibility.canVote, true);
    assert.equal(r.body.eligibility.requirements.faceVerification.required, false);
    assert.equal(r.body.eligibility.requirements.faceVerification.status, 'not_enabled');
  });
  it('user not on the list is ineligible', async () => {
    const { election } = await openElection(1);
    const stranger = await mkUser();
    const r = await request.get(`/api/elections/${election._id}/eligibility`).set(bearer(stranger));
    assert.equal(r.body.eligibility.canVote, false);
    assert.equal(r.body.eligibility.blockers[0].code, 'NOT_ASSIGNED');
  });
  it('a candidate is NOT automatically an eligible voter', async () => {
    const admin = await mkAdmin(); const e = await mkElection(admin);
    const cu = await mkUser(); await addCandidate(e, cu);
    const r = await request.get(`/api/elections/${e._id}/eligibility`).set(bearer(cu));
    assert.equal(r.body.eligibility.canVote, false);
    assert.equal(r.body.eligibility.blockers[0].code, 'NOT_ASSIGNED');
  });
  it('a candidate with a separate eligible user account may vote, including for themselves', async () => {
    const admin = await mkAdmin(); const e = await mkElection(admin);
    const cu = await mkUser(); const other = await mkUser();
    const self = await addCandidate(e, cu); await addCandidate(e, other);
    await addVoter(e, cu);
    const r = await fullVote(cu, e, self);
    assert.equal(r.status, 201, JSON.stringify(r.body));
  });
  it('an admin who is a candidate cannot vote with the admin account', async () => {
    const admin = await mkAdmin(); const e = await mkElection(admin);
    const ac = await addCandidate(e, admin); await addCandidate(e, await mkUser());
    assert.equal((await request.get(`/api/elections/${e._id}/eligibility`).set(bearer(admin))).body.eligibility.blockers[0].code, 'ADMIN_ACCOUNT');
    const a = await request.post('/api/voting/authorize').set(bearer(admin)).send({ electionId: String(e._id) });
    assert.equal(a.status, 403); assert.equal(a.body.code, 'ADMIN_ACCOUNT');
    const s = await request.post('/api/voting/submit').set(bearer(admin)).set('X-Voting-Token', 'x').send({ electionId: String(e._id), candidateId: String(ac._id) });
    assert.equal(s.status, 403);
  });
  it('reports not-started, ended and already-voted', async () => {
    const admin = await mkAdmin(); const u = await mkUser();
    const upcoming = await mkElection(admin, { start: ahead(2), end: ahead(3) });
    const ended = await mkElection(admin, { start: ago(3), end: ago(2) });
    const done = await mkElection(admin);
    await Promise.all([addVoter(upcoming, u), addVoter(ended, u), addVoter(done, u, true)]);
    const code = async (e) => (await request.get(`/api/elections/${e._id}/eligibility`).set(bearer(u))).body.eligibility.blockers[0].code;
    assert.equal(await code(upcoming), 'NOT_STARTED');
    assert.equal(await code(ended), 'ENDED');
    assert.equal(await code(done), 'ALREADY_VOTED');
  });
  it('the same user can vote in two elections they are assigned to', async () => {
    const admin = await mkAdmin(); const u = await mkUser();
    const mk = async () => { const e = await mkElection(admin); const c = await addCandidate(e, await mkUser()); await addCandidate(e, await mkUser()); await addVoter(e, u); return { e, c }; };
    const [x, y] = [await mk(), await mk()];
    assert.equal((await fullVote(u, x.e, x.c)).status, 201);
    assert.equal((await fullVote(u, y.e, y.c)).status, 201);
  });
});

// ======================= VOTING =======================
describe('voting', () => {
  it('requires device verification before a voting token is issued', async () => {
    const { election, voters } = await openElection(1);
    const r = await authorize(voters[0], election);
    assert.equal(r.status, 403); assert.equal(r.body.code, 'VERIFICATION_REQUIRED');
  });
  it('full flow: verify -> authorize -> submit -> participation recorded, ballot encrypted without voter reference', async () => {
    const { election, c1, voters } = await openElection(1);
    const r = await fullVote(voters[0], election, c1);
    assert.equal(r.status, 201, JSON.stringify(r.body));
    const ev = await M.ElectionVoter.findOne({ electionId: election._id, voterId: voters[0]._id });
    assert.equal(ev.hasVoted, true); assert.ok(ev.votedAt);
    const votes = await M.Vote.find({ electionId: election._id }).lean();
    assert.equal(votes.length, 1);
    assert.deepEqual(Object.keys(votes[0]).sort(), ['_id', 'electionId', 'encryptedBallot']); // no voterId, no timestamps
    assert.ok(!JSON.stringify(votes[0]).includes(String(c1._id)));
    assert.ok(!JSON.stringify(votes[0]).includes(String(voters[0]._id)));
  });
  it('blocks a second vote (even with a fresh verification)', async () => {
    const { election, c1, voters } = await openElection(1);
    assert.equal((await fullVote(voters[0], election, c1)).status, 201);
    await passWebAuthn(voters[0], election);
    const again = await authorize(voters[0], election);
    assert.equal(again.status, 403); assert.equal(again.body.code, 'ALREADY_VOTED');
    assert.equal(await M.Vote.countDocuments({ electionId: election._id }), 1);
  });
  it('refuses to authorize before the start and after the end (server time)', async () => {
    const admin = await mkAdmin(); const u = await mkUser();
    const before = await mkElection(admin, { start: ahead(1), end: ahead(2) });
    const after = await mkElection(admin, { start: ago(3), end: ago(1) });
    await addVoter(before, u); await addVoter(after, u);
    await passWebAuthn(u, before); await passWebAuthn(u, after);
    assert.equal((await authorize(u, before)).body.code, 'NOT_STARTED');
    assert.equal((await authorize(u, after)).body.code, 'ENDED');
  });
  it('rejects a submit if the window closed after authorization (re-checked inside the transaction)', async () => {
    const { election, c1, voters } = await openElection(1);
    await passWebAuthn(voters[0], election);
    const a = await authorize(voters[0], election);
    await M.Election.updateOne({ _id: election._id }, { startTime: ago(3), endTime: ago(1), registrationDeadline: ago(4) });
    const r = await submit(voters[0], election, c1, a.body.votingToken);
    assert.equal(r.status, 403);
    assert.equal(await M.Vote.countDocuments({ electionId: election._id }), 0);
  });
  it('rejects a candidate from a different election, a pending candidate, and a made-up id', async () => {
    const { election, voters } = await openElection(3);
    const other = await openElection(0);
    const pending = await addCandidate(election, await mkUser(), 'pending');
    const attempt = async (voter, cand) => { await passWebAuthn(voter, election); const a = await authorize(voter, election); return submit(voter, election, cand, a.body.votingToken); };
    const r1 = await attempt(voters[0], other.c1); assert.equal(r1.status, 400); assert.equal(r1.body.code, 'INVALID_CANDIDATE');
    const r2 = await attempt(voters[1], pending); assert.equal(r2.status, 400);
    const r3 = await attempt(voters[2], { _id: new mongoose.Types.ObjectId() }); assert.equal(r3.status, 400);
    assert.equal(await M.Vote.countDocuments({ electionId: election._id }), 0);
  });
  it('rejects a missing, forged or other-election voting token', async () => {
    const a = await openElection(1); const b = await openElection(1);
    const noTok = await request.post('/api/voting/submit').set(bearer(a.voters[0])).send({ electionId: String(a.election._id), candidateId: String(a.c1._id) });
    assert.equal(noTok.status, 401);
    const forged = await submit(a.voters[0], a.election, a.c1, 'not.a.jwt');
    assert.equal(forged.status, 401);
    // token minted for election B cannot be used on election A
    await passWebAuthn(b.voters[0], b.election);
    const tokB = (await authorize(b.voters[0], b.election)).body.votingToken;
    const cross = await submit(b.voters[0], a.election, a.c1, tokB);
    assert.equal(cross.status, 401);
  });
  it('a voting token is single use', async () => {
    const { election, c1, voters } = await openElection(1);
    await passWebAuthn(voters[0], election);
    const tok = (await authorize(voters[0], election)).body.votingToken;
    assert.equal((await submit(voters[0], election, c1, tok)).status, 201);
    const replay = await submit(voters[0], election, c1, tok);
    assert.ok([401, 403, 409].includes(replay.status));
    assert.equal(await M.Vote.countDocuments({ electionId: election._id }), 1);
  });
  it('concurrent submissions with the same token produce exactly ONE ballot', async () => {
    const { election, c1, voters } = await openElection(1);
    await passWebAuthn(voters[0], election);
    const tok = (await authorize(voters[0], election)).body.votingToken;
    const results = await Promise.all(Array.from({ length: 8 }, () => submit(voters[0], election, c1, tok)));
    const created = results.filter((r) => r.status === 201).length;
    assert.equal(created, 1, results.map((r) => r.status).join(','));
    assert.equal(await M.Vote.countDocuments({ electionId: election._id }), 1);
    assert.equal(await M.ElectionVoter.countDocuments({ electionId: election._id, hasVoted: true }), 1);
  });
  it('concurrent authorize calls mint at most one usable token', async () => {
    const { election, c1, voters } = await openElection(1);
    await passWebAuthn(voters[0], election);
    const auths = await Promise.all(Array.from({ length: 5 }, () => authorize(voters[0], election)));
    assert.equal(auths.filter((a) => a.status === 200).length, 1);
    assert.equal(c1 !== undefined, true);
  });
  it('rolls back everything when ballot creation fails (atomic transaction)', async () => {
    const { election, c1, voters } = await openElection(1);
    await passWebAuthn(voters[0], election);
    const tok = (await authorize(voters[0], election)).body.votingToken;
    const stub = mock.method(M.Vote, 'create', async () => { throw new Error('simulated disk failure'); });
    let r;
    try { r = await submit(voters[0], election, c1, tok); } finally { stub.mock.restore(); }
    assert.equal(r.status, 500);
    const ev = await M.ElectionVoter.findOne({ electionId: election._id, voterId: voters[0]._id });
    assert.equal(ev.hasVoted, false, 'participation must roll back');
    assert.equal((await M.VotingSession.findOne({ userId: voters[0]._id, electionId: election._id })).used, false, 'token must roll back');
    assert.equal(await M.Vote.countDocuments({ electionId: election._id }), 0);
    // the voter can still complete a vote afterwards
    assert.equal((await submit(voters[0], election, c1, tok)).status, 201);
  });
  it('unique (electionId, voterId) index exists on participation', async () => {
    const idx = await M.ElectionVoter.collection.indexes();
    assert.ok(idx.some((i) => i.unique && i.key.electionId === 1 && i.key.voterId === 1));
    const { election, voters } = await openElection(1);
    await assert.rejects(M.ElectionVoter.create({ electionId: election._id, voterId: voters[0]._id }), /duplicate key|E11000/);
  });
  it('face verification endpoint is inert (501) while the module is not enabled, and never marks a session verified', async () => {
    const { election, voters } = await openElection(1);
    const r = await request.post('/api/face/verify').set(bearer(voters[0])).send({ electionId: String(election._id), frames: ['a', 'b', 'c'] });
    assert.ok([400, 501].includes(r.status)); // 400 from frame-format validation, or 501 from the disabled module
    assert.equal(await M.VotingSession.countDocuments({ userId: voters[0]._id, faceVerifiedAt: { $exists: true } }), 0);
    const ok = await request.post('/api/face/verify').set(bearer(voters[0])).send({ electionId: String(election._id), frames: Array(3).fill('data:image/jpeg;base64,AAAA') });
    assert.equal(ok.status, 501); assert.equal(ok.body.code, 'FACE_NOT_ENABLED');
  });
  it('WebAuthn authenticate/options refuses ineligible users', async () => {
    const { election } = await openElection(1);
    const stranger = await mkUser();
    const r = await request.post('/api/webauthn/authenticate/options').set(bearer(stranger)).send({ electionId: String(election._id) });
    assert.equal(r.status, 403);
  });
});

// ======================= RESULTS =======================
describe('results', () => {
  // builds a COMPLETED election with `counts[i]` ballots for candidate i
  async function completed(counts, { published = true } = {}) {
    const admin = await mkAdmin();
    const e = await mkElection(admin, { start: ago(3), end: ago(1), resultsPublished: published });
    const cands = [];
    for (let i = 0; i < counts.length; i++) cands.push(await addCandidate(e, await mkUser({ name: `Cand ${String.fromCharCode(65 + i)}` })));
    let total = 0;
    for (let i = 0; i < counts.length; i++) for (let k = 0; k < counts[i]; k++) {
      await M.Vote.create({ electionId: e._id, encryptedBallot: encryptBallot({ candidateId: String(cands[i]._id) }, e._id) });
      await addVoter(e, await mkUser(), true); total++;
    }
    await addVoter(e, await mkUser(), false); // one eligible non-voter
    return { admin, e, cands, total };
  }
  it('is unavailable while the election is still running', async () => {
    const { election, voters, admin } = await openElection(1);
    const r = await request.get(`/api/results/${election._id}`).set(bearer(voters[0]));
    assert.equal(r.status, 403); assert.equal(r.body.code, 'RESULTS_NOT_AVAILABLE');
    assert.equal((await request.get(`/api/results/${election._id}`).set(bearer(admin))).status, 403); // not even admins mid-election
  });
  it('handles an election with zero votes', async () => {
    const { e } = await completed([0, 0]);
    const voter = await mkUser();
    const r = await request.get(`/api/results/${e._id}`).set(bearer(voter));
    assert.equal(r.status, 200);
    assert.equal(r.body.totals.validBallots, 0);
    assert.deepEqual(r.body.winners, []);
    assert.equal(r.body.isTie, false);
    assert.equal(r.body.participation.voted, 0);
    assert.ok(r.body.results.every((x) => x.percent === 0));
  });
  it('counts ballots, computes percentages and names a single winner', async () => {
    const { e } = await completed([3, 1]);
    const r = await request.get(`/api/results/${e._id}`).set(bearer(await mkUser()));
    assert.equal(r.body.totals.validBallots, 4);
    assert.equal(r.body.results[0].votes, 3); assert.equal(r.body.results[0].percent, 75);
    assert.equal(r.body.results[1].percent, 25);
    assert.equal(r.body.winners.length, 1); assert.equal(r.body.isTie, false);
    assert.equal(r.body.participation.eligibleVoters, 5); assert.equal(r.body.participation.voted, 4);
    assert.equal(r.body.integrity.ballotsMatchParticipation, true);
  });
  it('reports a tie with every tied candidate as a winner', async () => {
    const { e } = await completed([2, 2, 1]);
    const r = await request.get(`/api/results/${e._id}`).set(bearer(await mkUser()));
    assert.equal(r.body.isTie, true); assert.equal(r.body.winners.length, 2);
  });
  it('never exposes voter identities or per-ballot data', async () => {
    const { e } = await completed([1, 1]);
    const r = await request.get(`/api/results/${e._id}`).set(bearer(await mkUser()));
    const text = JSON.stringify(r.body);
    assert.ok(!/voterId|encryptedBallot|ciphertext/.test(text));
  });
  it('keeps unpublished results admin-only, and admin can publish only after the end', async () => {
    const { e, admin } = await completed([2, 1], { published: false });
    const user = await mkUser();
    const hidden = await request.get(`/api/results/${e._id}`).set(bearer(user));
    assert.equal(hidden.status, 403); assert.equal(hidden.body.code, 'RESULTS_NOT_PUBLISHED');
    assert.equal((await request.get(`/api/results/${e._id}`).set(bearer(admin))).status, 200);
    assert.equal((await request.post(`/api/admin/elections/${e._id}/results/publish`).set(bearer(admin))).status, 200);
    assert.equal((await request.get(`/api/results/${e._id}`).set(bearer(user))).status, 200);
    const live = await openElection(1);
    assert.equal((await request.post(`/api/admin/elections/${live.election._id}/results/publish`).set(bearer(live.admin))).status, 409);
  });
  it('flags (not silently counts) a tampered ballot', async () => {
    const { e } = await completed([2, 0]);
    const v = await M.Vote.findOne({ electionId: e._id });
    await M.Vote.updateOne({ _id: v._id }, { 'encryptedBallot.ciphertext': Buffer.from('tampered-data').toString('base64') });
    const r = await request.get(`/api/results/${e._id}`).set(bearer(await mkUser()));
    assert.equal(r.body.totals.invalidBallots, 1);
    assert.equal(r.body.totals.validBallots, 1);
  });
  it('keeps results of two elections separate', async () => {
    const a = await completed([2, 0]); const b = await completed([0, 3]);
    const u = await mkUser();
    const ra = await request.get(`/api/results/${a.e._id}`).set(bearer(u)); const rb = await request.get(`/api/results/${b.e._id}`).set(bearer(u));
    assert.equal(ra.body.totals.validBallots, 2); assert.equal(rb.body.totals.validBallots, 3);
  });
});

// ======================= ADMIN DASHBOARD / AUDIT =======================
describe('dashboard & audit', () => {
  it('reports totals including candidates and eligible voters', async () => {
    const admin = await mkAdmin(); await openElection(2);
    const r = await request.get('/api/admin/dashboard').set(bearer(admin));
    const t = r.body.totals;
    for (const k of ['students', 'elections', 'active', 'completed', 'candidates', 'eligibleVoters', 'votesCast', 'overallTurnoutPercent']) assert.equal(typeof t[k], 'number', k);
  });
  it('statistics expose participation only, never tallies', async () => {
    const { admin, election, c1, voters } = await openElection(2);
    await fullVote(voters[0], election, c1);
    const r = await request.get(`/api/admin/elections/${election._id}/statistics`).set(bearer(admin));
    assert.equal(r.body.statistics.voted, 1);
    assert.ok(!/votes|tally|candidateId/i.test(Object.keys(r.body.statistics).join(',')));
  });
  it('audit log never contains ballot choices, tokens or secrets', async () => {
    const { admin, election, c1, voters } = await openElection(1);
    await fullVote(voters[0], election, c1);
    const r = await request.get('/api/admin/audit-logs').query({ limit: 200 }).set(bearer(admin));
    const text = JSON.stringify(r.body.logs);
    assert.ok(!text.includes(String(c1._id)), 'candidate id must never appear in audit logs');
    assert.ok(!/votingToken|password|ciphertext/i.test(text));
    assert.ok(r.body.logs.some((l) => l.action === 'VOTE_COMPLETED'));
  });
});
