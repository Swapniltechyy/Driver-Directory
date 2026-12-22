import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Save, Plus, X, ChevronDown, Check } from 'lucide-react';
import {
  CAR_CATEGORIES,
  ROLE_CATEGORIES,
  NUMBER_PLATE_TYPES,
  QUALITY_LEVELS,
  BEHAVIOR_LEVELS,
} from '../data/constants';
import { StarRating } from './StarRating';

function splitList(raw) {
  const map = new Map();
  String(raw || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .forEach((item) => {
      const key = item.toLowerCase();
      if (!map.has(key)) map.set(key, item);
    });
  return Array.from(map.values());
}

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

export function DriverForm({
  drivers = [],
  customVehicles = [],
  onAddCustomVehicle,
  initialDriver,
  onSave,
  onCancel,
}) {
  const [form, setForm] = useState(getEmptyForm());
  const [error, setError] = useState('');
  const [localAddedVehicles, setLocalAddedVehicles] = useState([]);
  const [cityMenuOpen, setCityMenuOpen] = useState(false);
  const [areaMenuOpen, setAreaMenuOpen] = useState(false);
  const cityWrapRef = useRef(null);
  const areaWrapRef = useRef(null);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (cityWrapRef.current && !cityWrapRef.current.contains(e.target)) {
        setCityMenuOpen(false);
      }
      if (areaWrapRef.current && !areaWrapRef.current.contains(e.target)) {
        setAreaMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const existingCities = useMemo(() => {
    const map = new Map();
    drivers.forEach((d) => {
      splitList(d.city).forEach((value) => {
        const key = value.toLowerCase();
        if (!map.has(key)) map.set(key, value);
      });
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [drivers]);

  const selectedCityKeys = useMemo(
    () => new Set(splitList(form.city).map((c) => c.toLowerCase())),
    [form.city]
  );

  const selectedAreaKeys = useMemo(
    () => new Set(splitList(form.area).map((a) => a.toLowerCase())),
    [form.area]
  );

  const existingAreas = useMemo(() => {
    const filteredMap = new Map();
    const allMap = new Map();

    drivers.forEach((d) => {
      const driverAreas = splitList(d.area);
      const driverCityKeys = splitList(d.city).map((c) => c.toLowerCase());
      const matchesSelectedCity =
        selectedCityKeys.size > 0 && driverCityKeys.some((ck) => selectedCityKeys.has(ck));

      driverAreas.forEach((areaVal) => {
        const areaKey = areaVal.toLowerCase();
        if (!allMap.has(areaKey)) allMap.set(areaKey, areaVal);
        if (matchesSelectedCity && !filteredMap.has(areaKey)) {
          filteredMap.set(areaKey, areaVal);
        }
      });
    });

    const source = filteredMap.size > 0 ? filteredMap : allMap;
    return Array.from(source.values()).sort((a, b) => a.localeCompare(b));
  }, [drivers, selectedCityKeys]);

  const toggleMultiField = (field, item) => {
    setForm((prev) => {
      const current = splitList(prev[field]);
      const itemKey = item.toLowerCase();
      const exists = current.some((v) => v.toLowerCase() === itemKey);
      const next = exists
        ? current.filter((v) => v.toLowerCase() !== itemKey)
        : [...current, item];
      return { ...prev, [field]: next.join(', ') };
    });
  };

  const allVehicleOptions = useMemo(() => {
    const map = new Map();
    CAR_CATEGORIES.forEach((v) => {
      const value = String(v || '').trim();
      if (value) map.set(value.toLowerCase(), value);
    });
    [...customVehicles, ...localAddedVehicles].forEach((v) => {
      const value = String(v || '').trim();
      if (!value || value === 'Unspecified') return;
      const key = value.toLowerCase();
      if (!map.has(key)) map.set(key, value);
    });
    drivers.forEach((d) => {
      (d.vehicles || []).forEach((v) => {
        const value = String(v || '').trim();
        if (!value || value === 'Unspecified') return;
        const key = value.toLowerCase();
        if (!map.has(key)) map.set(key, value);
      });
    });
    form.vehicles.forEach((v) => {
      const value = String(v || '').trim();
      if (!value || value === 'Unspecified') return;
      const key = value.toLowerCase();
      if (!map.has(key)) map.set(key, value);
    });
    return Array.from(map.values());
  }, [drivers, customVehicles, localAddedVehicles, form.vehicles]);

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
      const key = vehicle.toLowerCase();
      const exists = prev.vehicles.some((v) => v.toLowerCase() === key);
      return {
        ...prev,
        vehicles: exists
          ? prev.vehicles.filter((v) => v.toLowerCase() !== key)
          : [...prev.vehicles, vehicle],
      };
    });
  };

  const addCustomVehicle = async () => {
    const cleaned = form.customVehicle.trim();
    if (!cleaned) return;
    setLocalAddedVehicles((prev) =>
      prev.some((v) => v.toLowerCase() === cleaned.toLowerCase()) ? prev : [...prev, cleaned]
    );
    if (onAddCustomVehicle) {
      try {
        await onAddCustomVehicle(cleaned);
      } catch (err) {
        setError(err.message || 'Failed to save custom vehicle.');
      }
    }
    setForm((prev) => ({
      ...prev,
      vehicles: prev.vehicles.some((v) => v.toLowerCase() === cleaned.toLowerCase())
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
    const whatsappDigits = form.whatsapp.replace(/\D/g, '').trim();
    const pendingCustom = form.customVehicle.trim();
    const finalVehicles =
      pendingCustom && !form.vehicles.some((v) => v.toLowerCase() === pendingCustom.toLowerCase())
        ? [...form.vehicles, pendingCustom]
        : form.vehicles;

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
    if (!whatsappDigits || whatsappDigits.length !== 10) {
      setError('Please enter a valid 10-digit WhatsApp number.');
      return;
    }
    const normalizedCities = splitList(form.city);
    const normalizedAreas = splitList(form.area);

    if (normalizedCities.length === 0) {
      setError('Please enter at least one city / place.');
      return;
    }
    if (normalizedAreas.length === 0) {
      setError('Please enter at least one area / stand.');
      return;
    }
    if (!form.numberPlate) {
      setError('Please select a number plate type.');
      return;
    }
    if (!form.vehicleNumber.trim()) {
      setError('Please enter the vehicle number.');
      return;
    }
    if (!form.vehicleQuality) {
      setError('Please select the vehicle quality.');
      return;
    }
    if (!form.driverBehavior) {
      setError('Please select the driver behavior.');
      return;
    }
    if (finalVehicles.length === 0) {
      setError('Please select or add at least one car category / vehicle model.');
      return;
    }
    if (form.categories.length === 0) {
      setError('Select at least one category (Driver, Vendor, or Owner).');
      return;
    }
    if (!form.rating || Number(form.rating) < 1) {
      setError('Please give a star rating (1 to 5 stars).');
      return;
    }

    const record = {
      id: initialDriver?.id || `drv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmedName,
      phones,
      whatsapp: whatsappDigits,
      vehicles: finalVehicles,
      city: normalizedCities.join(', '),
      area: normalizedAreas.join(', '),
      numberPlate: form.numberPlate,
      vehicleNumber: form.vehicleNumber.trim().toUpperCase(),
      vehicleQuality: form.vehicleQuality,
      driverBehavior: form.driverBehavior,
      categories: form.categories,
      rating: Number(form.rating),
      createdAt: initialDriver?.createdAt || new Date().toISOString(),
    };

    setError('');
    onSave(record);
  };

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
            WhatsApp Number *
          </label>
          <input
            id="drv-whatsapp"
            className="control"
            type="text"
            inputMode="numeric"
            placeholder="Enter 10-digit WhatsApp number"
            value={form.whatsapp}
            onChange={(e) =>
              setForm({
                ...form,
                whatsapp: e.target.value.replace(/\D/g, '').slice(0, 10),
              })
            }
          />
        </div>

        {/* City */}
        <div className="form-group">
          <label className="form-label" htmlFor="drv-city">
            City / Place *
          </label>
          <div className="combobox-wrap" ref={cityWrapRef}>
            <input
              id="drv-city"
              className="control combobox-input"
              type="text"
              placeholder="e.g. Darjeeling, Siliguri, Matigara"
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
            />
            <button
              type="button"
              className="combobox-toggle-btn"
              onClick={() => {
                setCityMenuOpen((prev) => !prev);
                setAreaMenuOpen(false);
              }}
              aria-label="Choose existing city"
              title="Choose existing city"
            >
              <ChevronDown size={16} />
            </button>
            {cityMenuOpen && (
              <div className="combobox-menu" role="listbox" aria-multiselectable="true">
                {existingCities.length > 0 ? (
                  existingCities.map((city) => {
                    const isSelected = selectedCityKeys.has(city.toLowerCase());
                    return (
                      <button
                        key={city}
                        type="button"
                        className={`combobox-option ${isSelected ? 'selected' : ''}`}
                        onClick={() => toggleMultiField('city', city)}
                      >
                        <span>{city}</span>
                        {isSelected && <Check size={14} />}
                      </button>
                    );
                  })
                ) : (
                  <div className="combobox-empty">No saved cities yet</div>
                )}
              </div>
            )}
          </div>
          <span className="form-hint">Separate multiple cities with commas or select from dropdown.</span>
        </div>

        {/* Area / Stand */}
        <div className="form-group">
          <label className="form-label" htmlFor="drv-area">
            Area / Stand *
          </label>
          <div className="combobox-wrap" ref={areaWrapRef}>
            <input
              id="drv-area"
              className="control combobox-input"
              type="text"
              placeholder="e.g. Hakimpara, NJP"
              value={form.area}
              onChange={(e) => setForm({ ...form, area: e.target.value })}
            />
            <button
              type="button"
              className="combobox-toggle-btn"
              onClick={() => {
                setAreaMenuOpen((prev) => !prev);
                setCityMenuOpen(false);
              }}
              aria-label="Choose existing area or stand"
              title="Choose existing area or stand"
            >
              <ChevronDown size={16} />
            </button>
            {areaMenuOpen && (
              <div className="combobox-menu" role="listbox" aria-multiselectable="true">
                {existingAreas.length > 0 ? (
                  existingAreas.map((area) => {
                    const isSelected = selectedAreaKeys.has(area.toLowerCase());
                    return (
                      <button
                        key={area}
                        type="button"
                        className={`combobox-option ${isSelected ? 'selected' : ''}`}
                        onClick={() => toggleMultiField('area', area)}
                      >
                        <span>{area}</span>
                        {isSelected && <Check size={14} />}
                      </button>
                    );
                  })
                ) : (
                  <div className="combobox-empty">No saved stands yet</div>
                )}
              </div>
            )}
          </div>
          <span className="form-hint">Separate multiple areas / stands with commas or select from dropdown.</span>
        </div>

        {/* Number Plate */}
        <div className="form-group">
          <label className="form-label" htmlFor="drv-plate">
            Number Plate Type *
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
            Vehicle Number *
          </label>
          <input
            id="drv-vnum"
            className="control"
            type="text"
            placeholder="e.g. WB76C1768"
            value={form.vehicleNumber}
            onChange={(e) => setForm({ ...form, vehicleNumber: e.target.value })}
          />
        </div>

        {/* Vehicle Quality */}
        <div className="form-group">
          <label className="form-label" htmlFor="drv-vqual">
            Vehicle Quality *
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
            Driver Behavior *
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
          <span className="form-label">Car Category / Vehicle Model(s) *</span>
          <div className="vehicle-chip-grid">
            {allVehicleOptions.map((vehicle) => {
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
          <span className="form-label">Star Rating *</span>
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
