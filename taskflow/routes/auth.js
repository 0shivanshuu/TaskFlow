'use strict';

const express = require('express');
const User = require('../models/User');
const { requireAuthApi } = require('../middleware/auth');

const router = express.Router();

function serializeUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
  };
}

router.post('/register', async (req, res) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!name) {
      return res.status(400).json({ error: 'Name is required.' });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const user = await User.create({ name, email, password });

    req.session.userId = String(user._id);
    return req.session.save((err) => {
      if (err) {
        return res.status(500).json({ error: 'Failed to create session.' });
      }
      return res.status(201).json({ user: serializeUser(user) });
    });
  } catch (err) {
    if (err && err.code === 11000) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }
    if (err && err.name === 'ValidationError') {
      const firstErr = Object.values(err.errors)[0];
      return res.status(400).json({ error: firstErr ? firstErr.message : 'Invalid registration input.' });
    }
    console.error('Register error:', err);
    return res.status(500).json({ error: 'Failed to register user.' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const matches = await user.comparePassword(password);
    if (!matches) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    req.session.userId = String(user._id);
    return req.session.save((err) => {
      if (err) {
        return res.status(500).json({ error: 'Failed to initialize session.' });
      }
      return res.json({ user: serializeUser(user) });
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Failed to log in.' });
  }
});

router.post('/logout', (req, res) => {
  if (!req.session) {
    return res.json({ message: 'Logged out.' });
  }
  return req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ error: 'Failed to log out.' });
    }
    res.clearCookie('connect.sid');
    return res.json({ message: 'Logged out.' });
  });
});

router.get('/me', requireAuthApi, async (req, res) => {
  try {
    const user = await User.findById(req.session.userId).select('-password');
    if (!user) {
      return res.status(401).json({ error: 'User session is no longer valid.' });
    }
    return res.json({ user: serializeUser(user) });
  } catch (err) {
    console.error('Auth me error:', err);
    return res.status(500).json({ error: 'Failed to load user profile.' });
  }
});

module.exports = router;
