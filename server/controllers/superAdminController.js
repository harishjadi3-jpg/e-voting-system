import { z } from 'zod';
import { AdminRequest } from '../models/AdminRequest.js';
import { User } from '../models/User.js';
import { Election } from '../models/Election.js';
import { HttpError } from '../utils/HttpError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { audit } from '../utils/audit.js';

export const dashboard = asyncHandler(async (req, res) => {
  const [pendingRequests, approvedRequests, rejectedRequests, admins, students, elections] = await Promise.all([
    AdminRequest.countDocuments({ status: 'pending' }),
    AdminRequest.countDocuments({ status: 'approved' }),
    AdminRequest.countDocuments({ status: 'rejected' }),
    User.find({ role: 'admin' }).select('-password').sort({ collegeName: 1, createdAt: -1 }).lean(),
    User.countDocuments({ role: 'user' }),
    Election.countDocuments(),
  ]);

  const studentCounts = await User.aggregate([
    { $match: { role: 'user' } },
    { $group: { _id: '$collegeKey', count: { $sum: 1 } } },
  ]);
  const electionCounts = await Election.aggregate([
    { $group: { _id: '$collegeKey', count: { $sum: 1 } } },
  ]);
  const sMap = new Map(studentCounts.map((x) => [x._id, x.count]));
  const eMap = new Map(electionCounts.map((x) => [x._id, x.count]));

  res.json({
    success: true,
    totals: {
      colleges: admins.filter((a) => a.isActive).length,
      pendingRequests,
      approvedRequests,
      rejectedRequests,
      students,
      elections,
    },
    admins: admins.map((a) => ({
      ...a,
      studentCount: sMap.get(a.collegeKey) || 0,
      electionCount: eMap.get(a.collegeKey) || 0,
    })),
  });
});

export const listRequests = asyncHandler(async (req, res) => {
  const status = req.query.status && ['pending', 'approved', 'rejected'].includes(req.query.status)
    ? req.query.status
    : undefined;
  const requests = await AdminRequest.find(status ? { status } : {})
    .sort({ status: 1, createdAt: -1 })
    .populate('reviewedBy', 'name email')
    .lean();
  res.json({ success: true, requests });
});

export const reviewSchema = z.object({
  action: z.enum(['approve', 'reject']),
  reviewNotes: z.string().trim().max(500).optional().default(''),
}).strict();

export const reviewRequest = asyncHandler(async (req, res) => {
  const requestDoc = await AdminRequest.findById(req.params.id).select('+passwordHash');
  if (!requestDoc) throw new HttpError(404, 'Admin request not found', 'NOT_FOUND');
  if (requestDoc.status !== 'pending') throw new HttpError(409, 'This request has already been reviewed.', 'ALREADY_REVIEWED');

  const { action, reviewNotes } = req.body;
  if (action === 'reject') {
    requestDoc.status = 'rejected';
    requestDoc.reviewedBy = req.user._id;
    requestDoc.reviewedAt = new Date();
    requestDoc.reviewNotes = reviewNotes;
    await requestDoc.save();
    await audit(req, 'ADMIN_REQUEST_REJECTED', {
      collegeKey: requestDoc.collegeKey,
      targetType: 'AdminRequest',
      targetId: String(requestDoc._id),
      metadata: { collegeName: requestDoc.collegeName, email: requestDoc.email },
    });
    return res.json({ success: true, request: requestDoc.toJSON() });
  }

  // Strictly enforce ONE active admin per college
  const existingCollegeAdmin = await User.findOne({ role: 'admin', collegeKey: requestDoc.collegeKey, isActive: true }).lean();
  if (existingCollegeAdmin) {
    throw new HttpError(
      409,
      `College "${existingCollegeAdmin.collegeName}" already has an active admin (${existingCollegeAdmin.email}). Deactivate the existing admin first before approving a new one.`,
      'COLLEGE_ADMIN_EXISTS'
    );
  }

  const existingEmail = await User.findOne({ email: requestDoc.email }).lean();
  if (existingEmail) throw new HttpError(409, 'A user with this email already exists.', 'EMAIL_TAKEN');

  const existingEmpId = await User.findOne({ collegeKey: requestDoc.collegeKey, collegeId: requestDoc.adminEmployeeId }).lean();
  if (existingEmpId) throw new HttpError(409, 'This employee/college ID is already used in that college.', 'DUPLICATE_ID');

  const adminUser = await User.create({
    name: requestDoc.applicantName,
    email: requestDoc.email,
    password: requestDoc.passwordHash,
    collegeId: requestDoc.adminEmployeeId,
    collegeName: requestDoc.collegeName,
    collegeKey: requestDoc.collegeKey,
    department: requestDoc.department || 'Administration',
    phone: requestDoc.phone || '',
    role: 'admin',
    isActive: true,
  });

  requestDoc.status = 'approved';
  requestDoc.reviewedBy = req.user._id;
  requestDoc.reviewedAt = new Date();
  requestDoc.reviewNotes = reviewNotes;
  requestDoc.createdAdminId = adminUser._id;
  await requestDoc.save();

  await audit(req, 'ADMIN_REQUEST_APPROVED', {
    collegeKey: adminUser.collegeKey,
    targetType: 'User',
    targetId: String(adminUser._id),
    metadata: { collegeName: adminUser.collegeName, email: adminUser.email },
  });

  res.json({ success: true, request: requestDoc.toJSON(), admin: adminUser.toJSON() });
});

export const setAdminStatusSchema = z.object({ isActive: z.boolean() }).strict();

export const setAdminStatus = asyncHandler(async (req, res) => {
  const adminUser = await User.findOne({ _id: req.params.id, role: 'admin' });
  if (!adminUser) throw new HttpError(404, 'College admin not found', 'NOT_FOUND');

  if (req.body.isActive) {
    const conflict = await User.findOne({
      role: 'admin',
      collegeKey: adminUser.collegeKey,
      isActive: true,
      _id: { $ne: adminUser._id },
    }).lean();
    if (conflict) {
      throw new HttpError(
        409,
        `Another admin (${conflict.email}) is already active for ${adminUser.collegeName}. Deactivate them first.`,
        'COLLEGE_ADMIN_EXISTS'
      );
    }
  }

  adminUser.isActive = req.body.isActive;
  await adminUser.save();
  await audit(req, req.body.isActive ? 'COLLEGE_ADMIN_ACTIVATED' : 'COLLEGE_ADMIN_DEACTIVATED', {
    collegeKey: adminUser.collegeKey,
    targetType: 'User',
    targetId: String(adminUser._id),
    metadata: { collegeName: adminUser.collegeName, email: adminUser.email },
  });
  res.json({ success: true, admin: adminUser.toJSON() });
});
