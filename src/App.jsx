import React, { useEffect, useState } from 'react';
import { Phone } from 'lucide-react';
import { PublicDirectory } from './components/PublicDirectory';
import { AdminDashboard } from './components/AdminDashboard';
import { AdminLoginModal } from './components/AdminLoginModal';
import { DriverDetailModal } from './components/DriverDetailModal';
import {
  loadDrivers,
  saveDrivers,
  resetDrivers,
  loadAdminAuth,
  saveAdminAuth,
} from './utils/storage';

export default function App() {
  const [drivers, setDrivers] = useState(() => loadDrivers());
  const [isAdmin, setIsAdmin] = useState(() => loadAdminAuth());
  const [view, setView] = useState('directory'); // directory | admin
  const [loginOpen, setLoginOpen] = useState(false);
  const [selectedDriver, setSelectedDriver] = useState(null);

  useEffect(() => {
    saveDrivers(drivers);
  }, [drivers]);

  useEffect(() => {
    saveAdminAuth(isAdmin);
  }, [isAdmin]);

  useEffect(() => {
    const checkRoute = () => {
      if (window.location.pathname === '/admin') {
        if (isAdmin) {
          setView('admin');
        } else {
          setLoginOpen(true);
        }
      } else {
        setView('directory');
      }
    };
    checkRoute();
    window.addEventListener('popstate', checkRoute);
    return () => window.removeEventListener('popstate', checkRoute);
  }, [isAdmin]);

  const handleSaveDriver = (record) => {
    setDrivers((prev) => {
      const exists = prev.some((d) => d.id === record.id);
      if (exists) {
        return prev.map((d) => (d.id === record.id ? record : d));
      }
      return [record, ...prev];
    });
  };

  const handleDeleteDriver = (id) => {
    setDrivers((prev) => prev.filter((d) => d.id !== id));
  };

  const handleImportRecords = (records, mode) => {
    if (mode === 'replace') {
      setDrivers(records);
    } else {
      setDrivers((prev) => [...records, ...prev]);
    }
  };

  const handleResetSampleData = () => {
    setDrivers(resetDrivers());
  };

  const handleOpenAdmin = () => {
    if (isAdmin) {
      setView('admin');
    } else {
      setLoginOpen(true);
    }
  };

  const handleLoginSuccess = () => {
    setIsAdmin(true);
    setLoginOpen(false);
    setView('admin');
    if (window.location.pathname !== '/admin') {
      window.history.pushState({}, '', '/admin');
    }
  };

  const handleBackToDirectory = () => {
    setView('directory');
    if (window.location.pathname !== '/') {
      window.history.pushState({}, '', '/');
    }
  };

  const handleSignOut = () => {
    setIsAdmin(false);
    setView('directory');
    if (window.location.pathname !== '/') {
      window.history.pushState({}, '', '/');
    }
  };

  if (view === 'admin' && isAdmin) {
    return (
      <AdminDashboard
        drivers={drivers}
        onSaveDriver={handleSaveDriver}
        onDeleteDriver={handleDeleteDriver}
        onImportRecords={handleImportRecords}
        onResetSampleData={handleResetSampleData}
        onBackToDirectory={handleBackToDirectory}
        onSignOut={handleSignOut}
      />
    );
  }

  return (
    <>
      <header className="top-nav">
        <div className="top-nav-inner">
          <div className="brand" onClick={() => setView('directory')} role="button" tabIndex={0}>
            <img src="/logo.jpg" alt="PlanMyTour logo" className="brand-logo-img" />
            <div className="brand-text nav-center-title">
              <h1>
                <Phone size={18} strokeWidth={2.4} />
                DRIVER DIRECTORY
              </h1>
            </div>
          </div>

          <div className="nav-actions" />
        </div>
      </header>

      <PublicDirectory
        drivers={drivers}
        onSelectDriver={(driver) => setSelectedDriver(driver)}
      />

      <DriverDetailModal
        driver={selectedDriver}
        onClose={() => setSelectedDriver(null)}
      />

      <AdminLoginModal
        isOpen={loginOpen}
        onClose={() => setLoginOpen(false)}
        onLoginSuccess={handleLoginSuccess}
      />
    </>
  );
}
