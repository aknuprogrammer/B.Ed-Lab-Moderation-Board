import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import axios from 'axios';
import Header from './components/Header';
import ImpersonationBanner from './components/ImpersonationBanner';

// Regular imports for fast-loading auth pages
import Login from './pages/Auth/Login';
import Register from './pages/Auth/Register';

// Lazy-loaded dashboard chunks
const AdminDashboard = lazy(() => import('./pages/Admin/Dashboard'));
const StudentDashboard = lazy(() => import('./pages/Student/Dashboard'));
const EvaluatorDashboard = lazy(() => import('./pages/Evaluator/Dashboard'));
const PrincipalDashboard = lazy(() => import('./pages/Principal/Dashboard'));
const BOSDashboard = lazy(() => import('./pages/BOS/Dashboard'));

// Global Axios Interceptor for Single Concurrent Login Enforcement
axios.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      // If an admin preview token expires, cleanly return to the saved Admin session
      const backupToken = localStorage.getItem('adminBackupToken');
      if (backupToken) {
        const backupUser = localStorage.getItem('adminBackupUser');
        const backupLoginTime = localStorage.getItem('adminBackupLoginTime');
        localStorage.setItem('token', backupToken);
        if (backupUser) localStorage.setItem('user', backupUser);
        if (backupLoginTime) localStorage.setItem('loginTime', backupLoginTime);
        localStorage.removeItem('adminBackupToken');
        localStorage.removeItem('adminBackupUser');
        localStorage.removeItem('adminBackupLoginTime');
        window.location.href = '/admin/master-data';
        return Promise.reject(error);
      }

      if (error.response.data?.message?.includes('another device')) {
        alert('Your session has expired because your account was logged in from another device.');
      }
      // If we get a 401, clear tokens and kick them out (unless already on login page)
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      localStorage.removeItem('loginTime');
      if (window.location.pathname !== '/login' && window.location.pathname !== '/register') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

const NO_HEADER_ROUTES = ['/login', '/register'];

// A simple loading fallback for lazy loaded routes
const PageLoader = () => (
  <div className="flex-1 w-full h-full flex items-center justify-center bg-slate-50">
    <div className="w-8 h-8 border-4 border-teal-500 border-t-transparent rounded-full animate-spin"></div>
  </div>
);

function AppContent() {
  const location = useLocation();
  const isAuthRoute = NO_HEADER_ROUTES.includes(location.pathname) || location.pathname === '/';

  if (isAuthRoute) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 font-sans relative">
        <Routes>
          <Route path="/" element={<Navigate to="/login" />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
        </Routes>
      </div>
    );
  }

  return (
    <div className="min-h-screen md:h-screen bg-slate-50 text-slate-900 font-sans relative flex flex-col md:overflow-hidden">
      <ImpersonationBanner />
      <Header />
      <div className="flex-1 flex md:overflow-hidden w-full relative flex-col md:flex-row min-h-0 min-w-0">
        <div className="flex-1 flex flex-col w-full h-full min-h-0 min-w-0 relative">
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/admin/*" element={<AdminDashboard />} />
              <Route path="/student/*" element={<StudentDashboard />} />
              <Route path="/evaluator/*" element={<EvaluatorDashboard />} />
              <Route path="/principal/*" element={<PrincipalDashboard />} />
              <Route path="/bos/*" element={<BOSDashboard />} />
            </Routes>
          </Suspense>
        </div>
      </div>
    </div>
  );
}

function App() {
  return (
    <Router>
      <AppContent />
    </Router>
  );
}

export default App;
