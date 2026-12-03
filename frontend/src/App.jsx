import React, { useEffect, useState } from 'react';
import DriverDirectoryPage from './pages/DriverDirectoryPage';
import LoginPage from './pages/LoginPage';
import SignupPage from './pages/SignupPage';
import AdminPage from './pages/AdminPage';
import AdminLoginPage from './pages/AdminLoginPage';
import {
  clearAdminToken,
  clearUserToken,
  fetchCurrentAdmin,
  fetchCurrentUser,
  getAdminToken,
  getUserToken,
  logoutAdmin,
  logoutUser
} from './services/api';

export default function App() {
  const pathname = window.location.pathname.replace(/\/$/, '') || '/';
  const isAdminRoute = pathname === '/admin';
  const isSignupRoute = pathname === '/signup';

  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(!isSignupRoute);

  useEffect(() => {
    let active = true;

    async function verifySession() {
      localStorage.removeItem('driver-directory-admin-records');

      if (isSignupRoute) {
        if (active) setCheckingAuth(false);
        return;
      }

      if (isAdminRoute) {
        const token = getAdminToken();
        if (!token) {
          if (active) setCheckingAuth(false);
          return;
        }
        try {
          await fetchCurrentAdmin();
          if (active) setIsAdminAuthenticated(true);
        } catch {
          clearAdminToken();
          if (active) setIsAdminAuthenticated(false);
        } finally {
          if (active) setCheckingAuth(false);
        }
        return;
      }

      const userToken = getUserToken();
      if (userToken) {
        try {
          await fetchCurrentUser();
          if (active) setIsAuthenticated(true);
          if (active) setCheckingAuth(false);
          return;
        } catch {
          clearUserToken();
        }
      }

      const adminToken = getAdminToken();
      if (adminToken) {
        try {
          await fetchCurrentAdmin();
          if (active) setIsAuthenticated(true);
        } catch {
          clearAdminToken();
          if (active) setIsAuthenticated(false);
        } finally {
          if (active) setCheckingAuth(false);
        }
        return;
      }

      if (active) setCheckingAuth(false);
    }

    verifySession();
    return () => { active = false; };
  }, [isAdminRoute, isSignupRoute]);

  if (checkingAuth) {
    return (
      <div style={{ textAlign: 'center', padding: '60px 20px', color: '#1E293B' }}>
        <i className="fa-solid fa-spinner fa-spin fa-2x"></i>
        <p style={{ marginTop: '12px', fontWeight: 600 }}>Verifying session...</p>
      </div>
    );
  }

  if (isSignupRoute) {
    return <SignupPage />;
  }

  if (isAdminRoute) {
    if (!isAdminAuthenticated) {
      return <AdminLoginPage onLogin={() => setIsAdminAuthenticated(true)} />;
    }
    return (
      <AdminPage
        onLogout={async () => {
          await logoutAdmin();
          setIsAdminAuthenticated(false);
        }}
      />
    );
  }

  if (!isAuthenticated) {
    return <LoginPage onLogin={() => setIsAuthenticated(true)} />;
  }

  return (
    <DriverDirectoryPage
      onLogout={async () => {
        if (getUserToken()) await logoutUser();
        else if (getAdminToken()) await logoutAdmin();
        setIsAuthenticated(false);
      }}
    />
  );
}
