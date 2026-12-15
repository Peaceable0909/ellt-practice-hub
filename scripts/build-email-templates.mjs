// Writes the Supabase sign-up and password emails to docs/emails/. Run: npm run emails
import { mkdirSync, writeFileSync } from 'node:fs'
import { authTemplates } from '../src/lib/email/authTemplates.js'

const dir = new URL('../docs/emails/', import.meta.url)
mkdirSync(dir, { recursive: true })
for (const t of authTemplates()) {
  writeFileSync(new URL(t.file, dir), t.html)
  console.log(`${t.file.padEnd(22)} ${t.name.padEnd(22)} subject: ${t.subject}`)
}
