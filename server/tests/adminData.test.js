import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { AgentRun } from '../models/AgentRun.js';
import { Chat } from '../models/Chat.js';
import { Progress } from '../models/Progress.js';
import { ProjectRecommendation } from '../models/ProjectRecommendation.js';
import { Roadmap } from '../models/Roadmap.js';
import { User } from '../models/User.js';
import {
  authHeader,
  createRoadmapFixture,
  registerUser,
  resetDatabase,
  startTestApp,
  stopTestApp,
} from './support.js';

let app;
let mongo;

before(async () => {
  const started = await startTestApp();
  app = started.app;
  mongo = started.mongo;
});

after(async () => {
  await stopTestApp(mongo);
});

beforeEach(async () => {
  await resetDatabase();
});

async function loginSuperadmin() {
  const response = await request(app).post('/api/auth/demo/superadmin');
  assert.equal(response.status, 200);
  return response;
}

async function promoteToAdmin(superadminToken, userId) {
  const response = await request(app)
    .patch(`/api/admin/users/${userId}/role`)
    .set(authHeader(superadminToken))
    .send({ role: 'admin' });
  assert.equal(response.status, 200);
}

function adminRoadmapPayload(overrides = {}) {
  return {
    title: 'Admin React Launchpad',
    description:
      'A handcrafted React path that covers components, state, routing and a portfolio deployment.',
    learningGoal: 'Ship a React portfolio project',
    language: 'React.js',
    skillLevel: 'beginner',
    phases: [
      {
        title: 'React foundations',
        description: 'Learn how components, props and state fit together.',
        estimatedHours: 6,
        topics: [
          {
            title: 'Components and props',
            explanation:
              'Components are reusable UI building blocks and props pass data into them.',
            estimatedMinutes: 40,
            exercises: ['Build a reusable card component'],
            miniProject: 'Create a profile card',
          },
          {
            title: 'State and events',
            explanation:
              'State stores values that change over time and events trigger updates.',
            estimatedMinutes: 45,
            exercises: ['Build a counter'],
            miniProject: '',
          },
        ],
      },
    ],
    ...overrides,
  };
}

async function createOwnerContent(email = 'owner@example.com') {
  const owner = await registerUser(app, { email });
  const roadmap = await createRoadmapFixture(owner.user._id);
  const topic = roadmap.phases[0].topics[0];

  const progress = await Progress.create({
    userId: owner.user._id,
    completedTopics: [
      {
        roadmapId: roadmap._id,
        topicId: topic._id,
        title: topic.title,
        phaseTitle: roadmap.phases[0].title,
        estimatedMinutes: topic.estimatedMinutes,
      },
    ],
    completedChallenges: [
      {
        challengeId: 'html-profile-card',
        title: 'Build a profile card',
        difficulty: 'beginner',
        score: 20,
      },
    ],
    totalScore: 20,
    learningStreak: 2,
    longestStreak: 3,
    lastActiveDate: new Date(),
  });

  const chat = await Chat.create({
    userId: owner.user._id,
    title: 'Understanding Flexbox',
    messages: [
      { role: 'user', content: 'How does flex-wrap work?' },
      { role: 'assistant', content: 'It lets items move onto another line.' },
    ],
    lastMessageAt: new Date(),
  });

  const projects = await ProjectRecommendation.create({
    userId: owner.user._id,
    context: {
      language: 'React.js',
      skillLevel: 'beginner',
      completedTopics: ['HTML semantics'],
    },
    projects: [
      {
        title: 'Habit Tracker',
        description: 'A small full-stack habit tracker with streaks and reminders.',
        difficulty: 'beginner',
        estimatedTime: '2 weekends',
        skills: ['React', 'Express', 'MongoDB'],
        features: ['Authentication', 'Daily check-ins'],
        steps: ['Model habits', 'Build the dashboard', 'Deploy'],
      },
    ],
  });

  const agentRun = await AgentRun.create({
    userId: owner.user._id,
    input: 'What should I learn next?',
    output: 'Focus on JavaScript functions next.',
    steps: 2,
    toolTrace: ['getUserProgress', 'suggestNextTask'],
    pendingActions: [
      {
        name: 'updateTopicStatus',
        args: { topicId: topic._id.toString(), completed: true },
        summary: 'Mark HTML semantics complete',
        status: 'pending',
      },
    ],
    status: 'awaiting_confirmation',
  });

  return { owner, roadmap, progress, chat, projects, agentRun };
}

test('administrators can inspect every data model while regular users cannot', async () => {
  const superadmin = await loginSuperadmin();
  const content = await createOwnerContent();
  const adminUser = await registerUser(app, { email: 'viewer@example.com' });
  await promoteToAdmin(superadmin.body.token, adminUser.user._id);

  const listChecks = [
    ['roadmaps', content.roadmap._id, 'Full Stack Foundations'],
    ['progress', content.progress._id, null],
    ['chats', content.chat._id, 'Understanding Flexbox'],
    ['projects', content.projects._id, 'Habit Tracker'],
    ['agent-runs', content.agentRun._id, 'What should I learn next?'],
  ];

  for (const [endpoint, id, title] of listChecks) {
    const list = await request(app)
      .get(`/api/admin/data/${endpoint}`)
      .set(authHeader(adminUser.token));
    assert.equal(list.status, 200, `${endpoint} list should be readable`);
    assert.equal(list.body.items.length, 1);
    assert.equal(list.body.items[0].user.email, 'owner@example.com');
    assert.equal(list.body.pagination.total, 1);

    const detail = await request(app)
      .get(`/api/admin/data/${endpoint}/${id}`)
      .set(authHeader(adminUser.token));
    assert.equal(detail.status, 200, `${endpoint} detail should be readable`);
    assert.equal(detail.body.user.email, 'owner@example.com');
    if (title) {
      const recordTitle =
        detail.body.record.title ||
        detail.body.record.input ||
        detail.body.record.projects?.[0]?.title;
      assert.equal(recordTitle, title);
    }
  }

  const adminDelete = await request(app)
    .delete(`/api/admin/data/roadmaps/${content.roadmap._id}`)
    .set(authHeader(adminUser.token));
  assert.equal(adminDelete.status, 403);
  assert.equal(adminDelete.body.code, 'PERMISSION_DENIED');

  const adminCreate = await request(app)
    .post('/api/admin/data/roadmaps')
    .set(authHeader(adminUser.token))
    .send({ ...adminRoadmapPayload(), ownerId: content.owner.user._id });
  assert.equal(adminCreate.status, 403);

  const adminStatus = await request(app)
    .patch(`/api/admin/data/roadmaps/${content.roadmap._id}/status`)
    .set(authHeader(adminUser.token))
    .send({ status: 'draft' });
  assert.equal(adminStatus.status, 403);

  const regularChecks = await Promise.all(
    listChecks.map(([endpoint]) =>
      request(app).get(`/api/admin/data/${endpoint}`).set(authHeader(content.owner.token))
    )
  );
  for (const response of regularChecks) {
    assert.equal(response.status, 403);
  }
});

test('roadmap archive, activation and deletion keep learner data consistent', async () => {
  const superadmin = await loginSuperadmin();
  const owner = await registerUser(app, { email: 'roadmaps@example.com' });
  const first = await createRoadmapFixture(owner.user._id);
  const second = await createRoadmapFixture(owner.user._id);

  const archive = await request(app)
    .patch(`/api/admin/data/roadmaps/${second._id}/active`)
    .set(authHeader(superadmin.body.token))
    .send({ isActive: false });
  assert.equal(archive.status, 200);
  assert.equal(archive.body.record.isActive, false);

  const activate = await request(app)
    .patch(`/api/admin/data/roadmaps/${second._id}/active`)
    .set(authHeader(superadmin.body.token))
    .send({ isActive: true });
  assert.equal(activate.status, 200);
  assert.equal(activate.body.record.isActive, true);
  assert.equal((await Roadmap.findById(first._id)).isActive, false);

  const topic = second.phases[0].topics[0];
  await Progress.create({
    userId: owner.user._id,
    completedTopics: [
      {
        roadmapId: second._id,
        topicId: topic._id,
        title: topic.title,
        phaseTitle: second.phases[0].title,
      },
    ],
  });

  const remove = await request(app)
    .delete(`/api/admin/data/roadmaps/${second._id}`)
    .set(authHeader(superadmin.body.token));
  assert.equal(remove.status, 200);

  assert.equal(await Roadmap.findById(second._id), null);
  const progress = await Progress.findOne({ userId: owner.user._id });
  assert.equal(progress.completedTopics.length, 0);

  const missing = await request(app)
    .delete(`/api/admin/data/roadmaps/${second._id}`)
    .set(authHeader(superadmin.body.token));
  assert.equal(missing.status, 404);

  const audit = await request(app)
    .get('/api/admin/audit-logs')
    .set(authHeader(superadmin.body.token));
  const actions = audit.body.logs.map((log) => log.action);
  assert.ok(actions.includes('roadmap.archived'));
  assert.ok(actions.includes('roadmap.activated'));
  assert.ok(actions.includes('roadmap.deleted'));
});

test('superadmins create, edit, publish and draft roadmaps', async () => {
  const superadmin = await loginSuperadmin();
  const owner = await registerUser(app, { email: 'roadmap-author@example.com' });

  const create = await request(app)
    .post('/api/admin/data/roadmaps')
    .set(authHeader(superadmin.body.token))
    .send({
      ...adminRoadmapPayload(),
      ownerId: owner.user._id,
      status: 'draft',
    });
  assert.equal(create.status, 201);
  assert.equal(create.body.record.status, 'draft');
  assert.equal(create.body.record.isActive, false);
  assert.equal(create.body.record.publishedAt, null);
  assert.equal(create.body.user.email, 'roadmap-author@example.com');

  const roadmapId = create.body.record._id;
  const firstTopic = create.body.record.phases[0].topics[0];
  const secondTopic = create.body.record.phases[0].topics[1];

  const hiddenDraft = await request(app)
    .get('/api/roadmap')
    .set(authHeader(owner.token));
  assert.equal(hiddenDraft.status, 200);
  assert.equal(hiddenDraft.body.roadmap, null);

  const hiddenSummary = await request(app)
    .get('/api/progress/summary')
    .set(authHeader(owner.token));
  assert.equal(hiddenSummary.status, 200);
  assert.equal(hiddenSummary.body.roadmap.id, null);

  const activateDraft = await request(app)
    .patch(`/api/admin/data/roadmaps/${roadmapId}/active`)
    .set(authHeader(superadmin.body.token))
    .send({ isActive: true });
  assert.equal(activateDraft.status, 409);
  assert.equal(activateDraft.body.code, 'ROADMAP_IS_DRAFT');

  const publish = await request(app)
    .patch(`/api/admin/data/roadmaps/${roadmapId}/status`)
    .set(authHeader(superadmin.body.token))
    .send({ status: 'published' });
  assert.equal(publish.status, 200);
  assert.equal(publish.body.record.status, 'published');
  assert.equal(publish.body.record.isActive, true);
  assert.ok(publish.body.record.publishedAt);

  const visible = await request(app)
    .get('/api/roadmap')
    .set(authHeader(owner.token));
  assert.equal(visible.status, 200);
  assert.equal(visible.body.roadmap.title, 'Admin React Launchpad');

  for (const topicId of [firstTopic._id, secondTopic._id]) {
    const completed = await request(app)
      .patch(`/api/roadmap/topics/${topicId}`)
      .set(authHeader(owner.token))
      .send({ completed: true });
    assert.equal(completed.status, 200);
  }

  const beforeEdit = await Progress.findOne({ userId: owner.user._id });
  assert.equal(beforeEdit.completedTopics.length, 2);

  const editedPayload = {
    title: 'Admin React Launchpad v2',
    description:
      'An updated handcrafted React path with composition, routing and a portfolio deployment.',
    learningGoal: 'Ship a polished React portfolio project',
    language: 'React.js',
    skillLevel: 'beginner',
    phases: [
      {
        title: 'React foundations, revised',
        description: 'Learn component composition and client-side routing.',
        estimatedHours: 7,
        topics: [
          {
            _id: firstTopic._id,
            title: 'Components, props and composition',
            explanation:
              'Components are reusable UI building blocks and composition keeps them flexible.',
            estimatedMinutes: 55,
            exercises: ['Build a composed card component'],
            miniProject: 'Create a profile card with reusable sections',
          },
          {
            title: 'Client-side routing',
            explanation:
              'Client-side routing lets a single-page app switch views without a full reload.',
            estimatedMinutes: 35,
            exercises: ['Add two routes'],
            miniProject: '',
          },
        ],
      },
    ],
  };

  const edit = await request(app)
    .patch(`/api/admin/data/roadmaps/${roadmapId}`)
    .set(authHeader(superadmin.body.token))
    .send(editedPayload);
  assert.equal(edit.status, 200);
  assert.equal(edit.body.record.title, 'Admin React Launchpad v2');
  assert.equal(edit.body.record.phases[0].title, 'React foundations, revised');
  assert.equal(edit.body.record.phases[0].topics.length, 2);
  assert.ok(
    !edit.body.record.phases[0].topics.some(
      (topic) => topic.title === 'State and events'
    )
  );

  const afterEdit = await Progress.findOne({ userId: owner.user._id });
  assert.equal(afterEdit.completedTopics.length, 1);
  assert.equal(
    afterEdit.completedTopics[0].title,
    'Components, props and composition'
  );
  assert.equal(afterEdit.completedTopics[0].phaseTitle, 'React foundations, revised');
  assert.equal(afterEdit.completedTopics[0].estimatedMinutes, 55);
  assert.ok(
    !afterEdit.completedTopics.some(
      (topic) => topic.topicId.toString() === secondTopic._id
    )
  );

  const second = await request(app)
    .post('/api/admin/data/roadmaps')
    .set(authHeader(superadmin.body.token))
    .send({
      ...adminRoadmapPayload({ title: 'Admin Python Starter', language: 'Python' }),
      ownerId: owner.user._id,
      status: 'published',
    });
  assert.equal(second.status, 201);
  assert.equal(second.body.record.status, 'published');
  assert.equal(second.body.record.isActive, true);
  assert.equal((await Roadmap.findById(roadmapId)).isActive, false);

  const draft = await request(app)
    .patch(`/api/admin/data/roadmaps/${roadmapId}/status`)
    .set(authHeader(superadmin.body.token))
    .send({ status: 'draft' });
  assert.equal(draft.status, 200);
  assert.equal(draft.body.record.status, 'draft');
  assert.equal(draft.body.record.isActive, false);
  assert.equal(draft.body.record.publishedAt, null);

  const draftList = await request(app)
    .get('/api/admin/data/roadmaps')
    .query({ status: 'draft' })
    .set(authHeader(superadmin.body.token));
  assert.equal(draftList.status, 200);
  assert.deepEqual(
    draftList.body.items.map((item) => item._id),
    [roadmapId]
  );

  const publishedList = await request(app)
    .get('/api/admin/data/roadmaps')
    .query({ status: 'published' })
    .set(authHeader(superadmin.body.token));
  assert.equal(publishedList.status, 200);
  assert.deepEqual(
    publishedList.body.items.map((item) => item._id),
    [second.body.record._id]
  );

  const draftSecond = await request(app)
    .patch(`/api/admin/data/roadmaps/${second.body.record._id}/status`)
    .set(authHeader(superadmin.body.token))
    .send({ status: 'draft' });
  assert.equal(draftSecond.status, 200);

  const noVisibleRoadmap = await request(app)
    .get('/api/roadmap')
    .set(authHeader(owner.token));
  assert.equal(noVisibleRoadmap.status, 200);
  assert.equal(noVisibleRoadmap.body.roadmap, null);

  const audit = await request(app)
    .get('/api/admin/audit-logs')
    .set(authHeader(superadmin.body.token));
  const actions = audit.body.logs.map((log) => log.action);
  assert.ok(actions.includes('roadmap.created'));
  assert.ok(actions.includes('roadmap.updated'));
  assert.ok(actions.includes('roadmap.published'));
  assert.ok(actions.includes('roadmap.drafted'));
});

test('superadmins copy one roadmap to every eligible learner', async () => {
  const superadmin = await loginSuperadmin();
  const activeA = await registerUser(app, {
    name: 'Active Learner A',
    email: 'active-a@example.com',
  });
  const activeB = await registerUser(app, {
    name: 'Active Learner B',
    email: 'active-b@example.com',
  });
  const suspended = await registerUser(app, {
    name: 'Suspended Learner',
    email: 'suspended-learner@example.com',
  });
  const staff = await registerUser(app, {
    name: 'Staff Member',
    email: 'staff-member@example.com',
  });
  const demo = await registerUser(app, {
    name: 'Demo Copy',
    email: 'demo-copy@example.com',
  });

  await User.updateOne({ _id: suspended.user._id }, { status: 'suspended' });
  await promoteToAdmin(superadmin.body.token, staff.user._id);
  await User.updateOne({ _id: demo.user._id }, { isDemo: true });

  const draft = await request(app)
    .post('/api/admin/data/roadmaps')
    .set(authHeader(superadmin.body.token))
    .send({
      ...adminRoadmapPayload({ title: 'All Learners Draft' }),
      audience: 'all',
      status: 'draft',
    });
  assert.equal(draft.status, 201);
  assert.equal(draft.body.audience, 'all');
  assert.equal(draft.body.createdCount, 2);
  assert.equal(draft.body.counts.requested, 2);
  assert.equal(draft.body.counts.duplicatesRemoved, 0);
  assert.deepEqual(
    draft.body.items.map((item) => item.user.email).sort(),
    ['active-a@example.com', 'active-b@example.com']
  );

  assert.equal(await Roadmap.countDocuments(), 2);
  const draftRoadmaps = await Roadmap.find({});
  assert.equal(new Set(draftRoadmaps.map((item) => item.userId.toString())).size, 2);
  for (const roadmap of draftRoadmaps) {
    assert.equal(roadmap.status, 'draft');
    assert.equal(roadmap.isActive, false);
    assert.equal(roadmap.publishedAt, null);
  }

  const draftTopicIds = draftRoadmaps.flatMap((roadmap) =>
    roadmap.phases.flatMap((phase) => phase.topics.map((topic) => topic._id.toString()))
  );
  assert.equal(new Set(draftTopicIds).size, draftTopicIds.length);

  const draftAudit = await request(app)
    .get('/api/admin/audit-logs')
    .set(authHeader(superadmin.body.token));
  const batchLogs = draftAudit.body.logs.filter(
    (log) => log.action === 'roadmap.created' && log.details.batchId === draft.body.batchId
  );
  assert.equal(batchLogs.length, 2);
  assert.ok(batchLogs.every((log) => log.details.audience === 'all'));
  assert.ok(batchLogs.every((log) => log.details.batchSize === 2));

  const previousActive = await createRoadmapFixture(activeA.user._id);
  const published = await request(app)
    .post('/api/admin/data/roadmaps')
    .set(authHeader(superadmin.body.token))
    .send({
      ...adminRoadmapPayload({ title: 'All Learners Published' }),
      audience: 'all',
      status: 'published',
    });
  assert.equal(published.status, 201);
  assert.equal(published.body.createdCount, 2);
  assert.equal(published.body.status, 'published');
  assert.equal((await Roadmap.findById(previousActive._id)).isActive, false);

  const activePaths = await Roadmap.find({ status: 'published', isActive: true });
  assert.equal(activePaths.length, 2);
  assert.deepEqual(
    activePaths.map((item) => item.userId.toString()).sort(),
    [activeA.user._id, activeB.user._id].sort()
  );

  const publishedAudit = await request(app)
    .get('/api/admin/audit-logs')
    .set(authHeader(superadmin.body.token));
  const activeALog = publishedAudit.body.logs.find(
    (log) =>
      log.action === 'roadmap.created' &&
      log.details.batchId === published.body.batchId &&
      log.targetEmail === 'active-a@example.com'
  );
  assert.ok(activeALog);
  assert.equal(activeALog.details.archivedOthers, 1);

  assert.equal(await Roadmap.countDocuments({ userId: suspended.user._id }), 0);
  assert.equal(await Roadmap.countDocuments({ userId: staff.user._id }), 0);
  assert.equal(await Roadmap.countDocuments({ userId: demo.user._id }), 0);
});

test('selected learner batches dedupe targets and enforce learner eligibility', async () => {
  const superadmin = await loginSuperadmin();
  const first = await registerUser(app, {
    name: 'Selected One',
    email: 'selected-one@example.com',
  });
  const second = await registerUser(app, {
    name: 'Selected Two',
    email: 'selected-two@example.com',
  });
  const suspended = await registerUser(app, {
    name: 'Selected Suspended',
    email: 'selected-suspended@example.com',
  });
  const staff = await registerUser(app, {
    name: 'Selected Staff',
    email: 'selected-staff@example.com',
  });
  const demo = await registerUser(app, {
    name: 'Selected Demo',
    email: 'selected-demo@example.com',
  });

  await User.updateOne({ _id: suspended.user._id }, { status: 'suspended' });
  await promoteToAdmin(superadmin.body.token, staff.user._id);
  await User.updateOne({ _id: demo.user._id }, { isDemo: true });

  const created = await request(app)
    .post('/api/admin/data/roadmaps')
    .set(authHeader(superadmin.body.token))
    .send({
      ...adminRoadmapPayload({ title: 'Selected Cohort Path' }),
      audience: 'selected',
      ownerIds: [first.user._id, first.user._id, second.user._id],
      status: 'published',
    });
  assert.equal(created.status, 201);
  assert.equal(created.body.audience, 'selected');
  assert.equal(created.body.createdCount, 2);
  assert.equal(created.body.counts.requested, 3);
  assert.equal(created.body.counts.duplicatesRemoved, 1);
  assert.deepEqual(
    created.body.items.map((item) => item.user.email).sort(),
    ['selected-one@example.com', 'selected-two@example.com']
  );
  assert.ok(created.body.items.every((item) => item.status === 'published'));
  assert.ok(created.body.items.every((item) => item.isActive));

  const copies = await Roadmap.find({ title: 'Selected Cohort Path' });
  assert.equal(copies.length, 2);
  const topicIds = copies.flatMap((roadmap) =>
    roadmap.phases.flatMap((phase) => phase.topics.map((topic) => topic._id.toString()))
  );
  assert.equal(new Set(topicIds).size, topicIds.length);

  const suspendedCopy = await request(app)
    .post('/api/admin/data/roadmaps')
    .set(authHeader(superadmin.body.token))
    .send({
      ...adminRoadmapPayload({ title: 'Suspended Learner Path' }),
      audience: 'selected',
      ownerIds: [suspended.user._id],
      status: 'draft',
    });
  assert.equal(suspendedCopy.status, 201);
  assert.equal(suspendedCopy.body.createdCount, 1);
  assert.equal(suspendedCopy.body.items[0].user.status, 'suspended');

  const missing = await request(app)
    .post('/api/admin/data/roadmaps')
    .set(authHeader(superadmin.body.token))
    .send({
      ...adminRoadmapPayload(),
      audience: 'selected',
      ownerIds: ['64b000000000000000000000', first.user._id],
      status: 'draft',
    });
  assert.equal(missing.status, 404);
  assert.equal(missing.body.code, 'USER_NOT_FOUND');
  assert.equal(await Roadmap.countDocuments({ title: 'Admin React Launchpad' }), 0);

  const staffTarget = await request(app)
    .post('/api/admin/data/roadmaps')
    .set(authHeader(superadmin.body.token))
    .send({
      ...adminRoadmapPayload(),
      audience: 'selected',
      ownerIds: [staff.user._id],
      status: 'draft',
    });
  assert.equal(staffTarget.status, 422);
  assert.equal(staffTarget.body.code, 'INVALID_LEARNER_TARGET');

  const demoTarget = await request(app)
    .post('/api/admin/data/roadmaps')
    .set(authHeader(superadmin.body.token))
    .send({
      ...adminRoadmapPayload(),
      audience: 'selected',
      ownerIds: [demo.user._id],
      status: 'draft',
    });
  assert.equal(demoTarget.status, 409);
  assert.equal(demoTarget.body.code, 'DEMO_CONTENT_PROTECTED');

  const emptySelection = await request(app)
    .post('/api/admin/data/roadmaps')
    .set(authHeader(superadmin.body.token))
    .send({
      ...adminRoadmapPayload(),
      audience: 'selected',
      ownerIds: [],
      status: 'draft',
    });
  assert.equal(emptySelection.status, 422);

  const unknownAudience = await request(app)
    .post('/api/admin/data/roadmaps')
    .set(authHeader(superadmin.body.token))
    .send({
      ...adminRoadmapPayload(),
      audience: 'everyone',
      ownerId: first.user._id,
    });
  assert.equal(unknownAudience.status, 422);

  const adminBulk = await request(app)
    .post('/api/admin/data/roadmaps')
    .set(authHeader(staff.token))
    .send({
      ...adminRoadmapPayload(),
      audience: 'all',
      status: 'draft',
    });
  assert.equal(adminBulk.status, 403);
  assert.equal(adminBulk.body.code, 'PERMISSION_DENIED');
});

test('resetting progress clears completions and roadmap topic flags', async () => {
  const superadmin = await loginSuperadmin();
  const owner = await registerUser(app, { email: 'reset@example.com' });
  const roadmap = await createRoadmapFixture(owner.user._id);
  const topic = roadmap.phases[0].topics[0];
  topic.completed = true;
  topic.completedAt = new Date();
  await roadmap.save();

  const progress = await Progress.create({
    userId: owner.user._id,
    completedTopics: [
      {
        roadmapId: roadmap._id,
        topicId: topic._id,
        title: topic.title,
        phaseTitle: roadmap.phases[0].title,
      },
    ],
    completedChallenges: [
      {
        challengeId: 'css-flexbox',
        title: 'Flexbox practice',
        difficulty: 'beginner',
        score: 30,
      },
    ],
    totalScore: 30,
    learningStreak: 4,
  });

  const detail = await request(app)
    .get(`/api/admin/data/progress/${progress._id}`)
    .set(authHeader(superadmin.body.token));
  assert.equal(detail.status, 200);
  assert.equal(detail.body.related.roadmaps.length, 1);

  const reset = await request(app)
    .delete(`/api/admin/data/progress/${progress._id}`)
    .set(authHeader(superadmin.body.token));
  assert.equal(reset.status, 200);
  assert.equal(reset.body.completedTopics, 1);

  assert.equal(await Progress.findById(progress._id), null);
  const refreshedRoadmap = await Roadmap.findById(roadmap._id);
  assert.equal(refreshedRoadmap.phases[0].topics[0].completed, false);
  assert.equal(refreshedRoadmap.phases[0].topics[0].completedAt, null);

  const audit = await request(app)
    .get('/api/admin/audit-logs')
    .set(authHeader(superadmin.body.token));
  const resetLog = audit.body.logs.find((log) => log.action === 'progress.reset');
  assert.ok(resetLog);
  assert.equal(resetLog.details.completedTopics, 1);
});

test('chat, project and agent-run management deletes records and writes audit entries', async () => {
  const superadmin = await loginSuperadmin();
  const content = await createOwnerContent('content@example.com');

  const chatDetail = await request(app)
    .get(`/api/admin/data/chats/${content.chat._id}`)
    .set(authHeader(superadmin.body.token));
  assert.equal(chatDetail.status, 200);
  assert.equal(chatDetail.body.related.messageCount, 2);

  const projectDetail = await request(app)
    .get(`/api/admin/data/projects/${content.projects._id}`)
    .set(authHeader(superadmin.body.token));
  assert.equal(projectDetail.status, 200);
  assert.equal(projectDetail.body.record.projects[0].title, 'Habit Tracker');

  const runDetail = await request(app)
    .get(`/api/admin/data/agent-runs/${content.agentRun._id}`)
    .set(authHeader(superadmin.body.token));
  assert.equal(runDetail.status, 200);
  assert.equal(runDetail.body.related.pending, 1);

  for (const [endpoint, id] of [
    ['chats', content.chat._id],
    ['projects', content.projects._id],
    ['agent-runs', content.agentRun._id],
  ]) {
    const removed = await request(app)
      .delete(`/api/admin/data/${endpoint}/${id}`)
      .set(authHeader(superadmin.body.token));
    assert.equal(removed.status, 200, `${endpoint} should delete`);
  }

  assert.equal(await Chat.countDocuments(), 0);
  assert.equal(await ProjectRecommendation.countDocuments(), 0);
  assert.equal(await AgentRun.countDocuments(), 0);

  const audit = await request(app)
    .get('/api/admin/audit-logs')
    .set(authHeader(superadmin.body.token));
  const actions = audit.body.logs.map((log) => log.action);
  assert.ok(actions.includes('chat.deleted'));
  assert.ok(actions.includes('project.deleted'));
  assert.ok(actions.includes('agent_run.deleted'));
});

test('built-in demo content can be inspected but never changed', async () => {
  const superadmin = await loginSuperadmin();
  const demoLogin = await request(app).post('/api/auth/demo');
  assert.equal(demoLogin.status, 200);

  const demoRoadmap = await Roadmap.findOne({ userId: demoLogin.body.user._id });
  const demoProgress = await Progress.findOne({ userId: demoLogin.body.user._id });
  assert.ok(demoRoadmap);
  assert.ok(demoProgress);

  const list = await request(app)
    .get('/api/admin/data/roadmaps')
    .set(authHeader(superadmin.body.token));
  assert.equal(list.status, 200);
  assert.equal(list.body.items[0].user.isDemo, true);

  const archive = await request(app)
    .patch(`/api/admin/data/roadmaps/${demoRoadmap._id}/active`)
    .set(authHeader(superadmin.body.token))
    .send({ isActive: false });
  assert.equal(archive.status, 409);
  assert.equal(archive.body.code, 'DEMO_CONTENT_PROTECTED');

  const remove = await request(app)
    .delete(`/api/admin/data/roadmaps/${demoRoadmap._id}`)
    .set(authHeader(superadmin.body.token));
  assert.equal(remove.status, 409);
  assert.equal(remove.body.code, 'DEMO_CONTENT_PROTECTED');

  const reset = await request(app)
    .delete(`/api/admin/data/progress/${demoProgress._id}`)
    .set(authHeader(superadmin.body.token));
  assert.equal(reset.status, 409);
  assert.equal(reset.body.code, 'DEMO_CONTENT_PROTECTED');

  const createForDemo = await request(app)
    .post('/api/admin/data/roadmaps')
    .set(authHeader(superadmin.body.token))
    .send({
      ...adminRoadmapPayload(),
      ownerId: demoLogin.body.user._id,
      status: 'draft',
    });
  assert.equal(createForDemo.status, 409);
  assert.equal(createForDemo.body.code, 'DEMO_CONTENT_PROTECTED');

  const draftDemo = await request(app)
    .patch(`/api/admin/data/roadmaps/${demoRoadmap._id}/status`)
    .set(authHeader(superadmin.body.token))
    .send({ status: 'draft' });
  assert.equal(draftDemo.status, 409);
  assert.equal(draftDemo.body.code, 'DEMO_CONTENT_PROTECTED');

  assert.ok(await Roadmap.findById(demoRoadmap._id));
  assert.ok(await Progress.findById(demoProgress._id));
});

test('content search, filters and validation are enforced', async () => {
  const superadmin = await loginSuperadmin();
  const alice = await registerUser(app, { name: 'Alice Learner', email: 'alice@example.com' });
  const bob = await registerUser(app, { name: 'Bob Learner', email: 'bob@example.com' });

  await createRoadmapFixture(alice.user._id);
  const bobRoadmap = await createRoadmapFixture(bob.user._id);
  bobRoadmap.title = 'Python for Beginners';
  await bobRoadmap.save();

  const byOwner = await request(app)
    .get('/api/admin/data/roadmaps')
    .query({ search: 'alice@example.com' })
    .set(authHeader(superadmin.body.token));
  assert.equal(byOwner.status, 200);
  assert.equal(byOwner.body.items.length, 1);
  assert.equal(byOwner.body.items[0].userId, alice.user._id);

  const archivedFilter = await request(app)
    .get('/api/admin/data/roadmaps')
    .query({ active: 'active' })
    .set(authHeader(superadmin.body.token));
  assert.equal(archivedFilter.status, 200);
  assert.equal(archivedFilter.body.items.length, 2);

  await AgentRun.create({
    userId: alice.user._id,
    input: 'Completed run',
    output: 'Done',
    status: 'completed',
  });
  await AgentRun.create({
    userId: bob.user._id,
    input: 'Needs approval',
    output: 'Waiting',
    status: 'awaiting_confirmation',
  });

  const awaiting = await request(app)
    .get('/api/admin/data/agent-runs')
    .query({ status: 'awaiting_confirmation' })
    .set(authHeader(superadmin.body.token));
  assert.equal(awaiting.status, 200);
  assert.equal(awaiting.body.items.length, 1);
  assert.equal(awaiting.body.items[0].input, 'Needs approval');

  const badFilter = await request(app)
    .get('/api/admin/data/roadmaps')
    .query({ active: 'everything' })
    .set(authHeader(superadmin.body.token));
  assert.equal(badFilter.status, 422);

  const badId = await request(app)
    .get('/api/admin/data/chats/not-an-id')
    .set(authHeader(superadmin.body.token));
  assert.equal(badId.status, 422);

  const badRoadmap = await request(app)
    .post('/api/admin/data/roadmaps')
    .set(authHeader(superadmin.body.token))
    .send({
      ownerId: alice.user._id,
      title: 'x',
      description: 'too short',
      phases: [],
    });
  assert.equal(badRoadmap.status, 422);

  const unknownTopic = await request(app)
    .patch(`/api/admin/data/roadmaps/${(await Roadmap.findOne({ userId: alice.user._id }))._id}`)
    .set(authHeader(superadmin.body.token))
    .send({
      ...adminRoadmapPayload(),
      phases: [
        {
          ...adminRoadmapPayload().phases[0],
          topics: [
            {
              ...adminRoadmapPayload().phases[0].topics[0],
              _id: '64b000000000000000000000',
            },
          ],
        },
      ],
    });
  assert.equal(unknownTopic.status, 409);
  assert.equal(unknownTopic.body.code, 'ROADMAP_STRUCTURE_CHANGED');
});

test('deleting an account still removes all managed records', async () => {
  const superadmin = await loginSuperadmin();
  const content = await createOwnerContent('cascade@example.com');

  const removed = await request(app)
    .delete(`/api/admin/users/${content.owner.user._id}`)
    .set(authHeader(superadmin.body.token));
  assert.equal(removed.status, 200);

  assert.equal(await User.findById(content.owner.user._id), null);
  assert.equal(await Roadmap.countDocuments({ userId: content.owner.user._id }), 0);
  assert.equal(await Progress.countDocuments({ userId: content.owner.user._id }), 0);
  assert.equal(await Chat.countDocuments({ userId: content.owner.user._id }), 0);
  assert.equal(await ProjectRecommendation.countDocuments({ userId: content.owner.user._id }), 0);
  assert.equal(await AgentRun.countDocuments({ userId: content.owner.user._id }), 0);
});
