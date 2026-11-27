'use strict';

const express = require('express');
const mongoose = require('mongoose');
const Task = require('../models/Task');
const Project = require('../models/Project');
const { requireAuthApi } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuthApi);

function normalizePriority(value) {
  if (typeof value !== 'string') return 'Medium';
  const lower = value.trim().toLowerCase();
  if (lower === 'high') return 'High';
  if (lower === 'low') return 'Low';
  if (lower === 'medium') return 'Medium';
  return null;
}

function normalizeStatus(value, completedFlag) {
  if (typeof value === 'string' && Task.STATUSES.includes(value.trim())) {
    return value.trim();
  }
  if (typeof completedFlag === 'boolean') {
    return completedFlag ? 'Completed' : 'To Do';
  }
  return null;
}

function serializeTask(doc) {
  return {
    id: String(doc._id),
    title: doc.title,
    description: doc.description || '',
    dueDate: doc.dueDate,
    priority: doc.priority,
    status: doc.status,
    completed: doc.status === 'Completed',
    category: doc.category || 'Study',
    projectId: doc.projectId ? String(doc.projectId) : null,
    owner: String(doc.owner),
    createdAt: doc.createdAt ? new Date(doc.createdAt).getTime() : Date.now(),
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).getTime() : Date.now(),
  };
}

async function resolveOwnedProjectId(projectId, userId) {
  if (!projectId) return null;
  if (!mongoose.Types.ObjectId.isValid(projectId)) {
    throw Object.assign(new Error('Invalid project ID.'), { statusCode: 400 });
  }
  const project = await Project.findOne({ _id: projectId, owner: userId }).select('_id');
  if (!project) {
    throw Object.assign(new Error('Selected project was not found.'), { statusCode: 404 });
  }
  return project._id;
}

router.get('/', async (req, res) => {
  try {
    const query = { owner: req.session.userId };
    if (req.query.status && Task.STATUSES.includes(req.query.status)) {
      query.status = req.query.status;
    }
    if (req.query.priority) {
      const p = normalizePriority(req.query.priority);
      if (p) query.priority = p;
    }
    if (req.query.projectId && mongoose.Types.ObjectId.isValid(req.query.projectId)) {
      query.projectId = req.query.projectId;
    }

    const tasks = await Task.find(query).sort({ createdAt: -1 });
    return res.json({ tasks: tasks.map(serializeTask) });
  } catch (err) {
    console.error('Get tasks error:', err);
    return res.status(500).json({ error: 'Failed to load tasks.' });
  }
});

router.post('/', async (req, res) => {
  try {
    const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
    const description = typeof req.body.description === 'string' ? req.body.description.trim() : '';
    const dueDate = typeof req.body.dueDate === 'string' ? req.body.dueDate.trim() : '';
    const priority = normalizePriority(req.body.priority || 'Medium');
    const status = normalizeStatus(req.body.status, req.body.completed) || 'To Do';
    const category = Task.CATEGORIES.includes(req.body.category) ? req.body.category : 'Study';

    if (!title) {
      return res.status(400).json({ error: 'Task title is required.' });
    }
    if (!dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
      return res.status(400).json({ error: 'Please select a valid due date (YYYY-MM-DD).' });
    }
    if (!priority) {
      return res.status(400).json({ error: 'Priority must be Low, Medium, or High.' });
    }

    const projectId = await resolveOwnedProjectId(req.body.projectId, req.session.userId);

    const task = await Task.create({
      title,
      description,
      dueDate,
      priority,
      status,
      category,
      projectId,
      owner: req.session.userId,
    });

    return res.status(201).json({ task: serializeTask(task) });
  } catch (err) {
    if (err && err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    if (err && err.name === 'ValidationError') {
      const firstErr = Object.values(err.errors)[0];
      return res.status(400).json({ error: firstErr ? firstErr.message : 'Invalid task data.' });
    }
    console.error('Create task error:', err);
    return res.status(500).json({ error: 'Failed to create task.' });
  }
});

async function handleUpdateTask(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid task ID.' });
    }

    const updates = {};

    if (req.body.title !== undefined) {
      const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
      if (!title) return res.status(400).json({ error: 'Task title is required.' });
      updates.title = title;
    }

    if (req.body.description !== undefined) {
      updates.description =
        typeof req.body.description === 'string' ? req.body.description.trim() : '';
    }

    if (req.body.dueDate !== undefined) {
      const dueDate = typeof req.body.dueDate === 'string' ? req.body.dueDate.trim() : '';
      if (!dueDate || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
        return res.status(400).json({ error: 'Please select a valid due date (YYYY-MM-DD).' });
      }
      updates.dueDate = dueDate;
    }

    if (req.body.priority !== undefined) {
      const priority = normalizePriority(req.body.priority);
      if (!priority) {
        return res.status(400).json({ error: 'Priority must be Low, Medium, or High.' });
      }
      updates.priority = priority;
    }

    if (req.body.status !== undefined || req.body.completed !== undefined) {
      const status = normalizeStatus(req.body.status, req.body.completed);
      if (!status) {
        return res.status(400).json({ error: 'Status must be To Do, In Progress, or Completed.' });
      }
      updates.status = status;
    }

    if (req.body.category !== undefined) {
      if (!Task.CATEGORIES.includes(req.body.category)) {
        return res.status(400).json({ error: 'Invalid category.' });
      }
      updates.category = req.body.category;
    }

    if (req.body.projectId !== undefined) {
      updates.projectId = await resolveOwnedProjectId(req.body.projectId, req.session.userId);
    }

    const updated = await Task.findOneAndUpdate(
      { _id: id, owner: req.session.userId },
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (!updated) {
      return res.status(404).json({ error: 'Task not found.' });
    }

    return res.json({ task: serializeTask(updated) });
  } catch (err) {
    if (err && err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    if (err && err.name === 'ValidationError') {
      const firstErr = Object.values(err.errors)[0];
      return res.status(400).json({ error: firstErr ? firstErr.message : 'Invalid task update.' });
    }
    console.error('Update task error:', err);
    return res.status(500).json({ error: 'Failed to update task.' });
  }
}

router.put('/:id', handleUpdateTask);
router.patch('/:id', handleUpdateTask);

router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid task ID.' });
    }

    const deleted = await Task.findOneAndDelete({ _id: id, owner: req.session.userId });
    if (!deleted) {
      return res.status(404).json({ error: 'Task not found.' });
    }

    return res.json({ message: 'Task deleted.', id: String(deleted._id) });
  } catch (err) {
    console.error('Delete task error:', err);
    return res.status(500).json({ error: 'Failed to delete task.' });
  }
});

module.exports = router;
