// The pages that tell people what ELLTPulse is, what it keeps, and how to reach us (see docs/TRUST.md).
// Pure code, so a test can hold it to the real app. One list drives the footer, the routes in src/App.jsx and the
// sitemap, so a page cannot exist without a way to find it.
//
// Keep this file small: the app downloads it with everything else, because it has to know which addresses are public
// pages. The footer links, the storage list and the news live in trustData.js, which only the information pages load.

/** The information pages. `group` says which footer column a page sits in. */
export const TRUST_PAGES = [
  { path: '/about',         title: 'About',               group: 'explore' },
  { path: '/whats-new',     title: "What's new",          group: 'explore' },
  { path: '/help',          title: 'Help centre',         group: 'support' },
  { path: '/contact',       title: 'Contact us',          group: 'support' },
  { path: '/delete-account', title: 'Delete your account', group: 'support' },
  { path: '/terms',         title: 'Terms of use',        group: 'legal' },
  { path: '/cookies',       title: 'Cookies and storage', group: 'legal' },
  { path: '/ai',            title: 'How we use AI',       group: 'legal' },
  { path: '/disclaimer',    title: 'Exam disclaimer',     group: 'legal' },
  { path: '/accessibility', title: 'Accessibility',       group: 'legal' },
]

export const TRUST_PATHS = TRUST_PAGES.map(p => p.path)
