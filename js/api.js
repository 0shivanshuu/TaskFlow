/**
 * REST API client for TaskFlow (Auth, Projects CRUD, Tasks CRUD).
 */
(function (global) {
  'use strict';

  async function request(url, options) {
    const opts = Object.assign(
      {
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
      },
      options || {}
    );

    const res = await fetch(url, opts);
    if (res.status === 401) {
      window.location.href = '/login';
      throw new Error('Authentication required.');
    }

    const data = await res.json().catch(function () {
      return {};
    });

    if (!res.ok) {
      throw new Error(data.error || 'Request failed (' + res.status + ').');
    }

    return data;
  }

  const api = {
    getMe: function () {
      return request('/api/auth/me');
    },
    logout: function () {
      return request('/api/auth/logout', { method: 'POST' });
    },

    getProjects: function () {
      return request('/api/projects');
    },
    createProject: function (payload) {
      return request('/api/projects', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    updateProject: function (id, payload) {
      return request('/api/projects/' + encodeURIComponent(id), {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    },
    deleteProject: function (id) {
      return request('/api/projects/' + encodeURIComponent(id), {
        method: 'DELETE',
      });
    },

    getTasks: function () {
      return request('/api/tasks');
    },
    createTask: function (payload) {
      return request('/api/tasks', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    updateTask: function (id, payload) {
      return request('/api/tasks/' + encodeURIComponent(id), {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    },
    patchTask: function (id, payload) {
      return request('/api/tasks/' + encodeURIComponent(id), {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    },
    deleteTask: function (id) {
      return request('/api/tasks/' + encodeURIComponent(id), {
        method: 'DELETE',
      });
    },
  };

  global.TaskFlowAPI = api;
})(typeof window !== 'undefined' ? window : globalThis);
