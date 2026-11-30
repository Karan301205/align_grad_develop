import React, { useState, useEffect, useCallback } from 'react';

// Import features
import { disconnectRealtime } from '../services/realtime';
import { lazyPage } from './lazyPage';
import { tabPath, routeFromPath, isUnderPath, isSignedInPagePath } from './tabRoutes';
import ConnectionLoader from '../components/ConnectionLoader';
import CompanyProfileModal from '../components/CompanyProfileModal';
import EmeraldSignupToast from '../components/EmeraldSignupToast';
import {
  LANDING_HOSTNAME,
  CANDIDATE_HOSTNAME,
  RECRUITER_HOSTNAME,
  CANDIDATE_URL,
  RECRUITER_URL,
  COMMON_LANDING_PATH,
  CANDIDATE_LANDING_PATH,
  RECRUITER_LANDING_PATH
} from '../config';

// Each screen loads the first time it's shown (main.jsx wraps App in <Suspense>).
const AuthView = lazyPage(() => import('../features/Auth/pages/AuthView'));
const ResetPasswordPage = lazyPage(() => import('../features/Auth/pages/ResetPasswordPage'));
const StudentLayout = lazyPage(() => import('../features/Student/pages/StudentLayout'));
const PublicJobBriefPage = lazyPage(() => import('../features/Student/pages/PublicJobBriefPage'));
const RecruiterLayout = lazyPage(() => import('../features/Recruiter/pages/RecruiterLayout'));
const RecruiterLandingPage = lazyPage(() => import('../features/RecruiterLanding/pages/RecruiterLandingPage'));
const CommonLandingPage = lazyPage(() => import('../features/CommonLanding/pages/CommonLandingPage'));
const PrivacyPolicyPage = lazyPage(() => import('../features/legal/pages/PrivacyPolicyPage'));
const TermsAndConditionsPage = lazyPage(() => import('../features/legal/pages/TermsAndConditionsPage'));

// Help & support has the same address for both roles.
const SUPPORT_PATH = tabPath('STUDENT', 'support');

// Support emails link to `/?open=support`, which opens Help & support (after sign-in if needed).
const opensSupport = () => new URLSearchParams(window.location.search).get('open') === 'support';

// Addresses App shows itself (never a signed-in tab).
const isAppOwnedPath = (path) =>
  ['/job_brief', '/reset-password', '/privacy', '/terms', CANDIDATE_LANDING_PATH, RECRUITER_LANDING_PATH].some((p) => path.startsWith(p)) ||
  isUnderPath(path, '/candidate') ||
  isUnderPath(path, '/recruiter') ||
  path === COMMON_LANDING_PATH;

export default function App() {
  const [isReady, setIsReady] = useState(false);
  const [token, setToken] = useState(localStorage.getItem('token') || null);
  const [user, setUser] = useState(JSON.parse(localStorage.getItem('user')) || null);
  // The address shown. Signed in, it picks the open tab (app/tabRoutes.js). `viaHistory` is true
  // when it came from Back/Forward, so a layout can reset what a page was last asked to open.
  const [route, setRoute] = useState(() => ({ path: opensSupport() ? SUPPORT_PATH : window.location.pathname, viaHistory: false }));
  const currentPath = route.path;
  const [selectedCompanyId, setSelectedCompanyId] = useState(null);
  const [isCompanyModalOpen, setIsCompanyModalOpen] = useState(false);
  const [autoSelectOpportunity, setAutoSelectOpportunity] = useState(null);
  const [showSignupNotice, setShowSignupNotice] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    // `open=support` became the /support address above; drop it so a later login doesn't reopen it.
    if (params.get('open') === 'support') {
      params.delete('open');
      const rest = params.toString();
      window.history.replaceState({}, '', `${SUPPORT_PATH}${rest ? `?${rest}` : ''}`);
    }
    if (
      params.get('auth_prompt') === 'signup_required' ||
      params.get('prompt') === 'signup' ||
      params.get('signup_prompt') === 'true'
    ) {
      setShowSignupNotice(true);
      // Clean up URL search params cleanly without page reload
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  const handleOpenCompanyProfile = (companyId) => {
    setSelectedCompanyId(companyId);
    setIsCompanyModalOpen(true);
  };

  const [theme, setTheme] = useState('light');

  useEffect(() => {
    document.documentElement.classList.remove('dark');
    document.documentElement.classList.add('light');
    localStorage.setItem('theme', 'light');
  }, []);

  useEffect(() => {
    if (token) {
      localStorage.setItem('token', token);
    } else {
      localStorage.removeItem('token');
    }
  }, [token]);

  useEffect(() => {
    if (user) {
      localStorage.setItem('user', JSON.stringify(user));
    } else {
      localStorage.removeItem('user');
    }
  }, [user]);

  useEffect(() => {
    const handleBackForward = () => {
      setRoute({ path: window.location.pathname, viaHistory: true });
      // A job or gig opened from a company profile applies only to that visit.
      setAutoSelectOpportunity(null);
    };

    window.addEventListener('popstate', handleBackForward);

    // Pages outside the layouts (auth, landing) change the address with pushState directly.
    const originalPushState = window.history.pushState;
    window.history.pushState = function (...args) {
      originalPushState.apply(window.history, args);
      setRoute({ path: window.location.pathname, viaHistory: false });
    };

    return () => {
      window.removeEventListener('popstate', handleBackForward);
      window.history.pushState = originalPushState;
    };
  }, []);

  /** Goes to `path` in the app. `replace` swaps the current history entry (automatic redirects). */
  const navigate = useCallback((path, { replace = false } = {}) => {
    if (path !== window.location.pathname) {
      if (replace) window.history.replaceState({}, '', path);
      else window.history.pushState({}, '', path);
    }
    // Also when the address is already `path`: the state may lag a replaceState made elsewhere.
    setRoute((current) => (current.path === path && !current.viaHistory ? current : { path, viaHistory: false }));
  }, []);

  useEffect(() => {
    if (token) {
      const path = window.location.pathname;
      if (
        isUnderPath(path, '/candidate') ||
        isUnderPath(path, '/recruiter') ||
        path.startsWith(RECRUITER_LANDING_PATH) ||
        path.startsWith(CANDIDATE_LANDING_PATH)
      ) {
        // A redirect: the address (browser history) is the external state kept in step here.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        navigate('/');
      }
    }
  }, [token, navigate]);

  // The open tab comes from the address: /jobs, /profile, /applications/<jobId>, … (app/tabRoutes.js).
  const role = user?.role;
  const signedInRoute = token && user ? routeFromPath(role, currentPath) : null;
  const activeTab = signedInRoute?.tab || 'dashboard';
  const tabParam = signedInRoute?.param || null;
  const hasSignedInRoute = Boolean(signedInRoute);
  const setActiveTab = useCallback(
    (tab, { replace = false, param = null } = {}) => navigate(tabPath(role, tab, param), { replace }),
    [navigate, role]
  );

  // A signed-in address this role has no page for (an old link, the other role's page) shows
  // the dashboard, so the address follows.
  useEffect(() => {
    if (token && user && !hasSignedInRoute && currentPath !== '/' && !isAppOwnedPath(currentPath)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- a redirect, as above
      navigate('/', { replace: true });
    }
  }, [token, user, hasSignedInRoute, currentPath, navigate]);

  const toggleTheme = () => setTheme(prev => (prev === 'dark' ? 'light' : 'dark'));

  // Called with nothing or a click event when the person signs out (back to the start page).
  // An expired session keeps the address, so signing in again returns to the same page.
  const handleLogout = (options) => {
    disconnectRealtime();
    setToken(null);
    setUser(null);
    if (!options?.keepPage) navigate('/');
  };

  useEffect(() => {
    const handleUnauthorized = () => {
      handleLogout({ keepPage: true });
    };
    window.addEventListener('aligngrade:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('aligngrade:unauthorized', handleUnauthorized);
  }, []);

  if (!isReady) {
    return <ConnectionLoader theme={theme} onReady={() => setIsReady(true)} />;
  }

  // Standalone public job brief view (unauthenticated or direct share link access)
  if (currentPath.startsWith('/job_brief')) {
    return <PublicJobBriefPage />;
  }

  // Standalone password reset view (unauthenticated or link access)
  if (currentPath.startsWith('/reset-password')) {
    return <ResetPasswordPage theme={theme} toggleTheme={toggleTheme} />;
  }

  // Standalone public legal views
  if (currentPath.startsWith('/privacy')) {
    return <PrivacyPolicyPage theme={theme} toggleTheme={toggleTheme} />;
  }

  if (currentPath.startsWith('/terms')) {
    return <TermsAndConditionsPage theme={theme} toggleTheme={toggleTheme} />;
  }

  // Standalone public dedicated recruiter landing page with embedded auth (Register Company default for visitors)
  if (!token && (currentPath.startsWith(RECRUITER_LANDING_PATH) || isUnderPath(currentPath, '/recruiter'))) {
    const initialMode = currentPath.includes('login') ? 'login' : 'signup';
    return (
      <RecruiterLandingPage
        setToken={setToken}
        setUser={setUser}
        theme={theme}
        toggleTheme={toggleTheme}
        initialAuthMode={initialMode}
      />
    );
  }

  // Standalone public dedicated candidate landing page with embedded auth (Sign Up default for visitors)
  if (!token && (currentPath.startsWith(CANDIDATE_LANDING_PATH) || isUnderPath(currentPath, '/candidate'))) {
    const initialMode = currentPath.includes('login') ? 'login' : 'signup';
    return (
      <AuthView
        setToken={setToken}
        setUser={setUser}
        theme={theme}
        toggleTheme={toggleTheme}
        initialAuthMode={initialMode}
      />
    );
  }

  // Standalone public common landing page (primary platform gateway for visitors)
  if (!token && (currentPath === COMMON_LANDING_PATH || currentPath === '/' || currentPath === '')) {
    return <CommonLandingPage theme={theme} toggleTheme={toggleTheme} />;
  }

  const hostname = window.location.hostname.toLowerCase();
  const isLandingHost = Boolean(LANDING_HOSTNAME && (hostname === LANDING_HOSTNAME || hostname === `www.${LANDING_HOSTNAME}`));
  const isCareerHost = Boolean(CANDIDATE_HOSTNAME && hostname === CANDIDATE_HOSTNAME);
  const isHireHost = Boolean(RECRUITER_HOSTNAME && hostname === RECRUITER_HOSTNAME);

  if (!token) {
    // Cross-subdomain redirect enforcement when navigating or switching roles (active when URLs are configured)
    if (isLandingHost && isUnderPath(currentPath, '/candidate') && CANDIDATE_URL) {
      window.location.href = `${CANDIDATE_URL}${currentPath}`;
      return null;
    }
    if (isLandingHost && isUnderPath(currentPath, '/recruiter') && RECRUITER_URL) {
      window.location.href = `${RECRUITER_URL}${currentPath}`;
      return null;
    }
    if (isCareerHost && isUnderPath(currentPath, '/recruiter') && RECRUITER_URL) {
      window.location.href = `${RECRUITER_URL}${currentPath}`;
      return null;
    }
    if (isHireHost && isUnderPath(currentPath, '/candidate') && CANDIDATE_URL) {
      window.location.href = `${CANDIDATE_URL}${currentPath}`;
      return null;
    }

    // A signed-in page's address (a reload after the session ended, a bookmark, a support email)
    // opens sign-in rather than sign-up; after signing in the same page opens.
    const hostAuthMode = isSignedInPagePath(currentPath) ? 'login' : 'signup';

    let authView = null;
    if (isUnderPath(currentPath, '/candidate')) {
      const mode = currentPath.includes('login') ? 'login' : 'signup';
      authView = (
        <AuthView
          setToken={setToken}
          setUser={setUser}
          theme={theme}
          toggleTheme={toggleTheme}
          initialAuthMode={mode}
        />
      );
    } else if (isUnderPath(currentPath, '/recruiter')) {
      const mode = currentPath.includes('login') ? 'login' : 'signup';
      authView = (
        <RecruiterLandingPage
          setToken={setToken}
          setUser={setUser}
          theme={theme}
          toggleTheme={toggleTheme}
          initialAuthMode={mode}
        />
      );
    } else if (isCareerHost) {
      if (window.location.pathname === '/' || window.location.pathname === '') {
        window.history.replaceState({}, '', CANDIDATE_LANDING_PATH);
      }
      authView = (
        <AuthView
          setToken={setToken}
          setUser={setUser}
          theme={theme}
          toggleTheme={toggleTheme}
          initialAuthMode={hostAuthMode}
        />
      );
    } else if (isHireHost) {
      if (window.location.pathname === '/' || window.location.pathname === '') {
        window.history.replaceState({}, '', RECRUITER_LANDING_PATH);
      }
      authView = (
        <RecruiterLandingPage
          setToken={setToken}
          setUser={setUser}
          theme={theme}
          toggleTheme={toggleTheme}
          initialAuthMode={hostAuthMode}
        />
      );
    } else {
      authView = <AuthView setToken={setToken} setUser={setUser} theme={theme} toggleTheme={toggleTheme} initialAuthMode={hostAuthMode} />;
    }

    return (
      <>
        {showSignupNotice && (
          <EmeraldSignupToast
            onClose={() => setShowSignupNotice(false)}
            onSignUpClick={() => {
              setShowSignupNotice(false);
              window.history.pushState({}, '', '/candidate/signup');
            }}
          />
        )}
        {authView}
      </>
    );
  }

  if (isLandingHost && !isUnderPath(currentPath, '/candidate') && !isUnderPath(currentPath, '/recruiter')) {
    return <AuthView setToken={setToken} setUser={setUser} theme={theme} toggleTheme={toggleTheme} />;
  }

  if (isCareerHost && user?.role !== 'STUDENT') {
    return (
      <div className="min-h-screen bg-background text-on-surface font-sans flex items-center justify-center p-6">
        <div className="max-w-md w-full glass-card rounded-2xl p-8 text-center space-y-4">
          <h1 className="font-headline text-xl font-medium text-on-surface">Access denied</h1>
          <p className="text-sm text-on-surface-variant">
            This portal is for students only. Please sign in with a student account or use the recruiter portal.
          </p>
          <button
            type="button"
            onClick={handleLogout}
            className="px-6 py-2.5 rounded-xl glass-button-primary text-on-primary text-sm font-semibold hover:brightness-110 transition-all"
          >
            Sign out
          </button>
        </div>
      </div>
    );
  }

  if (isHireHost && user?.role === 'STUDENT') {
    return (
      <div className="min-h-screen bg-background text-on-surface font-sans flex items-center justify-center p-6">
        <div className="max-w-md w-full glass-card rounded-2xl p-8 text-center space-y-4">
          <h1 className="font-headline text-xl font-medium text-on-surface">Access denied</h1>
          <p className="text-sm text-on-surface-variant">
            This portal is for recruiters only. Please sign in with a recruiter account or use the student portal.
          </p>
          <button
            type="button"
            onClick={handleLogout}
            className="px-6 py-2.5 rounded-xl glass-button-primary text-on-primary text-sm font-semibold hover:brightness-110 transition-all"
          >
            Sign out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-on-surface font-sans flex">
      {user?.role === 'STUDENT' ? (
        <StudentLayout
          user={user}
          token={token}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          tabViaHistory={route.viaHistory}
          handleLogout={handleLogout}
          theme={theme}
          toggleTheme={toggleTheme}
          onOpenCompanyProfile={handleOpenCompanyProfile}
          autoSelectOpportunity={autoSelectOpportunity}
          setAutoSelectOpportunity={setAutoSelectOpportunity}
        />
      ) : (
        <RecruiterLayout
          user={user}
          token={token}
          activeTab={activeTab}
          tabParam={tabParam}
          setActiveTab={setActiveTab}
          handleLogout={handleLogout}
          theme={theme}
          toggleTheme={toggleTheme}
          onOpenCompanyProfile={handleOpenCompanyProfile}
        />
      )}

      <CompanyProfileModal
        companyId={selectedCompanyId}
        isOpen={isCompanyModalOpen}
        onClose={() => setIsCompanyModalOpen(false)}
        token={token}
        onViewOpportunity={(id, type) => {
          if (user?.role === 'STUDENT') {
            setAutoSelectOpportunity({ id, type });
            // Jobs open on the Jobs page (StudentLayout reads autoSelectOpportunity).
            setActiveTab(type === 'gig' ? 'gigs' : 'opportunities');
          }
        }}
      />
    </div>
  );
}
