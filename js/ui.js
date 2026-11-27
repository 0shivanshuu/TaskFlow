/**
 * DOM rendering, modals, Projects view, Kanban board, empty states, and toasts for TaskFlow.
 */
(function (global) {
  'use strict';

  const CATEGORY_DOT_CLASS = {
    Study: 'cat-dot-study',
    Personal: 'cat-dot-personal',
    Work: 'cat-dot-work',
    Projects: 'cat-dot-projects',
  };

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatFullTodayDate(now) {
    const ref = now instanceof Date ? now : new Date();
    return ref.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  }

  function formatDueDateLabel(dueDateStr, todayStr) {
    if (!dueDateStr) return { text: 'No date', tone: 'normal' };

    const parts = dueDateStr.split('-').map(Number);
    const dueDate = new Date(parts[0], parts[1] - 1, parts[2]);
    const todayParts = todayStr.split('-').map(Number);
    const todayDate = new Date(todayParts[0], todayParts[1] - 1, todayParts[2]);

    const diffDays = Math.round((dueDate - todayDate) / (1000 * 60 * 60 * 24));
    const shortDate = dueDate.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });

    if (diffDays === 0) return { text: 'Today · ' + shortDate, tone: 'today' };
    if (diffDays === 1) return { text: 'Tomorrow · ' + shortDate, tone: 'normal' };
    if (diffDays === -1) return { text: 'Yesterday · ' + shortDate, tone: 'overdue' };
    if (diffDays < -1) return { text: 'Overdue · ' + shortDate, tone: 'overdue' };
    return { text: shortDate, tone: 'normal' };
  }

  function getInitials(name) {
    const parts = String(name || 'TF')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (parts.length === 0) return 'TF';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function renderUserProfile(user) {
    const avatarEl = document.getElementById('user-avatar');
    const nameEl = document.getElementById('user-name');
    const emailEl = document.getElementById('user-email');

    if (avatarEl) avatarEl.textContent = getInitials(user && user.name);
    if (nameEl) nameEl.textContent = (user && user.name) || 'Workspace User';
    if (emailEl) emailEl.textContent = (user && user.email) || '';
  }

  function setLoading(isLoading) {
    const banner = document.getElementById('loading-banner');
    if (banner) {
      banner.classList.toggle('hidden', !isLoading);
    }
  }

  function setErrorBanner(message) {
    const banner = document.getElementById('error-banner');
    const textEl = document.getElementById('error-banner-text');
    if (!banner || !textEl) return;

    if (message) {
      textEl.textContent = message;
      banner.classList.remove('hidden');
    } else {
      banner.classList.add('hidden');
    }
  }

  function renderHeaderDate(now) {
    const el = document.getElementById('today-date-text');
    if (el) el.textContent = formatFullTodayDate(now);
  }

  function renderStats(stats) {
    const projectsEl = document.getElementById('stat-projects');
    const totalEl = document.getElementById('stat-total');
    const pendingEl = document.getElementById('stat-pending');
    const completedEl = document.getElementById('stat-completed');
    const overdueEl = document.getElementById('stat-overdue');

    if (projectsEl) projectsEl.textContent = String(stats.totalProjects || 0);
    if (totalEl) totalEl.textContent = String(stats.total);
    if (pendingEl) pendingEl.textContent = String(stats.pending);
    if (completedEl) completedEl.textContent = String(stats.completed);
    if (overdueEl) overdueEl.textContent = String(stats.overdue);

    const pctEl = document.getElementById('progress-percentage');
    const summaryEl = document.getElementById('progress-summary-text');
    const fillEl = document.getElementById('progress-fill');
    const trackEl = document.getElementById('progress-track');

    if (pctEl) pctEl.textContent = stats.completionPercent + '%';
    if (summaryEl) {
      summaryEl.textContent =
        stats.completed +
        ' of ' +
        stats.total +
        ' ' +
        (stats.total === 1 ? 'task' : 'tasks') +
        ' completed';
    }
    if (fillEl) fillEl.style.width = stats.completionPercent + '%';
    if (trackEl) trackEl.setAttribute('aria-valuenow', String(stats.completionPercent));

    const badgeMap = {
      'nav-count-projects': stats.navCounts.projects,
      'nav-count-all': stats.navCounts.all,
      'nav-count-today': stats.navCounts.today,
      'nav-count-upcoming': stats.navCounts.upcoming,
      'nav-count-completed': stats.navCounts.completed,
      'cat-count-Study': stats.categoryCounts.Study,
      'cat-count-Personal': stats.categoryCounts.Personal,
      'cat-count-Work': stats.categoryCounts.Work,
      'cat-count-Projects': stats.categoryCounts.Projects,
    };

    Object.keys(badgeMap).forEach(function (id) {
      const node = document.getElementById(id);
      if (node) node.textContent = String(badgeMap[id]);
    });
  }

  function populateProjectSelects(projects, currentKanbanProjectId) {
    const taskProjectSelect = document.getElementById('task-project-input');
    if (taskProjectSelect) {
      const prevValue = taskProjectSelect.value;
      taskProjectSelect.innerHTML =
        '<option value="">No Project</option>' +
        projects
          .map(function (p) {
            return '<option value="' + escapeHtml(p.id) + '">' + escapeHtml(p.name) + '</option>';
          })
          .join('');
      taskProjectSelect.value = prevValue;
    }

    const kanbanProjectSelect = document.getElementById('kanban-project-filter');
    if (kanbanProjectSelect) {
      kanbanProjectSelect.innerHTML =
        '<option value="all">Project: All</option>' +
        projects
          .map(function (p) {
            return '<option value="' + escapeHtml(p.id) + '">' + escapeHtml(p.name) + '</option>';
          })
          .join('');
      kanbanProjectSelect.value = currentKanbanProjectId || 'all';
    }
  }

  function renderNavigationState(uiState, projects) {
    const viewButtons = document.querySelectorAll('#primary-nav .nav-item');
    viewButtons.forEach(function (btn) {
      const view = btn.getAttribute('data-view');
      const isActive = !uiState.category && uiState.activeView === view;
      btn.classList.toggle('active', isActive);
    });

    const catButtons = document.querySelectorAll('#category-nav .nav-item');
    catButtons.forEach(function (btn) {
      const cat = btn.getAttribute('data-category');
      btn.classList.toggle('active', uiState.category === cat);
    });

    const filterTabs = document.querySelectorAll('#filter-tabs .filter-tab');
    filterTabs.forEach(function (tab) {
      const f = tab.getAttribute('data-filter');
      const isSelected = uiState.filter === f;
      tab.classList.toggle('active', isSelected);
      tab.setAttribute('aria-selected', isSelected ? 'true' : 'false');
    });

    // Switch main section panels
    const projectsPanel = document.getElementById('projects-panel');
    const kanbanPanel = document.getElementById('kanban-panel');
    const tasksPanel = document.getElementById('tasks-panel');

    if (projectsPanel) projectsPanel.classList.toggle('hidden', uiState.activeView !== 'projects');
    if (kanbanPanel) kanbanPanel.classList.toggle('hidden', uiState.activeView !== 'kanban');
    if (tasksPanel) {
      const isTaskView = uiState.activeView !== 'projects' && uiState.activeView !== 'kanban';
      tasksPanel.classList.toggle('hidden', !isTaskView);
    }

    const viewTitleEl = document.getElementById('view-title');
    if (viewTitleEl) {
      const titles = {
        dashboard: 'Dashboard Tasks',
        all: 'All Tasks',
        today: "Today's Tasks",
        upcoming: 'Upcoming Tasks',
        Completed: 'Completed Tasks',
        completed: 'Completed Tasks',
        'To Do': 'To Do Tasks',
        'In Progress': 'In Progress Tasks',
      };
      if (uiState.projectId && projects) {
        const proj = projects.find(function (p) {
          return p.id === uiState.projectId;
        });
        viewTitleEl.textContent = proj ? proj.name + ' — Tasks' : 'Project Tasks';
      } else if (uiState.category) {
        viewTitleEl.textContent = uiState.category + ' Tasks';
      } else if (uiState.filter !== 'all') {
        viewTitleEl.textContent = titles[uiState.filter] || 'Tasks';
      } else {
        viewTitleEl.textContent = titles[uiState.activeView] || 'Dashboard Tasks';
      }
    }

    const catPill = document.getElementById('active-category-pill');
    const catName = document.getElementById('active-category-name');
    if (catPill && catName) {
      if (uiState.category) {
        catName.textContent = uiState.category;
        catPill.classList.remove('hidden');
      } else {
        catPill.classList.add('hidden');
      }
    }

    const projPill = document.getElementById('active-project-pill');
    const projName = document.getElementById('active-project-name');
    if (projPill && projName) {
      const proj =
        uiState.projectId && projects
          ? projects.find(function (p) {
              return p.id === uiState.projectId;
            })
          : null;
      if (proj) {
        projName.textContent = proj.name;
        projPill.classList.remove('hidden');
      } else {
        projPill.classList.add('hidden');
      }
    }
  }

  function buildEmptyStateHtml(uiState, totalTaskCount) {
    const icons = global.TaskFlowIcons;
    const hasSearch = Boolean(uiState.search && uiState.search.trim());

    if (totalTaskCount === 0) {
      return (
        '<div class="empty-icon">' +
        icons.getSvg('clipboard-list', 24) +
        '</div>' +
        '<h3 class="empty-title">No tasks yet</h3>' +
        '<p class="empty-desc">Create your first task and optionally assign it to a project to start tracking progress.</p>' +
        '<div class="empty-actions">' +
        '<button type="button" class="btn btn-primary btn-sm" data-empty-action="add">' +
        icons.getSvg('plus', 14) +
        '<span>Create Your First Task</span>' +
        '</button>' +
        '</div>'
      );
    }

    if (hasSearch) {
      return (
        '<div class="empty-icon">' +
        icons.getSvg('search', 24) +
        '</div>' +
        '<h3 class="empty-title">No matching tasks found</h3>' +
        '<p class="empty-desc">No tasks matched "' +
        escapeHtml(uiState.search.trim()) +
        '". Try another keyword or clear your search.</p>' +
        '<div class="empty-actions">' +
        '<button type="button" class="btn btn-secondary btn-sm" data-empty-action="clear-search">' +
        '<span>Clear Search</span>' +
        '</button>' +
        '<button type="button" class="btn btn-primary btn-sm" data-empty-action="add">' +
        icons.getSvg('plus', 14) +
        '<span>Add Task</span>' +
        '</button>' +
        '</div>'
      );
    }

    if (uiState.filter === 'Completed' || uiState.filter === 'completed') {
      return (
        '<div class="empty-icon">' +
        icons.getSvg('check-circle-2', 24) +
        '</div>' +
        '<h3 class="empty-title">No completed tasks yet</h3>' +
        '<p class="empty-desc">Check off a task or move it to Completed on the Kanban board to track progress here.</p>' +
        '<div class="empty-actions">' +
        '<button type="button" class="btn btn-secondary btn-sm" data-empty-action="reset-filters">' +
        '<span>View All Tasks</span>' +
        '</button>' +
        '</div>'
      );
    }

    return (
      '<div class="empty-icon">' +
      icons.getSvg('calendar-check', 24) +
      '</div>' +
      '<h3 class="empty-title">Nothing here right now</h3>' +
      '<p class="empty-desc">No tasks match the current filters. Create a new task or reset filters.</p>' +
      '<div class="empty-actions">' +
      '<button type="button" class="btn btn-secondary btn-sm" data-empty-action="reset-filters">' +
      '<span>Reset Filters</span>' +
      '</button>' +
      '<button type="button" class="btn btn-primary btn-sm" data-empty-action="add">' +
      icons.getSvg('plus', 14) +
      '<span>Add Task</span>' +
      '</button>' +
      '</div>'
    );
  }

  function buildProjectMap(projects) {
    const map = {};
    (projects || []).forEach(function (p) {
      map[p.id] = p;
    });
    return map;
  }

  function renderTaskList(visibleTasks, uiState, totalTaskCount, todayStr, projects) {
    const listEl = document.getElementById('task-list');
    const emptyEl = document.getElementById('empty-state');
    const countEl = document.getElementById('results-count');
    const icons = global.TaskFlowIcons;
    const State = global.TaskFlowState;
    const projectMap = buildProjectMap(projects);

    if (countEl) {
      countEl.textContent =
        visibleTasks.length + ' ' + (visibleTasks.length === 1 ? 'task' : 'tasks');
    }

    if (!listEl || !emptyEl) return;

    if (visibleTasks.length === 0) {
      listEl.innerHTML = '';
      listEl.classList.add('hidden');
      emptyEl.innerHTML = buildEmptyStateHtml(uiState, totalTaskCount);
      emptyEl.classList.remove('hidden');
      return;
    }

    emptyEl.classList.add('hidden');
    emptyEl.innerHTML = '';
    listEl.classList.remove('hidden');

    const html = visibleTasks
      .map(function (task) {
        const done = State.isTaskCompleted(task);
        const status = task.status || (done ? 'Completed' : 'To Do');
        const overdue = State.isOverdue(task, todayStr);
        const dateInfo = formatDueDateLabel(task.dueDate, todayStr);
        const dateClass = done
          ? 'meta-date'
          : dateInfo.tone === 'overdue'
          ? 'meta-date is-overdue'
          : dateInfo.tone === 'today'
          ? 'meta-date is-today'
          : 'meta-date';

        const statusClass = done
          ? 'badge-status-completed'
          : overdue
          ? 'badge-status-overdue'
          : status === 'In Progress'
          ? 'badge-status-progress'
          : 'badge-status-pending';
        const statusLabel = overdue && !done ? status + ' · Overdue' : status;

        const priority = State.normalizePriority(task.priority);
        const priorityClass = 'badge-priority-' + priority.toLowerCase();
        const catDotClass = CATEGORY_DOT_CLASS[task.category] || 'cat-dot-study';
        const linkedProject = task.projectId ? projectMap[task.projectId] : null;

        return (
          '<article class="task-item' +
          (done ? ' is-completed' : '') +
          '" role="listitem" data-task-id="' +
          escapeHtml(task.id) +
          '">' +
          '<div class="task-item-left">' +
          '<button type="button" class="task-checkbox' +
          (done ? ' checked' : '') +
          '" data-action="toggle" data-id="' +
          escapeHtml(task.id) +
          '" aria-pressed="' +
          (done ? 'true' : 'false') +
          '" aria-label="' +
          (done ? 'Mark as To Do: ' : 'Mark as Completed: ') +
          escapeHtml(task.title) +
          '">' +
          icons.getSvg('check', 13) +
          '</button>' +
          '<div class="task-content">' +
          '<div class="task-title-row">' +
          '<h3 class="task-title">' +
          escapeHtml(task.title) +
          '</h3>' +
          '</div>' +
          (task.description
            ? '<p class="task-desc">' + escapeHtml(task.description) + '</p>'
            : '') +
          '<div class="task-meta">' +
          '<span class="' +
          dateClass +
          '">' +
          icons.getSvg('calendar', 13) +
          '<span>' +
          escapeHtml(dateInfo.text) +
          '</span>' +
          '</span>' +
          '<span class="badge ' +
          priorityClass +
          '">' +
          icons.getSvg('flag', 11) +
          '<span>' +
          escapeHtml(priority) +
          '</span>' +
          '</span>' +
          (linkedProject
            ? '<span class="badge badge-project-tag">' +
              icons.getSvg('folder', 11) +
              '<span>' +
              escapeHtml(linkedProject.name) +
              '</span>' +
              '</span>'
            : '') +
          '<span class="badge badge-category">' +
          '<span class="badge-category-dot ' +
          catDotClass +
          '" aria-hidden="true"></span>' +
          '<span>' +
          escapeHtml(task.category || 'Study') +
          '</span>' +
          '</span>' +
          '<span class="badge ' +
          statusClass +
          '">' +
          escapeHtml(statusLabel) +
          '</span>' +
          '</div>' +
          '</div>' +
          '</div>' +
          '<div class="task-actions">' +
          '<button type="button" class="icon-btn task-action-btn" data-action="edit" data-id="' +
          escapeHtml(task.id) +
          '" aria-label="Edit task: ' +
          escapeHtml(task.title) +
          '" title="Edit task">' +
          icons.getSvg('pencil', 15) +
          '</button>' +
          '<button type="button" class="icon-btn task-action-btn delete-btn" data-action="delete" data-id="' +
          escapeHtml(task.id) +
          '" aria-label="Delete task: ' +
          escapeHtml(task.title) +
          '" title="Delete task">' +
          icons.getSvg('trash-2', 15) +
          '</button>' +
          '</div>' +
          '</article>'
        );
      })
      .join('');

    listEl.innerHTML = html;
  }

  function renderProjects(projects, tasks, statusFilter, todayStr) {
    const gridEl = document.getElementById('projects-grid');
    const emptyEl = document.getElementById('projects-empty-state');
    const countEl = document.getElementById('projects-count');
    const icons = global.TaskFlowIcons;
    const State = global.TaskFlowState;

    const filtered = State.filterProjects(projects, statusFilter, '');

    if (countEl) {
      countEl.textContent =
        filtered.length + ' ' + (filtered.length === 1 ? 'project' : 'projects');
    }

    if (!gridEl || !emptyEl) return;

    if (filtered.length === 0) {
      gridEl.innerHTML = '';
      gridEl.classList.add('hidden');
      emptyEl.classList.remove('hidden');
      emptyEl.innerHTML =
        '<div class="empty-icon">' +
        icons.getSvg('folder', 24) +
        '</div>' +
        '<h3 class="empty-title">' +
        (projects.length === 0 ? 'No projects yet' : 'No matching projects') +
        '</h3>' +
        '<p class="empty-desc">' +
        (projects.length === 0
          ? 'Create your first project to group tasks, set a deadline, and track status.'
          : 'No projects match the selected status filter.') +
        '</p>' +
        '<div class="empty-actions">' +
        '<button type="button" class="btn btn-primary btn-sm" data-project-empty-action="add">' +
        icons.getSvg('plus', 14) +
        '<span>Add Project</span>' +
        '</button>' +
        '</div>';
      return;
    }

    emptyEl.classList.add('hidden');
    emptyEl.innerHTML = '';
    gridEl.classList.remove('hidden');

    gridEl.innerHTML = filtered
      .map(function (project) {
        const assignedTasks = tasks.filter(function (t) {
          return t.projectId === project.id;
        });
        const doneTasks = assignedTasks.filter(function (t) {
          return State.isTaskCompleted(t);
        }).length;

        const statusClass =
          project.status === 'Completed'
            ? 'badge-project-completed'
            : project.status === 'On Hold'
            ? 'badge-project-onhold'
            : 'badge-project-inprogress';

        const deadlineInfo = formatDueDateLabel(project.deadline, todayStr);
        const deadlineClass =
          project.status !== 'Completed' && deadlineInfo.tone === 'overdue'
            ? 'meta-date is-overdue'
            : deadlineInfo.tone === 'today'
            ? 'meta-date is-today'
            : 'meta-date';

        return (
          '<article class="project-card" data-project-id="' +
          escapeHtml(project.id) +
          '">' +
          '<div class="project-card-top">' +
          '<h3 class="project-name">' +
          escapeHtml(project.name) +
          '</h3>' +
          '<span class="badge ' +
          statusClass +
          '">' +
          escapeHtml(project.status) +
          '</span>' +
          '</div>' +
          (project.description
            ? '<p class="project-desc">' + escapeHtml(project.description) + '</p>'
            : '<p class="project-desc" style="color: var(--text-faint);">No description added.</p>') +
          '<div class="project-meta">' +
          '<span class="' +
          deadlineClass +
          '">' +
          icons.getSvg('calendar', 13) +
          '<span>Deadline: ' +
          escapeHtml(deadlineInfo.text) +
          '</span>' +
          '</span>' +
          '<span class="results-count">' +
          doneTasks +
          '/' +
          assignedTasks.length +
          ' tasks done</span>' +
          '</div>' +
          '<div class="project-card-footer">' +
          '<button type="button" class="btn btn-secondary btn-sm" data-project-action="view-tasks" data-id="' +
          escapeHtml(project.id) +
          '">' +
          '<span>View Tasks</span>' +
          '</button>' +
          '<div class="task-actions">' +
          '<button type="button" class="icon-btn task-action-btn" data-project-action="edit" data-id="' +
          escapeHtml(project.id) +
          '" aria-label="Edit project: ' +
          escapeHtml(project.name) +
          '" title="Edit project">' +
          icons.getSvg('pencil', 15) +
          '</button>' +
          '<button type="button" class="icon-btn task-action-btn delete-btn" data-project-action="delete" data-id="' +
          escapeHtml(project.id) +
          '" aria-label="Delete project: ' +
          escapeHtml(project.name) +
          '" title="Delete project">' +
          icons.getSvg('trash-2', 15) +
          '</button>' +
          '</div>' +
          '</div>' +
          '</article>'
        );
      })
      .join('');
  }

  function renderKanban(tasks, projects, projectFilter, todayStr) {
    const State = global.TaskFlowState;
    const icons = global.TaskFlowIcons;
    const projectMap = buildProjectMap(projects);

    const filteredTasks = tasks.filter(function (task) {
      if (projectFilter && projectFilter !== 'all') {
        return String(task.projectId || '') === String(projectFilter);
      }
      return true;
    });

    const countEl = document.getElementById('kanban-count');
    if (countEl) {
      countEl.textContent =
        filteredTasks.length + ' ' + (filteredTasks.length === 1 ? 'task' : 'tasks');
    }

    const columns = [
      { status: 'To Do', colId: 'kanban-col-todo', badgeId: 'kanban-count-todo' },
      { status: 'In Progress', colId: 'kanban-col-progress', badgeId: 'kanban-count-progress' },
      { status: 'Completed', colId: 'kanban-col-completed', badgeId: 'kanban-count-completed' },
    ];

    columns.forEach(function (col) {
      const colTasks = filteredTasks.filter(function (t) {
        const s = t.status || (State.isTaskCompleted(t) ? 'Completed' : 'To Do');
        return s === col.status;
      });

      const badge = document.getElementById(col.badgeId);
      if (badge) badge.textContent = String(colTasks.length);

      const container = document.getElementById(col.colId);
      if (!container) return;

      if (colTasks.length === 0) {
        container.innerHTML =
          '<div class="kanban-empty">No tasks in ' + escapeHtml(col.status) + '</div>';
        return;
      }

      container.innerHTML = colTasks
        .map(function (task) {
          const priority = State.normalizePriority(task.priority);
          const priorityClass = 'badge-priority-' + priority.toLowerCase();
          const linkedProject = task.projectId ? projectMap[task.projectId] : null;
          const dateInfo = formatDueDateLabel(task.dueDate, todayStr);
          const done = col.status === 'Completed';
          const dateClass = done
            ? 'meta-date'
            : dateInfo.tone === 'overdue'
            ? 'meta-date is-overdue'
            : dateInfo.tone === 'today'
            ? 'meta-date is-today'
            : 'meta-date';

          const prevStatus =
            col.status === 'In Progress'
              ? 'To Do'
              : col.status === 'Completed'
              ? 'In Progress'
              : null;
          const nextStatus =
            col.status === 'To Do'
              ? 'In Progress'
              : col.status === 'In Progress'
              ? 'Completed'
              : null;

          return (
            '<article class="kanban-card' +
            (done ? ' is-completed' : '') +
            '" draggable="true" data-task-id="' +
            escapeHtml(task.id) +
            '">' +
            '<div class="kanban-card-top">' +
            '<h4 class="kanban-card-title">' +
            escapeHtml(task.title) +
            '</h4>' +
            '<div class="task-actions">' +
            '<button type="button" class="icon-btn task-action-btn" data-kanban-action="edit" data-id="' +
            escapeHtml(task.id) +
            '" aria-label="Edit task" title="Edit">' +
            icons.getSvg('pencil', 14) +
            '</button>' +
            '<button type="button" class="icon-btn task-action-btn delete-btn" data-kanban-action="delete" data-id="' +
            escapeHtml(task.id) +
            '" aria-label="Delete task" title="Delete">' +
            icons.getSvg('trash-2', 14) +
            '</button>' +
            '</div>' +
            '</div>' +
            '<div class="kanban-card-meta">' +
            '<span class="badge ' +
            priorityClass +
            '">' +
            icons.getSvg('flag', 11) +
            '<span>' +
            escapeHtml(priority) +
            '</span>' +
            '</span>' +
            '<span class="' +
            dateClass +
            '">' +
            icons.getSvg('calendar', 12) +
            '<span>' +
            escapeHtml(dateInfo.text) +
            '</span>' +
            '</span>' +
            (linkedProject
              ? '<span class="badge badge-project-tag">' +
                escapeHtml(linkedProject.name) +
                '</span>'
              : '') +
            '</div>' +
            '<div class="kanban-card-move">' +
            '<select class="kanban-status-select" data-kanban-move-select="' +
            escapeHtml(task.id) +
            '" aria-label="Change status for ' +
            escapeHtml(task.title) +
            '">' +
            '<option value="To Do"' +
            (col.status === 'To Do' ? ' selected' : '') +
            '>To Do</option>' +
            '<option value="In Progress"' +
            (col.status === 'In Progress' ? ' selected' : '') +
            '>In Progress</option>' +
            '<option value="Completed"' +
            (col.status === 'Completed' ? ' selected' : '') +
            '>Completed</option>' +
            '</select>' +
            '<div class="kanban-move-arrows">' +
            (prevStatus
              ? '<button type="button" class="icon-btn task-action-btn" data-kanban-action="move" data-id="' +
                escapeHtml(task.id) +
                '" data-status="' +
                escapeHtml(prevStatus) +
                '" title="Move to ' +
                escapeHtml(prevStatus) +
                '" aria-label="Move to ' +
                escapeHtml(prevStatus) +
                '">' +
                icons.getSvg('arrow-left', 14) +
                '</button>'
              : '') +
            (nextStatus
              ? '<button type="button" class="icon-btn task-action-btn" data-kanban-action="move" data-id="' +
                escapeHtml(task.id) +
                '" data-status="' +
                escapeHtml(nextStatus) +
                '" title="Move to ' +
                escapeHtml(nextStatus) +
                '" aria-label="Move to ' +
                escapeHtml(nextStatus) +
                '">' +
                icons.getSvg('arrow-right', 14) +
                '</button>'
              : '') +
            '</div>' +
            '</div>' +
            '</article>'
          );
        })
        .join('');
    });
  }

  function showToast(message, variant) {
    const container = document.getElementById('toast-container');
    const icons = global.TaskFlowIcons;
    if (!container) return;

    const kind = variant || 'info';
    const iconName =
      kind === 'success'
        ? 'check-circle-2'
        : kind === 'danger'
        ? 'trash-2'
        : 'info';

    const toast = document.createElement('div');
    toast.className = 'toast toast-' + kind;
    toast.setAttribute('role', 'status');
    toast.innerHTML =
      '<span class="toast-icon">' +
      icons.getSvg(iconName, 16) +
      '</span>' +
      '<span class="toast-message">' +
      escapeHtml(message) +
      '</span>' +
      '<button type="button" class="toast-close" aria-label="Dismiss notification">' +
      icons.getSvg('x', 14) +
      '</button>';

    const removeToast = function () {
      if (toast.classList.contains('is-leaving')) return;
      toast.classList.add('is-leaving');
      setTimeout(function () {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 190);
    };

    const closeBtn = toast.querySelector('.toast-close');
    if (closeBtn) closeBtn.addEventListener('click', removeToast);

    container.appendChild(toast);
    setTimeout(removeToast, 3200);
  }

  function clearFormErrors() {
    const pairs = [
      ['task-title-input', 'title-error'],
      ['task-due-input', 'due-error'],
      ['project-name-input', 'project-name-error'],
      ['project-deadline-input', 'project-deadline-error'],
    ];
    pairs.forEach(function (pair) {
      const input = document.getElementById(pair[0]);
      const err = document.getElementById(pair[1]);
      if (input) input.classList.remove('is-invalid');
      if (err) {
        err.textContent = '';
        err.classList.add('hidden');
      }
    });
  }

  function showFormErrors(errors) {
    clearFormErrors();
    const map = {
      title: ['task-title-input', 'title-error'],
      dueDate: ['task-due-input', 'due-error'],
      name: ['project-name-input', 'project-name-error'],
      deadline: ['project-deadline-input', 'project-deadline-error'],
    };

    Object.keys(map).forEach(function (key) {
      if (!errors[key]) return;
      const input = document.getElementById(map[key][0]);
      const err = document.getElementById(map[key][1]);
      if (input) input.classList.add('is-invalid');
      if (err) {
        err.textContent = errors[key];
        err.classList.remove('hidden');
      }
    });
  }

  function openTaskModal(taskToEdit, todayStr, defaultProjectId) {
    const State = global.TaskFlowState;
    const overlay = document.getElementById('task-modal-overlay');
    const titleHeading = document.getElementById('task-modal-title');
    const subtitle = document.getElementById('task-modal-subtitle');
    const submitBtn = document.getElementById('task-modal-submit');
    const idInput = document.getElementById('task-id-input');
    const titleInput = document.getElementById('task-title-input');
    const descInput = document.getElementById('task-desc-input');
    const dueInput = document.getElementById('task-due-input');
    const statusInput = document.getElementById('task-status-input');
    const projectInput = document.getElementById('task-project-input');
    const catInput = document.getElementById('task-category-input');

    clearFormErrors();
    submitBtn.disabled = false;

    if (taskToEdit) {
      titleHeading.textContent = 'Edit Task';
      subtitle.textContent = 'Update task details, status, deadline, or project.';
      submitBtn.textContent = 'Save Changes';
      idInput.value = taskToEdit.id;
      titleInput.value = taskToEdit.title || '';
      descInput.value = taskToEdit.description || '';
      dueInput.value = taskToEdit.dueDate || todayStr;
      statusInput.value = taskToEdit.status || (State.isTaskCompleted(taskToEdit) ? 'Completed' : 'To Do');
      projectInput.value = taskToEdit.projectId || '';
      catInput.value = taskToEdit.category || 'Study';

      const normalizedPriority = State.normalizePriority(taskToEdit.priority);
      const radio = document.querySelector(
        'input[name="priority"][value="' + normalizedPriority + '"]'
      );
      if (radio) radio.checked = true;
    } else {
      titleHeading.textContent = 'Add New Task';
      subtitle.textContent = 'Organize your work with a clear deadline, status, and project.';
      submitBtn.textContent = 'Create Task';
      idInput.value = '';
      titleInput.value = '';
      descInput.value = '';
      dueInput.value = todayStr;
      statusInput.value = 'To Do';
      projectInput.value = defaultProjectId || '';
      catInput.value = 'Study';

      const mediumRadio = document.querySelector('input[name="priority"][value="Medium"]');
      if (mediumRadio) mediumRadio.checked = true;
    }

    overlay.classList.add('open');
    overlay.setAttribute('aria-hidden', 'false');
    setTimeout(function () {
      titleInput.focus();
    }, 40);
  }

  function closeTaskModal() {
    const overlay = document.getElementById('task-modal-overlay');
    if (!overlay) return;
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
  }

  function openProjectModal(projectToEdit, todayStr) {
    const overlay = document.getElementById('project-modal-overlay');
    const titleHeading = document.getElementById('project-modal-title');
    const subtitle = document.getElementById('project-modal-subtitle');
    const submitBtn = document.getElementById('project-modal-submit');
    const idInput = document.getElementById('project-id-input');
    const nameInput = document.getElementById('project-name-input');
    const descInput = document.getElementById('project-desc-input');
    const deadlineInput = document.getElementById('project-deadline-input');
    const statusInput = document.getElementById('project-status-input');

    clearFormErrors();
    submitBtn.disabled = false;

    if (projectToEdit) {
      titleHeading.textContent = 'Edit Project';
      subtitle.textContent = 'Update project scope, deadline, or status.';
      submitBtn.textContent = 'Save Project';
      idInput.value = projectToEdit.id;
      nameInput.value = projectToEdit.name || '';
      descInput.value = projectToEdit.description || '';
      deadlineInput.value = projectToEdit.deadline || todayStr;
      statusInput.value = projectToEdit.status || 'In Progress';
    } else {
      titleHeading.textContent = 'Add New Project';
      subtitle.textContent = 'Group related tasks under a project with a target deadline.';
      submitBtn.textContent = 'Create Project';
      idInput.value = '';
      nameInput.value = '';
      descInput.value = '';
      deadlineInput.value = todayStr;
      statusInput.value = 'In Progress';
    }

    overlay.classList.add('open');
    overlay.setAttribute('aria-hidden', 'false');
    setTimeout(function () {
      nameInput.focus();
    }, 40);
  }

  function closeProjectModal() {
    const overlay = document.getElementById('project-modal-overlay');
    if (!overlay) return;
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
  }

  function openConfirmModal(label, itemType) {
    const overlay = document.getElementById('confirm-modal-overlay');
    const title = document.getElementById('confirm-modal-title');
    const desc = document.getElementById('confirm-modal-desc');
    const deleteBtn = document.getElementById('confirm-delete-btn');

    if (title) {
      title.textContent = itemType === 'project' ? 'Delete Project?' : 'Delete Task?';
    }
    if (desc) {
      desc.textContent =
        itemType === 'project'
          ? 'Are you sure you want to delete project "' +
            label +
            '"? Tasks in this project will be unassigned.'
          : 'Are you sure you want to delete "' + label + '"? This action cannot be undone.';
    }
    if (deleteBtn) {
      deleteBtn.disabled = false;
      deleteBtn.textContent = itemType === 'project' ? 'Delete Project' : 'Delete Task';
    }

    overlay.classList.add('open');
    overlay.setAttribute('aria-hidden', 'false');
    const cancelBtn = document.getElementById('confirm-cancel-btn');
    if (cancelBtn) {
      setTimeout(function () {
        cancelBtn.focus();
      }, 40);
    }
  }

  function closeConfirmModal() {
    const overlay = document.getElementById('confirm-modal-overlay');
    if (!overlay) return;
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
  }

  global.TaskFlowUI = {
    renderUserProfile: renderUserProfile,
    setLoading: setLoading,
    setErrorBanner: setErrorBanner,
    renderHeaderDate: renderHeaderDate,
    renderStats: renderStats,
    populateProjectSelects: populateProjectSelects,
    renderNavigationState: renderNavigationState,
    renderTaskList: renderTaskList,
    renderProjects: renderProjects,
    renderKanban: renderKanban,
    showToast: showToast,
    clearFormErrors: clearFormErrors,
    showFormErrors: showFormErrors,
    openTaskModal: openTaskModal,
    closeTaskModal: closeTaskModal,
    openProjectModal: openProjectModal,
    closeProjectModal: closeProjectModal,
    openConfirmModal: openConfirmModal,
    closeConfirmModal: closeConfirmModal,
  };
})(typeof window !== 'undefined' ? window : globalThis);
