/**
 * Pure state, filtering, sorting, validation, and statistics logic for TaskFlow.
 */
(function (global) {
  'use strict';

  const PRIORITIES = ['High', 'Medium', 'Low'];
  const PRIORITY_WEIGHT = { High: 3, Medium: 2, Low: 1, high: 3, medium: 2, low: 1 };
  const TASK_STATUSES = ['To Do', 'In Progress', 'Completed'];
  const PROJECT_STATUSES = ['In Progress', 'Completed', 'On Hold'];
  const CATEGORIES = ['Study', 'Personal', 'Work', 'Projects'];

  function getTodayStr(now) {
    const ref = now instanceof Date ? now : new Date();
    const year = ref.getFullYear();
    const month = String(ref.getMonth() + 1).padStart(2, '0');
    const day = String(ref.getDate()).padStart(2, '0');
    return year + '-' + month + '-' + day;
  }

  function normalizePriority(value) {
    if (typeof value !== 'string') return 'Medium';
    const lower = value.trim().toLowerCase();
    if (lower === 'high') return 'High';
    if (lower === 'low') return 'Low';
    return 'Medium';
  }

  function isTaskCompleted(task) {
    if (!task) return false;
    return task.status === 'Completed' || Boolean(task.completed && !task.status);
  }

  function isOverdue(task, todayStr) {
    if (!task || isTaskCompleted(task) || !task.dueDate) return false;
    return task.dueDate < todayStr;
  }

  function validateTaskInput(input) {
    const errors = {};
    const title = typeof input.title === 'string' ? input.title.trim() : '';
    const description = typeof input.description === 'string' ? input.description.trim() : '';
    const dueDate = typeof input.dueDate === 'string' ? input.dueDate.trim() : '';
    const priority = normalizePriority(input.priority);
    const status = TASK_STATUSES.includes(input.status) ? input.status : 'To Do';
    const category = CATEGORIES.includes(input.category) ? input.category : 'Study';
    const projectId = input.projectId ? String(input.projectId).trim() : null;

    if (!title) {
      errors.title = 'Please enter a task title.';
    }
    if (!dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
      errors.dueDate = 'Please select a valid due date.';
    }

    return {
      valid: Object.keys(errors).length === 0,
      errors: errors,
      cleaned: {
        title: title,
        description: description,
        dueDate: dueDate,
        priority: priority,
        status: status,
        category: category,
        projectId: projectId || null,
      },
    };
  }

  function validateProjectInput(input) {
    const errors = {};
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    const description = typeof input.description === 'string' ? input.description.trim() : '';
    const deadline = typeof input.deadline === 'string' ? input.deadline.trim() : '';
    const status = PROJECT_STATUSES.includes(input.status) ? input.status : 'In Progress';

    if (!name) {
      errors.name = 'Please enter a project name.';
    }
    if (!deadline || !/^\d{4}-\d{2}-\d{2}$/.test(deadline)) {
      errors.deadline = 'Please select a valid project deadline.';
    }

    return {
      valid: Object.keys(errors).length === 0,
      errors: errors,
      cleaned: {
        name: name,
        description: description,
        deadline: deadline,
        status: status,
      },
    };
  }

  function computeStats(tasks, projectsOrToday, maybeTodayStr) {
    let projects = [];
    let todayStr = null;

    if (Array.isArray(projectsOrToday)) {
      projects = projectsOrToday;
      todayStr = maybeTodayStr || getTodayStr();
    } else {
      todayStr = projectsOrToday || getTodayStr();
    }

    const total = tasks.length;
    const totalProjects = projects.length;
    let completed = 0;
    let todoCount = 0;
    let inProgressCount = 0;
    let overdue = 0;
    let todayCount = 0;
    let upcomingCount = 0;

    const categoryCounts = {
      Study: 0,
      Personal: 0,
      Work: 0,
      Projects: 0,
    };

    tasks.forEach(function (task) {
      const done = isTaskCompleted(task);
      const status = task.status || (done ? 'Completed' : 'To Do');

      if (done) {
        completed += 1;
      } else {
        if (status === 'In Progress') inProgressCount += 1;
        else todoCount += 1;
        if (isOverdue(task, todayStr)) overdue += 1;
      }

      if (task.dueDate === todayStr) {
        todayCount += 1;
      }
      if (task.dueDate > todayStr && !done) {
        upcomingCount += 1;
      }
      if (Object.prototype.hasOwnProperty.call(categoryCounts, task.category)) {
        categoryCounts[task.category] += 1;
      }
    });

    const pending = total - completed;
    const completionPercent = total === 0 ? 0 : Math.round((completed / total) * 100);

    return {
      totalProjects: totalProjects,
      total: total,
      pending: pending,
      completed: completed,
      overdue: overdue,
      completionPercent: completionPercent,
      navCounts: {
        all: total,
        todo: todoCount,
        inProgress: inProgressCount,
        today: todayCount,
        upcoming: upcomingCount,
        completed: completed,
        projects: totalProjects,
      },
      categoryCounts: categoryCounts,
    };
  }

  function filterAndSortTasks(tasks, options, todayStr) {
    const refToday = todayStr || getTodayStr();
    const opts = options || {};
    const filter = opts.filter || 'all';
    const priorityFilter = opts.priorityFilter || 'all';
    const projectId = opts.projectId || null;
    const category = opts.category || null;
    const search = typeof opts.search === 'string' ? opts.search.trim().toLowerCase() : '';
    const sort = opts.sort || 'dueDate';

    const filtered = tasks.filter(function (task) {
      const done = isTaskCompleted(task);
      const status = task.status || (done ? 'Completed' : 'To Do');

      if (filter === 'today' && task.dueDate !== refToday) {
        return false;
      }
      if (filter === 'upcoming' && !(task.dueDate > refToday && !done)) {
        return false;
      }
      if (filter === 'completed' || filter === 'Completed') {
        if (!done) return false;
      }
      if (filter === 'todo' || filter === 'To Do') {
        if (status !== 'To Do') return false;
      }
      if (filter === 'in-progress' || filter === 'In Progress') {
        if (status !== 'In Progress') return false;
      }
      if (filter === 'high' && normalizePriority(task.priority) !== 'High') {
        return false;
      }

      if (priorityFilter && priorityFilter !== 'all') {
        if (normalizePriority(task.priority) !== normalizePriority(priorityFilter)) {
          return false;
        }
      }

      if (projectId) {
        if (String(task.projectId || '') !== String(projectId)) {
          return false;
        }
      }

      if (category && task.category !== category) {
        return false;
      }

      if (search) {
        const titleMatch = (task.title || '').toLowerCase().includes(search);
        const descMatch = (task.description || '').toLowerCase().includes(search);
        if (!titleMatch && !descMatch) {
          return false;
        }
      }

      return true;
    });

    return filtered.slice().sort(function (a, b) {
      if (sort === 'priority') {
        const diff = (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0);
        if (diff !== 0) return diff;
        if (a.dueDate !== b.dueDate) return a.dueDate < b.dueDate ? -1 : 1;
        return (b.createdAt || 0) - (a.createdAt || 0);
      }

      if (sort === 'recent') {
        return (b.createdAt || 0) - (a.createdAt || 0);
      }

      if (a.dueDate !== b.dueDate) {
        return a.dueDate < b.dueDate ? -1 : 1;
      }
      const aDone = isTaskCompleted(a);
      const bDone = isTaskCompleted(b);
      if (aDone !== bDone) {
        return aDone ? 1 : -1;
      }
      return (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0);
    });
  }

  function filterProjects(projects, statusFilter, search) {
    const query = typeof search === 'string' ? search.trim().toLowerCase() : '';
    return projects.filter(function (project) {
      if (statusFilter && statusFilter !== 'all' && project.status !== statusFilter) {
        return false;
      }
      if (query) {
        const nameMatch = (project.name || '').toLowerCase().includes(query);
        const descMatch = (project.description || '').toLowerCase().includes(query);
        if (!nameMatch && !descMatch) return false;
      }
      return true;
    });
  }

  const api = {
    PRIORITIES: PRIORITIES,
    TASK_STATUSES: TASK_STATUSES,
    PROJECT_STATUSES: PROJECT_STATUSES,
    CATEGORIES: CATEGORIES,
    PRIORITY_WEIGHT: PRIORITY_WEIGHT,
    getTodayStr: getTodayStr,
    normalizePriority: normalizePriority,
    isTaskCompleted: isTaskCompleted,
    isOverdue: isOverdue,
    validateTaskInput: validateTaskInput,
    validateProjectInput: validateProjectInput,
    computeStats: computeStats,
    filterAndSortTasks: filterAndSortTasks,
    filterProjects: filterProjects,
  };

  global.TaskFlowState = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
