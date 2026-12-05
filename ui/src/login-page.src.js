// The login page volunteers see first, in the same look as the other pages. One shared password opens the upload form.
// The email is only checked to look like an email address; there is no list of people.
// Note: this is a front door only. The upload form's own link still opens without the code.
const ACCESS_CODE = 'byt-den-har-koden'; // Change this to your own code before you share the link.
const FORM_URL = '/form/matmissionen';

const item = $input.first().json || {};
const sent = item.body && typeof item.body.code === 'string' ? item.body.code.trim() : null;
const email = item.body && typeof item.body.email === 'string' ? item.body.email.trim() : '';
const ok = sent !== null && sent === ACCESS_CODE && /^\S+@\S+\.\S+$/.test(email);
const wrong = sent !== null && !ok;
const reset = !!(item.query && item.query.reset);
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const T = (svText, enText) => `<span class="sv">${esc(svText)}</span><span class="en">${esc(enText)}</span>`;

const body = ok
  ? `<h1>${T('Välkommen', 'Welcome')}</h1>
<p>${T('Koden stämmer. Du skickas vidare till formuläret.', 'The code is right. You are being sent to the form.')}</p>
<a class="b k" id="go" href="${FORM_URL}">${T('Lägg till en faktura', 'Add an invoice')}</a>
<script>try{window.top.location.replace(${JSON.stringify(FORM_URL)});}catch(e){}</script>`
  : reset
  ? `<h1>${T('Glömt lösenordet?', 'Forgot the password?')}</h1>
<p>${T('Lösenordet är gemensamt för alla volontärer och kan inte återställas här. Be din samordnare på Matmissionen om det.', 'The password is shared by all volunteers and cannot be reset here. Ask your coordinator at Matmissionen for it.')}</p>
<a class="b k" href="?">${T('Tillbaka till inloggningen', 'Back to log in')}</a>`
  : `<h1>${T('Logga in', 'Log in')}</h1>
<p>${T('Logga in med din e-post och lösenordet du har fått av Matmissionen.', 'Log in with your email and the password you got from Matmissionen.')}</p>
${wrong ? `<div class="o" role="alert"><b>${T('Fel e-post eller lösenord. Försök igen.', 'Wrong email or password. Please try again.')}</b></div>` : ''}
<form method="POST" action="">
<label class="f" for="email">${T('E-post', 'Email')}</label>
<input class="i" id="email" name="email" type="email" autocomplete="username" value="${esc(email)}" required autofocus>
<label class="f" for="code">${T('Lösenord', 'Password')}</label>
<input class="i" id="code" name="code" type="password" autocomplete="current-password" required>
<button class="b k" type="submit">${T('Logga in', 'Log in')}</button>
<a class="b" href="?reset=1">${T('Glömt lösenordet?', 'Forgot the password?')}</a>
</form>`;

const html = `<!DOCTYPE html><html lang="sv" data-lang="sv"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Logga in / Log in</title>
__HEAD_SCRIPT__
__FONTS__
<style>__VARS____PAGE_CSS____LANG_CSS__
.c{max-width:460px}.f{display:block;font-weight:600;margin:16px 0 6px}
.i{display:block;width:100%;font:600 17px/1.3 var(--u);padding:12px;border:1.5px solid var(--ink);border-radius:4px;background:var(--paper);color:var(--ink)}
.i:focus{outline:2.5px solid var(--orange);outline-offset:1px}</style></head><body><header class="h"><img src="__LOGO_DATA_URI__" alt="Matmissionen"><b>${T('Fakturakontroll', 'Invoice check')}</b>__LANG_SWITCH__</header><main class="c">
${body}
</main>__THEME_JS____LANG_JS__</body></html>`;
return [{ json: { html, ok } }];
