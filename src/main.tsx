import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { startPartyPreview } from './lib/newYearLook.ts';
import { AdminPage } from './pages/AdminPage.tsx';
import { MonitorPage } from './pages/MonitorPage.tsx';
import { GlobalStyle } from './styles/GlobalStyle.ts';

// Voting is its own page, so the map doesn't download it.
const VotePage = lazy(() => import('./pages/VotePage.tsx').then((m) => ({ default: m.VotePage })));

// Reward points too.
const PointsPage = lazy(() => import('./pages/PointsPage.tsx').then((m) => ({ default: m.PointsPage })));

// The marketplace too.
const ShopPage = lazy(() => import('./pages/ShopPage.tsx').then((m) => ({ default: m.ShopPage })));

const MePage = lazy(() => import('./pages/MePage.tsx').then(m => ({default:m.MePage})));
const AccountPage = lazy(() => import('./pages/AccountPage.tsx').then(m => ({ default: m.AccountPage })));

function Page() {
  switch (location.pathname) {
    case '/account':
      return <Suspense fallback={null}><AccountPage /></Suspense>;
    case '/me':
      return <Suspense fallback={null}><MePage /></Suspense>;
    case '/admin':
      return <AdminPage />;
    case '/points':
      return (
        <Suspense fallback={null}>
          <PointsPage />
        </Suspense>
      );
    case '/shop':
      return (
        <Suspense fallback={null}>
          <ShopPage />
        </Suspense>
      );
    case '/vote':
      return (
        <Suspense fallback={null}>
          <VotePage />
        </Suspense>
      );
    default:
      return <MonitorPage />;
  }
}

// `?newyear=23:59:30` shows this screen the New Year party as it will be at that time.
startPartyPreview(location.search);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GlobalStyle />
    <Page />
  </StrictMode>,
);
