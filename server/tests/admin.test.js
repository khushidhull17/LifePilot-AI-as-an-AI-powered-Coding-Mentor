import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { env } from '../config/env.js';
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

test('superadmin demo login creates a protected account with full permissions', async () => {
  const first = await loginSuperadmin();

  assert.ok(first.body.token);
  assert.equal(first.body.isDemo, true);
  assert.equal(first.body.user.role, 'superadmin');
  assert.equal(first.body.user.status, 'active');
  assert.ok(first.body.user.permissions.includes('users:role'));
  assert.ok(first.body.user.permissions.includes('users:delete'));
  assert.equal(first.body.user.password, undefined);

  const me = await request(app)
    .get('/api/auth/me')
    .set(authHeader(first.body.token));
  assert.equal(me.status, 200);
  assert.equal(me.body.user.role, 'superadmin');

  const overview = await request(app)
    .get('/api/admin/overview')
    .set(authHeader(first.body.token));
  assert.equal(overview.status, 200);
  assert.equal(overview.body.users.total, 1);
  assert.equal(overview.body.users.roles.superadmin, 1);
  assert.equal(overview.body.access.roles.length, 3);
  assert.equal(overview.body.system.superadminDemoEnabled, true);

  const second = await loginSuperadmin();
  assert.equal(second.body.user._id, first.body.user._id);
});

test('regular users cannot access administration endpoints', async () => {
  const { token } = await registerUser(app, { email: 'blocked@example.com' });

  const checks = [
    request(app).get('/api/admin/overview').set(authHeader(token)),
    request(app).get('/api/admin/users').set(authHeader(token)),
    request(app).get('/api/admin/audit-logs').set(authHeader(token)),
    request(app)
      .patch('/api/admin/users/000000000000000000000000/role')
      .set(authHeader(token))
      .send({ role: 'admin' }),
  ];
  const responses = await Promise.all(checks);

  for (const response of responses) {
    assert.equal(response.status, 403);
    assert.equal(response.body.code, 'PERMISSION_DENIED');
  }
});

test('administrators are read-only and cannot manage roles, status or deletion', async () => {
  const superadmin = await loginSuperadmin();
  const adminUser = await registerUser(app, { email: 'admin@example.com' });
  const otherUser = await registerUser(app, { email: 'other@example.com' });

  const promote = await request(app)
    .patch(`/api/admin/users/${adminUser.user._id}/role`)
    .set(authHeader(superadmin.body.token))
    .send({ role: 'admin' });
  assert.equal(promote.status, 200);
  assert.equal(promote.body.user.role, 'admin');
  assert.ok(promote.body.user.permissions.includes('users:read'));
  assert.ok(!promote.body.user.permissions.includes('users:role'));

  const overview = await request(app)
    .get('/api/admin/overview')
    .set(authHeader(adminUser.token));
  assert.equal(overview.status, 200);

  const users = await request(app)
    .get('/api/admin/users')
    .set(authHeader(adminUser.token));
  assert.equal(users.status, 200);

  const audit = await request(app)
    .get('/api/admin/audit-logs')
    .set(authHeader(adminUser.token));
  assert.equal(audit.status, 200);
  assert.equal(audit.body.logs[0].action, 'user.role_changed');

  const roleAttempt = await request(app)
    .patch(`/api/admin/users/${otherUser.user._id}/role`)
    .set(authHeader(adminUser.token))
    .send({ role: 'superadmin' });
  assert.equal(roleAttempt.status, 403);
  assert.equal(roleAttempt.body.code, 'PERMISSION_DENIED');

  const statusAttempt = await request(app)
    .patch(`/api/admin/users/${otherUser.user._id}/status`)
    .set(authHeader(adminUser.token))
    .send({ status: 'suspended' });
  assert.equal(statusAttempt.status, 403);

  const deleteAttempt = await request(app)
    .delete(`/api/admin/users/${otherUser.user._id}`)
    .set(authHeader(adminUser.token));
  assert.equal(deleteAttempt.status, 403);
});

test('suspending an account blocks login and invalidates existing sessions', async () => {
  const superadmin = await loginSuperadmin();
  const target = await registerUser(app, { email: 'suspended@example.com' });

  const suspend = await request(app)
    .patch(`/api/admin/users/${target.user._id}/status`)
    .set(authHeader(superadmin.body.token))
    .send({ status: 'suspended' });
  assert.equal(suspend.status, 200);

  const login = await request(app)
    .post('/api/auth/login')
    .send({ email: target.payload.email, password: target.payload.password });
  assert.equal(login.status, 403);
  assert.equal(login.body.code, 'ACCOUNT_SUSPENDED');

  const session = await request(app)
    .get('/api/auth/me')
    .set(authHeader(target.token));
  assert.equal(session.status, 403);
  assert.equal(session.body.code, 'ACCOUNT_SUSPENDED');

  const activate = await request(app)
    .patch(`/api/admin/users/${target.user._id}/status`)
    .set(authHeader(superadmin.body.token))
    .send({ status: 'active' });
  assert.equal(activate.status, 200);

  const restored = await request(app)
    .get('/api/auth/me')
    .set(authHeader(target.token));
  assert.equal(restored.status, 200);

  const audit = await request(app)
    .get('/api/admin/audit-logs')
    .set(authHeader(superadmin.body.token));
  assert.equal(audit.status, 200);
  const actions = audit.body.logs.map((item) => item.action);
  assert.ok(actions.includes('user.suspended'));
  assert.ok(actions.includes('user.activated'));
});

test('self-management and built-in demo accounts are protected', async () => {
  const superadmin = await loginSuperadmin();
  const learnerDemo = await request(app).post('/api/auth/demo');
  assert.equal(learnerDemo.status, 200);

  const ownRole = await request(app)
    .patch(`/api/admin/users/${superadmin.body.user._id}/role`)
    .set(authHeader(superadmin.body.token))
    .send({ role: 'admin' });
  assert.equal(ownRole.status, 409);
  assert.equal(ownRole.body.code, 'SELF_ROLE_CHANGE');

  const ownStatus = await request(app)
    .patch(`/api/admin/users/${superadmin.body.user._id}/status`)
    .set(authHeader(superadmin.body.token))
    .send({ status: 'suspended' });
  assert.equal(ownStatus.status, 409);
  assert.equal(ownStatus.body.code, 'SELF_SUSPEND');

  const ownDelete = await request(app)
    .delete(`/api/admin/users/${superadmin.body.user._id}`)
    .set(authHeader(superadmin.body.token));
  assert.equal(ownDelete.status, 409);
  assert.equal(ownDelete.body.code, 'SELF_DELETE');

  for (const requestConfig of [
    ['patch', 'role', { role: 'admin' }],
    ['patch', 'status', { status: 'suspended' }],
    ['delete', null, null],
  ]) {
    const [method, action, body] = requestConfig;
    let req = request(app)[method](
      action
        ? `/api/admin/users/${learnerDemo.body.user._id}/${action}`
        : `/api/admin/users/${learnerDemo.body.user._id}`
    ).set(authHeader(superadmin.body.token));
    if (body) req = req.send(body);

    const response = await req;
    assert.equal(response.status, 409);
    assert.equal(response.body.code, 'DEMO_ACCOUNT_PROTECTED');
  }
});

test('deleting a user removes their learning data and writes an audit entry', async () => {
  const { Chat } = await import('../models/Chat.js');
  const { Progress } = await import('../models/Progress.js');
  const { Roadmap } = await import('../models/Roadmap.js');
  const { User } = await import('../models/User.js');

  const superadmin = await loginSuperadmin();
  const target = await registerUser(app, { email: 'delete-me@example.com' });
  const roadmap = await createRoadmapFixture(target.user._id);

  await Progress.create({
    userId: target.user._id,
    completedTopics: [],
    completedChallenges: [],
    totalScore: 0,
  });
  await Chat.create({
    userId: target.user._id,
    title: 'A conversation',
    messages: [{ role: 'user', content: 'Hello' }],
  });

  const removed = await request(app)
    .delete(`/api/admin/users/${target.user._id}`)
    .set(authHeader(superadmin.body.token));

  assert.equal(removed.status, 200);
  assert.equal(await User.findById(target.user._id), null);
  assert.equal(await Roadmap.countDocuments({ userId: target.user._id }), 0);
  assert.equal(await Progress.countDocuments({ userId: target.user._id }), 0);
  assert.equal(await Chat.countDocuments({ userId: target.user._id }), 0);
  assert.equal(await Roadmap.countDocuments({ _id: roadmap._id }), 0);

  const audit = await request(app)
    .get('/api/admin/audit-logs')
    .set(authHeader(superadmin.body.token));
  const deletion = audit.body.logs.find((item) => item.action === 'user.deleted');
  assert.ok(deletion);
  assert.equal(deletion.targetEmail, 'delete-me@example.com');
});

test('user directory supports search, role filters and pagination metadata', async () => {
  const superadmin = await loginSuperadmin();
  const alpha = await registerUser(app, { email: 'alpha@example.com' });
  await registerUser(app, { email: 'beta@example.com' });

  await request(app)
    .patch(`/api/admin/users/${alpha.user._id}/role`)
    .set(authHeader(superadmin.body.token))
    .send({ role: 'admin' });

  const search = await request(app)
    .get('/api/admin/users')
    .query({ search: 'alpha', role: 'all', status: 'all', page: 1, limit: 10 })
    .set(authHeader(superadmin.body.token));
  assert.equal(search.status, 200);
  assert.equal(search.body.users.length, 1);
  assert.equal(search.body.users[0].email, 'alpha@example.com');
  assert.equal(search.body.users[0].role, 'admin');

  const admins = await request(app)
    .get('/api/admin/users')
    .query({ role: 'admin' })
    .set(authHeader(superadmin.body.token));
  assert.equal(admins.status, 200);
  assert.equal(admins.body.users.length, 1);
  assert.equal(admins.body.pagination.total, 1);

  const nonDemoLearners = await request(app)
    .get('/api/admin/users')
    .query({ role: 'user', status: 'active', isDemo: 'false' })
    .set(authHeader(superadmin.body.token));
  assert.equal(nonDemoLearners.status, 200);
  assert.deepEqual(
    nonDemoLearners.body.users.map((user) => user.email),
    ['beta@example.com']
  );

  const invalid = await request(app)
    .get('/api/admin/users')
    .query({ role: 'owner' })
    .set(authHeader(superadmin.body.token));
  assert.equal(invalid.status, 422);

  const invalidDemoFilter = await request(app)
    .get('/api/admin/users')
    .query({ isDemo: 'sometimes' })
    .set(authHeader(superadmin.body.token));
  assert.equal(invalidDemoFilter.status, 422);
});

test('registration cannot claim either demo email and admin payloads are validated', async () => {
  const reserved = await request(app).post('/api/auth/register').send({
    name: 'Fake Superadmin',
    email: 'superadmin@lifepilot.ai',
    password: 'password123',
  });
  assert.equal(reserved.status, 409);
  assert.equal(reserved.body.code, 'EMAIL_RESERVED');

  const superadmin = await loginSuperadmin();
  const target = await registerUser(app, { email: 'rules@example.com' });

  const invalidRole = await request(app)
    .patch(`/api/admin/users/${target.user._id}/role`)
    .set(authHeader(superadmin.body.token))
    .send({ role: 'owner' });
  assert.equal(invalidRole.status, 422);

  const invalidStatus = await request(app)
    .patch(`/api/admin/users/${target.user._id}/status`)
    .set(authHeader(superadmin.body.token))
    .send({ status: 'banned' });
  assert.equal(invalidStatus.status, 422);
});

test('the superadmin demo can be disabled by configuration', async () => {
  const previous = env.superadminDemoEnabled;
  env.superadminDemoEnabled = false;

  try {
    const response = await request(app).post('/api/auth/demo/superadmin');
    assert.equal(response.status, 403);
    assert.equal(response.body.code, 'DEMO_DISABLED');
  } finally {
    env.superadminDemoEnabled = previous;
  }
});
