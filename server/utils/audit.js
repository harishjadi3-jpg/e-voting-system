import { AuditLog } from '../models/AuditLog.js';

const BLOCKED = /(ballot|selection|choice|embedding|frame|image|biometric|password|token|secret)/i;
const safe = (obj = {}) => Object.fromEntries(Object.entries(obj).filter(([k]) => !BLOCKED.test(k)));

export async function audit(req, action, { actorId, collegeKey, targetType, targetId, metadata } = {}) {
  try {
    await AuditLog.create({
      action,
      actorId: actorId ?? req?.user?._id,
      collegeKey: collegeKey ?? req?.user?.collegeKey,
      targetType,
      targetId,
      ip: req?.ip,
      userAgent: req?.get?.('user-agent')?.slice(0, 200),
      metadata: safe(metadata),
    });
  } catch (e) {
    console.error('Audit log failed:', e.message);
  }
}
