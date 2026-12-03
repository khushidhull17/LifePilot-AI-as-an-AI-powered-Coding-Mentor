import { env, isAiConfigured } from '../config/env.js';
import {
  getAccessModel,
  hasPermission,
  PERMISSIONS,
} from '../config/permissions.js';
import { AgentRun } from '../models/AgentRun.js';
import { AuditLog } from '../models/AuditLog.js';
import { Chat } from '../models/Chat.js';
import { Progress } from '../models/Progress.js';
import { ProjectRecommendation } from '../models/ProjectRecommendation.js';
import { Roadmap } from '../models/Roadmap.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { startOfUtcDay } from '../utils/date.js';

const escapeRegex = (value = '') => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function assertPermission(actor, permission) {
  if (!hasPermission(actor, permission)) {
    throw new ApiError(403, 'You do not have permission to perform this action.', 'PERMISSION_DENIED');
  }
}

function assertNotSelf(actor, target, message, code) {
  if (target._id.equals(actor._id)) {
    throw new ApiError(409, message, code);
  }
}

function assertNotDemo(target) {
  if (target.isDemo) {
    throw new ApiError(
      409,
      'Built-in demo accounts are protected. They cannot be modified or deleted.',
      'DEMO_ACCOUNT_PROTECTED'
    );
  }
}

async function assertNotLastActiveSuperadmin(target) {
  if (target.role !== 'superadmin' || target.status !== 'active') return;

  const otherActiveSuperadmins = await User.countDocuments({
    _id: { $ne: target._id },
    role: 'superadmin',
    status: 'active',
  });

  if (otherActiveSuperadmins === 0) {
    throw new ApiError(
      409,
      'At least one active superadmin must remain. Promote another account first.',
      'LAST_SUPERADMIN'
    );
  }
}

async function recordAudit(actor, action, target, details, req) {
  await AuditLog.create({
    actorId: actor._id,
    actorEmail: actor.email,
    action,
    targetId: target._id,
    targetEmail: target.email,
    details,
    ip: req.ip || '',
    userAgent: (req.get('user-agent') || '').slice(0, 300),
  });
}

export async function getAdminOverview() {
  const today = startOfUtcDay();
  const weekAgo = new Date(today);
  weekAgo.setUTCDate(weekAgo.getUTCDate() - 6);

  const [
    totalUsers,
    onboardedUsers,
    suspendedUsers,
    demoUsers,
    newThisWeek,
    activeToday,
    roleGroups,
    totalRoadmaps,
    activeRoadmaps,
    progressCount,
    chatCount,
    projectCount,
    agentRunCount,
    recentUsers,
    progressTotals,
  ] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ onboardingCompleted: true }),
    User.countDocuments({ status: 'suspended' }),
    User.countDocuments({ isDemo: true }),
    User.countDocuments({ createdAt: { $gte: weekAgo } }),
    Progress.countDocuments({ lastActiveDate: { $gte: today } }),
    User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
    Roadmap.countDocuments(),
    Roadmap.countDocuments({ isActive: true }),
    Progress.countDocuments(),
    Chat.countDocuments(),
    ProjectRecommendation.countDocuments(),
    AgentRun.countDocuments(),
    User.find().sort({ createdAt: -1 }).limit(5).select('name email role status isDemo createdAt'),
    Progress.aggregate([
      {
        $group: {
          _id: null,
          completedTopics: { $sum: { $size: '$completedTopics' } },
          completedChallenges: { $sum: { $size: '$completedChallenges' } },
          points: { $sum: '$totalScore' },
        },
      },
    ]),
  ]);

  const roleCounts = { user: 0, admin: 0, superadmin: 0 };
  roleGroups.forEach((item) => {
    const role = item._id || 'user';
    if (Object.hasOwn(roleCounts, role)) roleCounts[role] += item.count;
  });

  const totals = progressTotals[0] || {
    completedTopics: 0,
    completedChallenges: 0,
    points: 0,
  };

  return {
    users: {
      total: totalUsers,
      onboarded: onboardedUsers,
      suspended: suspendedUsers,
      demo: demoUsers,
      newThisWeek,
      activeToday,
      roles: roleCounts,
    },
    content: {
      roadmaps: totalRoadmaps,
      activeRoadmaps,
      progressRecords: progressCount,
      chats: chatCount,
      projects: projectCount,
      agentRuns: agentRunCount,
      completedTopics: totals.completedTopics,
      completedChallenges: totals.completedChallenges,
      points: totals.points,
    },
    system: {
      aiConfigured: isAiConfigured(),
      environment: env.nodeEnv,
      superadminDemoEnabled: env.superadminDemoEnabled,
    },
    access: getAccessModel(),
    recentUsers,
  };
}

export async function listUsers(query) {
  const filter = {};
  const search = query.search?.trim() || '';

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: regex }, { email: regex }];
  }
  if (query.role !== 'all') filter.role = query.role;
  if (query.status !== 'all') filter.status = query.status;
  if (query.isDemo === 'true') filter.isDemo = true;
  if (query.isDemo === 'false') filter.isDemo = { $ne: true };

  const total = await User.countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / query.limit));
  const page = Math.min(query.page, pages);

  const users = await User.find(filter)
    .sort({ createdAt: -1 })
    .skip((page - 1) * query.limit)
    .limit(query.limit);

  const progressDocs = await Progress.find({ userId: { $in: users.map((item) => item._id) } }).select(
    'userId lastActiveDate completedTopics completedChallenges totalScore'
  );
  const progressByUser = new Map(progressDocs.map((item) => [item.userId.toString(), item]));

  return {
    users: users.map((item) => {
      const progress = progressByUser.get(item._id.toString());
      return {
        ...item.toJSON(),
        stats: {
          completedTopics: progress?.completedTopics.length || 0,
          completedChallenges: progress?.completedChallenges.length || 0,
          points: progress?.totalScore || 0,
          lastActiveDate: progress?.lastActiveDate || null,
        },
      };
    }),
    pagination: {
      page,
      pages,
      total,
      limit: query.limit,
    },
  };
}

export async function changeUserRole(actor, targetId, role, req) {
  assertPermission(actor, PERMISSIONS.USERS_ROLE);

  const target = await User.findById(targetId);
  if (!target) throw new ApiError(404, 'User not found.', 'USER_NOT_FOUND');

  assertNotSelf(actor, target, 'You cannot change your own role.', 'SELF_ROLE_CHANGE');
  assertNotDemo(target);

  if (target.role === role) {
    return { user: target, changed: false };
  }

  if (target.role === 'superadmin') {
    await assertNotLastActiveSuperadmin(target);
  }

  const previousRole = target.role;
  target.role = role;
  await target.save();

  await recordAudit(
    actor,
    'user.role_changed',
    target,
    { from: previousRole, to: role },
    req
  );

  return { user: target, changed: true };
}

export async function changeUserStatus(actor, targetId, status, req) {
  assertPermission(actor, PERMISSIONS.USERS_STATUS);

  const target = await User.findById(targetId);
  if (!target) throw new ApiError(404, 'User not found.', 'USER_NOT_FOUND');

  assertNotSelf(actor, target, 'You cannot suspend your own account.', 'SELF_SUSPEND');
  assertNotDemo(target);

  if (target.status === status) {
    return { user: target, changed: false };
  }

  if (status === 'suspended') {
    await assertNotLastActiveSuperadmin(target);
  }

  target.status = status;
  await target.save();

  await recordAudit(
    actor,
    status === 'suspended' ? 'user.suspended' : 'user.activated',
    target,
    { from: status === 'suspended' ? 'active' : 'suspended', to: status },
    req
  );

  return { user: target, changed: true };
}

export async function deleteUser(actor, targetId, req) {
  assertPermission(actor, PERMISSIONS.USERS_DELETE);

  const target = await User.findById(targetId);
  if (!target) throw new ApiError(404, 'User not found.', 'USER_NOT_FOUND');

  assertNotSelf(actor, target, 'You cannot delete your own account.', 'SELF_DELETE');
  assertNotDemo(target);
  await assertNotLastActiveSuperadmin(target);

  await Promise.all([
    Roadmap.deleteMany({ userId: target._id }),
    Progress.deleteMany({ userId: target._id }),
    Chat.deleteMany({ userId: target._id }),
    ProjectRecommendation.deleteMany({ userId: target._id }),
    AgentRun.deleteMany({ userId: target._id }),
  ]);
  await User.deleteOne({ _id: target._id });

  await recordAudit(actor, 'user.deleted', target, {}, req);

  return { id: target._id.toString(), email: target.email };
}

export async function listAuditLogs(query) {
  const total = await AuditLog.countDocuments();
  const pages = Math.max(1, Math.ceil(total / query.limit));
  const page = Math.min(query.page, pages);

  const logs = await AuditLog.find()
    .sort({ createdAt: -1 })
    .skip((page - 1) * query.limit)
    .limit(query.limit);

  return {
    logs,
    pagination: {
      page,
      pages,
      total,
      limit: query.limit,
    },
  };
}
