import React, { useMemo, useState } from 'react';
import {
  LayoutDashboard,
  UserPlus,
  UploadCloud,
  ArrowLeft,
  LogOut,
  Users,
  Star,
  UserCheck,
  MapPin,
  FileSpreadsheet,
  FileText,
  Search,
  Edit3,
  Trash2,
  Menu,
  Download,
  X,
} from 'lucide-react';
import { DriverForm } from './DriverForm';
import { ImportDataPanel } from './ImportDataPanel';
import { StarRating } from './StarRating';
import { getBadgeClass } from './DriverDetailModal';
import { exportDriversToExcel, exportDriversToCSV } from '../utils/excel';

export function AdminDashboard({
  drivers,
  customVehicles = [],
  onAddCustomVehicle,
  onSaveDriver,
  onDeleteDriver,
  onImportRecords,
  onBackToDirectory,
  onSignOut,
  error: loadError,
}) {
  const [activeTab, setActiveTab] = useState('dashboard'); // dashboard | add | import | export
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingDriver, setEditingDriver] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? '' : prev));
    }, 3500);
  };

  const stats = useMemo(() => {
    const citySet = new Set();
    let rated = 0;
    let owners = 0;
    drivers.forEach((d) => {
      if (d.city) citySet.add(d.city);
      if ((d.rating || 0) > 0) rated += 1;
      if ((d.categories || []).includes('Owner')) owners += 1;
    });
    return {
      total: drivers.length,
      rated,
      owners,
      cities: citySet.size,
    };
  }, [drivers]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return drivers;
    return drivers.filter((d) => {
      const hay = [
        d.name,
        d.city,
        d.area,
        d.vehicleNumber,
        ...(d.vehicles || []),
        ...(d.phones || []),
        ...(d.categories || []),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [drivers, searchQuery]);

  const handleOpenAdd = () => {
    setEditingDriver(null);
    setActiveTab('add');
    setDrawerOpen(false);
  };

  const handleOpenEdit = (driver) => {
    setEditingDriver(driver);
    setActiveTab('add');
  };

  const handleFormSave = async (record) => {
    try {
      await onSaveDriver(record);
      showToast(
        editingDriver
          ? `Updated "${record.name}" successfully.`
          : `Added "${record.name}" to directory.`
      );
      setEditingDriver(null);
      setActiveTab('dashboard');
    } catch (err) {
      showToast(err.message || 'Failed to save driver record.');
    }
  };

  const handleImport = async (records, mode) => {
    try {
      await onImportRecords(records, mode);
      showToast(
        mode === 'replace'
          ? `Replaced directory with ${records.length} imported records.`
          : `Imported ${records.length} records into directory.`
      );
      setActiveTab('dashboard');
    } catch (err) {
      showToast(err.message || 'Failed to import records.');
    }
  };

  const handleDelete = (driver) => {
    setPendingDelete(driver);
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    try {
      await onDeleteDriver(pendingDelete.id);
      showToast(`Deleted "${pendingDelete.name}".`);
    } catch (err) {
      showToast(err.message || 'Failed to delete driver record.');
    } finally {
      setPendingDelete(null);
    }
  };

  return (
    <div className="admin-shell">
      {/* Sticky Admin Header — Hamburger Left, Centered Title (Reference Images 2 & 3) */}
      <header className="admin-header">
        <button
          type="button"
          className="admin-hamburger-btn"
          onClick={() => setDrawerOpen(true)}
          aria-label="Open navigation menu"
          title="Open menu"
        >
          <Menu size={20} />
        </button>

        <div className="admin-header-center">
          <div className="admin-header-eyebrow">
            <span className="admin-header-tag">ADMIN CONSOLE</span>
          </div>
          <strong className="admin-header-title">DRIVERS CONTACT MANAGEMENT</strong>
        </div>

        <div className="admin-header-spacer" />
      </header>

      {/* Slide-out Navigation Drawer */}
      {drawerOpen && (
        <div
          className="admin-drawer-backdrop"
          onClick={() => setDrawerOpen(false)}
          role="presentation"
        />
      )}

      <aside
        className={`admin-drawer ${drawerOpen ? 'open' : ''}`}
        aria-label="Admin navigation"
      >
        <div className="sidebar-brand">
          <div className="sidebar-brand-top">
            <img src="/logo.jpg" alt="PlanMyTour logo" className="sidebar-logo-img" />
            <button
              type="button"
              className="sidebar-toggle-btn"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close navigation menu"
              title="Close menu"
            >
              <X size={18} />
            </button>
          </div>
          <div className="sidebar-brand-text">
            <span>Admin Panel</span>
          </div>
        </div>

        <nav className="sidebar-nav">
          <button
            type="button"
            className={`sidebar-link ${activeTab === 'dashboard' ? 'active' : ''}`}
            onClick={() => {
              setEditingDriver(null);
              setActiveTab('dashboard');
              setDrawerOpen(false);
            }}
          >
            <LayoutDashboard size={18} /> <span className="sidebar-link-label">Dashboard</span>
          </button>

          <button
            type="button"
            className={`sidebar-link ${activeTab === 'add' ? 'active' : ''}`}
            onClick={handleOpenAdd}
          >
            <UserPlus size={18} /> <span className="sidebar-link-label">{editingDriver ? 'Edit Driver' : 'Add Driver'}</span>
          </button>

          <button
            type="button"
            className={`sidebar-link ${activeTab === 'import' ? 'active' : ''}`}
            onClick={() => {
              setEditingDriver(null);
              setActiveTab('import');
              setDrawerOpen(false);
            }}
          >
            <UploadCloud size={18} /> <span className="sidebar-link-label">Import Data</span>
          </button>

          <button
            type="button"
            className={`sidebar-link ${activeTab === 'export' ? 'active' : ''}`}
            onClick={() => {
              setEditingDriver(null);
              setActiveTab('export');
              setDrawerOpen(false);
            }}
          >
            <Download size={18} /> <span className="sidebar-link-label">Export Data</span>
          </button>
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="sidebar-link"
            onClick={() => {
              setDrawerOpen(false);
              onBackToDirectory();
            }}
          >
            <ArrowLeft size={18} /> <span className="sidebar-link-label">View Directory</span>
          </button>
          <button
            type="button"
            className="sidebar-link"
            onClick={() => {
              setDrawerOpen(false);
              onSignOut();
            }}
          >
            <LogOut size={18} /> <span className="sidebar-link-label">Sign out</span>
          </button>
        </div>
      </aside>

      {/* Main Admin Workspace */}
      <main className="admin-main">
        <div className="admin-topbar">
          <div>
            {activeTab === 'dashboard' && (
              <>
                <h1>Driver Directory</h1>
                <p>Manage driver records, ratings, and Excel/CSV spreadsheet imports.</p>
              </>
            )}
            {activeTab === 'add' && (
              <>
                <h1>{editingDriver ? 'Edit Driver' : 'Add Driver'}</h1>
                <p>
                  {editingDriver
                    ? `Updating profile for ${editingDriver.name}.`
                    : 'Register a new driver, vendor, or owner manually.'}
                </p>
              </>
            )}
            {activeTab === 'import' && (
              <>
                <h1>Import Data</h1>
                <p>Upload Excel (.xlsx, .xls) or CSV spreadsheets in the Drivers Contact format.</p>
              </>
            )}
            {activeTab === 'export' && (
              <>
                <h1>Export Data</h1>
                <p>Download your driver directory records as Excel (.xlsx) or CSV (.csv).</p>
              </>
            )}
          </div>

          <div className="admin-topbar-actions">
            {activeTab !== 'dashboard' && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setEditingDriver(null);
                  setActiveTab('dashboard');
                }}
              >
                <ArrowLeft size={15} /> Back to Dashboard
              </button>
            )}
            <button type="button" className="btn btn-secondary btn-sm" onClick={onBackToDirectory}>
              <ArrowLeft size={15} /> Back to Directory
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={onSignOut}>
              <LogOut size={15} /> Sign out
            </button>
          </div>
        </div>

        {loadError && (
          <div className="notice-bar">
            <span>{loadError}</span>
          </div>
        )}

        {toast && (
          <div className="notice-bar">
            <span>{toast}</span>
          </div>
        )}

        {/* DASHBOARD TAB */}
        {activeTab === 'dashboard' && (
          <>
            <section className="stat-grid" aria-label="Directory statistics">
              <div className="stat-card">
                <div className="stat-icon">
                  <Users size={20} />
                </div>
                <div>
                  <div className="stat-value">{stats.total}</div>
                  <div className="stat-label">Total Records</div>
                </div>
              </div>

              <div className="stat-card">
                <div className="stat-icon">
                  <Star size={20} />
                </div>
                <div>
                  <div className="stat-value">{stats.rated}</div>
                  <div className="stat-label">Rated Profiles</div>
                </div>
              </div>

              <div className="stat-card">
                <div className="stat-icon">
                  <UserCheck size={20} />
                </div>
                <div>
                  <div className="stat-value">{stats.owners}</div>
                  <div className="stat-label">Owner Profiles</div>
                </div>
              </div>

              <div className="stat-card">
                <div className="stat-icon">
                  <MapPin size={20} />
                </div>
                <div>
                  <div className="stat-value">{stats.cities}</div>
                  <div className="stat-label">Cities Covered</div>
                </div>
              </div>
            </section>

            {/* Action Toolbar — Image 2 */}
            <section className="admin-toolbar">
              <div className="toolbar-group">
                <button type="button" className="btn btn-primary btn-sm" onClick={handleOpenAdd}>
                  <UserPlus size={15} /> + Add Driver
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setActiveTab('import')}
                >
                  <UploadCloud size={15} /> Import
                </button>
              </div>
              <span className="toolbar-note">Accepted imports: Excel (.xlsx, .xls), CSV</span>
            </section>

            {/* Manage Records */}
            <div className="section-header-row">
              <h2>Manage records ({filteredRecords.length})</h2>
              <div className="input-with-icon" style={{ minWidth: 260 }}>
                <span className="input-icon">
                  <Search size={15} />
                </span>
                <input
                  type="text"
                  className="control has-icon"
                  placeholder="Search driver name, city, phone..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>
            </div>

            {filteredRecords.length === 0 ? (
              <div className="empty-state">
                <Users size={28} />
                <h3>No records match this search</h3>
                <p>Add a new driver manually, upload an Excel/CSV file, or clear your search.</p>
              </div>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>City / Area</th>
                      <th>Car Category</th>
                      <th>Plate / No.</th>
                      <th>Phone(s)</th>
                      <th>Categories</th>
                      <th>Quality / Rating</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRecords.map((driver) => (
                      <tr key={driver.id}>
                        <td>
                          <strong>{driver.name}</strong>
                        </td>
                        <td>
                          <strong>{driver.city}</strong>
                          <div style={{ fontSize: '0.76rem' }}>{driver.area}</div>
                        </td>
                        <td>{(driver.vehicles || []).join(', ')}</td>
                        <td>
                          <span className="badge badge-plate">{driver.numberPlate || 'COMMERCIAL'}</span>
                          {driver.vehicleNumber && (
                            <div style={{ fontSize: '0.74rem', marginTop: 3 }}>
                              {driver.vehicleNumber}
                            </div>
                          )}
                        </td>
                        <td>
                          {(driver.phones || []).map((p) => (
                            <div key={p} style={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                              {p}
                            </div>
                          ))}
                        </td>
                        <td>
                          <div className="badge-row">
                            {(driver.categories || []).map((cat) => (
                              <span key={cat} className={getBadgeClass(cat)}>
                                {cat}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td>
                          <div style={{ fontSize: '0.72rem', fontWeight: 700 }}>
                            V: {driver.vehicleQuality || 'UNKNOWN'} | B: {driver.driverBehavior || 'UNKNOWN'}
                          </div>
                          <StarRating
                            value={driver.rating}
                            size={12}
                            filledColor="#F59E0B"
                            emptyColor="#FFFFFF"
                            strokeColor="#D1D5DB"
                          />
                        </td>
                        <td>
                          <div className="table-actions">
                            <button
                              type="button"
                              className="btn-icon"
                              onClick={() => handleOpenEdit(driver)}
                              aria-label={`Edit ${driver.name}`}
                              title="Edit"
                            >
                              <Edit3 size={15} />
                            </button>
                            <button
                              type="button"
                              className="btn-icon"
                              onClick={() => handleDelete(driver)}
                              aria-label={`Delete ${driver.name}`}
                              title="Delete"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {/* ADD / EDIT DRIVER TAB */}
        {activeTab === 'add' && (
          <DriverForm
            drivers={drivers}
            customVehicles={customVehicles}
            onAddCustomVehicle={onAddCustomVehicle}
            initialDriver={editingDriver}
            onSave={handleFormSave}
            onCancel={() => {
              setEditingDriver(null);
              setActiveTab('dashboard');
            }}
          />
        )}

        {/* IMPORT DATA TAB */}
        {activeTab === 'import' && (
          <ImportDataPanel
            onImportRecords={handleImport}
            onCancel={() => setActiveTab('dashboard')}
          />
        )}

        {/* EXPORT DATA TAB */}
        {activeTab === 'export' && (
          <div className="import-card">
            <div>
              <h2 style={{ fontSize: '1.2rem', fontWeight: 800 }}>
                Export Driver Directory
              </h2>
              <p style={{ fontSize: '0.84rem', marginTop: 4 }}>
                {drivers.length} {drivers.length === 1 ? 'record' : 'records'} ready to download.
              </p>
            </div>

            <div className="toolbar-group">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  exportDriversToExcel(drivers);
                  showToast('Exported directory to Excel (.xlsx).');
                }}
              >
                <FileSpreadsheet size={16} /> Export Excel
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  exportDriversToCSV(drivers);
                  showToast('Exported directory to CSV (.csv).');
                }}
              >
                <FileText size={16} /> Export CSV
              </button>
            </div>
          </div>
        )}
      </main>

      {pendingDelete && (
        <div
          className="modal-backdrop"
          onClick={() => setPendingDelete(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-confirm-title"
        >
          <div
            className="modal-card"
            style={{ maxWidth: 420 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <h2 id="delete-confirm-title" style={{ fontSize: '1.15rem', fontWeight: 800 }}>
                  Confirm Delete
                </h2>
                <p style={{ fontSize: '0.82rem', marginTop: 4 }}>
                  This action cannot be undone.
                </p>
              </div>
            </div>
            <p style={{ fontSize: '0.92rem' }}>
              Are you sure you want to delete <strong>{pendingDelete.name}</strong> contact from the driver directory?
            </p>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setPendingDelete(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={confirmDelete}
              >
                <Trash2 size={14} /> Yes, Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
