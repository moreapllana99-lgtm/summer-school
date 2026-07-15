/**
 * BuildAI Auth — complete Supabase authentication system.
 * ───────────────────────────────────────────
 * Dependencies (loaded before this file):
 *   - Supabase JS SDK (CDN)
 *   - auth/supabase.js   (client config)
 *   - auth/auth.css      (styles)
 * ───────────────────────────────────────────
 */

(function () {
  'use strict';

  /* ────────────────────────────────────────
     Bootstrap
     ──────────────────────────────────────── */
  var sb = window.__BUILDAI_SUPABASE__;
  if (!sb) {
    console.error('BuildAI auth: Supabase client not found. Load auth/supabase.js first.');
    return;
  }

  /* ────────────────────────────────────────
     Consts
     ──────────────────────────────────────── */
  var PROTECTED_HASHES = ['#dashboard'];
  var HOME_HASH        = '#home';
  var DASHBOARD_HASH   = '#dashboard';

  /* ────────────────────────────────────────
     DOM refs (cached lazily, populated on DOMContentLoaded)
     ──────────────────────────────────────── */
  var d = {};
  function cacheDom() {
    d.loginOverlay    = document.getElementById('modal-login');
    d.registerOverlay = document.getElementById('modal-register');
    d.resetOverlay    = document.getElementById('modal-reset');
    d.toast           = document.getElementById('toast');
    d.navLogin        = document.getElementById('nav-login-btn');
    d.navRegister     = document.getElementById('nav-register-btn');
  }

  /* ────────────────────────────────────────
     Sanitise
     ──────────────────────────────────────── */
  function sanitise(str) {
    return String(str || '').replace(/[<>]/g, '').trim();
  }
  function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }

  /* ────────────────────────────────────────
     Password strength (0–4)
     ──────────────────────────────────────── */
  function passwordStrength(pw) {
    var score = 0;
    if (pw.length >= 6)  score++;
    if (pw.length >= 10) score++;
    if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
    if (/[0-9]/.test(pw))  score++;
    if (/[^A-Za-z0-9]/.test(pw)) score++;
    return Math.min(score, 4);
  }
  var strengthLabels = ['Very weak', 'Weak', 'Fair', 'Strong', 'Very strong'];
  var strengthColors = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#10b981'];

  /* ────────────────────────────────────────
     Toast
     ──────────────────────────────────────── */
  function toast(msg, isError) {
    var t = d.toast;
    if (!t) return;
    t.textContent = msg;
    t.className = 'toast' + (isError ? ' error' : '') + ' show';
    clearTimeout(t._tid);
    t._tid = setTimeout(function () { t.classList.remove('show'); }, 4000);
  }

  /* ────────────────────────────────────────
     Modals
     ──────────────────────────────────────── */
  function openModal(ov) {
    if (!ov) return;
    ov.classList.add('open');
    ov.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }
  function closeModal(ov) {
    if (!ov) return;
    ov.classList.remove('open');
    ov.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }
  function closeAll() {
    [d.loginOverlay, d.registerOverlay, d.resetOverlay].forEach(function (m) {
      closeModal(m);
    });
  }

  /* ────────────────────────────────────────
     Field errors
     ──────────────────────────────────────── */
  function fieldErr(id, msg) {
    var el = document.getElementById(id);
    if (!el) return;
    if (msg) {
      el.classList.add('error');
      var err = el.querySelector('.auth-error');
      if (err) err.textContent = msg;
    } else {
      el.classList.remove('error');
    }
  }
  function clearFieldErrors() {
    [
      'login-email-field','login-password-field',
      'reg-name-field','reg-email-field','reg-password-field','reg-confirm-field',
      'reset-email-field'
    ].forEach(function (id) { fieldErr(id, ''); });
  }

  /* ────────────────────────────────────────
     Loading state
     ──────────────────────────────────────── */
  function setLoading(btn, loading) {
    if (!btn) return;
    btn.disabled = loading;
    if (loading) {
      if (!btn.dataset.orig) btn.dataset.orig = btn.innerHTML;
      btn.innerHTML = '<span class="auth-spinner"></span>Please wait...';
    } else {
      btn.innerHTML = btn.dataset.orig || btn.innerHTML;
    }
  }

  /* ────────────────────────────────────────
     Ensure profile exists (idempotent upsert)
     Called after login / on session restore.
     ──────────────────────────────────────── */
  function ensureProfile(user) {
    if (!user) return;
    sb.from('profiles')
      .select('id')
      .eq('id', user.id)
      .maybeSingle()
      .then(function (res) {
        if (res.error) {
          console.error('BuildAI auth: profile check failed', res.error);
          return;
        }
        if (!res.data) {
          /* Profile missing — create it */
          sb.from('profiles').insert({
            id:         user.id,
            full_name:  sanitise(user.user_metadata.full_name || ''),
            email:      user.email || '',
            avatar_url: user.user_metadata.avatar_url || null
          }).then(function (ins) {
            if (ins.error) {
              console.error('BuildAI auth: profile insert failed', ins.error);
            }
          });
        }
      });
  }

  /* ────────────────────────────────────────
     Nav state
     ──────────────────────────────────────── */
  function updateNav(user) {
    var nl = d.navLogin, nr = d.navRegister;
    if (!nl || !nr) return;

    if (user) {
      nl.textContent = sanitise(user.user_metadata.full_name || user.email || 'Account');
      nl.href = DASHBOARD_HASH;
      nl.classList.add('logged-in');
      nr.style.display = 'none';
    } else {
      nl.textContent = 'Login';
      nl.href = '#';
      nl.classList.remove('logged-in');
      nr.style.display = '';
    }
  }

  /* ────────────────────────────────────────
     Auth guard — redirect if needed
     ──────────────────────────────────────── */
  function guard(user) {
    var hash = window.location.hash || HOME_HASH;

    if (user && (hash === '#login' || hash === '#register')) {
      /* Already logged in — skip auth pages */
      window.location.hash = DASHBOARD_HASH;
      return;
    }

    if (!user && PROTECTED_HASHES.indexOf(hash) !== -1) {
      /* Not logged in — bounce to home */
      toast('Please sign in to access that page.', true);
      window.location.hash = HOME_HASH;
      return;
    }
  }

  /* ────────────────────────────────────────
     SIGN UP
     ──────────────────────────────────────── */
  function initRegister() {
    var form   = document.getElementById('registerForm');
    var btn    = document.getElementById('register-btn');
    var pw     = document.getElementById('reg-password');
    var bar    = document.querySelector('#registerForm .strength-bar');
    var slabel = document.querySelector('#registerForm .strength-label');

    if (!form) return;

    /* Password strength on input */
    if (pw && bar && slabel) {
      pw.addEventListener('input', function () {
        var s = passwordStrength(pw.value);
        bar.style.width = ((s / 4) * 100) + '%';
        bar.style.background = strengthColors[s];
        slabel.textContent = strengthLabels[s];
        slabel.style.color = strengthColors[s];
      });
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      clearFieldErrors();

      var name    = sanitise(document.getElementById('reg-name').value);
      var email   = sanitise(document.getElementById('reg-email').value);
      var pass    = document.getElementById('reg-password').value;
      var confirm = document.getElementById('reg-confirm').value;

      var ok = true;
      if (!name)                       { fieldErr('reg-name-field', 'Full name is required.'); ok = false; }
      if (!email)                      { fieldErr('reg-email-field', 'Email is required.'); ok = false; }
      else if (!isValidEmail(email))   { fieldErr('reg-email-field', 'Enter a valid email address.'); ok = false; }
      if (pass.length < 6)             { fieldErr('reg-password-field', 'Password must be at least 6 characters.'); ok = false; }
      if (pass !== confirm)            { fieldErr('reg-confirm-field', 'Passwords do not match.'); ok = false; }
      if (!ok) return;

      setLoading(btn, true);

      sb.auth.signUp({
        email: email,
        password: pass,
        options: { data: { full_name: name } }
      }).then(function (res) {
        setLoading(btn, false);

        if (res.error) {
          /* Handle known Supabase error codes */
          var msg = res.error.message || 'Registration failed.';
          if (res.error.status === 429) {
            msg = 'Too many attempts. Please wait a moment and try again.';
          }
          toast(msg, true);

          if (msg.toLowerCase().indexOf('email') !== -1) {
            fieldErr('reg-email-field', msg);
          }
          return;
        }

        /* identities empty = already registered */
        if (res.data.user && res.data.user.identities &&
            res.data.user.identities.length === 0) {
          toast('An account with this email already exists. Please sign in.', true);
          fieldErr('reg-email-field', 'Email already registered.');
          return;
        }

        toast('Account created! Check your email to confirm, then sign in.');
        form.reset();
        if (bar) { bar.style.width = '0%'; bar.style.background = ''; }
        if (slabel) { slabel.textContent = ''; slabel.style.color = ''; }
        closeModal(d.registerOverlay);

      }).catch(function (err) {
        setLoading(btn, false);
        toast('Network error. Please check your connection and try again.', true);
        console.error('BuildAI auth: signUp error', err);
      });
    });
  }

  /* ────────────────────────────────────────
     SIGN IN
     ──────────────────────────────────────── */
  function initLogin() {
    var form = document.getElementById('loginForm');
    var btn  = document.getElementById('login-btn');
    if (!form) return;

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      clearFieldErrors();

      var email = sanitise(document.getElementById('login-email').value);
      var pass  = document.getElementById('login-password').value;

      var ok = true;
      if (!email)                      { fieldErr('login-email-field', 'Email is required.'); ok = false; }
      else if (!isValidEmail(email))   { fieldErr('login-email-field', 'Enter a valid email address.'); ok = false; }
      if (!pass)                       { fieldErr('login-password-field', 'Password is required.'); ok = false; }
      if (!ok) return;

      setLoading(btn, true);

      sb.auth.signInWithPassword({ email: email, password: pass })
        .then(function (res) {
          setLoading(btn, false);

          if (res.error) {
            var msg = res.error.message || 'Sign in failed.';
            if (res.error.status === 400) {
              msg = 'Invalid email or password. Please try again.';
            }
            toast(msg, true);
            return;
          }

          toast('Signed in successfully!');
          form.reset();
          closeModal(d.loginOverlay);
          ensureProfile(res.data.user);

          /* Redirect to dashboard */
          window.location.hash = DASHBOARD_HASH;

        }).catch(function (err) {
          setLoading(btn, false);
          toast('Network error. Please check your connection and try again.', true);
          console.error('BuildAI auth: signIn error', err);
        });
    });
  }

  /* ────────────────────────────────────────
     SIGN OUT
     ──────────────────────────────────────── */
  function signOut() {
    sb.auth.signOut().then(function (res) {
      if (res.error) {
        toast('Failed to sign out. Please try again.', true);
        return;
      }
      window.location.hash = HOME_HASH;
      window.location.reload();
    }).catch(function () {
      /* Best-effort: clear local session and reload */
      window.location.hash = HOME_HASH;
      window.location.reload();
    });
  }

  /* ────────────────────────────────────────
     FORGOT PASSWORD
     ──────────────────────────────────────── */
  function initReset() {
    var form = document.getElementById('resetForm');
    var btn  = document.getElementById('reset-btn');
    if (!form) return;

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      clearFieldErrors();

      var email = sanitise(document.getElementById('reset-email').value);
      if (!email) {
        fieldErr('reset-email-field', 'Email is required.');
        return;
      }
      if (!isValidEmail(email)) {
        fieldErr('reset-email-field', 'Enter a valid email address.');
        return;
      }

      setLoading(btn, true);

      sb.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin + window.location.pathname + '#home'
      }).then(function (res) {
        setLoading(btn, false);
        if (res.error) {
          toast(res.error.message, true);
          return;
        }
        toast('Password reset link sent. Check your email.');
        form.reset();
        closeModal(d.resetOverlay);
      }).catch(function () {
        setLoading(btn, false);
        toast('Network error. Please try again.', true);
      });
    });
  }

  /* ────────────────────────────────────────
     Password visibility toggle
     ──────────────────────────────────────── */
  function initEyeToggles() {
    document.querySelectorAll('.auth-eye').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var input = this.parentElement.querySelector('input');
        if (!input) return;
        var isPassword = input.type === 'password';
        input.type = isPassword ? 'text' : 'password';

        /* Swap SVG: eye vs eye-off */
        var svg = this.querySelector('svg');
        if (svg && isPassword) {
          /* Show eye-off */
          svg.innerHTML = '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"/>';
        } else if (svg) {
          /* Show eye */
          svg.innerHTML = '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"/>';
        }
      });
    });
  }

  /* ────────────────────────────────────────
     Modal navigation
     ──────────────────────────────────────── */
  function initModalNav() {
    /* Nav buttons → open modals */
    if (d.navLogin) {
      d.navLogin.addEventListener('click', function (e) {
        if (this.classList.contains('logged-in')) return; /* handled by signOut */
        e.preventDefault();
        closeAll(); openModal(d.loginOverlay);
      });
    }
    if (d.navRegister) {
      d.navRegister.addEventListener('click', function (e) {
        e.preventDefault();
        closeAll(); openModal(d.registerOverlay);
      });
    }

    /* Switch between modals */
    var switchToRegister = document.getElementById('switch-to-register');
    var switchToLogin    = document.getElementById('switch-to-login');
    var forgotLink       = document.getElementById('forgot-password-link');
    var backToLogin      = document.getElementById('back-to-login');

    if (switchToRegister) {
      switchToRegister.addEventListener('click', function (e) {
        e.preventDefault();
        closeModal(d.loginOverlay);
        openModal(d.registerOverlay);
      });
    }
    if (switchToLogin) {
      switchToLogin.addEventListener('click', function (e) {
        e.preventDefault();
        closeModal(d.registerOverlay);
        openModal(d.loginOverlay);
      });
    }
    if (forgotLink) {
      forgotLink.addEventListener('click', function (e) {
        e.preventDefault();
        closeModal(d.loginOverlay);
        openModal(d.resetOverlay);
      });
    }
    if (backToLogin) {
      backToLogin.addEventListener('click', function (e) {
        e.preventDefault();
        closeModal(d.resetOverlay);
        openModal(d.loginOverlay);
      });
    }

    /* Close: X button, overlay click, Escape */
    document.querySelectorAll('.auth-close').forEach(function (btn) {
      btn.addEventListener('click', closeAll);
    });
    document.querySelectorAll('.auth-overlay').forEach(function (ov) {
      ov.addEventListener('click', function (e) {
        if (e.target === ov) closeAll();
      });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeAll();
    });
  }

  /* ────────────────────────────────────────
     Auth state listener
     ──────────────────────────────────────── */
  function initStateListener() {
    sb.auth.onAuthStateChange(function (event, session) {
      var user = session ? session.user : null;

      switch (event) {
        case 'SIGNED_IN':
          updateNav(user);
          ensureProfile(user);
          guard(user);
          break;

        case 'SIGNED_OUT':
          updateNav(null);
          guard(null);
          break;

        case 'TOKEN_REFRESHED':
          /* Session still valid — keep profile in sync */
          updateNav(user);
          break;

        case 'USER_UPDATED':
          updateNav(user);
          break;

        default:
          updateNav(user);
      }
    });
  }

  /* ────────────────────────────────────────
     Initial session check
     ──────────────────────────────────────── */
  function initSession() {
    sb.auth.getSession().then(function (res) {
      var user = res.data.session ? res.data.session.user : null;
      updateNav(user);
      if (user) ensureProfile(user);
      guard(user);
    }).catch(function (err) {
      console.error('BuildAI auth: session check failed', err);
    });
  }

  /* ────────────────────────────────────────
     Logout delegation
     ──────────────────────────────────────── */
  function initLogout() {
    /* Listen for clicks on dynamically-created logout buttons
       or the nav button when it's in logged-in state */
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (t.closest && t.closest('[data-action="logout"]')) {
        e.preventDefault();
        signOut();
      }
    });
  }

  /* ────────────────────────────────────────
     Hash-based guard (on manual navigation)
     ──────────────────────────────────────── */
  function initHashGuard() {
    window.addEventListener('hashchange', function () {
      sb.auth.getSession().then(function (res) {
        guard(res.data.session ? res.data.session.user : null);
      });
    });
  }

  /* ────────────────────────────────────────
     Boot
     ──────────────────────────────────────── */
  document.addEventListener('DOMContentLoaded', function () {
    cacheDom();
    initStateListener();
    initSession();
    initRegister();
    initLogin();
    initReset();
    initEyeToggles();
    initModalNav();
    initLogout();
    initHashGuard();

    console.log('BuildAI auth: ready');
  });

})();
