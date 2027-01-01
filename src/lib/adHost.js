// The one rule for what may be called the host of an ad script. It is used twice: src/lib/adsterra.js checks the address the owner gives, and
// src/lib/securityHeaders.js refuses to write anything else into the content security policy. No imports, so the Worker and the build can load it.

/** A host name: lower-case labels (letters, digits, hyphens) joined by dots, a letter in the last one (so not an IP address), no port, no path. */
const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/

export function isAdHost(value) {
  const host = String(value ?? '')
  if (host.length < 4 || host.length > 253) return false
  const labels = host.split('.')
  return labels.length >= 2 && labels.every(l => LABEL.test(l)) && /[a-z]/.test(labels[labels.length - 1])
}
