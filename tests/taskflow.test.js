'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const Storage = require('../js/storage.js');
const State = require('../js/state.js');

function createMockStorage() {
  const map = new Map();
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
  };
}

test('Storage persists sidebar collapsed preference only', () => {
  const store = createMockStorage();
  assert.equal(Storage.loadSidebarCollapsed(store), false);
  Storage.saveSidebarCollapsed(true, store);
  assert.equal(Storage.loadSidebarCollapsed(store), true);
});

test('Task and Project validation reject empty required fields and invalid dates', () => {
  const emptyTitle = State.validateTaskInput({
    title: '   ',
    dueDate: '2026-11-28',
    priority: 'High',
    status: 'To Do',
  });
  assert.equal(emptyTitle.valid, false);
  assert.ok(emptyTitle.errors.title);

  const missingDate = State.validateTaskInput({
    title: 'Write tests',
    dueDate: '',
  });
  assert.equal(missingDate.valid, false);
  assert.ok(missingDate.errors.dueDate);

  const validTask = State.validateTaskInput({
    title: '  Deploy API  ',
    description: '  Configure env  ',
    dueDate: '2026-11-29',
    priority: 'high',
    status: 'In Progress',
    category: 'Work',
    projectId: 'proj-123',
  });
  assert.equal(validTask.valid, true);
  assert.equal(validTask.cleaned.title, 'Deploy API');
  assert.equal(validTask.cleaned.priority, 'High');
  assert.equal(validTask.cleaned.status, 'In Progress');
  assert.equal(validTask.cleaned.projectId, 'proj-123');

  const badProject = State.validateProjectInput({ name: '', deadline: 'bad-date' });
  assert.equal(badProject.valid, false);
  assert.ok(badProject.errors.name);
  assert.ok(badProject.errors.deadline);

  const validProject = State.validateProjectInput({
    name: '  Capstone  ',
    description: '  Final release  ',
    deadline: '2026-12-15',
    status: 'In Progress',
  });
  assert.equal(validProject.valid, true);
  assert.equal(validProject.cleaned.name, 'Capstone');
});

test('Stats calculation computes totalProjects, total, completed, pending, overdue, and percentage', () => {
  const todayStr = '2026-11-28';
  const projects = [
    { id: 'p1', name: 'Alpha', deadline: '2026-12-01', status: 'In Progress' },
    { id: 'p2', name: 'Beta', deadline: '2026-12-10', status: 'Completed' },
  ];
  const tasks = [
    { id: '1', title: 'Overdue', dueDate: '2026-11-26', priority: 'High', status: 'To Do', category: 'Study' },
    { id: '2', title: 'Active', dueDate: '2026-11-28', priority: 'Medium', status: 'In Progress', category: 'Work' },
    { id: '3', title: 'Future', dueDate: '2026-12-02', priority: 'Low', status: 'To Do', category: 'Personal' },
    { id: '4', title: 'Done', dueDate: '2026-11-25', priority: 'High', status: 'Completed', category: 'Projects' },
  ];

  const stats = State.computeStats(tasks, projects, todayStr);
  assert.equal(stats.totalProjects, 2);
  assert.equal(stats.total, 4);
  assert.equal(stats.completed, 1);
  assert.equal(stats.pending, 3);
  assert.equal(stats.overdue, 1);
  assert.equal(stats.completionPercent, 25);
  assert.equal(stats.navCounts.todo, 2);
  assert.equal(stats.navCounts.inProgress, 1);
  assert.equal(stats.navCounts.today, 1);
  assert.equal(stats.navCounts.upcoming, 1);
});

test('Filtering by status, priority, project, category, search, and sorting work together', () => {
  const todayStr = '2026-11-28';
  const tasks = [
    { id: '1', title: 'Schema design', description: 'Mongoose models', dueDate: '2026-11-30', priority: 'High', status: 'To Do', category: 'Projects', projectId: 'p1', createdAt: 100 },
    { id: '2', title: 'Auth routes', description: 'bcrypt login', dueDate: '2026-11-28', priority: 'High', status: 'In Progress', category: 'Work', projectId: 'p1', createdAt: 300 },
    { id: '3', title: 'Groceries', description: 'Weekly list', dueDate: '2026-11-29', priority: 'Low', status: 'Completed', category: 'Personal', projectId: null, createdAt: 200 },
  ];

  assert.equal(State.filterAndSortTasks(tasks, { filter: 'To Do' }, todayStr).length, 1);
  assert.equal(State.filterAndSortTasks(tasks, { filter: 'In Progress' }, todayStr).length, 1);
  assert.equal(State.filterAndSortTasks(tasks, { filter: 'Completed' }, todayStr).length, 1);
  assert.equal(State.filterAndSortTasks(tasks, { priorityFilter: 'High' }, todayStr).length, 2);
  assert.equal(State.filterAndSortTasks(tasks, { projectId: 'p1' }, todayStr).length, 2);
  assert.equal(State.filterAndSortTasks(tasks, { search: 'bcrypt' }, todayStr).length, 1);

  const recent = State.filterAndSortTasks(tasks, { sort: 'recent' }, todayStr);
  assert.deepEqual(recent.map((t) => t.id), ['2', '3', '1']);
});
