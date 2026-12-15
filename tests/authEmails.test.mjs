import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { authTemplates } from '../src/lib/email/authTemplates.js'

const dir = new URL('../docs/emails/', import.meta.url)
const ALLOWED = new Set(['.ConfirmationURL', '.SiteURL', '.Token', '.Email', '.NewEmail'])

test('the files in docs/emails match the generator (run "npm run emails" after changing a template)', () => {
  const made = authTemplates()
  for (const t of made) assert.equal(readFileSync(new URL(t.file, dir), 'utf8'), t.html, `${t.file} is out of date`)
  assert.deepEqual(readdirSync(dir).filter(f => f.endsWith('.html')).sort(), made.map(t => t.file).sort(), 'no stray or missing files')
})

test('every Supabase email has a link or code, a subject and only variables Supabase provides', () => {
  const made = authTemplates()
  assert.equal(new Set(made.map(t => t.subject)).size, made.length, 'subjects are different from each other')
  for (const t of made) {
    const vars = [...t.html.matchAll(/\{\{\s*(\.[A-Za-z]+)\s*\}\}/g)].map(m => m[1])
    assert.ok(vars.length > 0, t.file)
    for (const v of vars) assert.ok(ALLOWED.has(v), `${t.file} uses ${v}`)
    assert.ok(!/\{\{(?!\s*\.[A-Za-z]+\s*\}\})/.test(t.html), `${t.file} has a malformed placeholder`)
    if (t.file === 'reauthentication.html') assert.ok(vars.includes('.Token'))
    else assert.ok(vars.filter(v => v === '.ConfirmationURL').length >= 2, `${t.file} has the button and a copy-and-paste link`)
    assert.ok(!/<script|javascript:|\{name\}/i.test(t.html), t.file)
    assert.match(t.html, /^<!DOCTYPE html>/)
    assert.match(t.html, /\{\{ \.SiteURL \}\}\/brand\/mascot-email\.png/, 'the logo comes from the site address Supabase knows')
  }
})

test('the change-email message names both addresses', () => {
  const t = authTemplates().find(x => x.file === 'change-email.html')
  assert.ok(t.html.includes('{{ .Email }}') && t.html.includes('{{ .NewEmail }}'))
})
