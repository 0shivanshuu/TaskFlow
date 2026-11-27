/**
 * UI preference persistence (sidebar collapse state).
 * Task and project data are persisted in MongoDB via the backend API.
 */
(function (global) {
  'use strict';

  const SIDEBAR_KEY = 'taskflow_sidebar_collapsed_v1';

  function getStorage(customStorage) {
    if (customStorage) return customStorage;
    if (typeof global.localStorage !== 'undefined') return global.localStorage;
    return null;
  }

  function loadSidebarCollapsed(customStorage) {
    const store = getStorage(customStorage);
    if (!store) return false;
    try {
      return store.getItem(SIDEBAR_KEY) === 'true';
    } catch (_err) {
      return false;
    }
  }

  function saveSidebarCollapsed(collapsed, customStorage) {
    const store = getStorage(customStorage);
    if (!store) return;
    try {
      store.setItem(SIDEBAR_KEY, collapsed ? 'true' : 'false');
    } catch (_err) {
      // Ignore UI preference storage errors
    }
  }

  const api = {
    loadSidebarCollapsed: loadSidebarCollapsed,
    saveSidebarCollapsed: saveSidebarCollapsed,
  };

  global.TaskFlowStorage = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
