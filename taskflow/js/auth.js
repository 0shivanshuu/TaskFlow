/**
 * Client-side authentication handler for login.html and signup.html.
 */
(function () {
  'use strict';

  function setFieldError(inputId, errorId, message) {
    const input = document.getElementById(inputId);
    const err = document.getElementById(errorId);
    if (input) input.classList.toggle('is-invalid', Boolean(message));
    if (err) {
      err.textContent = message || '';
      err.classList.toggle('hidden', !message);
    }
  }

  function showBannerError(message) {
    const banner = document.getElementById('auth-error-banner');
    if (!banner) return;
    if (!message) {
      banner.textContent = '';
      banner.classList.add('hidden');
      return;
    }
    banner.textContent = message;
    banner.classList.remove('hidden');
  }

  async function submitAuth(url, payload, button, loadingLabel, defaultLabel) {
    showBannerError('');
    button.disabled = true;
    button.textContent = loadingLabel;

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        showBannerError(data.error || 'Authentication failed. Please try again.');
        button.disabled = false;
        button.textContent = defaultLabel;
        return;
      }

      window.location.href = '/';
    } catch (_err) {
      showBannerError('Unable to connect to the server. Please check your connection.');
      button.disabled = false;
      button.textContent = defaultLabel;
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    const loginForm = document.getElementById('login-form');
    if (loginForm) {
      loginForm.addEventListener('submit', function (e) {
        e.preventDefault();
        const email = document.getElementById('login-email').value.trim();
        const password = document.getElementById('login-password').value;

        let valid = true;
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          setFieldError('login-email', 'login-email-error', 'Please enter a valid email address.');
          valid = false;
        } else {
          setFieldError('login-email', 'login-email-error', '');
        }

        if (!password) {
          setFieldError('login-password', 'login-password-error', 'Please enter your password.');
          valid = false;
        } else {
          setFieldError('login-password', 'login-password-error', '');
        }

        if (!valid) return;

        const btn = document.getElementById('login-submit-btn');
        submitAuth('/api/auth/login', { email, password }, btn, 'Signing in...', 'Log In');
      });
    }

    const signupForm = document.getElementById('signup-form');
    if (signupForm) {
      signupForm.addEventListener('submit', function (e) {
        e.preventDefault();
        const name = document.getElementById('signup-name').value.trim();
        const email = document.getElementById('signup-email').value.trim();
        const password = document.getElementById('signup-password').value;

        let valid = true;
        if (!name) {
          setFieldError('signup-name', 'signup-name-error', 'Please enter your full name.');
          valid = false;
        } else {
          setFieldError('signup-name', 'signup-name-error', '');
        }

        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          setFieldError('signup-email', 'signup-email-error', 'Please enter a valid email address.');
          valid = false;
        } else {
          setFieldError('signup-email', 'signup-email-error', '');
        }

        if (password.length < 6) {
          setFieldError(
            'signup-password',
            'signup-password-error',
            'Password must be at least 6 characters.'
          );
          valid = false;
        } else {
          setFieldError('signup-password', 'signup-password-error', '');
        }

        if (!valid) return;

        const btn = document.getElementById('signup-submit-btn');
        submitAuth(
          '/api/auth/register',
          { name, email, password },
          btn,
          'Creating account...',
          'Create Account'
        );
      });
    }
  });
})();
