'use strict';

const mongoose = require('mongoose');

const PROJECT_STATUSES = ['In Progress', 'Completed', 'On Hold'];

const projectSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Project name is required'],
      trim: true,
      maxlength: [100, 'Project name cannot exceed 100 characters'],
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Project description cannot exceed 500 characters'],
    },
    deadline: {
      type: String,
      required: [true, 'Project deadline is required'],
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Deadline must be in YYYY-MM-DD format'],
    },
    status: {
      type: String,
      enum: {
        values: PROJECT_STATUSES,
        message: 'Status must be In Progress, Completed, or On Hold',
      },
      default: 'In Progress',
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
  },
  { timestamps: true }
);

projectSchema.statics.STATUSES = PROJECT_STATUSES;

module.exports = mongoose.model('Project', projectSchema);
