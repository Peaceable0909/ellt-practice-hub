// Starts the service worker (public/sw.js), which keeps the app's own files so it opens fast and still opens without a connection.
// What the worker does and how to switch it off is in docs/APP.md. The browser is handed in so the rules can be tested without one.

/**
 * Register the worker once the page has finished loading, so it never competes with the page for the connection.
 * Does nothing while the site is being worked on (`enabled` is false outside a production build), or in a browser without service
 * workers. Never throws: the site works the same without the worker. Returns whether it was asked to register.
 */
export function registerServiceWorker({ enabled, nav = typeof navigator === 'undefined' ? null : navigator, win = typeof window === 'undefined' ? null : window } = {}) {
  if (!enabled || !nav || !win || !('serviceWorker' in nav)) return false
  const go = () => {
    try {
      // updateViaCache 'none': the browser looks for a new version of the file itself every time, never in its own cache
      Promise.resolve(nav.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' })).catch(() => {})
    } catch { /* the site works without it */ }
  }
  if (win.document?.readyState === 'complete') go()
  else win.addEventListener('load', go, { once: true })
  return true
}
