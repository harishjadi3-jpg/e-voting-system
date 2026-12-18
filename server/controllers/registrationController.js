import path from 'path';
import { parse as parseCsv } from 'csv-parse/sync';
import ExcelJS from 'exceljs';
import { z } from 'zod';
import { User } from '../models/User.js';
import { Election } from '../models/Election.js';
import { ElectionVoter } from '../models/ElectionVoter.js';
import { HttpError } from '../utils/HttpError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { audit } from '../utils/audit.js';
import { objectId } from '../utils/validate.js';
import { toImage } from '../utils/upload.js';
import { getPhase } from '../utils/electionTime.js';

const MAX_ROWS = 5000;
const norm = (h) => String(h ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const cellText = (v) => (v && typeof v === 'object' ? (v.text ?? v.result ?? String(v)) : v ?? '');

async function readRows(file) {
  const name = file.originalname.toLowerCase();
  let rows = [];
  if (name.endsWith('.csv')) {
    rows = parseCsv(file.buffer, { columns: (hs) => hs.map(norm), skip_empty_lines: true, trim: true, bom: true, relax_column_count: true });
  } else if (name.endsWith('.xlsx')) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(file.buffer);
    const ws = wb.worksheets[0];
    if (!ws) throw new HttpError(400, 'Workbook has no sheets', 'INVALID_FILE');
    let headers = [];
    ws.eachRow((row, i) => {
      const vals = row.values.slice(1).map(cellText);
      if (i === 1) headers = vals.map(norm);
      else if (vals.some((v) => String(v).trim() !== '')) rows.push(Object.fromEntries(headers.map((h, j) => [h, String(vals[j] ?? '').trim()])));
    });
  } else throw new HttpError(400, 'Upload a .csv or .xlsx file', 'INVALID_FILE');
  if (rows.length > MAX_ROWS) throw new HttpError(400, `Maximum ${MAX_ROWS} rows per import`, 'TOO_MANY_ROWS');
  const need = ['collegeid', 'name', 'email', 'department', 'year'];
  const have = new Set(Object.keys(rows[0] || {}));
  const missing = need.filter((n) => !have.has(n));
  if (!rows.length || missing.length) throw new HttpError(400, `File must contain columns: collegeId,name,email,department,year${missing.length ? ` (missing: ${missing.join(', ')})` : ''}`, 'INVALID_FILE');
  return rows;
}

const rowSchema = z.object({
  collegeid: z.string().trim().min(1, 'collegeId is required').max(40),
  name: z.string().trim().min(1, 'name is required').max(120),
  email: z.string().trim().toLowerCase().email('invalid email'),
  department: z.string().trim().min(1, 'department/branch is required').max(80),
  year: z.string().trim().min(1, 'year is required').max(20),
  section: z.string().trim().max(30).optional().default(''),
  phone: z.string().trim().max(25).optional().default(''),
});

async function attachPhotos(files = [], collegeKey) {
  const attached = [], warnings = [];
  for (const f of files) {
    const collegeId = path.parse(f.originalname).name.trim();
    try {
      const image = toImage(f);
      const r = await User.updateOne({ collegeId, collegeKey, role: 'user' }, { $set: { profileImage: image } });
      if (r.matchedCount) attached.push(collegeId);
      else warnings.push({ file: f.originalname, error: 'No student in your college with this collegeId' });
    } catch (e) {
      warnings.push({ file: f.originalname, error: e.message });
    }
  }
  return { attached, warnings };
}

export const importStudents = asyncHandler(async (req, res) => {
  const sheet = req.files?.file?.[0];
  if (!sheet) throw new HttpError(400, 'Attach the spreadsheet as field "file"', 'FILE_REQUIRED');
  const raw = await readRows(sheet);
  const { collegeName, collegeKey } = req.user;

  const errors = [], skipped = [], valid = [];
  const seenIds = new Set(), seenEmails = new Set();
  raw.forEach((r, i) => {
    const rowNo = i + 2;
    const p = rowSchema.safeParse(r);
    if (!p.success) return errors.push({ row: rowNo, collegeId: r.collegeid, error: p.error.issues.map((x) => x.message).join('; ') });
    const d = p.data;
    if (seenIds.has(d.collegeid)) return skipped.push({ row: rowNo, collegeId: d.collegeid, reason: 'Duplicate collegeId in file' });
    if (seenEmails.has(d.email)) return skipped.push({ row: rowNo, collegeId: d.collegeid, reason: 'Duplicate email in file' });
    seenIds.add(d.collegeid); seenEmails.add(d.email);
    valid.push({ row: rowNo, ...d });
  });

  const existing = await User.find({
    $or: [
      { collegeKey, collegeId: { $in: [...seenIds] } },
      { email: { $in: [...seenEmails] } },
    ],
  }).select('collegeId email').lean();

  const exId = new Set(existing.map((u) => u.collegeId));
  const exEm = new Set(existing.map((u) => u.email));
  const toInsert = [];
  for (const v of valid) {
    if (exId.has(v.collegeid)) skipped.push({ row: v.row, collegeId: v.collegeid, reason: 'collegeId already registered in this college' });
    else if (exEm.has(v.email)) skipped.push({ row: v.row, collegeId: v.collegeid, reason: 'email already registered' });
    else toInsert.push({
      collegeId: v.collegeid,
      collegeName,
      collegeKey,
      name: v.name,
      email: v.email,
      department: v.department,
      year: v.year,
      section: v.section || '',
      phone: v.phone || '',
      role: 'user',
    });
  }

  let imported = 0;
  for (let i = 0; i < toInsert.length; i += 500) {
    try {
      const docs = await User.insertMany(toInsert.slice(i, i + 500), { ordered: false });
      imported += docs.length;
    } catch (e) {
      imported += e.insertedDocs?.length ?? 0;
      for (const we of e.writeErrors ?? []) skipped.push({ row: null, collegeId: toInsert[i + we.index]?.collegeId, reason: 'Duplicate while inserting' });
    }
  }

  const photos = await attachPhotos(req.files?.photos, collegeKey);
  const missingPhoto = await User.countDocuments({ role: 'user', collegeKey, 'profileImage.contentType': { $exists: false } });
  await audit(req, 'STUDENTS_IMPORTED', { metadata: { totalRows: raw.length, imported, skipped: skipped.length, errors: errors.length, photosAttached: photos.attached.length } });
  res.status(201).json({
    success: true,
    summary: { totalRows: raw.length, imported, skippedDuplicates: skipped, errors, photosAttached: photos.attached.length, photoWarnings: photos.warnings, studentsMissingPhoto: missingPhoto },
  });
});

export const uploadPhotosBulk = asyncHandler(async (req, res) => {
  if (!req.files?.length) throw new HttpError(400, 'Attach images as field "photos"', 'FILE_REQUIRED');
  const { attached, warnings } = await attachPhotos(req.files, req.user.collegeKey);
  await audit(req, 'STUDENT_PHOTOS_UPLOADED', { metadata: { attached: attached.length, warnings: warnings.length } });
  res.json({ success: true, attached: attached.length, warnings });
});

export const listStudents = asyncHandler(async (req, res) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 25, 1), 100);
  const q = String(req.query.q || '').trim().slice(0, 60);
  const filter = { collegeKey: req.user.collegeKey };
  if (req.query.includeAdmins !== 'true') filter.role = 'user';
  if (q) {
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { collegeId: rx }, { department: rx }];
  }
  if (req.query.department) filter.department = String(req.query.department).slice(0, 80);
  if (req.query.year) filter.year = String(req.query.year).slice(0, 20);
  if (req.query.status === 'active') filter.isActive = true;
  if (req.query.status === 'inactive') filter.isActive = false;
  if (req.query.claimed === 'true') filter.password = { $exists: true };
  if (req.query.claimed === 'false') filter.password = { $exists: false };
  const [students, total] = await Promise.all([
    User.find(filter).sort({ collegeId: 1 }).skip((page - 1) * limit).limit(limit).select('+password'),
    User.countDocuments(filter),
  ]);
  res.json({
    success: true, page, limit, total,
    students: students.map((s) => ({ ...s.toJSON(), accountClaimed: !!s.password })),
  });
});

export const getStudentPhoto = asyncHandler(async (req, res) => {
  const u = await User.findOne({ _id: req.params.id, collegeKey: req.user.collegeKey }).select('+profileImage.data');
  if (!u?.profileImage?.data) throw new HttpError(404, 'Photo not found', 'NOT_FOUND');
  res.set({ 'Content-Type': u.profileImage.contentType, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
  res.send(u.profileImage.data);
});

export const putStudentPhoto = asyncHandler(async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Attach image as field "photo"', 'FILE_REQUIRED');
  const r = await User.updateOne({ _id: req.params.id, collegeKey: req.user.collegeKey, role: 'user' }, { $set: { profileImage: toImage(req.file) } });
  if (!r.matchedCount) throw new HttpError(404, 'Student not found in your college', 'NOT_FOUND');
  await audit(req, 'STUDENT_PHOTO_UPDATED', { targetType: 'User', targetId: req.params.id });
  res.json({ success: true });
});

export const createStudentSchema = z.object({
  collegeId: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().toLowerCase().email(),
  department: z.string().trim().min(1).max(80),
  year: z.string().trim().min(1).max(20),
  section: z.string().trim().max(30).optional().default(''),
  phone: z.string().trim().max(25).optional().default(''),
}).strict();

export const createStudent = asyncHandler(async (req, res) => {
  const { collegeId, email } = req.body;
  const { collegeName, collegeKey } = req.user;
  const dup = await User.findOne({
    $or: [{ collegeKey, collegeId }, { email }],
  }).select('collegeId email').lean();
  if (dup) throw new HttpError(409, dup.email === email ? 'A user with this email already exists' : 'A student with this college ID already exists in your college', 'DUPLICATE');
  const s = await User.create({ ...req.body, collegeName, collegeKey, role: 'user' });
  await audit(req, 'STUDENT_CREATED', { targetType: 'User', targetId: String(s._id), metadata: { collegeId, department: s.department } });
  res.status(201).json({ success: true, student: s.toJSON() });
});

export const setStudentStatusSchema = z.object({ isActive: z.boolean() }).strict();

export const setStudentStatus = asyncHandler(async (req, res) => {
  const u = await User.findOne({ _id: req.params.id, collegeKey: req.user.collegeKey, role: 'user' });
  if (!u) throw new HttpError(404, 'Student not found in your college', 'NOT_FOUND');
  u.isActive = req.body.isActive;
  await u.save();
  await audit(req, u.isActive ? 'STUDENT_ACTIVATED' : 'STUDENT_DEACTIVATED', { targetType: 'User', targetId: String(u._id) });
  res.json({ success: true, student: u.toJSON() });
});

export const assignVotersSchema = z.object({
  userIds: z.array(objectId).max(5000).optional(),
  collegeIds: z.array(z.string().trim().min(1).max(40)).max(5000).optional(),
  all: z.boolean().optional(),
  department: z.string().trim().max(80).optional(),
  year: z.string().trim().max(20).optional(),
}).strict().refine((d) => d.userIds?.length || d.collegeIds?.length || d.all || d.department || d.year, 'Provide userIds, collegeIds, or a filter (all/department/year)');

export const assignVoters = asyncHandler(async (req, res) => {
  const e = await Election.findOne({ _id: req.params.id, collegeKey: req.user.collegeKey });
  if (!e) throw new HttpError(404, 'Election not found', 'NOT_FOUND');
  const phase = getPhase(e);
  if (['active', 'completed', 'cancelled'].includes(phase)) throw new HttpError(409, 'The electorate is locked once voting starts', 'ELECTION_LOCKED');

  const { userIds, collegeIds, all, department, year } = req.body;
  const filter = { role: 'user', isActive: true, collegeKey: req.user.collegeKey };
  if (userIds?.length || collegeIds?.length) {
    filter.$or = [];
    if (userIds?.length) filter.$or.push({ _id: { $in: userIds } });
    if (collegeIds?.length) filter.$or.push({ collegeId: { $in: collegeIds } });
  } else {
    if (department) filter.department = department;
    if (year) filter.year = year;
  }
  const students = await User.find(filter).select('_id').lean();
  const requested = (userIds?.length ?? 0) + (collegeIds?.length ?? 0);

  const existing = new Set((await ElectionVoter.find({ electionId: e._id, voterId: { $in: students.map((s) => s._id) } }).select('voterId').lean()).map((x) => String(x.voterId)));
  const docs = students.filter((s) => !existing.has(String(s._id))).map((s) => ({ electionId: e._id, voterId: s._id }));
  let added = 0;
  for (let i = 0; i < docs.length; i += 1000) {
    try {
      const r = await ElectionVoter.insertMany(docs.slice(i, i + 1000), { ordered: false });
      added += r.length;
    } catch (err) {
      added += err.insertedDocs?.length ?? 0;
    }
  }
  await audit(req, 'VOTERS_ASSIGNED', { targetType: 'Election', targetId: String(e._id), metadata: { matched: students.length, added } });
  res.status(201).json({
    success: true,
    result: { matchedStudents: students.length, added, alreadyAssigned: students.length - added, rejectedNotStudents: all ? 0 : Math.max(0, requested - students.length) },
  });
});

export const listVoters = asyncHandler(async (req, res) => {
  const e = await Election.findOne({ _id: req.params.id, collegeKey: req.user.collegeKey }).select('_id').lean();
  if (!e) throw new HttpError(404, 'Election not found', 'NOT_FOUND');

  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
  const filter = { electionId: e._id };
  const q = String(req.query.q || '').trim().slice(0, 60);
  const department = String(req.query.department || '').trim().slice(0, 80);
  if (q || department) {
    const uf = { role: 'user', collegeKey: req.user.collegeKey };
    if (department) uf.department = department;
    if (q) {
      const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      uf.$or = [{ name: rx }, { collegeId: rx }, { email: rx }];
    }
    filter.voterId = { $in: (await User.find(uf).select('_id').limit(2000).lean()).map((u) => u._id) };
  }
  if (req.query.voted === 'true') filter.hasVoted = true;
  if (req.query.voted === 'false') filter.hasVoted = false;
  const [rows, total] = await Promise.all([
    ElectionVoter.find(filter).sort({ createdAt: 1 }).skip((page - 1) * limit).limit(limit).populate('voterId', 'name collegeId department year section').lean(),
    ElectionVoter.countDocuments(filter),
  ]);
  res.json({ success: true, total, page, limit, voters: rows.map((r) => ({ _id: r._id, voter: r.voterId, hasVoted: r.hasVoted, votedAt: r.votedAt })) });
});

export const removeVoter = asyncHandler(async (req, res) => {
  const e = await Election.findOne({ _id: req.params.id, collegeKey: req.user.collegeKey });
  if (!e) throw new HttpError(404, 'Election not found', 'NOT_FOUND');
  if (['active', 'completed'].includes(getPhase(e))) throw new HttpError(409, 'The electorate is locked once voting starts', 'ELECTION_LOCKED');
  const r = await ElectionVoter.deleteOne({ electionId: e._id, voterId: req.params.voterId, hasVoted: false });
  if (!r.deletedCount) throw new HttpError(404, 'Voter not found', 'NOT_FOUND');
  await audit(req, 'VOTER_REMOVED', { targetType: 'Election', targetId: String(e._id), metadata: { voterId: req.params.voterId } });
  res.json({ success: true });
});
