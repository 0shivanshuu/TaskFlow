'use strict';

require('dotenv').config();

const path = require('path');
const express = require('express');
const session = require('express-session');
const mongoose = require('mongoose');

const authRoutes = require('./routes/auth');
const projectRoutes = require('./routes/projects');
const taskRoutes = require('./routes/tasks');
const { requireAuthPage, redirectIfAuthenticated } = require('./middleware/auth');

function createApp() {
  const app = express();

  app.use(express.json({ limit: '1mb' }));

  app.use(
    session({
      secret: process.env.SESSION_SECRET || 'taskflow-dev-session-secret',
      resave: false,
      saveUninitialized: false,
      cookie: {
        httpOnly: true,
        sameSite: 'lax',
        maxAge: 1000 * 60 * 60 * 24 * 7, // 7 days
      },
    })
  );

  // Public static assets (CSS & frontend JS only; server code & models are never exposed)
  app.use('/css', express.static(path.join(__dirname, 'css')));
  app.use('/js', express.static(path.join(__dirname, 'js')));

  // Auth Pages
  app.get(['/login', '/login.html'], redirectIfAuthenticated, (_req, res) => {
    res.sendFile(path.join(__dirname, 'login.html'));
  });

  app.get(['/signup', '/signup.html'], redirectIfAuthenticated, (_req, res) => {
    res.sendFile(path.join(__dirname, 'signup.html'));
  });

  // Protected Dashboard Page
  app.get(['/', '/index.html'], requireAuthPage, (_req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
  });

  // REST APIs
  app.use('/api/auth', authRoutes);
  app.use('/api/projects', projectRoutes);
  app.use('/api/tasks', taskRoutes);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  return app;
}

async function startServer() {
  const port = Number(process.env.PORT) || 8080;
  const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/taskflow';

  try {
    await mongoose.connect(mongoUri);
    console.log('Connected to MongoDB:', mongoUri);
  } catch (err) {
    console.error('Failed to connect to MongoDB:', err.message);
    process.exit(1);
  }

  const app = createApp();
  const server = app.listen(port, () => {
    console.log(`TaskFlow server running at http://localhost:${port}`);
  });

  return { app, server };
}

if (require.main === module) {
  startServer();
}

module.exports = {
  createApp,
  startServer,
};
