/**
 * Supabase client configuration.
 * ───────────────────────────────────────────
 * In production, load these from environment
 * variables or a secure backend endpoint.
 * Never commit real keys to version control.
 * ───────────────────────────────────────────
 * Replace the placeholders below with your
 * Supabase project credentials found at:
 * https://supabase.com/dashboard/project/<id>/settings/api
 */
(function (global) {
  'use strict';

  var SUPABASE_URL   = 'https://YOUR-PROJECT-ID.supabase.co';
  var SUPABASE_KEY   = 'your-anon-key-here';

  if (!SUPABASE_URL || SUPABASE_URL.indexOf('YOUR-PROJECT') !== -1) {
    console.warn(
      'BuildAI auth: SUPABASE_URL is not configured.\n' +
      'Edit auth/supabase.js with your actual Supabase project URL and anon key.'
    );
  }

  var client = global.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

  global.__BUILDAI_SUPABASE__ = client;

})(window);
