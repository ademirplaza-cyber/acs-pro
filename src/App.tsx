import { Suspense, lazy, useState, useEffect } from 'react';
import { HashRouter, Routes, Route, Navigate, Link, useSearchParams } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { NativeAuthProvider,nativeAuthEnabled } from './context/NativeAuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Login } from './pages/Login';
import { UserRole } from './types';
import SplashScreen from './components/SplashScreen';
import { stagingAuthEnabled } from './lib/stagingGuard';
const StagingApp = lazy(() => import('./pages/StagingApp'));

const Dashboard = lazy(() => import('./pages/Dashboard').then(m => ({ default: m.Dashboard })));
const Visits = lazy(() => import('./pages/Visits').then(m => ({ default: m.Visits })));
const Families = lazy(() => import('./pages/Families').then(m => ({ default: m.Families })));
const FamilyDetails = lazy(() => import('./pages/FamilyDetails').then(m => ({ default: m.FamilyDetails })));
const NativeAdmin = lazy(() => import('./pages/NativeAdmin'));
const Admin = lazy(() => import('./pages/Admin').then(m => ({ default: m.Admin })));
const Reports = lazy(() => import('./pages/Reports').then(m => ({ default: m.Reports })));
const Notifications = lazy(() => import('./pages/Notifications').then(m => ({ default: m.default })));
const NotFound = lazy(() => import('./pages/NotFound').then(m => ({ default: m.default })));
const LandingPage = lazy(() => import('./pages/LandingPage').then(m => ({ default: m.default })));
const Subscription = lazy(() => import('./pages/Subscription').then(m => ({ default: m.default })));
const Meeting = lazy(() => import('./pages/Meeting').then(m => ({ default: m.Meeting })));
const Profile = lazy(() => import('./pages/Profile').then(m => ({ default: m.Profile })));
const Tutorial = lazy(() => import('./pages/Tutorial').then(m => ({ default: m.Tutorial })));
const LoadingFallback = () => (
  <div className="min-h-screen flex items-center justify-center bg-slate-50">
    <div className="text-center">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
      <p className="text-slate-600">Carregando página...</p>
    </div>
  </div>
);

const pilotOnly = import.meta.env.VITE_ACS_PRIVATE_PILOT === 'true';

function PilotRoutes() {
  const { user, logout } = useAuth();
  const wrap = (page: React.ReactNode) => <ProtectedRoute noLayout>
    <main className="min-h-screen bg-slate-50 p-4">
      <header className="mb-4 rounded-xl bg-white px-4 py-3 shadow-sm">
        <p className="font-semibold">ACS Top | Piloto sem cobrança</p>
        <nav className="flex flex-wrap gap-4 text-sm mt-2" aria-label="Navegação do piloto">
          <Link to="/dashboard">Painel</Link><Link to="/families">Famílias</Link><Link to="/visits">Visitas</Link>
          <button type="button" onClick={logout}>Sair</button>
        </nav>
      </header>{page}
    </main>
  </ProtectedRoute>;
  return <Suspense fallback={<LoadingFallback />}><Routes>
    <Route path="/login" element={user ? <Navigate to="/dashboard" replace /> : <Login stagingOnly />} />
    <Route path="/dashboard" element={wrap(<Dashboard />)} />
    <Route path="/families" element={wrap(<Families />)} />
    <Route path="/families/:id" element={wrap(<FamilyDetails />)} />
    <Route path="/visits" element={wrap(<Visits />)} />
    <Route path="/fim-do-piloto" element={<main className="p-6"><h1>O acesso ao piloto terminou</h1><button onClick={logout}>Sair</button></main>} />
    <Route path="*" element={<Navigate to={user ? '/dashboard' : '/login'} replace />} />
  </Routes></Suspense>;
}

const AppRoutes = () => {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const plan = params.get('plan');
  const afterLogin = plan === 'monthly' || plan === 'yearly' ? `/subscription?plan=${plan}` : '/dashboard';

  return (
    <Suspense fallback={<LoadingFallback />}>
      <Routes>
        <Route path="/home" element={user ? <Navigate to="/dashboard" replace /> : <LandingPage />} />
        <Route path="/login" element={user ? <Navigate to={afterLogin} replace /> : <Login stagingOnly={nativeAuthEnabled} />} />
        
        <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
        <Route path="/reports" element={<ProtectedRoute><Reports /></ProtectedRoute>} />
        <Route path="/visits" element={<ProtectedRoute><Visits /></ProtectedRoute>} />
        <Route path="/families" element={<ProtectedRoute><Families /></ProtectedRoute>} />
        <Route path="/families/:id" element={<ProtectedRoute><FamilyDetails /></ProtectedRoute>} />
        <Route path="/notifications" element={<ProtectedRoute><Notifications /></ProtectedRoute>} />
        <Route path="/subscription" element={<ProtectedRoute><Subscription /></ProtectedRoute>} />
        <Route path="/meeting" element={<ProtectedRoute><Meeting /></ProtectedRoute>} />
        <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
        <Route path="/tutorial" element={<ProtectedRoute><Tutorial /></ProtectedRoute>} />
        <Route path="/admin" element={
          <ProtectedRoute requiredRole={UserRole.ADMIN}>
            {nativeAuthEnabled ? <NativeAdmin /> : <Admin />}
          </ProtectedRoute>
        } />

        <Route path="/" element={user ? <Navigate to="/dashboard" replace /> : <Navigate to="/home" replace />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
};

function ProductionApp() {
  const Provider = nativeAuthEnabled ? NativeAuthProvider : AuthProvider;
  const [showSplash, setShowSplash] = useState(true);
  const [splashShown, setSplashShown] = useState(false);

  useEffect(() => {
    const alreadyShown = sessionStorage.getItem('acs_splash_shown');
    if (alreadyShown) {
      setShowSplash(false);
      setSplashShown(true);
    }
  }, []);

  const handleSplashFinish = () => {
    setShowSplash(false);
    setSplashShown(true);
    sessionStorage.setItem('acs_splash_shown', 'true');
  };

  return (
    <ErrorBoundary>
      {showSplash && !splashShown && (
        <SplashScreen onFinish={handleSplashFinish} minDuration={3000} />
      )}
      {import.meta.env.VITE_ACS_RELEASE_TEST==='true' && <div role="status" className="bg-amber-100 text-amber-900 text-center p-2 text-sm">Homologação da versão completa · dados fictícios · cobrança apenas no Sandbox</div>}
      <Provider>
        <HashRouter>
          {pilotOnly ? <PilotRoutes /> : <AppRoutes />}
        </HashRouter>
      </Provider>
    </ErrorBoundary>
  );
}

export default function App() {
  if (pilotOnly && (!nativeAuthEnabled || stagingAuthEnabled)) return <p>Configuração de piloto indisponível.</p>;
  return stagingAuthEnabled ? <Suspense fallback={<LoadingFallback />}><StagingApp /></Suspense> : <ProductionApp />;
}
