import React, { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { computeOptimisticRating } from '../utils/optimisticRating';
import {
  createAdminDriver,
  deleteAdminDriver,
  downloadAdminFile,
  fetchAdminDrivers,
  fetchAreas,
  fetchCities,
  fetchVehicleCategories,
  importAdminDrivers,
  updateAdminDriver
} from '../services/api';

const EMPTY_FORM = {
  name: '',
  phone: '',
  whatsapp: '',
  city: '',
  area: '',
  vehicleMake: '',
  vehicleModel: '',
  categories: ['Driver'],
  rating: 0
};

export default function AdminPage({ onLogout }) {
  const [drivers, setDrivers] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [search, setSearch] = useState('');
  const [cities, setCities] = useState([]);
  const [areas, setAreas] = useState([]);
  const [vehicleCategories, setVehicleCategories] = useState([]);
  const [status, setStatus] = useState('');
  const [errorStatus, setErrorStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadingDrivers, setLoadingDrivers] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [importToast, setImportToast] = useState(null);
  const [isPending, startTransition] = useTransition();
  const loadSeqRef = useRef(0);
  const ratingTimersRef = useRef(new Map());
  const ratingSeqRef = useRef(new Map());
  const [totalRecords, setTotalRecords] = useState(0);
  const [editingId, setEditingId] = useState(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [currentView, setCurrentView] = useState('directory');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const sidebarRef = React.useRef(null);

  useEffect(() => {
    const handleClickOutside = event => {
      if (sidebarRef.current && !sidebarRef.current.contains(event.target)) {
        setIsMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const loadReferenceData = async () => {
    try {
      const [cityList, areaList, vehicleCatList] = await Promise.all([
        fetchCities(),
        fetchAreas('all'),
        fetchVehicleCategories()
      ]);
      setCities(cityList);
      setAreas(areaList);
      setVehicleCategories(vehicleCatList);
      setForm(prev => ({
        ...prev,
        city: prev.city || cityList[0]?.name || '',
        area: prev.area || areaList.find(a => a.cityId === cityList[0]?.id)?.name || ''
      }));
    } catch (err) {
      setErrorStatus(err.message || 'Failed to load location/vehicle reference data.');
    }
  };

  const loadDrivers = async (query = search) => {
    const seq = ++loadSeqRef.current;
    if (drivers.length === 0) {
      setLoadingDrivers(true);
    } else {
      setIsRefreshing(true);
    }
    setErrorStatus('');
    try {
      const data = await fetchAdminDrivers(query);
      if (seq !== loadSeqRef.current) return;
      startTransition(() => {
        setDrivers(data.drivers || []);
        setTotalRecords(data.total ?? (data.drivers ? data.drivers.length : 0));
      });
    } catch (err) {
      if (seq !== loadSeqRef.current) return;
      setErrorStatus(err.message || 'Failed to load driver records.');
      if (drivers.length === 0) setDrivers([]);
    } finally {
      if (seq === loadSeqRef.current) {
        setLoadingDrivers(false);
        setIsRefreshing(false);
      }
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      loadDrivers(search);
    }, 280);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    loadReferenceData();
  }, []);

  const visibleCount = drivers.length;
  const ratedCount = useMemo(() => drivers.filter(driver => driver.rating > 0).length, [drivers]);
  const roleCount = useMemo(() => drivers.filter(driver => driver.categories.includes('Owner')).length, [drivers]);

  const cityAreas = useMemo(() => {
    const selectedCity = cities.find(c => c.name.toLowerCase() === (form.city || '').toLowerCase());
    if (!selectedCity) return areas;
    return areas.filter(a => a.cityId === selectedCity.id);
  }, [areas, cities, form.city]);

  const updateForm = (key, value) => setForm(previous => ({ ...previous, [key]: value }));
  const toggleRole = role => setForm(previous => ({
    ...previous,
    categories: previous.categories.includes(role)
      ? previous.categories.filter(item => item !== role)
      : [...previous.categories, role]
  }));

  const buildDefaultForm = () => {
    const firstCity = cities[0];
    const firstArea = firstCity ? areas.find(a => a.cityId === firstCity.id) : null;
    return {
      ...EMPTY_FORM,
      city: firstCity?.name || '',
      area: firstArea?.name || ''
    };
  };

  const beginEdit = driver => {
    setEditingId(driver.id);
    setIsFormOpen(true);
    setForm({
      name: driver.name || '',
      phone: driver.phone || '',
      whatsapp: driver.whatsapp || '',
      city: driver.cityName || cities[0]?.name || '',
      area: driver.areaName || '',
      vehicleMake: driver.vehicleMake || '',
      vehicleModel: driver.vehicleModel || '',
      categories: driver.categories?.length ? driver.categories : ['Driver'],
      rating: driver.rating || 0
    });
  };

  const openCreate = () => {
    setEditingId(null);
    setIsFormOpen(false);
    setForm(buildDefaultForm());
    setCurrentView('add-driver');
  };

  const cancelEdit = () => {
    setEditingId(null);
    setIsFormOpen(false);
    setForm(buildDefaultForm());
    setCurrentView('directory');
  };

  const handleCreate = async event => {
    event.preventDefault();
    if (!form.name.trim()) return;
    setBusy(true);
    setStatus('');
    setErrorStatus('');
    try {
      if (editingId) {
        const updated = await updateAdminDriver(editingId, form);
        setStatus(`${updated.name} updated successfully.`);
      } else {
        const created = await createAdminDriver(form);
        setStatus(`${created.name} added successfully.`);
      }
      cancelEdit();
      await Promise.all([loadReferenceData(), loadDrivers('')]);
      setCurrentView('directory');
    } catch (err) {
      setErrorStatus(err.message || 'Failed to save driver record.');
    } finally {
      setBusy(false);
    }
  };

  const handleRating = (driver, rating) => {
    setErrorStatus('');
    const optimistic = computeOptimisticRating(driver, rating);
    setDrivers(previous => previous.map(item => (item.id === driver.id ? optimistic : item)));

    const existingTimer = ratingTimersRef.current.get(driver.id);
    if (existingTimer) clearTimeout(existingTimer);

    const nextSeq = (ratingSeqRef.current.get(driver.id) || 0) + 1;
    ratingSeqRef.current.set(driver.id, nextSeq);

    const timer = setTimeout(async () => {
      ratingTimersRef.current.delete(driver.id);
      try {
        const updated = await updateAdminDriver(driver.id, { rating });
        if (ratingSeqRef.current.get(driver.id) !== nextSeq) return;
        setDrivers(previous => previous.map(item => (item.id === driver.id ? updated : item)));
      } catch (err) {
        if (ratingSeqRef.current.get(driver.id) !== nextSeq) return;
        setDrivers(previous => previous.map(item => (item.id === driver.id ? driver : item)));
        setErrorStatus(err.message || 'Failed to update rating.');
      }
    }, 320);

    ratingTimersRef.current.set(driver.id, timer);
  };

  const handleVisibility = async driver => {
    const hidden = !driver.hidden;
    setErrorStatus('');
    try {
      const updated = await updateAdminDriver(driver.id, { hidden });
      setDrivers(previous => previous.map(item => (item.id === driver.id ? updated : item)));
      setStatus(`${updated.name} is now ${hidden ? 'hidden from' : 'visible in'} the public directory.`);
    } catch (err) {
      setErrorStatus(err.message || 'Failed to update visibility.');
    }
  };

  const handleDelete = async driver => {
    if (!window.confirm(`Delete ${driver.name}'s record?`)) return;
    setErrorStatus('');
    try {
      await deleteAdminDriver(driver.id);
      setDrivers(previous => previous.filter(item => item.id !== driver.id));
      setTotalRecords(prev => Math.max(0, prev - 1));
      setStatus(`${driver.name} deleted.`);
    } catch (err) {
      setErrorStatus(err.message || 'Failed to delete driver.');
    }
  };

  useEffect(() => {
    if (!importToast || importToast.phase === 'parsing') return;
    const timer = setTimeout(() => setImportToast(null), 5000);
    return () => clearTimeout(timer);
  }, [importToast]);

  const handleImport = async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    const isPdf = file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf';
    setIsMobileMenuOpen(false);
    setBusy(true);
    setStatus('');
    setErrorStatus('');
    setImportToast({
      phase: 'parsing',
      isPdf,
      fileName: file.name,
      title: isPdf ? 'Parsing PDF...' : 'Importing file...',
      message: isPdf
        ? 'Extracting driver rows from PDF and adding to Neon database'
        : 'Reading spreadsheet rows and auto-adding drivers'
    });
    try {
      const result = await importAdminDrivers(file);
      const errorNote = result.errors?.length ? ` Issues: ${result.errors.join('; ')}` : '';
      const summary = `${result.imported} records imported from ${result.format === 'pdf' ? 'PDF' : 'spreadsheet'}. ${result.skipped} rows skipped.${errorNote}`;
      setStatus(summary);
      setImportToast({
        phase: 'success',
        isPdf,
        fileName: file.name,
        title: isPdf ? 'PDF Parsed & Imported' : 'Import Complete',
        message: `${result.imported} driver${result.imported === 1 ? '' : 's'} added.${result.skipped ? ` ${result.skipped} skipped.` : ''}`
      });
      await Promise.all([loadReferenceData(), loadDrivers('')]);
    } catch (error) {
      const msg = error.message || 'Import failed.';
      setErrorStatus(msg);
      setImportToast({
        phase: 'error',
        isPdf,
        fileName: file.name,
        title: isPdf ? 'PDF Parse Failed' : 'Import Failed',
        message: msg
      });
    } finally {
      event.target.value = '';
      setBusy(false);
    }
  };

  const handleExport = async format => {
    setErrorStatus('');
    try {
      await downloadAdminFile(format);
    } catch (err) {
      setErrorStatus(err.message || `Export (${format.toUpperCase()}) failed.`);
    }
  };

  return (
    <main className={`admin-page ${isFullscreen ? 'admin-fullscreen' : ''}`}>
      <aside className="admin-sidebar" ref={sidebarRef}>
        <div className="sidebar-top-bar">
          <div className="sidebar-brand"><i className="fa-solid fa-mountain-sun"></i><span>Travel &amp; Tourism</span></div>
          <button
            type="button"
            className="sidebar-hamburger"
            aria-label={isMobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={isMobileMenuOpen}
            onClick={() => setIsMobileMenuOpen(prev => !prev)}
          >
            <i className={`fa-solid ${isMobileMenuOpen ? 'fa-xmark' : 'fa-bars'}`}></i>
          </button>
        </div>
        <nav className={`sidebar-nav ${isMobileMenuOpen ? 'open' : ''}`}>
          <a href="#dashboard" className={currentView === 'directory' || currentView === 'dashboard' ? 'active' : ''} onClick={(e) => { e.preventDefault(); setCurrentView('directory'); setIsMobileMenuOpen(false); }}><i className="fa-solid fa-house"></i>Dashboard</a>
          <a href="#add-driver" className={currentView === 'add-driver' ? 'active' : ''} onClick={(e) => { e.preventDefault(); openCreate(); setIsMobileMenuOpen(false); }}><i className="fa-solid fa-user-plus"></i>Add Driver</a>
          <label className="sidebar-action"><i className="fa-solid fa-cloud-arrow-up"></i>Import Data<input type="file" accept=".xlsx,.xls,.csv,.pdf" onChange={handleImport} disabled={busy} /></label>
          <button type="button" className="sidebar-mobile-logout" onClick={() => { setIsMobileMenuOpen(false); onLogout(); }}><i className="fa-solid fa-right-from-bracket"></i>Sign out</button>
        </nav>
      </aside>

      <section className="admin-main-content">
        <header className="admin-header">
          <div>
            {currentView === 'add-driver' ? (
              <>
                <button type="button" className="admin-back-btn" onClick={() => setCurrentView('directory')}><i className="fa-solid fa-arrow-left"></i> Back to Directory</button>
                <h1>Add Driver</h1>
                <p>Register a new driver in the directory.</p>
              </>
            ) : (
              <>
                <a className="admin-back-link" href="/">← Directory</a>
                <h1>Driver Directory</h1>
                <p>Manage driver records, ratings, and spreadsheet imports.</p>
              </>
            )}
          </div>
          <div className="admin-top-actions">
            <button className="admin-logout" type="button" onClick={onLogout}>Sign out</button>
          </div>
        </header>

        {status && <p className="admin-status" role="status">{status}</p>}
        {errorStatus && (
          <p className="admin-status" role="alert" style={{ background: '#FEF2F2', borderColor: '#FECACA', color: '#B91C1C' }}>
            {errorStatus}
          </p>
        )}

        <datalist id="admin-cities-list">
          {cities.map(city => <option key={city.id} value={city.name} />)}
        </datalist>
        <datalist id="admin-areas-list">
          {cityAreas.map(area => <option key={area.id} value={area.name} />)}
        </datalist>
        <datalist id="admin-vehicle-models-list">
          {vehicleCategories.map(vc => <option key={vc.id} value={vc.name} />)}
        </datalist>

        {currentView === 'add-driver' ? (
          <section className="admin-add-page">
            <form className="admin-form-card" onSubmit={handleCreate}>
              <div className="admin-form-grid">
                <label>
                  Full Name
                  <input
                    value={form.name}
                    onChange={event => updateForm('name', event.target.value)}
                    placeholder="Enter full name"
                    required
                  />
                </label>
                <label>
                  Phone Number
                  <input
                    value={form.phone}
                    onChange={event => updateForm('phone', event.target.value)}
                    placeholder="Enter phone number"
                  />
                </label>
              </div>
              <div className="admin-form-grid">
                <label>
                  Whatsapp Number
                  <input
                    value={form.whatsapp}
                    onChange={event => updateForm('whatsapp', event.target.value)}
                    placeholder="Enter WhatsApp number"
                  />
                </label>
                <label>
                  Vehicle Make
                  <input
                    value={form.vehicleMake}
                    onChange={event => updateForm('vehicleMake', event.target.value)}
                    placeholder="e.g. Toyota"
                  />
                </label>
              </div>
              <div className="admin-form-grid">
                <label>
                  City
                  <input
                    list="admin-cities-list"
                    value={form.city}
                    onChange={event => updateForm('city', event.target.value)}
                    placeholder="Select or enter city"
                    required
                  />
                </label>
                <label>
                  Area / Stand
                  <input
                    list="admin-areas-list"
                    value={form.area}
                    onChange={event => updateForm('area', event.target.value)}
                    placeholder="Enter stand or area"
                    required
                  />
                </label>
              </div>
              <div className="admin-form-grid">
                <label>
                  Vehicle Model
                  <input
                    list="admin-vehicle-models-list"
                    value={form.vehicleModel}
                    onChange={event => updateForm('vehicleModel', event.target.value)}
                    placeholder="e.g. Innova"
                  />
                </label>
              </div>
              <fieldset className="role-fieldset">
                <legend>Category</legend>
                {['Driver', 'Vendor', 'Owner'].map(role => (
                  <label key={role}>
                    <input
                      type="checkbox"
                      checked={form.categories.includes(role)}
                      onChange={() => toggleRole(role)}
                    /> {role}
                  </label>
                ))}
              </fieldset>
              <div className="admin-form-actions">
                <button className="admin-cancel-button" type="button" onClick={cancelEdit}>
                  Cancel
                </button>
                <button className="admin-primary-button" type="submit" disabled={busy}>
                  <i className={busy ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-floppy-disk'}></i> {busy ? 'Saving...' : 'Save Driver'}
                </button>
              </div>
            </form>
          </section>
        ) : (
          <>
            <section className="admin-summary">
              <div><i className="fa-solid fa-users"></i><strong>{totalRecords || visibleCount}</strong><span>Total Records</span></div>
              <div><i className="fa-solid fa-star"></i><strong>{ratedCount}</strong><span>Rated Profiles</span></div>
              <div><i className="fa-solid fa-user"></i><strong>{roleCount}</strong><span>Owner Profiles</span></div>
            </section>
            <section className="admin-toolbar">
              <div className="admin-toolbar-group">
                <button className="admin-primary-button" type="button" onClick={openCreate}>
                  <i className="fa-solid fa-plus"></i> Add Driver
                </button>
                <label className="import-button">
                  <i className="fa-solid fa-file-arrow-up"></i> Import
                  <input type="file" accept=".xlsx,.xls,.csv,.pdf" onChange={handleImport} disabled={busy} />
                </label>
                <button className="admin-outline-button" type="button" onClick={() => handleExport('xlsx')}>
                  <i className="fa-solid fa-file-excel"></i> Excel
                </button>
                <button className="admin-outline-button" type="button" onClick={() => handleExport('csv')}>
                  <i className="fa-solid fa-file-csv"></i> CSV
                </button>
                <button className="admin-outline-button" type="button" onClick={() => handleExport('pdf')}>
                  <i className="fa-solid fa-file-pdf"></i> PDF
                </button>
              </div>
              <span className="admin-toolbar-note">Accepted imports: Excel, CSV, PDF</span>
            </section>

            <section className={`admin-records ${isFullscreen ? 'records-expanded' : ''}`} id="directory">
              <div className="admin-records-toolbar">
                <div><p className="login-eyebrow">Directory data</p><h2>Manage records</h2></div>
                <div className="records-toolbar-actions">
                  {(isRefreshing || isPending) && (
                    <span className="sync-pill admin-sync-pill" role="status" aria-live="polite">
                      <i className="fa-solid fa-circle-notch fa-spin"></i> Syncing
                    </span>
                  )}
                  <div className="admin-search">
                    <i className="fa-solid fa-magnifying-glass"></i>
                    <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search driver name..." />
                  </div>
                  <button className="admin-fullscreen-button" type="button" onClick={() => setIsFullscreen(value => !value)} title={isFullscreen ? 'Exit full screen' : 'Full screen'}>
                    <i className={`fa-solid ${isFullscreen ? 'fa-compress' : 'fa-expand'}`}></i>
                  </button>
                </div>
              </div>
              <div className="admin-record-list">
                {drivers.map(driver => (
                  <article className={`admin-record ${driver.hidden ? 'record-hidden' : ''}`} key={driver.id}>
                    <div className="admin-record-main">
                      <div className="admin-record-avatar">{driver.initials}</div>
                      <div className="record-identity">
                        <h3>{driver.name}</h3>
                        <p><i className="fa-solid fa-car"></i> {[driver.vehicleMake, driver.vehicleModel].filter(Boolean).join(' ') || 'Vehicle not specified'}</p>
                      </div>
                    </div>
                    <div className="record-contact">
                      <a href={`tel:${(driver.phone || '').replace(/\s+/g, '')}`}><i className="fa-solid fa-phone"></i> {driver.phone || 'N/A'}</a>
                      {driver.whatsapp && (
                        <a className="admin-wa" href={`https://wa.me/${driver.whatsapp}`} target="_blank" rel="noreferrer"><i className="fa-brands fa-whatsapp"></i></a>
                      )}
                    </div>
                    <div className="record-location">
                      <strong><i className="fa-solid fa-location-dot"></i> {driver.cityName}</strong>
                      <span>{driver.areaName}</span>
                    </div>
                    <div className="record-category">
                      <small>Categories</small>
                      <div className="admin-badges">
                        {driver.categories.map(role => <span key={role} className={`role-${role.toLowerCase()}`}>{role}</span>)}
                      </div>
                    </div>
                    <div className="record-rating" title={`Avg: ${Number(driver.rating || 0).toFixed(1)}/5 (${driver.ratingCount || 0} ratings) | Your rating: ${driver.userRating || 0}/5`}>
                      {[1, 2, 3, 4, 5].map(star => {
                        const avg = Number(driver.rating) || 0;
                        const full = avg >= star - 0.25;
                        const half = !full && avg >= star - 0.75;
                        return (
                          <button
                            key={star}
                            type="button"
                            className={full || half ? 'star-filled' : 'star-empty'}
                            onClick={() => handleRating(driver, Number(driver.userRating) === star ? 0 : star)}
                            title={`Rate ${star} star${star > 1 ? 's' : ''} (Avg: ${avg.toFixed(1)}/5)`}
                            aria-label={`Rate ${star} star`}
                          >
                            <i className={`fa-solid ${half ? 'fa-star-half-stroke' : 'fa-star'}`}></i>
                          </button>
                        );
                      })}
                      <span className="record-rating-avg">
                        {Number(driver.rating) > 0
                          ? `${Number(driver.rating).toFixed(1)}${driver.ratingCount ? ` (${driver.ratingCount})` : ''}`
                          : '?'}
                      </span>
                    </div>
                    <div className="admin-record-actions">
                      <button type="button" onClick={() => beginEdit(driver)} title="Edit driver"><i className="fa-solid fa-pen"></i></button>
                      <button type="button" onClick={() => beginEdit(driver)} title="View driver"><i className="fa-solid fa-eye"></i></button>
                      <button type="button" onClick={() => handleVisibility(driver)} title={driver.hidden ? 'Show in public directory' : 'Hide from public directory'}>
                        <i className={`fa-solid ${driver.hidden ? 'fa-eye' : 'fa-eye-slash'}`}></i>
                      </button>
                      <button className="delete-button" type="button" onClick={() => handleDelete(driver)} title="Delete record"><i className="fa-solid fa-trash"></i></button>
                    </div>
                  </article>
                ))}
                {loadingDrivers && drivers.length === 0 && (
                  <div className="db-loader-card" role="status" aria-live="polite">
                    <div className="db-loader-spinner">
                      <i className="fa-solid fa-circle-notch fa-spin"></i>
                    </div>
                    <div>
                      <strong>Loading drivers from database...</strong>
                      <span>Fetching records, ratings, and stand locations</span>
                    </div>
                  </div>
                )}
                {!loadingDrivers && !drivers.length && <div className="admin-empty">No records match this search.</div>}
              </div>
              {isFormOpen && (
                <form className="admin-form admin-edit-popover" onSubmit={handleCreate}>
                  <div className="admin-section-heading">
                    <h2>Edit Driver</h2>
                    <button type="button" onClick={cancelEdit} disabled={busy} aria-label="Close"><i className="fa-solid fa-xmark"></i></button>
                  </div>
                  {busy && (
                    <div className="edit-saving-loader" role="status" aria-live="polite">
                      <i className="fa-solid fa-circle-notch fa-spin"></i>
                      <span>Saving changes to database...</span>
                    </div>
                  )}
                  <div className="admin-form-grid">
                    <label>Full Name<input value={form.name} onChange={event => updateForm('name', event.target.value)} required /></label>
                    <label>Phone Number<input value={form.phone} onChange={event => updateForm('phone', event.target.value)} /></label>
                  </div>
                  <div className="admin-form-grid">
                    <label>Whatsapp Number<input value={form.whatsapp} onChange={event => updateForm('whatsapp', event.target.value)} placeholder="Enter WhatsApp number" /></label>
                    <label>Vehicle Make<input value={form.vehicleMake} onChange={event => updateForm('vehicleMake', event.target.value)} placeholder="e.g. Toyota" /></label>
                  </div>
                  <div className="admin-form-grid">
                    <label>
                      City
                      <input
                        list="admin-cities-list"
                        value={form.city}
                        onChange={event => updateForm('city', event.target.value)}
                        required
                      />
                    </label>
                    <label>
                      Area / Stand
                      <input
                        list="admin-areas-list"
                        value={form.area}
                        onChange={event => updateForm('area', event.target.value)}
                        required
                      />
                    </label>
                  </div>
                  <div className="admin-form-grid">
                    <label>
                      Vehicle Model
                      <input
                        list="admin-vehicle-models-list"
                        value={form.vehicleModel}
                        onChange={event => updateForm('vehicleModel', event.target.value)}
                      />
                    </label>
                  </div>
                  <fieldset className="role-fieldset">
                    <legend>Category</legend>
                    {['Driver', 'Vendor', 'Owner'].map(role => (
                      <label key={role}><input type="checkbox" checked={form.categories.includes(role)} onChange={() => toggleRole(role)} /> {role}</label>
                    ))}
                  </fieldset>
                  <div className="admin-form-actions">
                    <button className="admin-cancel-button" type="button" onClick={cancelEdit}>Cancel</button>
                    <button className="admin-primary-button" type="submit" disabled={busy}>
                      <i className={busy ? 'fa-solid fa-spinner fa-spin' : 'fa-solid fa-floppy-disk'}></i> {busy ? 'Saving...' : 'Save'}
                    </button>
                  </div>
                </form>
              )}
            </section>
          </>
        )}
      </section>

      {importToast && (
        <div className={`import-toast import-toast-${importToast.phase}`} role="status" aria-live="polite">
          <div className="import-toast-icon">
            {importToast.phase === 'parsing' ? (
              <i className={`fa-solid ${importToast.isPdf ? 'fa-file-pdf' : 'fa-file-excel'} fa-beat-fade`}></i>
            ) : importToast.phase === 'success' ? (
              <i className="fa-solid fa-circle-check"></i>
            ) : (
              <i className="fa-solid fa-triangle-exclamation"></i>
            )}
          </div>
          <div className="import-toast-body">
            <div className="import-toast-title">
              <span>{importToast.title}</span>
              {importToast.phase === 'parsing' && <i className="fa-solid fa-spinner fa-spin"></i>}
            </div>
            <p className="import-toast-msg">{importToast.message}</p>
            <small className="import-toast-file">{importToast.fileName}</small>
            {importToast.phase === 'parsing' && (
              <div className="import-toast-progress" aria-hidden="true">
                <div className="import-toast-progress-bar"></div>
              </div>
            )}
          </div>
          {importToast.phase !== 'parsing' && (
            <button
              type="button"
              className="import-toast-close"
              aria-label="Dismiss notification"
              onClick={() => setImportToast(null)}
            >
              <i className="fa-solid fa-xmark"></i>
            </button>
          )}
        </div>
      )}
    </main>
  );
}
