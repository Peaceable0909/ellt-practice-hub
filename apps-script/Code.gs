/**
 * ELLTPulse mailer, version 3.
 *
 * A tiny web app that sends the emails ELLTPulse asks it to send (mentor messages, daily
 * reminders, welcome and progress emails) from the Google account that deployed it. See
 * README.md in this folder for the step-by-step set-up.
 *
 * What it will and will not do:
 *  - It only sends when the request carries the shared secret stored in this script's Script
 *    Properties. The secret is never written in this file and is never sent back.
 *  - It only uses MailApp, so Google asks for the narrow "send email as you" permission and
 *    nothing that can read your inbox.
 *  - One recipient per message, at most 20 messages per request, checked against Google's
 *    daily sending limit before anything is sent.
 *  - A message may carry a short "key" (for example "welcome:<student id>"). A key that was
 *    already used in the last 3 days is not sent a second time, so a job that runs twice, or
 *    two browser tabs asking at once, can never email a student twice.
 *
 * Request (POST, JSON):   { "secret": "...", "messages": [ { "to", "subject", "html", "text", "name", "replyTo", "key" } ] }
 * The first version of this script took { "secret", "to": ["a@b.c"], "subject", "html" }; that
 * shape still works.
 * Reply: { ok, version, sent, failed, duplicates, remaining, results: [ { ok } | { ok: true, duplicate: true } | { ok: false, error } ] }
 */

var VERSION = 3;
var MAX_MESSAGES = 20;      // per request
var MAX_SUBJECT = 200;
var MAX_HTML = 200000;      // characters
var MAX_TEXT = 60000;
var DEFAULT_SENDER_NAME = 'ELLTPulse';
var KEY_PREFIX = 'sent:';   // Script Properties that remember which keys were used
var KEY_DAYS = 3;           // how long a key is remembered

// ── Run these from the editor (the Run button), once ─────────────────────────

/** Step 1. Creates the shared secret (only if there is none yet) and prints it in the log. */
function setup() {
  var props = PropertiesService.getScriptProperties();
  var secret = props.getProperty('SHARED_SECRET');
  var created = false;
  if (!secret) {
    secret = newSecret_();
    props.setProperty('SHARED_SECRET', secret);
    created = true;
  }
  Logger.log((created ? 'A new secret was created.' : 'The secret already existed.') +
    '\nCopy this value into APPS_SCRIPT_SECRET in your hosting settings:\n\n' + secret +
    '\n\nThen deploy: Deploy > New deployment > Web app > Execute as: Me, Who has access: Anyone.');
}

/** Replaces the secret. Anything still using the old one stops working at once. */
function rotateSecret() {
  var secret = newSecret_();
  PropertiesService.getScriptProperties().setProperty('SHARED_SECRET', secret);
  Logger.log('The secret was replaced. The old one no longer works.\nNew value for APPS_SCRIPT_SECRET:\n\n' + secret);
}

/** Step 2. Sends one email to yourself. The first run asks you to allow sending; click Allow. */
function sendMeATest() {
  var me = Session.getEffectiveUser().getEmail();
  MailApp.sendEmail({
    to: me,
    subject: 'ELLTPulse mailer test',
    body: 'If you can read this, the ELLTPulse mailer (version ' + VERSION + ') can send email from this account.',
    name: senderName_()
  });
  Logger.log('Sent a test email to ' + me + '. Emails you can still send today: ' + MailApp.getRemainingDailyQuota());
}

// ── The web app ──────────────────────────────────────────────────────────────

/** Opening the address in a browser shows that the script is alive. It shows nothing private. */
function doGet() {
  return json_({ ok: true, service: 'ellt-pulse-mailer', version: VERSION });
}

function doPost(e) {
  var data;
  try {
    data = JSON.parse(e && e.postData && e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: 'bad_json' });
  }
  if (!data || typeof data !== 'object') return json_({ ok: false, error: 'bad_json' });

  var secret = PropertiesService.getScriptProperties().getProperty('SHARED_SECRET');
  if (!secret) return json_({ ok: false, error: 'not_set_up' });
  if (!safeEqual_(String(data.secret || ''), secret)) return json_({ ok: false, error: 'unauthorized' });

  var list = Array.isArray(data.messages) ? data.messages : [{ to: data.to, subject: data.subject, html: data.html, text: data.text, name: data.name, replyTo: data.replyTo }];
  if (!list.length) return json_({ ok: false, error: 'no_messages' });
  if (list.length > MAX_MESSAGES) return json_({ ok: false, error: 'too_many' });

  var remaining = MailApp.getRemainingDailyQuota();
  var claims = claimKeys_(list);     // '' (no key), a claimed key, or 'duplicate'
  var results = [];
  var sent = 0;
  var duplicates = 0;
  var failed = 0;
  var stop = false;

  for (var i = 0; i < list.length; i++) {
    if (claims[i] === 'duplicate') { results.push({ ok: true, duplicate: true }); duplicates++; continue; }
    var m = clean_(list[i]);
    if (m.error) { results.push({ ok: false, error: m.error }); failed++; continue; }
    if (stop || remaining < 1) { results.push({ ok: false, error: 'quota' }); failed++; continue; }
    try {
      MailApp.sendEmail({
        to: m.to,
        subject: m.subject,
        body: m.text,
        htmlBody: m.html,
        name: m.name,
        replyTo: m.replyTo || undefined
      });
      results.push({ ok: true });
      sent++;
      remaining--;
    } catch (err) {
      var quota = /too many times|limit exceeded|quota/i.test(String(err && err.message));
      if (quota) stop = true;
      results.push({ ok: false, error: quota ? 'quota' : 'send_failed' });
      failed++;
    }
  }

  // A key is only kept for an email that really went out, so a failed one can be tried again later.
  var unsent = [];
  for (var j = 0; j < list.length; j++) if (claims[j] && claims[j] !== 'duplicate' && !results[j].ok) unsent.push(claims[j]);
  releaseKeys_(unsent);

  console.log('mailer: sent ' + sent + ', failed ' + failed + ', already sent ' + duplicates + ', remaining quota ' + remaining);
  return json_({ ok: true, version: VERSION, sent: sent, failed: failed, duplicates: duplicates, remaining: remaining, results: results });
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function newSecret_() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
}

/** Compares two strings in the same time however many characters match. */
function safeEqual_(a, b) {
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function isEmail_(v) {
  return typeof v === 'string' && v.length <= 254 && /^[^\s@<>"',;:\\()]+@[^\s@<>"',;:\\()]+\.[^\s@<>"',;:\\()]+$/.test(v);
}

function oneLine_(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function senderName_() {
  return oneLine_(PropertiesService.getScriptProperties().getProperty('SENDER_NAME'), 60) || DEFAULT_SENDER_NAME;
}

/** A message's key, if it has a usable one: short, and only letters, digits and : _ . - */
function keyOf_(raw) {
  return raw && typeof raw.key === 'string' && /^[A-Za-z0-9:_.\-]{1,100}$/.test(raw.key) ? raw.key : '';
}

/**
 * For every message that has a key: says 'duplicate' if the key was used in the last few days, otherwise
 * remembers it (before sending, so two requests at the same moment cannot both pass) and returns it.
 * Messages without a key give ''. The check runs under a lock, and only the check, so sending stays fast.
 */
function claimKeys_(list) {
  var out = [];
  var wanted = false;
  for (var i = 0; i < list.length; i++) if (keyOf_(list[i])) wanted = true;
  if (!wanted) { for (var k = 0; k < list.length; k++) out.push(''); return out; }

  var lock = LockService.getScriptLock();
  var locked = false;
  try { lock.waitLock(8000); locked = true; } catch (err) { /* could not wait: carry on, a rare repeat is better than a lost email */ }
  try {
    var props = PropertiesService.getScriptProperties();
    forgetOldKeys_(props);
    var now = Date.now();
    var span = KEY_DAYS * 86400000;
    for (var j = 0; j < list.length; j++) {
      var key = keyOf_(list[j]);
      if (!key) { out.push(''); continue; }
      var before = Number(props.getProperty(KEY_PREFIX + key));
      if (before && now - before < span) { out.push('duplicate'); continue; }
      props.setProperty(KEY_PREFIX + key, String(now));
      out.push(key);
    }
  } finally {
    if (locked) lock.releaseLock();
  }
  return out;
}

function releaseKeys_(keys) {
  if (!keys.length) return;
  var props = PropertiesService.getScriptProperties();
  for (var i = 0; i < keys.length; i++) props.deleteProperty(KEY_PREFIX + keys[i]);
}

/** Once a day, removes keys older than KEY_DAYS so the script's small storage never fills up. */
function forgetOldKeys_(props) {
  var now = Date.now();
  if (now - Number(props.getProperty('KEYS_CLEANED_AT') || 0) < 86400000) return;
  var all = props.getProperties();
  for (var name in all) {
    if (name.indexOf(KEY_PREFIX) === 0 && now - Number(all[name]) > KEY_DAYS * 86400000) props.deleteProperty(name);
  }
  props.setProperty('KEYS_CLEANED_AT', String(now));
}

/** Checks one message and returns it in a safe shape, or { error }. */
function clean_(raw) {
  if (!raw || typeof raw !== 'object') return { error: 'invalid_message' };
  var to = Array.isArray(raw.to) ? (raw.to.length === 1 ? raw.to[0] : null) : raw.to;
  if (!isEmail_(to)) return { error: 'invalid_email' };
  var subject = oneLine_(raw.subject, MAX_SUBJECT);
  if (!subject) return { error: 'invalid_message' };
  var html = typeof raw.html === 'string' ? raw.html : '';
  if (!html || html.length > MAX_HTML) return { error: 'invalid_message' };
  var text = typeof raw.text === 'string' && raw.text ? raw.text.slice(0, MAX_TEXT) : htmlToText_(html);
  var replyTo = raw.replyTo && isEmail_(raw.replyTo) ? raw.replyTo : '';
  var name = oneLine_(String(raw.name || '').replace(/["<>@\;,:]/g, ' '), 60) || senderName_();
  return { to: to, subject: subject, html: html, text: text, replyTo: replyTo, name: name };
}

/** A plain-text version for mail apps that do not show HTML, used when the sender did not supply one. */
function htmlToText_(html) {
  return String(html)
    .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|h[1-6]|li)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;|&zwnj;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
    .slice(0, MAX_TEXT);
}
