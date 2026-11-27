'use strict';

const express = require('express');
const mongoose = require('mongoose');
const Project = require('../models/Project');
const Task = require('../models/Task');
const { requireAuthApi } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuthApi);

function serializeProject(doc) {
  return {
    id: String(doc._id),
    name: doc.name,
    description: doc.description || '',
    deadline: doc.deadline,
    status: doc.status,
    owner: String(doc.owner),
    createdAt: doc.createdAt ? new Date(doc.createdAt).getTime() : Date.now(),
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).getTime() : Date.now(),
  };
}

router.get('/', async (req, res) => {
  try {
    const projects = await Project.find({ owner: req.session.userId }).sort({ createdAt: -1 });
    return res.json({ projects: projects.map(serializeProject) });
  } catch (err) {
    console.error('Get projects error:', err);
    return res.status(500).json({ error: 'Failed to load projects.' });
  }
});

router.post('/', async (req, res) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    const description = typeof req.body.description === 'string' ? req.body.description.trim() : '';
    const deadline = typeof req.body.deadline === 'string' ? req.body.deadline.trim() : '';
    const status = Project.STATUSES.includes(req.body.status) ? req.body.status : 'In Progress';

    if (!name) {
      return res.status(400).json({ error: 'Project name is required.' });
    }
    if (!deadline || !/^\d{4}-\d{2}-\d{2}$/.test(deadline)) {
      return res.status(400).json({ error: 'Please provide a valid project deadline (YYYY-MM-DD).' });
    }

    const project = await Project.create({
      name,
      description,
      deadline,
      status,
      owner: req.session.userId,
    });

    return res.status(201).json({ project: serializeProject(project) });
  } catch (err) {
    if (err && err.name === 'ValidationError') {
      const firstErr = Object.values(err.errors)[0];
      return res.status(400).json({ error: firstErr ? firstErr.message : 'Invalid project data.' });
    }
    console.error('Create project error:', err);
    return res.status(500).json({ error: 'Failed to create project.' });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid project ID.' });
    }

    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    const description = typeof req.body.description === 'string' ? req.body.description.trim() : '';
    const deadline = typeof req.body.deadline === 'string' ? req.body.deadline.trim() : '';
    const status = Project.STATUSES.includes(req.body.status) ? req.body.status : 'In Progress';

    if (!name) {
      return res.status(400).json({ error: 'Project name is required.' });
    }
    if (!deadline || !/^\d{4}-\d{2}-\d{2}$/.test(deadline)) {
      return res.status(400).json({ error: 'Please provide a valid project deadline (YYYY-MM-DD).' });
    }

    const updated = await Project.findOneAndUpdate(
      { _id: id, owner: req.session.userId },
      { name, description, deadline, status },
      { new: true, runValidators: true }
    );

    if (!updated) {
      return res.status(404).json({ error: 'Project not found.' });
    }

    return res.json({ project: serializeProject(updated) });
  } catch (err) {
    if (err && err.name === 'ValidationError') {
      const firstErr = Object.values(err.errors)[0];
      return res.status(400).json({ error: firstErr ? firstErr.message : 'Invalid project data.' });
    }
    console.error('Update project error:', err);
    return res.status(500).json({ error: 'Failed to update project.' });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid project ID.' });
    }

    const deleted = await Project.findOneAndDelete({ _id: id, owner: req.session.userId });
    if (!deleted) {
      return res.status(404).json({ error: 'Project not found.' });
    }

    // Detach tasks that referenced this project
    await Task.updateMany(
      { owner: req.session.userId, projectId: deleted._id },
      { $set: { projectId: null } }
    );

    return res.json({ message: 'Project deleted.', id: String(deleted._id) });
  } catch (err) {
    console.error('Delete project error:', err);
    return res.status(500).json({ error: 'Failed to delete project.' });
  }
});

module.exports = router;
