'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const loginHtml = fs.readFileSync(path.join(ROOT, 'login.html'), 'utf8');
const signupHtml = fs.readFileSync(path.join(ROOT, 'signup.html'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'css', 'styles.css'), 'utf8');
const jsFiles = ['icons.js', 'storage.js', 'state.js', 'api.js', 'ui.js', 'app.js', 'auth.js'];

test('All frontend JS files parse cleanly without syntax errors', () => {
  for (const file of jsFiles) {
    const code = fs.readFileSync(path.join(ROOT, 'js', file), 'utf8');
    assert.doesNotThrow(() => {
      new vm.Script(code, { filename: file });
    }, `Syntax error in ${file}`);
  }
});

test('All local CSS and script references in HTML pages exist on disk', () => {
  for (const doc of [html, loginHtml, signupHtml]) {
    const localRefs = [];
    const hrefRegex = /href="(css\/[^"]+)"/g;
    const srcRegex = /src="(js\/[^"]+)"/g;

    let m;
    while ((m = hrefRegex.exec(doc)) !== null) localRefs.push(m[1]);
    while ((m = srcRegex.exec(doc)) !== null) localRefs.push(m[1]);

    assert.ok(localRefs.length >= 2);
    for (const rel of localRefs) {
      const fullPath = path.join(ROOT, rel);
      assert.ok(fs.existsSync(fullPath), `Missing referenced asset: ${rel}`);
      assert.ok(fs.statSync(fullPath).size > 100, `Empty asset: ${rel}`);
    }
  }
});

test('Every getElementById in ui.js and app.js exists in index.html', () => {
  const missing = [];
  for (const file of ['ui.js', 'app.js']) {
    const code = fs.readFileSync(path.join(ROOT, 'js', file), 'utf8');
    const regex = /getElementById\(\s*['"]([^'"]+)['"]\s*\)/g;
    let match;
    while ((match = regex.exec(code)) !== null) {
      const id = match[1];
      if (!html.includes(`id="${id}"`)) {
        missing.push(`${file}: #${id}`);
      }
    }
  }
  assert.deepEqual(missing, [], `Missing element IDs in index.html: ${missing.join(', ')}`);
});

test('Every data-icon attribute in index.html is registered in icons.js', () => {
  const iconsCode = fs.readFileSync(path.join(ROOT, 'js', 'icons.js'), 'utf8');
  const ctx = { window: {} };
  vm.runInNewContext(iconsCode, ctx);
  const { getSvg } = ctx.window.TaskFlowIcons;

  const regex = /data-icon="([^"]+)"/g;
  let match;
  const missing = [];
  while ((match = regex.exec(html)) !== null) {
    const iconName = match[1];
    const svg = getSvg(iconName);
    if (
      !svg.includes('<path') &&
      !svg.includes('<rect') &&
      !svg.includes('<circle') &&
      !svg.includes('<line') &&
      !svg.includes('<polyline')
    ) {
      missing.push(iconName);
    }
  }
  assert.deepEqual(missing, [], `Unregistered icons: ${missing.join(', ')}`);
});

test('CSS includes responsive breakpoints, Projects, Kanban, and Auth styles', () => {
  assert.ok(css.includes('@media (max-width: 1024px)'));
  assert.ok(css.includes('@media (max-width: 820px)'));
  assert.ok(css.includes('@media (max-width: 560px)'));
  assert.ok(css.includes('.projects-grid'));
  assert.ok(css.includes('.kanban-board'));
  assert.ok(css.includes('.auth-card'));
});

test('UI rendering escapes HTML and renders Tasks, Projects, and Kanban columns cleanly', () => {
  const iconsCode = fs.readFileSync(path.join(ROOT, 'js', 'icons.js'), 'utf8');
  const stateCode = fs.readFileSync(path.join(ROOT, 'js', 'state.js'), 'utf8');
  const uiCode = fs.readFileSync(path.join(ROOT, 'js', 'ui.js'), 'utf8');

  const elements = new Map();
  function makeEl(id) {
    return {
      id,
      innerHTML: '',
      textContent: '',
      style: {},
      attrs: {},
      classList: {
        set: new Set(),
        add(c) { this.set.add(c); },
        remove(c) { this.set.delete(c); },
        toggle(c, force) {
          if (force === undefined) {
            if (this.set.has(c)) this.set.delete(c);
            else this.set.add(c);
          } else if (force) {
            this.set.add(c);
          } else {
            this.set.delete(c);
          }
        },
        contains(c) { return this.set.has(c); },
      },
      setAttribute(k, v) { this.attrs[k] = String(v); },
    };
  }

  for (const id of [
    'task-list',
    'empty-state',
    'results-count',
    'projects-grid',
    'projects-empty-state',
    'projects-count',
    'kanban-count',
    'kanban-count-todo',
    'kanban-count-progress',
    'kanban-count-completed',
    'kanban-col-todo',
    'kanban-col-progress',
    'kanban-col-completed',
  ]) {
    elements.set(id, makeEl(id));
  }

  const ctx = {
    window: {},
    document: {
      getElementById(id) {
        return elements.get(id) || null;
      },
      querySelectorAll() {
        return [];
      },
    },
  };
  ctx.window = ctx;

  vm.runInNewContext(iconsCode, ctx);
  vm.runInNewContext(stateCode, ctx);
  vm.runInNewContext(uiCode, ctx);

  const projects = [
    { id: 'p1', name: 'Web App', description: 'MVP', deadline: '2026-12-01', status: 'In Progress' },
  ];
  const tasks = [
    {
      id: 't1',
      title: '<script>alert(1)</script>',
      description: 'Safe & sound',
      dueDate: '2026-11-28',
      priority: 'High',
      status: 'In Progress',
      category: 'Projects',
      projectId: 'p1',
    },
    {
      id: 't2',
      title: 'Deploy DB',
      description: '',
      dueDate: '2026-11-29',
      priority: 'Low',
      status: 'Completed',
      category: 'Work',
      projectId: null,
    },
  ];

  ctx.TaskFlowUI.renderTaskList(tasks, { filter: 'all', search: '' }, 2, '2026-11-28', projects);
  const renderedTasks = elements.get('task-list').innerHTML;
  assert.ok(!renderedTasks.includes('<script>'));
  assert.ok(renderedTasks.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(renderedTasks.includes('Web App'));

  ctx.TaskFlowUI.renderProjects(projects, tasks, 'all', '2026-11-28');
  assert.ok(elements.get('projects-grid').innerHTML.includes('Web App'));
  assert.ok(elements.get('projects-grid').innerHTML.includes('0/1 tasks done'));

  ctx.TaskFlowUI.renderKanban(tasks, projects, 'all', '2026-11-28');
  assert.equal(elements.get('kanban-count-todo').textContent, '0');
  assert.equal(elements.get('kanban-count-progress').textContent, '1');
  assert.equal(elements.get('kanban-count-completed').textContent, '1');
});
