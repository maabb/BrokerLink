import { Component, lazy, Suspense, useLayoutEffect, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from '@/lib/auth';
import { useAuth } from '@/lib/useAuth';
import { Navbar } from '@/components/Navbar';
import { BrowsePage } from '@/pages/BrowsePage';

const CompanyPage = lazy(() => import('@/pages/CompanyPage').then((m) => ({ default: m.CompanyPage })));
const LoginPage = lazy(() => import('@/pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('@/pages/RegisterPage').then((m) => ({ default: m.RegisterPage })));
const NewRequestPage = lazy(() => import('@/pages/NewRequestPage').then((m) => ({ default: m.NewRequestPage })));
const DashboardPage = lazy(() => import('@/pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const AdminPage = lazy(() => import('@/pages/AdminPage').then((m) => ({ default: m.AdminPage })));
const CompanyFormPage = lazy(() => import('@/pages/CompanyFormPage').then((m) => ({ default: m.CompanyFormPage })));

// A stale tab can request a chunk that was replaced during deployment.
// Keep navigation usable and let the visitor fetch the current app shell.
class PageBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="px-4 py-16 text-center">
        <p role="alert">Could not open this page.</p>
        <button type="button" className="mt-3 underline" onClick={() => window.location.reload()}>
          Reload page
        </button>
      </div>
    );
  }
}

function AppRoutes() {
  const { loading, profileError, refreshProfile } = useAuth();

  const { pathname } = useLocation();
  useLayoutEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream-100">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-amber-500 border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-cream-100">
      <Navbar />
      <main className="flex-1">
        {profileError ? (
          <div className="mx-auto max-w-md px-4 py-16 text-center">
            <p role="alert">{profileError}</p>
            <button type="button" className="mt-3 underline" onClick={() => void refreshProfile().catch(() => {})}>
              Try again
            </button>
          </div>
        ) : (
          <PageBoundary key={pathname}>
            <Suspense fallback={<p role="status" className="py-12 text-center">Loading…</p>}>
              <Routes>
                <Route path="/" element={<BrowsePage />} />
                <Route path="/companies/:id" element={<CompanyPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/requests/new" element={<NewRequestPage />} />
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/dashboard/company/new" element={<CompanyFormPage mode="new" />} />
                <Route path="/dashboard/company/edit" element={<CompanyFormPage mode="edit" />} />
                <Route path="/admin" element={<AdminPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </PageBoundary>
        )}
      </main>
      <footer className="border-t border-espresso-100 bg-cream-50 py-6">
        <p className="text-center text-sm text-espresso-400">
          BrokerLink — connecting customers with trusted service providers
        </p>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
