import React, { useState, useEffect } from 'react';
import { Save, Plus, X } from 'lucide-react';
import {
  CAR_CATEGORIES,
  ROLE_CATEGORIES,
  NUMBER_PLATE_TYPES,
  QUALITY_LEVELS,
  BEHAVIOR_LEVELS,
} from '../data/constants';
import { StarRating } from './StarRating';

function getEmptyForm() {
  return {
    name: '',
    phonesText: '',
    whatsapp: '',
    city: '',
    area: '',
    vehicles: ['Swift Dzire'],
    customVehicle: '',
    numberPlate: 'COMMERCIAL',
    vehicleNumber: '',
    vehicleQuality: 'UNKNOWN',
    driverBehavior: 'UNKNOWN',
    categories: ['Driver'],
    rating: 4,
  };
}

export function DriverForm({ initialDriver, onSave, onCancel }) {
  const [form, setForm] = useState(getEmptyForm());
  const [error, setError] = useState('');

  useEffect(() => {
    if (initialDriver) {
      setForm({
        name: initialDriver.name || '',
        phonesText: (initialDriver.phones || []).join(', '),
        whatsapp: initialDriver.whatsapp || '',
        city: initialDriver.city || '',
        area: initialDriver.area || '',
        vehicles:
          initialDriver.vehicles && initialDriver.vehicles.length > 0
            ? initialDriver.vehicles
            : [],
        customVehicle: '',
        numberPlate: initialDriver.numberPlate || 'COMMERCIAL',
        vehicleNumber: initialDriver.vehicleNumber || '',
        vehicleQuality: initialDriver.vehicleQuality || 'UNKNOWN',
        driverBehavior: BEHAVIOR_LEVELS.includes(initialDriver.driverBehavior)
          ? initialDriver.driverBehavior
          : initialDriver.driverBehavior === 'MEDIUM'
            ? 'AVERAGE'
            : 'UNKNOWN',
        categories:
          initialDriver.categories && initialDriver.categories.length > 0
            ? initialDriver.categories
            : ['Driver'],
        rating: initialDriver.rating || 0,
      });
    } else {
      setForm(getEmptyForm());
    }
    setError('');
  }, [initialDriver]);

  const toggleVehicle = (vehicle) => {
    setForm((prev) => {
      const exists = prev.vehicles.includes(vehicle);
      return {
        ...prev,
        vehicles: exists
          ? prev.vehicles.filter((v) => v !== vehicle)
          : [...prev.vehicles, vehicle],
      };
    });
  };

  const addCustomVehicle = () => {
    const cleaned = form.customVehicle.trim();
    if (!cleaned) return;
    setForm((prev) => ({
      ...prev,
      vehicles: prev.vehicles.includes(cleaned)
        ? prev.vehicles
        : [...prev.vehicles, cleaned],
      customVehicle: '',
    }));
  };

  const toggleCategory = (role) => {
    setForm((prev) => {
      const exists = prev.categories.includes(role);
      const next = exists
        ? prev.categories.filter((c) => c !== role)
        : [...prev.categories, role];
      return { ...prev, categories: next };
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmedName = form.name.trim();
    const phones = form.phonesText
      .split(/[\r\n,;/]+/)
      .map((p) => p.replace(/\D/g, '').trim())
      .filter(Boolean);

    if (!trimmedName) {
      setError('Please enter the driver/contact full name.');
      return;
    }
    if (phones.length === 0) {
      setError('Please enter at least one 10-digit phone number.');
      return;
    }
    if (phones.some((p) => p.length !== 10)) {
      setError('Each phone number must be exactly 10 digits.');
      return;
    }
    if (!form.city.trim()) {
      setError('Please enter a city / place.');
      return;
    }
    if (form.categories.length === 0) {
      setError('Select at least one category (Driver, Vendor, or Owner).');
      return;
    }

    const record = {
      id: initialDriver?.id || `drv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmedName,
      phones,
      whatsapp: form.whatsapp.replace(/[^\d+]/g, '').trim() || phones[0],
      vehicles: form.vehicles.length > 0 ? form.vehicles : ['Unspecified'],
      city: form.city.trim(),
      area: form.area.trim() || 'Main Stand',
      numberPlate: form.numberPlate,
      vehicleNumber: form.vehicleNumber.trim().toUpperCase(),
      vehicleQuality: form.vehicleQuality,
      driverBehavior: form.driverBehavior,
      categories: form.categories,
      rating: Number(form.rating) || 0,
      createdAt: initialDriver?.createdAt || new Date().toISOString(),
    };

    setError('');
    onSave(record);
  };

  const customSelectedVehicles = form.vehicles.filter(
    (v) => !CAR_CATEGORIES.includes(v)
  );

  return (
    <form className="form-card" onSubmit={handleSubmit}>
      {error && (
        <div className="notice-bar">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError('')}
            style={{ color: '#FFFFFF' }}
            aria-label="Dismiss error"
          >
            <X size={16} />
          </button>
        </div>
      )}

      <div className="form-grid">
        {/* Full Name */}
        <div className="form-group">
          <label className="form-label" htmlFor="drv-name">
            Full Name *
          </label>
          <input
            id="drv-name"
            className="control"
            type="text"
            placeholder="Enter full name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </div>

        {/* Phone Number(s) */}
        <div className="form-group">
          <label className="form-label" htmlFor="drv-phone">
            Phone Number(s) *
          </label>
          <input
            id="drv-phone"
            className="control"
            type="text"
            inputMode="numeric"
            placeholder="e.g. 9832500507, 8617545109"
            value={form.phonesText}
            onChange={(e) => {
              const sanitized = e.target.value
                .replace(/[^\d,\s]/g, '')
                .split(',')
                .map((part) => part.replace(/\D/g, '').slice(0, 10))
                .join(', ');
              setForm({ ...form, phonesText: sanitized });
            }}
          />
          <span className="form-hint">10 digits only. Separate multiple numbers with commas.</span>
        </div>

        {/* WhatsApp Number */}
        <div className="form-group">
          <label className="form-label" htmlFor="drv-whatsapp">
            WhatsApp Number
          </label>
          <input
            id="drv-whatsapp"
            className="control"
            type="text"
            placeholder="Enter WhatsApp number"
            value={form.whatsapp}
            onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
          />
        </div>

        {/* City */}
        <div className="form-group">
          <label className="form-label" htmlFor="drv-city">
            City / Place *
          </label>
          <input
            id="drv-city"
            className="control"
            type="text"
            placeholder="e.g. Darjeeling, Siliguri, Matigara"
            value={form.city}
            onChange={(e) => setForm({ ...form, city: e.target.value })}
          />
        </div>

        {/* Area / Stand */}
        <div className="form-group">
          <label className="form-label" htmlFor="drv-area">
            Area / Stand
          </label>
          <input
            id="drv-area"
            className="control"
            type="text"
            placeholder="e.g. Chowrasta Stand, NJP, Khaprail More"
            value={form.area}
            onChange={(e) => setForm({ ...form, area: e.target.value })}
          />
        </div>

        {/* Number Plate */}
        <div className="form-group">
          <label className="form-label" htmlFor="drv-plate">
            Number Plate Type
          </label>
          <select
            id="drv-plate"
            className="control"
            value={form.numberPlate}
            onChange={(e) => setForm({ ...form, numberPlate: e.target.value })}
          >
            {NUMBER_PLATE_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>

        {/* Vehicle Number */}
        <div className="form-group">
          <label className="form-label" htmlFor="drv-vnum">
            Vehicle Number
          </label>
          <input
            id="drv-vnum"
            className="control"
            type="text"
            placeholder="e.g. WB76C1768 (optional)"
            value={form.vehicleNumber}
            onChange={(e) => setForm({ ...form, vehicleNumber: e.target.value })}
          />
        </div>

        {/* Vehicle Quality */}
        <div className="form-group">
          <label className="form-label" htmlFor="drv-vqual">
            Vehicle Quality
          </label>
          <select
            id="drv-vqual"
            className="control"
            value={form.vehicleQuality}
            onChange={(e) => setForm({ ...form, vehicleQuality: e.target.value })}
          >
            {QUALITY_LEVELS.map((q) => (
              <option key={q} value={q}>
                {q}
              </option>
            ))}
          </select>
        </div>

        {/* Driver Behavior */}
        <div className="form-group">
          <label className="form-label" htmlFor="drv-behav">
            Driver Behavior
          </label>
          <select
            id="drv-behav"
            className="control"
            value={form.driverBehavior}
            onChange={(e) => setForm({ ...form, driverBehavior: e.target.value })}
          >
            {BEHAVIOR_LEVELS.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>

        {/* Car Category Multi-Select (Image 4) */}
        <div className="form-group full-width">
          <span className="form-label">Car Category / Vehicle Model(s)</span>
          <div className="vehicle-chip-grid">
            {CAR_CATEGORIES.map((vehicle) => {
              const selected = form.vehicles.includes(vehicle);
              return (
                <button
                  key={vehicle}
                  type="button"
                  className={`vehicle-chip ${selected ? 'selected' : ''}`}
                  onClick={() => toggleVehicle(vehicle)}
                >
                  {vehicle}
                </button>
              );
            })}
            {customSelectedVehicles.map((vehicle) => (
              <button
                key={vehicle}
                type="button"
                className="vehicle-chip selected"
                onClick={() => toggleVehicle(vehicle)}
                title="Click to remove"
              >
                {vehicle} ×
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 8, maxWidth: 380 }}>
            <input
              type="text"
              className="control"
              placeholder="Add custom vehicle (e.g. Fronx)"
              value={form.customVehicle}
              onChange={(e) => setForm({ ...form, customVehicle: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addCustomVehicle();
                }
              }}
            />
            <button type="button" className="btn btn-secondary" onClick={addCustomVehicle}>
              <Plus size={16} /> Add
            </button>
          </div>
        </div>

        {/* Category Checkboxes (Image 3) */}
        <div className="form-group full-width">
          <span className="form-label">Category *</span>
          <div className="form-checkbox-box">
            {ROLE_CATEGORIES.map((role) => {
              const active = form.categories.includes(role);
              return (
                <label
                  key={role}
                  className={`check-pill role-${role.toLowerCase()} ${active ? 'active' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={() => toggleCategory(role)}
                  />
                  {role}
                </label>
              );
            })}
          </div>
        </div>

        {/* Rating Picker */}
        <div className="form-group full-width">
          <span className="form-label">Star Rating</span>
          <div className="rating-picker">
            <StarRating
              value={form.rating}
              size={22}
              interactive
              showLabel
              filledColor="#F59E0B"
              emptyColor="#FFFFFF"
              strokeColor="#D1D5DB"
              onChange={(nextVal) => setForm({ ...form, rating: nextVal })}
            />
          </div>
        </div>
      </div>

      <div className="form-actions">
        <button type="button" className="btn btn-secondary" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary">
          <Save size={16} /> {initialDriver ? 'Update Driver' : 'Save Driver'}
        </button>
      </div>
    </form>
  );
}
