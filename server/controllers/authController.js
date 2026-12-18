import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User } from '../models/User.js';
import { AdminRequest } from '../models/AdminRequest.js';
import { signAuthToken } from '../middleware/authMiddleware.js';
import { HttpError } from '../utils/HttpError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { audit } from '../utils/audit.js';
import { normalizeCollegeKey } from '../utils/college.js';

const DUMMY_HASH = bcrypt.hashSync('timing-equalizer-password', 12);

export const registerSchema = z.object({
  collegeName: z.string().trim().min(2).max(150),
  collegeId: z.string().trim().min(1).max(40),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8).max(128).regex(/[A-Za-z]/, 'Password needs a letter').regex(/\d/, 'Password needs a number'),
}).strict();

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(128),
}).strict();

export const adminRequestSchema = z.object({
  applicantName: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8).max(128).regex(/[A-Za-z]/, 'Password needs a letter').regex(/\d/, 'Password needs a number'),
  adminEmployeeId: z.string().trim().min(1).max(40),
  collegeName: z.string().trim().min(2).max(150),
  department: z.string().trim().max(80).optional().default('Administration'),
  designation: z.string().trim().max(100).optional().default('Election Officer'),
  phone: z.string().trim().max(25).optional().default(''),
  reason: z.string().trim().max(1000).optional().default(''),
}).strict();

export const register = asyncHandler(async (req, res) => {
  const { collegeName, collegeId, email, password } = req.body;
  const collegeKey = normalizeCollegeKey(collegeName);
  const user = await User.findOne({ collegeKey, collegeId, email }).select('+password');
  if (!user || user.password || user.role !== 'user' || !user.isActive)
    throw new HttpError(400, 'These details do not match an unclaimed student record for this college. Contact your college administrator.', 'REGISTRATION_REJECTED');
  user.password = await bcrypt.hash(password, 12);
  await user.save();
  await audit(req, 'USER_REGISTERED', { actorId: user._id, collegeKey: user.collegeKey, targetType: 'User', targetId: String(user._id) });
  res.status(201).json({ success: true, message: 'Account activated. You can now log in.' });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+password');
  const match = await bcrypt.compare(password, user?.password || DUMMY_HASH);
  if (!user || !user.password || !match || !user.isActive) {
    await audit(req, 'AUTH_FAILURE', { actorId: user?._id, collegeKey: user?.collegeKey, metadata: { email } });
    throw new HttpError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
  }
  const token = signAuthToken(user);
  await audit(req, 'LOGIN', { actorId: user._id, collegeKey: user.collegeKey });
  res.json({ success: true, token, user: user.toJSON() });
});

export const logout = asyncHandler(async (req, res) => {
  await audit(req, 'LOGOUT');
  res.json({ success: true, message: 'Logged out' });
});

export const me = asyncHandler(async (req, res) => res.json({ success: true, user: req.user.toJSON() }));

export const submitAdminRequest = asyncHandler(async (req, res) => {
  const { email, password, collegeName, ...rest } = req.body;
  const collegeKey = normalizeCollegeKey(collegeName);
  if (!collegeKey) throw new HttpError(400, 'Enter a valid college name', 'INVALID_COLLEGE');

  const [existingUser, existingAdmin, pendingReq] = await Promise.all([
    User.findOne({ email }).lean(),
    User.findOne({ role: 'admin', collegeKey, isActive: true }).lean(),
    AdminRequest.findOne({ $or: [{ email, status: 'pending' }, { collegeKey, status: 'pending' }] }).lean(),
  ]);

  if (existingUser) throw new HttpError(409, 'An account with this email already exists.', 'EMAIL_TAKEN');
  if (existingAdmin) throw new HttpError(409, `An active administrator is already assigned to ${existingAdmin.collegeName}. Only one admin is permitted per college.`, 'COLLEGE_ADMIN_EXISTS');
  if (pendingReq) throw new HttpError(409, 'A pending admin request already exists for this email or college.', 'REQUEST_PENDING');

  const passwordHash = await bcrypt.hash(password, 12);
  const created = await AdminRequest.create({
    ...rest,
    email,
    passwordHash,
    collegeName: collegeName.trim(),
    collegeKey,
  });

  await audit(req, 'ADMIN_REQUEST_SUBMITTED', {
    collegeKey,
    targetType: 'AdminRequest',
    targetId: String(created._id),
    metadata: { collegeName: collegeName.trim(), email },
  });

  res.status(201).json({
    success: true,
    message: 'Admin request submitted successfully. The Main Admin will review and approve your request.',
  });
});

export const listColleges = asyncHandler(async (req, res) => {
  const admins = await User.find({ role: 'admin', isActive: true })
    .select('collegeName collegeKey')
    .sort({ collegeName: 1 })
    .lean();
  res.json({
    success: true,
    colleges: admins.map((a) => ({ collegeName: a.collegeName, collegeKey: a.collegeKey })),
  });
});
