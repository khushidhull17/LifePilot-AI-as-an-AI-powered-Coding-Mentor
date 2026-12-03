import test, { before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import {
  authHeader,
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

test('register creates a user and returns a JWT without the password', async () => {
  const { response, payload } = await registerUser(app);

  assert.equal(response.status, 201);
  assert.ok(response.body.token);
  assert.equal(response.body.user.email, payload.email.toLowerCase());
  assert.equal(response.body.user.password, undefined);
  assert.equal(response.body.user.onboardingCompleted, false);
});

test('register rejects weak input and duplicate emails', async () => {
  const first = await registerUser(app, { email: 'duplicate@example.com' });
  assert.equal(first.response.status, 201);

  const duplicate = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Another Learner', email: 'duplicate@example.com', password: 'password123' });

  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.body.code, 'EMAIL_IN_USE');

  const weak = await request(app)
    .post('/api/auth/register')
    .send({ name: 'A', email: 'bad-email', password: 'short' });

  assert.equal(weak.status, 422);
  assert.equal(weak.body.code, 'VALIDATION_ERROR');
});

test('login works and rejects incorrect credentials', async () => {
  const { payload } = await registerUser(app, { email: 'login@example.com' });

  const wrong = await request(app)
    .post('/api/auth/login')
    .send({ email: payload.email, password: 'wrong-password' });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.body.code, 'INVALID_CREDENTIALS');

  const success = await request(app)
    .post('/api/auth/login')
    .send({ email: payload.email, password: payload.password });
  assert.equal(success.status, 200);
  assert.ok(success.body.token);
  assert.equal(success.body.user.email, payload.email);
});

test('demo login creates a ready-to-use sample account and reuses it', async () => {
  const first = await request(app).post('/api/auth/demo');

  assert.equal(first.status, 200);
  assert.ok(first.body.token);
  assert.equal(first.body.isDemo, true);
  assert.equal(first.body.user.isDemo, true);
  assert.equal(first.body.user.onboardingCompleted, true);
  assert.equal(first.body.user.password, undefined);

  const me = await request(app).get('/api/auth/me').set(authHeader(first.body.token));
  assert.equal(me.status, 200);
  assert.equal(me.body.user._id, first.body.user._id);

  const summary = await request(app)
    .get('/api/progress/summary')
    .set(authHeader(first.body.token));

  assert.equal(summary.status, 200);
  assert.equal(summary.body.hasRoadmap, true);
  assert.equal(summary.body.roadmap.totalTopics, 13);
  assert.equal(summary.body.roadmap.completedTopics, 6);
  assert.equal(summary.body.challenges.completed, 3);
  assert.equal(summary.body.challenges.score, 30);
  assert.equal(summary.body.streak.current, 7);
  assert.equal(summary.body.streak.longest, 12);
  assert.equal(summary.body.dailyGoal.targetMinutes, 60);

  // Clicking demo a second time must reuse the account and sample data.
  const second = await request(app).post('/api/auth/demo');
  assert.equal(second.status, 200);
  assert.equal(second.body.user._id, first.body.user._id);

  const repeatedSummary = await request(app)
    .get('/api/progress/summary')
    .set(authHeader(second.body.token));
  assert.equal(repeatedSummary.body.roadmap.id, summary.body.roadmap.id);
  assert.equal(repeatedSummary.body.roadmap.completedTopics, 6);
  assert.equal(repeatedSummary.body.challenges.completed, 3);
});

test('registration cannot claim the demo email', async () => {
  const response = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Fake Demo', email: 'demo@lifepilot.ai', password: 'password123' });

  assert.equal(response.status, 409);
  assert.equal(response.body.code, 'EMAIL_RESERVED');
});

test('profile routes are protected and profile updates are saved', async () => {
  const unauthorized = await request(app).get('/api/users/me');
  assert.equal(unauthorized.status, 401);

  const { token, user } = await registerUser(app, { email: 'profile@example.com' });

  const update = await request(app)
    .patch('/api/users/me')
    .set(authHeader(token))
    .send({
      skillLevel: 'beginner',
      preferredLanguage: 'Python',
      dailyStudyTime: 90,
      learningGoal: 'Build a small automation project',
      onboardingCompleted: true,
    });

  assert.equal(update.status, 200);
  assert.equal(update.body.user.skillLevel, 'beginner');
  assert.equal(update.body.user.preferredLanguage, 'Python');
  assert.equal(update.body.user.dailyStudyTime, 90);
  assert.equal(update.body.user.onboardingCompleted, true);
  assert.equal(update.body.user._id, user._id);

  const me = await request(app).get('/api/auth/me').set(authHeader(token));
  assert.equal(me.status, 200);
  assert.equal(me.body.user.learningGoal, 'Build a small automation project');
});

test('profile validation rejects unknown fields and invalid values', async () => {
  const { token } = await registerUser(app, { email: 'validation@example.com' });

  const invalid = await request(app)
    .patch('/api/users/me')
    .set(authHeader(token))
    .send({ dailyStudyTime: 5, skillLevel: 'expert', hacker: true });

  assert.equal(invalid.status, 422);
  assert.equal(invalid.body.code, 'VALIDATION_ERROR');
});

test('password change requires the current password', async () => {
  const { token, payload } = await registerUser(app, { email: 'password@example.com' });

  const wrong = await request(app)
    .patch('/api/users/me/password')
    .set(authHeader(token))
    .send({ currentPassword: 'not-my-password', newPassword: 'newpassword123' });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.body.code, 'INVALID_PASSWORD');

  const success = await request(app)
    .patch('/api/users/me/password')
    .set(authHeader(token))
    .send({ currentPassword: payload.password, newPassword: 'newpassword123' });
  assert.equal(success.status, 200);

  const login = await request(app)
    .post('/api/auth/login')
    .send({ email: payload.email, password: 'newpassword123' });
  assert.equal(login.status, 200);
});

test('health endpoint reports database connectivity without leaking secrets', async () => {
  const response = await request(app).get('/api/health');

  assert.equal(response.status, 200);
  assert.equal(response.body.status, 'ok');
  assert.equal(response.body.database, 'connected');
  assert.equal(response.body.aiConfigured, false);
  assert.equal(response.body.aiProvider, 'tokenrouter');
  assert.equal(response.body.aiProviderLabel, 'TokenRouter');
  assert.equal(response.body.aiModel, '');
  assert.equal(response.body.geminiApiKey, undefined);
  assert.equal(response.body.tokenRouterApiKey, undefined);
});

test('CORS allows the API origin and configured client origins but blocks others', async () => {
  const sameOrigin = await request(app)
    .get('/api/health')
    .set('Host', 'api.example.test')
    .set('Origin', 'https://api.example.test');

  assert.equal(sameOrigin.status, 200);
  assert.equal(sameOrigin.headers['access-control-allow-origin'], 'https://api.example.test');

  const allowedClient = await request(app)
    .get('/api/health')
    .set('Origin', 'http://localhost:5173');

  assert.equal(allowedClient.status, 200);
  assert.equal(allowedClient.headers['access-control-allow-origin'], 'http://localhost:5173');

  const blocked = await request(app)
    .get('/api/health')
    .set('Host', 'api.example.test')
    .set('Origin', 'https://attacker.example.test');

  assert.equal(blocked.status, 403);
  assert.equal(blocked.body.code, 'CORS_BLOCKED');
});
