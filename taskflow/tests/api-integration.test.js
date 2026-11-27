'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const { createApp } = require('../server');
const User = require('../models/User');

let mongod;
let server;
let baseUrl;

async function apiFetch(pathname, options = {}, cookie = '') {
  const headers = Object.assign(
    { 'Content-Type': 'application/json' },
    options.headers || {}
  );
  if (cookie) headers.Cookie = cookie;

  const res = await fetch(baseUrl + pathname, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
    redirect: 'manual',
  });

  const setCookie = res.headers.get('set-cookie');
  const nextCookie = setCookie ? setCookie.split(';')[0] : cookie;
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch (_err) {
    json = null;
  }

  return { status: res.status, headers: res.headers, json, text, cookie: nextCookie };
}

test.before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  const app = createApp();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.disconnect();
  if (mongod) {
    await mongod.stop();
  }
});

test('Unauthenticated requests are blocked from dashboard and protected APIs', async () => {
  const dash = await apiFetch('/');
  assert.equal(dash.status, 302);
  assert.equal(dash.headers.get('location'), '/login');

  const projects = await apiFetch('/api/projects');
  assert.equal(projects.status, 401);

  const tasks = await apiFetch('/api/tasks');
  assert.equal(tasks.status, 401);
});

test('Signup hashes password with bcrypt, Login verifies, and Logout clears session', async () => {
  const reg = await apiFetch('/api/auth/register', {
    method: 'POST',
    body: { name: 'Alice', email: 'alice@example.com', password: 'secret123' },
  });
  assert.equal(reg.status, 201);
  assert.equal(reg.json.user.email, 'alice@example.com');
  assert.ok(reg.cookie.includes('connect.sid='));

  // Verify password in MongoDB is bcrypt hashed, not plaintext
  const dbUser = await User.findOne({ email: 'alice@example.com' });
  assert.ok(dbUser);
  assert.notEqual(dbUser.password, 'secret123');
  assert.ok(dbUser.password.startsWith('$2'));

  // Duplicate signup fails with 409
  const dup = await apiFetch('/api/auth/register', {
    method: 'POST',
    body: { name: 'Alice 2', email: 'alice@example.com', password: 'secret123' },
  });
  assert.equal(dup.status, 409);

  // Logout invalidates session
  const logout = await apiFetch('/api/auth/logout', { method: 'POST' }, reg.cookie);
  assert.equal(logout.status, 200);

  const meAfterLogout = await apiFetch('/api/auth/me', {}, reg.cookie);
  assert.equal(meAfterLogout.status, 401);

  // Bad login fails
  const badLogin = await apiFetch('/api/auth/login', {
    method: 'POST',
    body: { email: 'alice@example.com', password: 'wrongpassword' },
  });
  assert.equal(badLogin.status, 401);

  // Good login succeeds
  const login = await apiFetch('/api/auth/login', {
    method: 'POST',
    body: { email: 'alice@example.com', password: 'secret123' },
  });
  assert.equal(login.status, 200);
  assert.equal(login.json.user.name, 'Alice');
});

test('Projects & Tasks CRUD, Kanban status updates, and strict per-user isolation', async () => {
  // Login as Alice
  const aliceLogin = await apiFetch('/api/auth/login', {
    method: 'POST',
    body: { email: 'alice@example.com', password: 'secret123' },
  });
  const aliceCookie = aliceLogin.cookie;

  // Register Bob
  const bobReg = await apiFetch('/api/auth/register', {
    method: 'POST',
    body: { name: 'Bob', email: 'bob@example.com', password: 'password123' },
  });
  const bobCookie = bobReg.cookie;

  // Alice creates a project
  const createProj = await apiFetch(
    '/api/projects',
    {
      method: 'POST',
      body: {
        name: 'Capstone Launch',
        description: 'Build Express backend',
        deadline: '2026-12-20',
        status: 'In Progress',
      },
    },
    aliceCookie
  );
  assert.equal(createProj.status, 201);
  const projectId = createProj.json.project.id;

  // Alice creates a task assigned to the project
  const createTask = await apiFetch(
    '/api/tasks',
    {
      method: 'POST',
      body: {
        title: 'Write API tests',
        description: 'Cover auth and CRUD',
        dueDate: '2026-12-01',
        priority: 'High',
        status: 'To Do',
        projectId,
      },
    },
    aliceCookie
  );
  assert.equal(createTask.status, 201);
  const taskId = createTask.json.task.id;
  assert.equal(createTask.json.task.projectId, projectId);
  assert.equal(createTask.json.task.status, 'To Do');

  // Kanban move: To Do -> In Progress -> Completed
  const move1 = await apiFetch(
    `/api/tasks/${taskId}`,
    { method: 'PATCH', body: { status: 'In Progress' } },
    aliceCookie
  );
  assert.equal(move1.status, 200);
  assert.equal(move1.json.task.status, 'In Progress');
  assert.equal(move1.json.task.completed, false);

  const move2 = await apiFetch(
    `/api/tasks/${taskId}`,
    { method: 'PATCH', body: { status: 'Completed' } },
    aliceCookie
  );
  assert.equal(move2.status, 200);
  assert.equal(move2.json.task.status, 'Completed');
  assert.equal(move2.json.task.completed, true);

  // Bob cannot see, edit, or delete Alice's project or task
  const bobProjects = await apiFetch('/api/projects', {}, bobCookie);
  assert.equal(bobProjects.json.projects.length, 0);

  const bobTasks = await apiFetch('/api/tasks', {}, bobCookie);
  assert.equal(bobTasks.json.tasks.length, 0);

  const bobEditTask = await apiFetch(
    `/api/tasks/${taskId}`,
    { method: 'PATCH', body: { status: 'To Do' } },
    bobCookie
  );
  assert.equal(bobEditTask.status, 404);

  const bobDeleteProj = await apiFetch(
    `/api/projects/${projectId}`,
    { method: 'DELETE' },
    bobCookie
  );
  assert.equal(bobDeleteProj.status, 404);

  // Alice updates project status
  const updateProj = await apiFetch(
    `/api/projects/${projectId}`,
    {
      method: 'PUT',
      body: {
        name: 'Capstone Launch v2',
        description: 'Updated',
        deadline: '2026-12-22',
        status: 'On Hold',
      },
    },
    aliceCookie
  );
  assert.equal(updateProj.status, 200);
  assert.equal(updateProj.json.project.status, 'On Hold');

  // Alice deletes project -> task remains but projectId becomes null
  const delProj = await apiFetch(`/api/projects/${projectId}`, { method: 'DELETE' }, aliceCookie);
  assert.equal(delProj.status, 200);

  const aliceTasksAfterDelProj = await apiFetch('/api/tasks', {}, aliceCookie);
  assert.equal(aliceTasksAfterDelProj.json.tasks.length, 1);
  assert.equal(aliceTasksAfterDelProj.json.tasks[0].projectId, null);

  // Alice deletes task
  const delTask = await apiFetch(`/api/tasks/${taskId}`, { method: 'DELETE' }, aliceCookie);
  assert.equal(delTask.status, 200);
});
