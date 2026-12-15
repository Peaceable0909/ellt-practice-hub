// The address shown on the privacy page for questions and deletion requests, from the build variable VITE_CONTACT_EMAIL.
// Returns an empty string when it is missing or does not look like an email address, and the page says so honestly.

export function contactAddress(value) {
  const text = String(value ?? '').trim()
  return text.length <= 254 && /^[^\s@<>"'()[\],;:\\]+@[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)+$/.test(text) ? text : ''
}
