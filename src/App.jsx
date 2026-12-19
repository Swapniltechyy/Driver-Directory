import React, { useCallback, useEffect, useState } from 'react';
import { Phone } from 'lucide-react';
import { PublicDirectory } from './components/PublicDirectory';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthGate } from './components/AuthGate';
import { DriverDetailModal } from './components/DriverDetailModal';
import {
  fetchDrivers,
  createDriverApi,
  updateDriverApi,
  deleteDriverApi,
  importDriversApi,
  fetchCustomVehicles,
  addCustomVehicleApi,
} from './utils/storage';
import { getCurrentSession, verifySession, logout } from './utils/auth';

export default function App() {
  const [drivers, setDrivers] = useState([]);
  const [customVehicles, setCustomVehicles] = useState([]);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState('');
  const [session, setSession] = useState(() => getCurrentSession());
  const [isAdminRoute, setIsAdminRoute] = useState(
    () => window.location.pathname === '/admin'
  );
  const [selectedDriver, setSelectedDriver] = useState(null);

  const loadDirectoryData = useCallback(async () => {
    setLoadingData(true);
    setDataError('');
    try {
      const [driverList, vehicleList] = await Promise.all([
        fetchDrivers(),
        fetchCustomVehicles(),
      ]);
      setDrivers(driverList);
      setCustomVehicles(vehicleList);
    } catch (err) {
      setDataError(err.message || 'Failed to load data from server.');
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    verifySession().then((verified) => {
      if (!active) return;
      if (verified) {
        setSession(verified);
      } else {
        setSession(null);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (session) {
      loadDirectoryData();
    } else {
      setDrivers([]);
      setCustomVehicles([]);
    }
  }, [session, loadDirectoryData]);

  useEffect(() => {
    const checkRoute = () => {
      setIsAdminRoute(window.location.pathname === '/admin');
    };
    window.addEventListener('popstate', checkRoute);
    return () => window.removeEventListener('popstate', checkRoute);
  }, []);

  const navigate = (path) => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setIsAdminRoute(path === '/admin');
  };

  const handleAddCustomVehicle = async (name) => {
    const updated = await addCustomVehicleApi(name);
    setCustomVehicles(updated);
    return updated;
  };

  const handleSaveDriver = async (record) => {
    const exists = drivers.some((d) => d.id === record.id);
    if (exists) {
      const updated = await updateDriverApi(record);
      setDrivers((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
    } else {
      const created = await createDriverApi(record);
      setDrivers((prev) => [created, ...prev]);
    }
    const latestVehicles = await fetchCustomVehicles().catch(() => customVehicles);
    setCustomVehicles(latestVehicles);
  };

  const handleDeleteDriver = async (id) => {
    await deleteDriverApi(id);
    setDrivers((prev) => prev.filter((d) => d.id !== id));
  };

  const handleImportRecords = async (records, mode) => {
    const updatedDrivers = await importDriversApi(records, mode);
    setDrivers(updatedDrivers);
    const latestVehicles = await fetchCustomVehicles().catch(() => customVehicles);
    setCustomVehicles(latestVehicles);
  };

  const handleAuthSuccess = (nextSession) => {
    setSession(nextSession);
    if (nextSession.role === 'admin' && isAdminRoute) {
      navigate('/admin');
    } else if (!isAdminRoute) {
      navigate('/');
    }
  };

  const handleSignOut = () => {
    logout();
    setSession(null);
    setDrivers([]);
    setCustomVehicles([]);
    setSelectedDriver(null);
    navigate('/');
  };

  // Protected /admin route — requires admin role
  if (isAdminRoute) {
    if (session?.role === 'admin') {
      return (
        <AdminDashboard
          drivers={drivers}
          customVehicles={customVehicles}
          onAddCustomVehicle={handleAddCustomVehicle}
          onSaveDriver={handleSaveDriver}
          onDeleteDriver={handleDeleteDriver}
          onImportRecords={handleImportRecords}
          onBackToDirectory={() => navigate('/')}
          onSignOut={handleSignOut}
          loading={loadingData}
          error={dataError}
        />
      );
    }

    return (
      <AuthGate
        mode="admin"
        onAuthSuccess={handleAuthSuccess}
        onBackToDirectory={() => navigate('/')}
      />
    );
  }

  // Protected user view — requires authenticated user or admin session
  if (!session) {
    return <AuthGate mode="user" onAuthSuccess={handleAuthSuccess} />;
  }

  return (
    <>
      <header className="top-nav">
        <div className="top-nav-inner">
          <div
            className="brand"
            onClick={() => navigate('/')}
            role="button"
            tabIndex={0}
          >
            <img src="/logo.jpg" alt="PlanMyTour logo" className="brand-logo-img" />
            <div className="brand-text nav-center-title">
              <h1>
                <Phone size={18} strokeWidth={2.4} />
                DRIVER DIRECTORY
              </h1>
            </div>
          </div>

          <div className="nav-actions user-nav-actions">
            <button
              type="button"
              className="signout-icon-btn"
              onClick={handleSignOut}
              aria-label="Sign out"
              title="Sign out"
            >
              <img src="/signout.jpg" alt="Sign out" className="signout-icon-img" />
            </button>
          </div>
        </div>
      </header>

      {dataError && (
        <div className="directory-page" style={{ paddingBottom: 0 }}>
          <div className="notice-bar">
            <span>{dataError}</span>
          </div>
        </div>
      )}

      <PublicDirectory
        drivers={drivers}
        customVehicles={customVehicles}
        onSelectDriver={(driver) => setSelectedDriver(driver)}
      />

      <DriverDetailModal
        driver={selectedDriver}
        onClose={() => setSelectedDriver(null)}
      />
    </>
  );
}
