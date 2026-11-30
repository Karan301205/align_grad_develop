// Addresses of the signed-in pages. The URL is the source of truth for the open tab, so a
// reload, Back/Forward and a shared or bookmarked link all open the same page.
//
// The dashboard is the site root. A path must not clash with the routes App.jsx shows itself:
// /candidate/…, /recruiter/…, /privacy, /terms, /reset-password, /job_brief and the landing
// paths (/for-candidates, /for-recruiters).
const TAB_PATHS = {
  STUDENT: {
    dashboard: '/',
    opportunities: '/jobs',
    profile: '/profile',
    tests: '/tests',
    progress: '/applications',
    courses: '/courses',
    gigs: '/gigs',
    support: '/support'
  },
  RECRUITER: {
    dashboard: '/',
    jobs: '/jobs',
    applications: '/applications', // + /<jobId> when opened from one job
    candidates: '/candidates',
    'post-job': '/post-job',
    gigs: '/gigs',
    verification: '/company',
    billing: '/billing',
    support: '/support'
  }
};

// Tabs whose address can carry one more segment (the recruiter's /applications/<jobId>).
const TABS_WITH_PARAM = ['applications'];

const pathsFor = (role) => (role === 'STUDENT' ? TAB_PATHS.STUDENT : TAB_PATHS.RECRUITER);

/** True when `path` is `base` itself or below it: /candidate/login is under /candidate, /candidates isn't. */
export function isUnderPath(path, base) {
  return path === base || path.startsWith(`${base}/`);
}

/** The address of a tab, e.g. tabPath('RECRUITER', 'applications', jobId) → /applications/<jobId>. */
export function tabPath(role, tab, param = null) {
  const base = pathsFor(role)[tab] || '/';
  return param && TABS_WITH_PARAM.includes(tab) ? `${base}/${encodeURIComponent(param)}` : base;
}

/** `{ tab, param }` for a signed-in address of this role, or null when the path is no page of it. */
export function routeFromPath(role, path) {
  const clean = (path || '/').replace(/\/+$/, '') || '/';
  for (const [tab, base] of Object.entries(pathsFor(role))) {
    if (clean === base) return { tab, param: null };
    if (base !== '/' && TABS_WITH_PARAM.includes(tab) && clean.startsWith(`${base}/`)) {
      const rest = clean.slice(base.length + 1);
      if (rest.includes('/')) return null;
      try {
        return { tab, param: decodeURIComponent(rest) };
      } catch {
        return null; // malformed escape in a typed URL
      }
    }
  }
  return null;
}

/** True for the address of a signed-in page other than the dashboard (any role). */
export function isSignedInPagePath(path) {
  if (!path || path === '/') return false;
  return Boolean(routeFromPath('STUDENT', path) || routeFromPath('RECRUITER', path));
}
