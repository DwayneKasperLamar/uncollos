// The page the "reset your password" email opens. Supabase sends the person here with a short-lived key after the "#";
// this page uses that key once, to set the new password, and then clears it from the address bar.
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const back = new URLSearchParams(location.hash.replace(/^#/, ''));
  const asked = new URLSearchParams(location.search);
  const key = back.get('access_token');
  const problem = back.get('error_description') || asked.get('error_description');
  history.replaceState(null, '', location.pathname);
  const say = (text, good) => { $('msg').textContent = text; $('msg').className = good ? 'good' : ''; };
  const stop = (title, line) => { $('title').textContent = title; $('line').textContent = line; $('form').hidden = true; };

  if (problem || !key || back.get('type') !== 'recovery') {
    stop('This link does not work', 'It may have expired or been used already. In the app, tap "Forgot password?" to get a new one.');
    return;
  }
  $('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const pw = $('pw').value;
    if (pw.length < 8) { say('Use at least 8 characters.'); return; }
    if (pw !== $('pw2').value) { say('The two passwords are not the same.'); return; }
    $('go').disabled = true; say('');
    try {
      const config = await (await fetch('/v1/auth/config')).json();
      const res = await fetch(`${config.url}/auth/v1/user`, {
        method: 'PUT', headers: { apikey: config.anonKey, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ password: pw }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        say(data.error_code === 'weak_password' ? 'Choose a longer or less common password.'
          : data.error_code === 'same_password' ? 'Choose a password you have not used before.'
          : data.msg || 'The password could not be changed. Ask for a new link and try again.');
        $('go').disabled = false;
        return;
      }
      stop('Password changed', 'Go back to Uncollos and log in with your new password.');
    } catch {
      say('You seem to be offline. Check your connection and try again.');
      $('go').disabled = false;
    }
  });
})();
