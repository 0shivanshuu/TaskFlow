/**
 * Main application controller for TaskFlow Project Management Dashboard.
 * Connects UI events to REST APIs backed by Express and MongoDB.
 */
(function (global) {
  'use strict';

  function initApp() {
    const Storage = global.TaskFlowStorage;
    const State = global.TaskFlowState;
    const UI = global.TaskFlowUI;
    const Icons = global.TaskFlowIcons;
    const API = global.TaskFlowAPI;

    Icons.hydrateIcons(document);

    const appState = {
      user: null,
      projects: [],
      tasks: [],
      activeView: 'dashboard', // 'dashboard' | 'projects' | 'kanban' | 'all' | 'today' | 'upcoming' | 'completed'
      filter: 'all', // 'all' | 'To Do' | 'In Progress' | 'Completed' | 'today' | 'upcoming'
      priorityFilter: 'all', // 'all' | 'High' | 'Medium' | 'Low'
      projectId: null, // filter tasks by project ID
      category: null,
      search: '',
      sort: 'dueDate',
      projectStatusFilter: 'all',
      kanbanProjectFilter: 'all',
      pendingDelete: null, // { type: 'task' | 'project', id: string }
      draggedTaskId: null,
    };

    const appShell = document.getElementById('app-shell');
    const sidebarCollapseBtn = document.getElementById('sidebar-collapse-btn');
    const mobileMenuBtn = document.getElementById('mobile-menu-btn');
    const sidebarBackdrop = document.getElementById('sidebar-backdrop');

    if (Storage.loadSidebarCollapsed()) {
      appShell.classList.add('sidebar-collapsed');
      sidebarCollapseBtn.setAttribute('aria-expanded', 'false');
    }

    function renderAll() {
      const now = new Date();
      const todayStr = State.getTodayStr(now);
      const stats = State.computeStats(appState.tasks, appState.projects, todayStr);
      const visibleTasks = State.filterAndSortTasks(
        appState.tasks,
        {
          filter: appState.filter,
          priorityFilter: appState.priorityFilter,
          projectId: appState.projectId,
          category: appState.category,
          search: appState.search,
          sort: appState.sort,
        },
        todayStr
      );

      UI.renderHeaderDate(now);
      UI.renderStats(stats);
      UI.populateProjectSelects(appState.projects, appState.kanbanProjectFilter);
      UI.renderNavigationState(appState, appState.projects);

      if (appState.activeView === 'projects') {
        UI.renderProjects(
          appState.projects,
          appState.tasks,
          appState.projectStatusFilter,
          todayStr
        );
      } else if (appState.activeView === 'kanban') {
        UI.renderKanban(
          appState.tasks,
          appState.projects,
          appState.kanbanProjectFilter,
          todayStr
        );
      } else {
        UI.renderTaskList(
          visibleTasks,
          appState,
          appState.tasks.length,
          todayStr,
          appState.projects
        );
      }
    }

    async function loadWorkspaceData() {
      UI.setErrorBanner('');
      UI.setLoading(true);
      try {
        const [meData, projectsData, tasksData] = await Promise.all([
          API.getMe(),
          API.getProjects(),
          API.getTasks(),
        ]);

        appState.user = meData.user || null;
        appState.projects = projectsData.projects || [];
        appState.tasks = tasksData.tasks || [];

        UI.renderUserProfile(appState.user);
        renderAll();
      } catch (err) {
        UI.setErrorBanner(err.message || 'Failed to load workspace data.');
      } finally {
        UI.setLoading(false);
      }
    }

    function closeMobileNav() {
      appShell.classList.remove('mobile-nav-open');
      mobileMenuBtn.setAttribute('aria-expanded', 'false');
    }

    function openAddTaskModal() {
      UI.openTaskModal(null, State.getTodayStr(), appState.projectId);
    }

    function openAddProjectModal() {
      UI.openProjectModal(null, State.getTodayStr());
    }

    async function moveTaskToStatus(taskId, newStatus) {
      const task = appState.tasks.find(function (t) {
        return t.id === taskId;
      });
      if (!task || task.status === newStatus) return;

      try {
        const res = await API.patchTask(taskId, { status: newStatus });
        appState.tasks = appState.tasks.map(function (t) {
          return t.id === taskId ? res.task : t;
        });
        renderAll();
        UI.showToast('Moved to ' + newStatus + '.', newStatus === 'Completed' ? 'success' : 'info');
      } catch (err) {
        UI.showToast(err.message || 'Failed to update task status.', 'danger');
      }
    }

    // Retry Loading
    document.getElementById('retry-load-btn').addEventListener('click', loadWorkspaceData);

    // Logout
    document.getElementById('logout-btn').addEventListener('click', async function () {
      try {
        await API.logout();
      } catch (_err) {
        // Redirect even if session already expired
      }
      window.location.href = '/login';
    });

    // Sidebar Desktop Collapse
    sidebarCollapseBtn.addEventListener('click', function () {
      const collapsed = appShell.classList.toggle('sidebar-collapsed');
      sidebarCollapseBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      Storage.saveSidebarCollapsed(collapsed);
    });

    // Mobile Drawer Toggle
    mobileMenuBtn.addEventListener('click', function () {
      const isOpen = appShell.classList.toggle('mobile-nav-open');
      mobileMenuBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    });

    sidebarBackdrop.addEventListener('click', closeMobileNav);

    // Sidebar Primary Views
    document.getElementById('primary-nav').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-view]');
      if (!btn) return;
      const view = btn.getAttribute('data-view');
      appState.activeView = view;
      appState.category = null;
      appState.projectId = null;

      if (view === 'dashboard' || view === 'all' || view === 'projects' || view === 'kanban') {
        appState.filter = 'all';
      } else if (view === 'completed') {
        appState.filter = 'Completed';
      } else {
        appState.filter = view;
      }

      closeMobileNav();
      renderAll();
    });

    // Sidebar Categories
    document.getElementById('category-nav').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-category]');
      if (!btn) return;
      const cat = btn.getAttribute('data-category');
      appState.category = appState.category === cat ? null : cat;
      if (appState.category) {
        appState.activeView = 'dashboard';
        appState.filter = 'all';
      }
      closeMobileNav();
      renderAll();
    });

    // Clear Active Category / Project Pills
    document.getElementById('clear-category-btn').addEventListener('click', function () {
      appState.category = null;
      renderAll();
    });

    document.getElementById('clear-project-btn').addEventListener('click', function () {
      appState.projectId = null;
      renderAll();
    });

    // Task Filter Tabs
    document.getElementById('filter-tabs').addEventListener('click', function (e) {
      const tab = e.target.closest('[data-filter]');
      if (!tab) return;
      const filter = tab.getAttribute('data-filter');
      appState.filter = filter;
      if (!appState.category && !appState.projectId) {
        if (filter === 'today' || filter === 'upcoming') {
          appState.activeView = filter;
        } else if (filter === 'Completed') {
          appState.activeView = 'completed';
        } else {
          appState.activeView = 'dashboard';
        }
      }
      renderAll();
    });

    // Priority Filter Dropdown
    document.getElementById('priority-filter-select').addEventListener('change', function (e) {
      appState.priorityFilter = e.target.value;
      renderAll();
    });

    // Search Input & Clear Button
    const searchInput = document.getElementById('search-input');
    const searchClearBtn = document.getElementById('search-clear-btn');

    searchInput.addEventListener('input', function (e) {
      appState.search = e.target.value;
      searchClearBtn.classList.toggle('hidden', !appState.search);
      renderAll();
    });

    searchClearBtn.addEventListener('click', function () {
      appState.search = '';
      searchInput.value = '';
      searchClearBtn.classList.add('hidden');
      searchInput.focus();
      renderAll();
    });

    // Sort Select
    document.getElementById('sort-select').addEventListener('change', function (e) {
      appState.sort = e.target.value;
      renderAll();
    });

    // Add Task & Project Triggers
    document.getElementById('add-task-btn').addEventListener('click', openAddTaskModal);
    document.getElementById('mobile-add-task-btn').addEventListener('click', openAddTaskModal);
    document.getElementById('kanban-add-task-btn').addEventListener('click', openAddTaskModal);
    document.getElementById('add-project-header-btn').addEventListener('click', openAddProjectModal);
    document.getElementById('add-project-btn').addEventListener('click', openAddProjectModal);

    // Empty State CTA Actions (Tasks)
    document.getElementById('empty-state').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-empty-action]');
      if (!btn) return;
      const action = btn.getAttribute('data-empty-action');
      if (action === 'add') {
        openAddTaskModal();
      } else if (action === 'clear-search') {
        appState.search = '';
        searchInput.value = '';
        searchClearBtn.classList.add('hidden');
        renderAll();
      } else if (action === 'reset-filters') {
        appState.activeView = 'dashboard';
        appState.filter = 'all';
        appState.priorityFilter = 'all';
        document.getElementById('priority-filter-select').value = 'all';
        appState.projectId = null;
        appState.category = null;
        appState.search = '';
        searchInput.value = '';
        searchClearBtn.classList.add('hidden');
        renderAll();
      }
    });

    // Empty State CTA Actions (Projects)
    document.getElementById('projects-empty-state').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-project-empty-action="add"]');
      if (btn) openAddProjectModal();
    });

    // Project Status Filter
    document.getElementById('project-status-filter').addEventListener('change', function (e) {
      appState.projectStatusFilter = e.target.value;
      renderAll();
    });

    // Projects Grid Actions (View Tasks, Edit, Delete)
    document.getElementById('projects-grid').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-project-action]');
      if (!btn) return;
      const action = btn.getAttribute('data-project-action');
      const projectId = btn.getAttribute('data-id');
      const project = appState.projects.find(function (p) {
        return p.id === projectId;
      });
      if (!project) return;

      if (action === 'view-tasks') {
        appState.projectId = projectId;
        appState.activeView = 'all';
        appState.filter = 'all';
        appState.category = null;
        renderAll();
      } else if (action === 'edit') {
        UI.openProjectModal(project, State.getTodayStr());
      } else if (action === 'delete') {
        appState.pendingDelete = { type: 'project', id: projectId };
        UI.openConfirmModal(project.name, 'project');
      }
    });

    // Kanban Project Filter
    document.getElementById('kanban-project-filter').addEventListener('change', function (e) {
      appState.kanbanProjectFilter = e.target.value;
      renderAll();
    });

    // Kanban Click & Status Select Actions
    const kanbanBoard = document.getElementById('kanban-board');
    kanbanBoard.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-kanban-action]');
      if (!btn) return;
      const action = btn.getAttribute('data-kanban-action');
      const taskId = btn.getAttribute('data-id');
      const task = appState.tasks.find(function (t) {
        return t.id === taskId;
      });
      if (!task) return;

      if (action === 'move') {
        const nextStatus = btn.getAttribute('data-status');
        moveTaskToStatus(taskId, nextStatus);
      } else if (action === 'edit') {
        UI.openTaskModal(task, State.getTodayStr());
      } else if (action === 'delete') {
        appState.pendingDelete = { type: 'task', id: taskId };
        UI.openConfirmModal(task.title, 'task');
      }
    });

    kanbanBoard.addEventListener('change', function (e) {
      const select = e.target.closest('[data-kanban-move-select]');
      if (!select) return;
      const taskId = select.getAttribute('data-kanban-move-select');
      moveTaskToStatus(taskId, select.value);
    });

    // Kanban Optional HTML5 Drag-and-Drop
    kanbanBoard.addEventListener('dragstart', function (e) {
      const card = e.target.closest('.kanban-card');
      if (!card) return;
      appState.draggedTaskId = card.getAttribute('data-task-id');
      card.classList.add('is-dragging');
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', appState.draggedTaskId);
      }
    });

    kanbanBoard.addEventListener('dragend', function (e) {
      const card = e.target.closest('.kanban-card');
      if (card) card.classList.remove('is-dragging');
      appState.draggedTaskId = null;
      kanbanBoard.querySelectorAll('.kanban-column-body').forEach(function (col) {
        col.classList.remove('is-drag-over');
      });
    });

    kanbanBoard.addEventListener('dragover', function (e) {
      const col = e.target.closest('.kanban-column-body');
      if (!col) return;
      e.preventDefault();
      col.classList.add('is-drag-over');
    });

    kanbanBoard.addEventListener('dragleave', function (e) {
      const col = e.target.closest('.kanban-column-body');
      if (col && !col.contains(e.relatedTarget)) {
        col.classList.remove('is-drag-over');
      }
    });

    kanbanBoard.addEventListener('drop', function (e) {
      const col = e.target.closest('.kanban-column-body');
      if (!col) return;
      e.preventDefault();
      col.classList.remove('is-drag-over');
      const taskId =
        appState.draggedTaskId || (e.dataTransfer && e.dataTransfer.getData('text/plain'));
      const newStatus = col.getAttribute('data-status');
      if (taskId && newStatus) {
        moveTaskToStatus(taskId, newStatus);
      }
    });

    // Task List Actions (Toggle Complete, Edit, Delete)
    document.getElementById('task-list').addEventListener('click', async function (e) {
      const actionBtn = e.target.closest('[data-action]');
      if (!actionBtn) return;

      const action = actionBtn.getAttribute('data-action');
      const taskId = actionBtn.getAttribute('data-id');
      const task = appState.tasks.find(function (t) {
        return t.id === taskId;
      });
      if (!task) return;

      if (action === 'toggle') {
        const done = State.isTaskCompleted(task);
        const nextStatus = done ? 'To Do' : 'Completed';
        try {
          const res = await API.patchTask(taskId, { status: nextStatus });
          appState.tasks = appState.tasks.map(function (t) {
            return t.id === taskId ? res.task : t;
          });
          renderAll();
          UI.showToast(
            nextStatus === 'Completed'
              ? 'Task completed! Great work.'
              : 'Task marked as To Do.',
            nextStatus === 'Completed' ? 'success' : 'info'
          );
        } catch (err) {
          UI.showToast(err.message || 'Failed to update task.', 'danger');
        }
      } else if (action === 'edit') {
        UI.openTaskModal(task, State.getTodayStr());
      } else if (action === 'delete') {
        appState.pendingDelete = { type: 'task', id: taskId };
        UI.openConfirmModal(task.title, 'task');
      }
    });

    // Task Form Submission (Create / Update via API)
    const taskForm = document.getElementById('task-form');
    taskForm.addEventListener('submit', async function (e) {
      e.preventDefault();

      const idValue = document.getElementById('task-id-input').value;
      const priorityChecked = document.querySelector('input[name="priority"]:checked');
      const rawInput = {
        title: document.getElementById('task-title-input').value,
        description: document.getElementById('task-desc-input').value,
        dueDate: document.getElementById('task-due-input').value,
        status: document.getElementById('task-status-input').value,
        projectId: document.getElementById('task-project-input').value || null,
        category: document.getElementById('task-category-input').value,
        priority: priorityChecked ? priorityChecked.value : 'Medium',
      };

      const validation = State.validateTaskInput(rawInput);
      if (!validation.valid) {
        UI.showFormErrors(validation.errors);
        return;
      }

      const submitBtn = document.getElementById('task-modal-submit');
      const prevLabel = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Saving...';

      try {
        if (idValue) {
          const res = await API.updateTask(idValue, validation.cleaned);
          appState.tasks = appState.tasks.map(function (t) {
            return t.id === idValue ? res.task : t;
          });
          UI.closeTaskModal();
          renderAll();
          UI.showToast('Task updated.', 'success');
        } else {
          const res = await API.createTask(validation.cleaned);
          appState.tasks = [res.task].concat(appState.tasks);
          UI.closeTaskModal();
          renderAll();
          UI.showToast('Task created.', 'success');
        }
      } catch (err) {
        UI.showToast(err.message || 'Failed to save task.', 'danger');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = prevLabel;
      }
    });

    // Project Form Submission (Create / Update via API)
    const projectForm = document.getElementById('project-form');
    projectForm.addEventListener('submit', async function (e) {
      e.preventDefault();

      const idValue = document.getElementById('project-id-input').value;
      const rawInput = {
        name: document.getElementById('project-name-input').value,
        description: document.getElementById('project-desc-input').value,
        deadline: document.getElementById('project-deadline-input').value,
        status: document.getElementById('project-status-input').value,
      };

      const validation = State.validateProjectInput(rawInput);
      if (!validation.valid) {
        UI.showFormErrors(validation.errors);
        return;
      }

      const submitBtn = document.getElementById('project-modal-submit');
      const prevLabel = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Saving...';

      try {
        if (idValue) {
          const res = await API.updateProject(idValue, validation.cleaned);
          appState.projects = appState.projects.map(function (p) {
            return p.id === idValue ? res.project : p;
          });
          UI.closeProjectModal();
          renderAll();
          UI.showToast('Project updated.', 'success');
        } else {
          const res = await API.createProject(validation.cleaned);
          appState.projects = [res.project].concat(appState.projects);
          UI.closeProjectModal();
          renderAll();
          UI.showToast('Project created.', 'success');
        }
      } catch (err) {
        UI.showToast(err.message || 'Failed to save project.', 'danger');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = prevLabel;
      }
    });

    // Modal Close Controls
    document.getElementById('task-modal-close').addEventListener('click', UI.closeTaskModal);
    document.getElementById('task-modal-cancel').addEventListener('click', UI.closeTaskModal);
    document.getElementById('task-modal-overlay').addEventListener('click', function (e) {
      if (e.target === this) UI.closeTaskModal();
    });

    document.getElementById('project-modal-close').addEventListener('click', UI.closeProjectModal);
    document.getElementById('project-modal-cancel').addEventListener('click', UI.closeProjectModal);
    document.getElementById('project-modal-overlay').addEventListener('click', function (e) {
      if (e.target === this) UI.closeProjectModal();
    });

    // Delete Confirmation Controls
    document.getElementById('confirm-cancel-btn').addEventListener('click', function () {
      appState.pendingDelete = null;
      UI.closeConfirmModal();
    });

    document.getElementById('confirm-modal-overlay').addEventListener('click', function (e) {
      if (e.target === this) {
        appState.pendingDelete = null;
        UI.closeConfirmModal();
      }
    });

    document.getElementById('confirm-delete-btn').addEventListener('click', async function () {
      if (!appState.pendingDelete) return;
      const target = appState.pendingDelete;
      const deleteBtn = document.getElementById('confirm-delete-btn');
      deleteBtn.disabled = true;
      deleteBtn.textContent = 'Deleting...';

      try {
        if (target.type === 'project') {
          await API.deleteProject(target.id);
          appState.projects = appState.projects.filter(function (p) {
            return p.id !== target.id;
          });
          appState.tasks = appState.tasks.map(function (t) {
            return t.projectId === target.id ? Object.assign({}, t, { projectId: null }) : t;
          });
          if (appState.projectId === target.id) appState.projectId = null;
          if (appState.kanbanProjectFilter === target.id) appState.kanbanProjectFilter = 'all';
          UI.showToast('Project deleted.', 'danger');
        } else {
          await API.deleteTask(target.id);
          appState.tasks = appState.tasks.filter(function (t) {
            return t.id !== target.id;
          });
          UI.showToast('Task deleted.', 'danger');
        }
        appState.pendingDelete = null;
        UI.closeConfirmModal();
        renderAll();
      } catch (err) {
        UI.showToast(err.message || 'Delete failed.', 'danger');
      } finally {
        deleteBtn.disabled = false;
      }
    });

    // Keyboard Shortcuts
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        UI.closeTaskModal();
        UI.closeProjectModal();
        UI.closeConfirmModal();
        appState.pendingDelete = null;
        closeMobileNav();
        return;
      }

      const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
      const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select';
      const modalOpen =
        document.getElementById('task-modal-overlay').classList.contains('open') ||
        document.getElementById('project-modal-overlay').classList.contains('open') ||
        document.getElementById('confirm-modal-overlay').classList.contains('open');

      if (!isTyping && !modalOpen && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        openAddTaskModal();
      }
    });

    // Load authenticated user + MongoDB data
    UI.renderHeaderDate(new Date());
    loadWorkspaceData();
  }

  document.addEventListener('DOMContentLoaded', initApp);
})(typeof window !== 'undefined' ? window : globalThis);
