import { lazy, StrictMode, Suspense, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import '../design/tokens.css';
import '../design/global.css';
/* --font-family token used by global.css */
import './fonts.css';
import './AppShell.css';
import { Button } from '../components/ui/Button';
import { Toaster } from '../components/ui/Toaster';
import { Logo } from '../components/brand/Logo';
import { clearLocal, hasLocalCopy, load, startSaving } from '../lib/cloud';
import { signOut, start, useSession } from '../lib/session';
import { DeleteInfoScreen, PrivacyScreen } from '../screens/LegalScreen';
import { ForgotScreen, LoginScreen, ResetScreen, SignupScreen } from '../screens/LoginScreen';
import { OtpScreen } from '../screens/OtpScreen';

/**
 * Inside the Android APK the app is served from file:///android_asset/www/,
 * where history-based paths cannot work. Use hash routing only in that
 * environment; the deployed web app keeps clean BrowserRouter URLs.
 */
const Router = window.location.protocol === 'file:' ? HashRouter : BrowserRouter;

/* The screens read saved data as they load, so they are only fetched once that data is in place. */
let opened = false;
const App = lazy(() => { opened = true; return import('./App'); });

const DASHBOARD = /^\/(dashboard|faculty|admin)(\/|$)/;

function Frame({ children }: { children: ReactNode }) {
  return <div className="app-viewport"><div className="phonescreen"><main className="app-scroll">{children}</main><Toaster /></div></div>;
}

function Boot({ text, retry, leave }: { text?: string; retry?: () => void; leave?: () => void }) {
  return <Frame><div className="boot" role="status"><Logo size={72} />{text && <p>{text}</p>}{retry && <Button onClick={retry}>Try again</Button>}{leave && <Button variant="text" onClick={leave}>Log out</Button>}</div></Frame>;
}

/** Only a logged-in student whose progress has been loaded reaches the app. */
function Gate() {
  const { status, me } = useSession();
  const { pathname } = useLocation();
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => { void start(); }, []);

  useEffect(() => {
    if (status !== 'in' || !me || ready) return;
    let live = true;
    load(me).then(
      () => {
        if (!live) return;
        // Screens opened earlier hold another person's data, or none. Start them fresh.
        if (opened) window.location.replace('/home');
        else setReady(true);
        startSaving();
      },
      () => { if (live) setFailed(true); },
    );
    return () => { live = false; };
  }, [status, me, ready, failed]);

  useEffect(() => {
    if (status !== 'out') return;
    clearLocal();
    setReady(false);
  }, [status]);

  // Offline, a student who already used this device can carry on. It is saved when the internet is back.
  const offline = status === 'offline' && hasLocalCopy();
  useEffect(() => {
    if (status !== 'offline') return;
    const again = () => void start();
    window.addEventListener('online', again);
    return () => window.removeEventListener('online', again);
  }, [status]);

  if ((ready && status !== 'out') || offline || (status === 'out' && DASHBOARD.test(pathname))) {
    return <Suspense fallback={<Boot />}><App /></Suspense>;
  }
  if (status === 'offline') return <Boot text="You are offline. Connect to the internet, then try again." retry={() => void start()} />;
  if (status === 'unconfigured') return <Boot text="AERS is not connected to its database yet." />;
  if (failed) return <Boot text="We could not load your progress." retry={() => setFailed(false)} leave={() => void signOut().then(() => setFailed(false), () => {})} />;
  if (status !== 'out') return <Boot />;
  return (
    <Frame>
      <Routes>
        <Route path="/account/login" element={<LoginScreen />} />
        <Route path="/account/otp" element={<OtpScreen />} />
        <Route path="/signup" element={<SignupScreen />} />
        <Route path="/forgot" element={<ForgotScreen />} />
        <Route path="*" element={<Navigate to="/account/login" replace />} />
      </Routes>
    </Frame>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Router>
      <Routes>
        <Route path="/privacy" element={<Frame><PrivacyScreen /></Frame>} />
        <Route path="/delete-account" element={<Frame><DeleteInfoScreen /></Frame>} />
        <Route path="/reset" element={<Frame><ResetScreen /></Frame>} />
        <Route path="*" element={<Gate />} />
      </Routes>
    </Router>
  </StrictMode>
);

/* ============================================================
   Offline shell for the installed web app (PWA).
   - Skip on localhost (dev server must stay cache-free) and inside
     the Android APK (file:// has no service worker anyway).
   - Registration failure is non-fatal (older browsers).
   ============================================================ */
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* offline not available — app still works fully online */
    });
  });
}
