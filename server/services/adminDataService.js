import { randomUUID } from 'node:crypto';
import { hasPermission, PERMISSIONS } from '../config/permissions.js';
import { AgentRun } from '../models/AgentRun.js';
import { AuditLog } from '../models/AuditLog.js';
import { Chat } from '../models/Chat.js';
import { Progress } from '../models/Progress.js';
import { ProjectRecommendation } from '../models/ProjectRecommendation.js';
import { Roadmap } from '../models/Roadmap.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { generateJson } from './aiService.js';
import { roadmapPrompt } from './prompts.js';
import { roadmapPlanSchema } from '../utils/schemas.js';

const escapeRegex = (value = '') => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const USER_SEARCH_LIMIT = 1000;

/**
 * Content reads are protected by the route guard. Mutations check again here
 * so a service can never be reused without an explicit data-management check.
 */
function assertManageAccess(actor) {
  if (!hasPermission(actor, PERMISSIONS.DATA_MANAGE)) {
    throw new ApiError(
      403,
      'You do not have permission to manage learner content.',
      'PERMISSION_DENIED'
    );
  }
}

function safeUser(user) {
  if (!user) return null;

  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    role: user.role || 'user',
    status: user.status || 'active',
    isDemo: Boolean(user.isDemo),
  };
}

function paginationMeta(total, page, limit) {
  const pages = Math.max(1, Math.ceil(total / limit));
  return {
    page: Math.min(page, pages),
    pages,
    total,
    limit,
  };
}

async function pageRecords({ model, filter, sort, page, limit, projection, lean = true }) {
  const total = await model.countDocuments(filter);
  const pagination = paginationMeta(total, page, limit);

  let query = model
    .find(filter)
    .sort(sort)
    .skip((pagination.page - 1) * limit)
    .limit(limit);

  if (projection) query = query.select(projection);
  if (lean) query = query.lean();

  const docs = await query;
  return { docs, pagination };
}

async function searchOwnerIds(search) {
  if (!search) return [];

  const regex = new RegExp(escapeRegex(search), 'i');
  const users = await User.find({ $or: [{ name: regex }, { email: regex }] })
    .select('_id')
    .limit(USER_SEARCH_LIMIT)
    .lean();

  return users.map((user) => user._id);
}

async function attachOwners(items) {
  const userIds = [...new Set(items.map((item) => String(item.userId)).filter(Boolean))];
  const users = await User.find({ _id: { $in: userIds } })
    .select('name email role status isDemo')
    .lean();
  const byId = new Map(users.map((user) => [user._id.toString(), safeUser(user)]));

  return items.map((item) => ({
    ...item,
    user: byId.get(String(item.userId)) || null,
  }));
}

async function findOwner(userId) {
  if (!userId) return null;
  return User.findById(userId).select('name email role status isDemo');
}

function assertDemoContentManageable(owner) {
  if (owner?.isDemo) {
    throw new ApiError(
      409,
      'Content owned by a built-in demo account is protected. Seed data cannot be archived, reset or deleted.',
      'DEMO_CONTENT_PROTECTED'
    );
  }
}

function auditFields(actor, action, owner, details, req) {
  return {
    actorId: actor._id,
    actorEmail: actor.email,
    action,
    targetId: owner?._id || null,
    targetEmail: owner?.email || '',
    details,
    ip: req.ip || '',
    userAgent: (req.get('user-agent') || '').slice(0, 300),
  };
}

async function recordAudit(actor, action, owner, details, req) {
  await AuditLog.create(auditFields(actor, action, owner, details, req));
}

/**
 * Resolve the learner accounts a new roadmap should be copied to.
 * "all" means every active, non-demo learner. Explicit targets may also be
 * suspended so an administrator can prepare content for their return.
 */
async function resolveRoadmapTargets(payload) {
  const audience = payload.audience || 'single';

  if (audience === 'all') {
    const owners = await User.find({
      role: 'user',
      isDemo: { $ne: true },
      status: 'active',
    })
      .select('name email role status isDemo')
      .sort({ createdAt: 1 });

    if (!owners.length) {
      throw new ApiError(
        409,
        'There are no active learner accounts to assign this roadmap to.',
        'NO_ELIGIBLE_LEARNERS'
      );
    }

    return {
      audience,
      owners,
      requestedCount: owners.length,
      duplicatesRemoved: 0,
    };
  }

  const rawIds =
    audience === 'selected' ? payload.ownerIds || [] : [payload.ownerId].filter(Boolean);
  const ids = [...new Set(rawIds.map((id) => String(id)))];

  const owners = await User.find({ _id: { $in: ids } }).select(
    'name email role status isDemo'
  );
  const byId = new Map(owners.map((owner) => [owner._id.toString(), owner]));

  if (ids.some((id) => !byId.has(id))) {
    throw new ApiError(
      404,
      'One or more selected learners could not be found. Refresh the list and try again.',
      'USER_NOT_FOUND'
    );
  }

  const resolved = ids.map((id) => byId.get(id));
  const demoOwner = resolved.find((owner) => owner.isDemo);
  if (demoOwner) assertDemoContentManageable(demoOwner);

  if (resolved.some((owner) => owner.role !== 'user')) {
    throw new ApiError(
      422,
      'Roadmaps can only be assigned to learner accounts, not administrators or superadmins.',
      'INVALID_LEARNER_TARGET'
    );
  }

  return {
    audience,
    owners: resolved,
    requestedCount: rawIds.length,
    duplicatesRemoved: rawIds.length - ids.length,
  };
}

function progressSummary(progress) {
  if (!progress) return null;

  return {
    completedTopics: progress.completedTopics.length,
    completedChallenges: progress.completedChallenges.length,
    totalScore: progress.totalScore,
    learningStreak: progress.learningStreak,
    longestStreak: progress.longestStreak,
    lastActiveDate: progress.lastActiveDate,
    activityCount: progress.activities.length,
  };
}

/* ------------------------------- Roadmaps ------------------------------- */

function roadmapStatus(roadmap) {
  return roadmap?.status === 'draft' ? 'draft' : 'published';
}

function serializeRoadmap(roadmap) {
  const record = typeof roadmap.toJSON === 'function' ? roadmap.toJSON() : { ...roadmap };
  return { ...record, status: roadmapStatus(record) };
}

function cleanRoadmapPhases(phases, existingPhases = []) {
  const existingPhaseIds = new Set(
    existingPhases.map((phase) => phase._id.toString())
  );
  const existingTopics = new Map(
    existingPhases.flatMap((phase) =>
      (phase.topics || []).map((topic) => [topic._id.toString(), topic])
    )
  );

  const seenPhaseIds = new Set();
  const seenTopicIds = new Set();

  for (const phase of phases) {
    if (phase._id) {
      if (!existingPhaseIds.has(phase._id) || seenPhaseIds.has(phase._id)) {
        throw new ApiError(
          409,
          'The roadmap structure changed while you were editing. Refresh and try again.',
          'ROADMAP_STRUCTURE_CHANGED'
        );
      }
      seenPhaseIds.add(phase._id);
    }

    for (const topic of phase.topics) {
      if (!topic._id) continue;
      if (!existingTopics.has(topic._id) || seenTopicIds.has(topic._id)) {
        throw new ApiError(
          409,
          'The roadmap structure changed while you were editing. Refresh and try again.',
          'ROADMAP_STRUCTURE_CHANGED'
        );
      }
      seenTopicIds.add(topic._id);
    }
  }

  return phases.map((phase) => {
    const nextPhase = {
      title: phase.title,
      description: phase.description,
      estimatedHours: phase.estimatedHours,
      topics: phase.topics.map((topic) => {
        const previous = topic._id ? existingTopics.get(topic._id) : null;
        const nextTopic = {
          title: topic.title,
          explanation: topic.explanation,
          estimatedMinutes: topic.estimatedMinutes,
          exercises: topic.exercises,
          miniProject: topic.miniProject,
          completed: Boolean(previous?.completed),
          completedAt: previous?.completed ? previous.completedAt : null,
        };

        if (topic._id) nextTopic._id = topic._id;
        return nextTopic;
      }),
    };

    if (phase._id) nextPhase._id = phase._id;
    return nextPhase;
  });
}

/**
 * Editing a roadmap can rename or remove topics. Keep the learner's Progress
 * entries aligned with the edited content instead of leaving orphaned records.
 */
async function syncProgressAfterRoadmapEdit(roadmap) {
  const progress = await Progress.findOne({ userId: roadmap.userId });
  if (!progress) return { removedCompletions: 0, updatedCompletions: 0 };

  const topics = new Map(
    roadmap.phases.flatMap((phase) =>
      (phase.topics || []).map((topic) => [
        topic._id.toString(),
        {
          title: topic.title,
          phaseTitle: phase.title,
          estimatedMinutes: topic.estimatedMinutes,
        },
      ])
    )
  );

  let removedCompletions = 0;
  let updatedCompletions = 0;
  const nextCompletions = [];

  for (const completion of progress.completedTopics) {
    if (completion.roadmapId.toString() !== roadmap._id.toString()) {
      nextCompletions.push(completion);
      continue;
    }

    const topic = topics.get(completion.topicId.toString());
    if (!topic) {
      removedCompletions += 1;
      continue;
    }

    let changed = false;
    for (const field of ['title', 'phaseTitle', 'estimatedMinutes']) {
      if (completion[field] !== topic[field]) {
        completion[field] = topic[field];
        changed = true;
      }
    }
    if (changed) updatedCompletions += 1;
    nextCompletions.push(completion);
  }

  if (removedCompletions || updatedCompletions) {
    progress.completedTopics = nextCompletions;
    await progress.save();
  }

  return { removedCompletions, updatedCompletions };
}

export async function listRoadmaps(query) {
  const filter = {};
  const search = query.search?.trim() || '';

  if (query.status === 'draft') filter.status = 'draft';
  if (query.status === 'published') filter.status = { $ne: 'draft' };
  if (query.active !== 'all') filter.isActive = query.active === 'active';

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    const ownerIds = await searchOwnerIds(search);
    filter.$or = [
      { title: regex },
      { description: regex },
      { learningGoal: regex },
      { language: regex },
      ...(ownerIds.length ? [{ userId: { $in: ownerIds } }] : []),
    ];
  }

  const { docs, pagination } = await pageRecords({
    model: Roadmap,
    filter,
    sort: { createdAt: -1 },
    page: query.page,
    limit: query.limit,
    projection:
      'userId title description learningGoal language skillLevel phases isActive status publishedAt createdAt updatedAt',
  });

  const items = docs.map((doc) => {
    const topics = (doc.phases || []).flatMap((phase) => phase.topics || []);
    return {
      ...doc,
      status: doc.status === 'draft' ? 'draft' : 'published',
      publishedAt: doc.publishedAt || null,
      phaseCount: (doc.phases || []).length,
      topicCount: topics.length,
      completedTopics: topics.filter((topic) => topic.completed).length,
    };
  });

  return { items: await attachOwners(items), pagination };
}

export async function getRoadmapRecord(id) {
  const roadmap = await Roadmap.findById(id);
  if (!roadmap) {
    throw new ApiError(404, 'Roadmap not found.', 'ROADMAP_NOT_FOUND');
  }

  const [owner, progress] = await Promise.all([
    findOwner(roadmap.userId),
    Progress.findOne({ userId: roadmap.userId }),
  ]);

  const relatedTopics =
    progress?.completedTopics.filter(
      (topic) => topic.roadmapId.toString() === roadmap._id.toString()
    ) || [];

  const topics = roadmap.phases.flatMap((phase) => phase.topics || []);

  return {
    record: serializeRoadmap(roadmap),
    user: safeUser(owner),
    related: {
      progress: progressSummary(progress),
      completedTopics: relatedTopics.length,
      topicCount: topics.length,
      phaseCount: roadmap.phases.length,
    },
  };
}

export async function createRoadmapRecord(actor, payload, req) {
  assertManageAccess(actor);

  const target = await resolveRoadmapTargets(payload);
  const { audience, owners } = target;
  const status = payload.status === 'published' ? 'published' : 'draft';
  const publishedAt = status === 'published' ? new Date() : null;
  const phases = cleanRoadmapPhases(payload.phases);
  const batchId = randomUUID();

  // Build a separate document per learner so every copy gets its own phase and
  // topic IDs. Progress is keyed by topic ID, so sharing IDs would leak one
  // learner's completions into another learner's roadmap.
  const documents = owners.map(
    (owner) =>
      new Roadmap({
        userId: owner._id,
        title: payload.title,
        description: payload.description,
        learningGoal: payload.learningGoal,
        language: payload.language,
        skillLevel: payload.skillLevel,
        phases: JSON.parse(JSON.stringify(phases)),
        status,
        isActive: status === 'published',
        publishedAt: publishedAt ? new Date(publishedAt) : null,
      })
  );

  const roadmaps = await Roadmap.insertMany(documents);
  const roadmapIds = roadmaps.map((roadmap) => roadmap._id);
  const ownerIds = owners.map((owner) => owner._id);

  const archivedByOwner = new Map();
  if (status === 'published') {
    const activeCounts = await Roadmap.aggregate([
      {
        $match: {
          userId: { $in: ownerIds },
          isActive: true,
          _id: { $nin: roadmapIds },
        },
      },
      { $group: { _id: '$userId', count: { $sum: 1 } } },
    ]);

    for (const entry of activeCounts) {
      archivedByOwner.set(entry._id.toString(), entry.count);
    }

    await Roadmap.updateMany(
      {
        userId: { $in: ownerIds },
        isActive: true,
        _id: { $nin: roadmapIds },
      },
      { $set: { isActive: false } }
    );
  }

  const auditEntries = roadmaps.map((roadmap, index) => {
    const owner = owners[index];
    const topics = roadmap.phases.flatMap((phase) => phase.topics || []);

    return auditFields(
      actor,
      'roadmap.created',
      owner,
      {
        roadmapId: roadmap._id.toString(),
        title: roadmap.title,
        status,
        phases: roadmap.phases.length,
        topics: topics.length,
        archivedOthers: archivedByOwner.get(owner._id.toString()) || 0,
        audience,
        batchId,
        batchSize: roadmaps.length,
      },
      req
    );
  });
  await AuditLog.insertMany(auditEntries);

  const items = roadmaps.map((roadmap, index) => {
    const topics = roadmap.phases.flatMap((phase) => phase.topics || []);
    return {
      _id: roadmap._id,
      userId: owners[index]._id,
      title: roadmap.title,
      status,
      isActive: roadmap.isActive,
      phaseCount: roadmap.phases.length,
      topicCount: topics.length,
      user: safeUser(owners[index]),
    };
  });

  const batch = {
    audience,
    batchId,
    status,
    createdCount: items.length,
    counts: {
      requested: target.requestedCount,
      created: items.length,
      duplicatesRemoved: target.duplicatesRemoved,
    },
    items,
    changed: true,
  };

  if (audience === 'single') {
    return {
      ...(await getRoadmapRecord(roadmaps[0]._id)),
      ...batch,
    };
  }

  return batch;
}

/**
 * Generate a roadmap plan with AI for admin review. Nothing is saved; the
 * admin can edit the result in the editor and then create it manually.
 */
export async function generateRoadmapPreview(actor, payload) {
  assertManageAccess(actor);

  const syntheticUser = {
    name: 'Learner',
    skillLevel: payload.skillLevel || 'beginner',
    preferredLanguage: payload.language || 'programming',
    learningGoal: payload.learningGoal,
    dailyStudyTime: payload.dailyStudyTime || 60,
  };

  // Keep the preview compact so free/slow models return valid JSON reliably.
  // Admins can expand phases and topics in the editor after generation.
  const prompt = `${roadmapPrompt(syntheticUser, {
    language: payload.language || undefined,
    skillLevel: payload.skillLevel || undefined,
    goal: payload.learningGoal,
    focus: payload.focus || undefined,
  })}

Important size limits for this draft:
- Return 4 to 6 phases.
- Return 3 to 4 topics per phase.
- Keep explanations to 1-2 short sentences.
- Give exactly 2 exercises per topic.
- Keep miniProject to one short sentence.
- Output compact JSON only.`;

  const request = {
    systemInstruction:
      'You are a curriculum designer for beginner programmers. Return only valid, compact JSON that matches the requested shape exactly.',
    prompt,
    schema: roadmapPlanSchema,
    temperature: 0.4,
    maxOutputTokens: 3500,
  };

  let plan;
  try {
    plan = await generateJson(request);
  } catch (error) {
    // Free models sometimes return malformed JSON; one extra attempt with a
    // stricter low-temperature pass gives the admin a usable draft.
    if (error?.code !== 'AI_INVALID_RESPONSE') throw error;
    plan = await generateJson({ ...request, temperature: 0.2 });
  }

  return { plan };
}

export async function updateRoadmapRecord(actor, id, payload, req) {
  assertManageAccess(actor);

  const roadmap = await Roadmap.findById(id);
  if (!roadmap) {
    throw new ApiError(404, 'Roadmap not found.', 'ROADMAP_NOT_FOUND');
  }

  const owner = await findOwner(roadmap.userId);
  assertDemoContentManageable(owner);

  const previousTopicIds = new Set(
    roadmap.phases.flatMap((phase) =>
      (phase.topics || []).map((topic) => topic._id.toString())
    )
  );
  const nextTopicIds = new Set(
    payload.phases
      .flatMap((phase) => phase.topics)
      .map((topic) => topic._id)
      .filter(Boolean)
  );
  const removedTopics = [...previousTopicIds].filter(
    (topicId) => !nextTopicIds.has(topicId)
  ).length;

  roadmap.title = payload.title;
  roadmap.description = payload.description;
  roadmap.learningGoal = payload.learningGoal;
  roadmap.language = payload.language;
  roadmap.skillLevel = payload.skillLevel;
  roadmap.phases = cleanRoadmapPhases(payload.phases, roadmap.phases);
  await roadmap.save();

  const sync = await syncProgressAfterRoadmapEdit(roadmap);
  const topics = roadmap.phases.flatMap((phase) => phase.topics || []);

  await recordAudit(
    actor,
    'roadmap.updated',
    owner,
    {
      roadmapId: roadmap._id.toString(),
      title: roadmap.title,
      status: roadmapStatus(roadmap),
      phases: roadmap.phases.length,
      topics: topics.length,
      removedTopics,
      ...sync,
    },
    req
  );

  return {
    ...(await getRoadmapRecord(roadmap._id)),
    changed: true,
  };
}

export async function setRoadmapStatus(actor, id, status, req) {
  assertManageAccess(actor);

  const roadmap = await Roadmap.findById(id);
  if (!roadmap) {
    throw new ApiError(404, 'Roadmap not found.', 'ROADMAP_NOT_FOUND');
  }

  const owner = await findOwner(roadmap.userId);
  assertDemoContentManageable(owner);

  const previousStatus = roadmapStatus(roadmap);
  if (previousStatus === status) {
    return { record: serializeRoadmap(roadmap), changed: false };
  }

  let archivedOthers = 0;
  if (status === 'published') {
    const result = await Roadmap.updateMany(
      { userId: roadmap.userId, _id: { $ne: roadmap._id }, isActive: true },
      { $set: { isActive: false } }
    );
    archivedOthers = result.modifiedCount;
    roadmap.status = 'published';
    roadmap.isActive = true;
    roadmap.publishedAt = new Date();
  } else {
    roadmap.status = 'draft';
    roadmap.isActive = false;
    roadmap.publishedAt = null;
  }

  await roadmap.save();

  await recordAudit(
    actor,
    status === 'published' ? 'roadmap.published' : 'roadmap.drafted',
    owner,
    {
      roadmapId: roadmap._id.toString(),
      title: roadmap.title,
      from: previousStatus,
      to: status,
      archivedOthers,
    },
    req
  );

  return { record: serializeRoadmap(roadmap), changed: true };
}

export async function setRoadmapActive(actor, id, isActive, req) {
  assertManageAccess(actor);

  const roadmap = await Roadmap.findById(id);
  if (!roadmap) {
    throw new ApiError(404, 'Roadmap not found.', 'ROADMAP_NOT_FOUND');
  }

  const owner = await findOwner(roadmap.userId);
  assertDemoContentManageable(owner);

  if (isActive && roadmapStatus(roadmap) === 'draft') {
    throw new ApiError(
      409,
      'Publish this roadmap before activating it.',
      'ROADMAP_IS_DRAFT'
    );
  }

  if (roadmap.isActive === isActive) {
    return { record: serializeRoadmap(roadmap), changed: false };
  }

  let archivedOthers = 0;
  if (isActive) {
    const result = await Roadmap.updateMany(
      { userId: roadmap.userId, _id: { $ne: roadmap._id }, isActive: true },
      { $set: { isActive: false } }
    );
    archivedOthers = result.modifiedCount;
  }

  roadmap.isActive = isActive;
  await roadmap.save();

  await recordAudit(
    actor,
    isActive ? 'roadmap.activated' : 'roadmap.archived',
    owner,
    {
      roadmapId: roadmap._id.toString(),
      title: roadmap.title,
      status: roadmapStatus(roadmap),
      archivedOthers,
    },
    req
  );

  return { record: serializeRoadmap(roadmap), changed: true };
}

export async function deleteRoadmap(actor, id, req) {
  assertManageAccess(actor);

  const roadmap = await Roadmap.findById(id);
  if (!roadmap) {
    throw new ApiError(404, 'Roadmap not found.', 'ROADMAP_NOT_FOUND');
  }

  const owner = await findOwner(roadmap.userId);
  assertDemoContentManageable(owner);

  const progress = await Progress.findOne({ userId: roadmap.userId }).select(
    'completedTopics'
  );
  const removedTopicCompletions =
    progress?.completedTopics.filter(
      (topic) => topic.roadmapId.toString() === roadmap._id.toString()
    ).length || 0;

  await Progress.updateMany(
    { userId: roadmap.userId },
    { $pull: { completedTopics: { roadmapId: roadmap._id } } }
  );
  await roadmap.deleteOne();

  await recordAudit(
    actor,
    'roadmap.deleted',
    owner,
    {
      roadmapId: roadmap._id.toString(),
      title: roadmap.title,
      removedTopicCompletions,
    },
    req
  );

  return { id: roadmap._id.toString(), model: 'roadmap', title: roadmap.title };
}

/* ------------------------------- Progress ------------------------------- */

export async function listProgressRecords(query) {
  const filter = {};
  const search = query.search?.trim() || '';

  if (search) {
    const ownerIds = await searchOwnerIds(search);
    filter.userId = { $in: ownerIds };
  }

  const { docs, pagination } = await pageRecords({
    model: Progress,
    filter,
    sort: { lastActiveDate: -1, createdAt: -1 },
    page: query.page,
    limit: query.limit,
    projection:
      'userId completedTopics completedChallenges totalScore learningStreak longestStreak lastActiveDate activities createdAt updatedAt',
  });

  const items = docs.map((doc) => ({
    ...doc,
    completedTopicCount: doc.completedTopics.length,
    completedChallengeCount: doc.completedChallenges.length,
    activityCount: doc.activities.length,
    latestActivity: doc.activities.at(-1) || null,
  }));

  return { items: await attachOwners(items), pagination };
}

export async function getProgressRecord(id) {
  const progress = await Progress.findById(id);
  if (!progress) {
    throw new ApiError(404, 'Progress record not found.', 'PROGRESS_NOT_FOUND');
  }

  const [owner, roadmaps] = await Promise.all([
    findOwner(progress.userId),
    Roadmap.find({ userId: progress.userId })
      .sort({ createdAt: -1 })
      .select('title isActive phases createdAt')
      .lean(),
  ]);

  return {
    record: progress.toJSON(),
    user: safeUser(owner),
    related: {
      summary: progressSummary(progress),
      roadmaps: roadmaps.map((roadmap) => {
        const topics = (roadmap.phases || []).flatMap((phase) => phase.topics || []);
        return {
          _id: roadmap._id,
          title: roadmap.title,
          isActive: roadmap.isActive,
          topicCount: topics.length,
          completedTopics: topics.filter((topic) => topic.completed).length,
          createdAt: roadmap.createdAt,
        };
      }),
    },
  };
}

export async function resetProgressRecord(actor, id, req) {
  assertManageAccess(actor);

  const progress = await Progress.findById(id);
  if (!progress) {
    throw new ApiError(404, 'Progress record not found.', 'PROGRESS_NOT_FOUND');
  }

  const owner = await findOwner(progress.userId);
  assertDemoContentManageable(owner);

  const details = {
    completedTopics: progress.completedTopics.length,
    completedChallenges: progress.completedChallenges.length,
    points: progress.totalScore,
    activities: progress.activities.length,
  };

  await Progress.deleteOne({ _id: progress._id });
  await Roadmap.updateMany(
    { userId: progress.userId },
    {
      $set: {
        'phases.$[].topics.$[].completed': false,
        'phases.$[].topics.$[].completedAt': null,
      },
    }
  );

  await recordAudit(actor, 'progress.reset', owner, details, req);

  return {
    id: progress._id.toString(),
    model: 'progress',
    ...details,
  };
}

/* --------------------------------- Chats -------------------------------- */

export async function listChats(query) {
  const filter = {};
  const search = query.search?.trim() || '';

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    const ownerIds = await searchOwnerIds(search);
    filter.$or = [
      { title: regex },
      { 'messages.content': regex },
      ...(ownerIds.length ? [{ userId: { $in: ownerIds } }] : []),
    ];
  }

  const { docs, pagination } = await pageRecords({
    model: Chat,
    filter,
    sort: { lastMessageAt: -1, createdAt: -1 },
    page: query.page,
    limit: query.limit,
    projection: 'userId title messages lastMessageAt createdAt updatedAt',
  });

  const items = docs.map((doc) => {
    const lastMessage = doc.messages.at(-1);
    return {
      ...doc,
      messageCount: doc.messages.length,
      preview: lastMessage?.content.slice(0, 220) || '',
      lastRole: lastMessage?.role || null,
    };
  });

  return { items: await attachOwners(items), pagination };
}

export async function getChatRecord(id) {
  const chat = await Chat.findById(id);
  if (!chat) {
    throw new ApiError(404, 'Conversation not found.', 'CHAT_NOT_FOUND');
  }

  const owner = await findOwner(chat.userId);
  return {
    record: chat.toJSON(),
    user: safeUser(owner),
    related: { messageCount: chat.messages.length },
  };
}

export async function deleteChat(actor, id, req) {
  assertManageAccess(actor);

  const chat = await Chat.findById(id);
  if (!chat) {
    throw new ApiError(404, 'Conversation not found.', 'CHAT_NOT_FOUND');
  }

  const owner = await findOwner(chat.userId);
  assertDemoContentManageable(owner);

  await chat.deleteOne();
  await recordAudit(
    actor,
    'chat.deleted',
    owner,
    {
      chatId: chat._id.toString(),
      title: chat.title,
      messages: chat.messages.length,
    },
    req
  );

  return { id: chat._id.toString(), model: 'chat', title: chat.title };
}

/* --------------------------- Project ideas ------------------------------ */

export async function listProjectRecords(query) {
  const filter = {};
  const search = query.search?.trim() || '';

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    const ownerIds = await searchOwnerIds(search);
    filter.$or = [
      { 'projects.title': regex },
      { 'projects.description': regex },
      { 'context.language': regex },
      ...(ownerIds.length ? [{ userId: { $in: ownerIds } }] : []),
    ];
  }

  const { docs, pagination } = await pageRecords({
    model: ProjectRecommendation,
    filter,
    sort: { createdAt: -1 },
    page: query.page,
    limit: query.limit,
    projection: 'userId context projects createdAt updatedAt',
  });

  const items = docs.map((doc) => ({
    ...doc,
    projectCount: doc.projects.length,
    projectTitles: doc.projects.slice(0, 3).map((project) => project.title),
    difficulty: doc.projects[0]?.difficulty || '',
  }));

  return { items: await attachOwners(items), pagination };
}

export async function getProjectRecord(id) {
  const recommendation = await ProjectRecommendation.findById(id);
  if (!recommendation) {
    throw new ApiError(404, 'Project recommendation not found.', 'PROJECT_NOT_FOUND');
  }

  const owner = await findOwner(recommendation.userId);
  return {
    record: recommendation.toJSON(),
    user: safeUser(owner),
    related: { projectCount: recommendation.projects.length },
  };
}

export async function deleteProjectRecord(actor, id, req) {
  assertManageAccess(actor);

  const recommendation = await ProjectRecommendation.findById(id);
  if (!recommendation) {
    throw new ApiError(404, 'Project recommendation not found.', 'PROJECT_NOT_FOUND');
  }

  const owner = await findOwner(recommendation.userId);
  assertDemoContentManageable(owner);

  await recommendation.deleteOne();
  await recordAudit(
    actor,
    'project.deleted',
    owner,
    {
      recommendationId: recommendation._id.toString(),
      projects: recommendation.projects.map((project) => project.title),
    },
    req
  );

  return {
    id: recommendation._id.toString(),
    model: 'project',
    title: recommendation.projects[0]?.title || 'Project recommendations',
  };
}

/* ------------------------------ Agent runs ------------------------------ */

export async function listAgentRuns(query) {
  const filter = {};
  const search = query.search?.trim() || '';

  if (query.status !== 'all') filter.status = query.status;

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    const ownerIds = await searchOwnerIds(search);
    filter.$or = [
      { input: regex },
      { output: regex },
      { toolTrace: regex },
      ...(ownerIds.length ? [{ userId: { $in: ownerIds } }] : []),
    ];
  }

  const { docs, pagination } = await pageRecords({
    model: AgentRun,
    filter,
    sort: { createdAt: -1 },
    page: query.page,
    limit: query.limit,
    projection:
      'userId input output status steps toolTrace pendingActions createdAt updatedAt',
  });

  const items = docs.map((doc) => ({
    ...doc,
    outputPreview: doc.output.slice(0, 240),
    toolCount: doc.toolTrace.length,
    pendingCount: doc.pendingActions.filter((action) => action.status === 'pending').length,
    appliedCount: doc.pendingActions.filter((action) => action.status === 'applied').length,
  }));

  return { items: await attachOwners(items), pagination };
}

export async function getAgentRunRecord(id) {
  const run = await AgentRun.findById(id);
  if (!run) {
    throw new ApiError(404, 'Agent run not found.', 'AGENT_RUN_NOT_FOUND');
  }

  const owner = await findOwner(run.userId);
  return {
    record: run.toJSON(),
    user: safeUser(owner),
    related: {
      pending: run.pendingActions.filter((action) => action.status === 'pending').length,
      applied: run.pendingActions.filter((action) => action.status === 'applied').length,
    },
  };
}

export async function deleteAgentRun(actor, id, req) {
  assertManageAccess(actor);

  const run = await AgentRun.findById(id);
  if (!run) {
    throw new ApiError(404, 'Agent run not found.', 'AGENT_RUN_NOT_FOUND');
  }

  const owner = await findOwner(run.userId);
  assertDemoContentManageable(owner);

  await run.deleteOne();
  await recordAudit(
    actor,
    'agent_run.deleted',
    owner,
    {
      runId: run._id.toString(),
      input: run.input.slice(0, 200),
      pendingActions: run.pendingActions.length,
    },
    req
  );

  return { id: run._id.toString(), model: 'agent_run', title: run.input.slice(0, 120) };
}
