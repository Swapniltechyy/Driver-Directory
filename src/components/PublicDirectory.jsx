import React, { useMemo, useState } from 'react';
import {
  Search,
  MapPin,
  Building2,
  Car,
  RotateCcw,
  Users,
  Phone,
  MessageCircle,
  ArrowRight,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { CAR_CATEGORIES, ROLE_CATEGORIES } from '../data/constants';
import { StarRating } from './StarRating';
import { getBadgeClass } from './DriverDetailModal';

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

export function PublicDirectory({ drivers, customVehicles = [], onSelectDriver }) {
  const [search, setSearch] = useState('');
  const [selectedCity, setSelectedCity] = useState('ALL');
  const [selectedArea, setSelectedArea] = useState('ALL');
  const [selectedCar, setSelectedCar] = useState('ALL');
  const [selectedRoles, setSelectedRoles] = useState([]);
  const [sortBy, setSortBy] = useState('name-asc');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const cities = useMemo(() => {
    const map = new Map();
    drivers.forEach((d) => {
      splitList(d.city).forEach((value) => {
        const key = value.toLowerCase();
        if (!map.has(key)) map.set(key, value);
      });
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [drivers]);

  const areas = useMemo(() => {
    const map = new Map();
    drivers.forEach((d) => {
      const driverCities = splitList(d.city).map((c) => c.toLowerCase());
      if (
        selectedCity !== 'ALL' &&
        !driverCities.includes(selectedCity.toLowerCase())
      ) {
        return;
      }
      splitList(d.area).forEach((areaVal) => {
        const key = areaVal.toLowerCase();
        if (!map.has(key)) map.set(key, areaVal);
      });
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [drivers, selectedCity]);

  const carOptions = useMemo(() => {
    const map = new Map();
    CAR_CATEGORIES.forEach((v) => {
      const value = String(v || '').trim();
      if (value) map.set(value.toLowerCase(), value);
    });
    customVehicles.forEach((v) => {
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
    return Array.from(map.values());
  }, [drivers, customVehicles]);

  const toggleRole = (role) => {
    setSelectedRoles((prev) =>
      prev.includes(role) ? prev.filter((r) => r !== role) : [...prev, role]
    );
  };

  const handleCityChange = (val) => {
    setSelectedCity(val);
    setSelectedArea('ALL');
  };

  const clearFilters = () => {
    setSearch('');
    setSelectedCity('ALL');
    setSelectedArea('ALL');
    setSelectedCar('ALL');
    setSelectedRoles([]);
    setSortBy('name-asc');
  };

  const filteredDrivers = useMemo(() => {
    const query = search.trim().toLowerCase();

    const list = drivers.filter((driver) => {
      if (query) {
        const haystack = [
          driver.name,
          driver.city,
          driver.area,
          driver.vehicleNumber,
          ...(driver.vehicles || []),
          ...(driver.phones || []),
          ...(driver.categories || []),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }

      if (
        selectedCity !== 'ALL' &&
        !splitList(driver.city).some(
          (c) => c.toLowerCase() === selectedCity.toLowerCase()
        )
      ) {
        return false;
      }

      if (
        selectedArea !== 'ALL' &&
        !splitList(driver.area).some(
          (a) => a.toLowerCase() === selectedArea.toLowerCase()
        )
      ) {
        return false;
      }

      if (selectedCar !== 'ALL') {
        const matchCar = (driver.vehicles || []).some(
          (v) => v.toLowerCase() === selectedCar.toLowerCase()
        );
        if (!matchCar) return false;
      }

      if (selectedRoles.length > 0) {
        const hasAllRoles = selectedRoles.every((role) =>
          (driver.categories || []).includes(role)
        );
        if (!hasAllRoles) return false;
      }

      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'name-asc') return a.name.localeCompare(b.name);
      if (sortBy === 'name-desc') return b.name.localeCompare(a.name);
      if (sortBy === 'city-asc') return (a.city || '').localeCompare(b.city || '');
      if (sortBy === 'rating-desc') return (b.rating || 0) - (a.rating || 0);
      return 0;
    });

    return list;
  }, [drivers, search, selectedCity, selectedArea, selectedCar, selectedRoles, sortBy]);

  const hasActiveFilters =
    Boolean(search.trim()) ||
    selectedCity !== 'ALL' ||
    selectedArea !== 'ALL' ||
    selectedCar !== 'ALL' ||
    selectedRoles.length > 0;

  return (
    <main className="directory-page">
      {/* Filter Bar — Search + collapsible Filters */}
      <section className="filter-bar" aria-label="Filter drivers">
        <div className="input-with-icon">
          <span className="input-icon">
            <Search size={16} />
          </span>
          <input
            id="search-driver"
            type="text"
            className="control has-icon"
            placeholder="Search driver name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search driver name"
          />
        </div>

        <button
          type="button"
          className={`filter-toggle-btn ${filtersOpen ? 'open' : ''}`}
          onClick={() => setFiltersOpen((prev) => !prev)}
          aria-expanded={filtersOpen}
        >
          <SlidersHorizontal size={16} />
          <span>Filters</span>
          {filtersOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>

        {filtersOpen && (
          <div className="filter-panel">
            <div className="filter-field">
              <label className="filter-label" htmlFor="filter-city">
                City
              </label>
              <div className="input-with-icon">
                <span className="input-icon">
                  <MapPin size={16} />
                </span>
                <select
                  id="filter-city"
                  className="control has-icon"
                  value={selectedCity}
                  onChange={(e) => handleCityChange(e.target.value)}
                >
                  <option value="ALL">All Cities</option>
                  {cities.map((city) => (
                    <option key={city} value={city}>
                      {city}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="filter-field">
              <label className="filter-label" htmlFor="filter-area">
                Area / Stand
              </label>
              <div className="input-with-icon">
                <span className="input-icon">
                  <Building2 size={16} />
                </span>
                <select
                  id="filter-area"
                  className="control has-icon"
                  value={selectedArea}
                  onChange={(e) => setSelectedArea(e.target.value)}
                >
                  <option value="ALL">All Stands</option>
                  {areas.map((area) => (
                    <option key={area} value={area}>
                      {area}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="filter-field">
              <label className="filter-label" htmlFor="filter-car">
                Car Category
              </label>
              <div className="input-with-icon">
                <span className="input-icon">
                  <Car size={16} />
                </span>
                <select
                  id="filter-car"
                  className="control has-icon"
                  value={selectedCar}
                  onChange={(e) => setSelectedCar(e.target.value)}
                >
                  <option value="ALL">All Car Categories</option>
                  {carOptions.map((car) => (
                    <option key={car} value={car}>
                      {car}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="filter-field">
              <span className="filter-label">Category</span>
              <div className="category-checkbox-group">
                {ROLE_CATEGORIES.map((role) => {
                  const active = selectedRoles.includes(role);
                  return (
                    <label
                      key={role}
                      className={`check-pill role-${role.toLowerCase()} ${active ? 'active' : ''}`}
                    >
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() => toggleRole(role)}
                      />
                      {role}
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="filter-field">
              <button
                type="button"
                className="btn btn-secondary"
                style={{ height: 42, width: '100%' }}
                onClick={clearFilters}
              >
                <RotateCcw size={15} /> Clear
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Results Header */}
      <div className="results-header">
        <div className="results-summary">
          <div className="results-icon">
            <Users size={18} />
          </div>
          <div>
            <h2>
              {filteredDrivers.length}{' '}
              {filteredDrivers.length === 1 ? 'driver' : 'drivers'} found
            </h2>
          </div>
        </div>

        <div className="sort-box">
          <label htmlFor="sort-drivers">Sort by:</label>
          <select
            id="sort-drivers"
            className="control"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            <option value="name-asc">Name (A-Z)</option>
            <option value="name-desc">Name (Z-A)</option>
            <option value="city-asc">City (A-Z)</option>
            <option value="rating-desc">Rating (High-Low)</option>
          </select>
        </div>
      </div>

      {/* Driver Cards List */}
      {filteredDrivers.length === 0 ? (
        <div className="empty-state">
          <Car size={32} />
          <h3>No matching drivers found</h3>
          <p>
            Try adjusting your search, city, area/stand, car category, or role
            filters to view available contacts.
          </p>
          <button type="button" className="btn btn-primary" onClick={clearFilters}>
            <RotateCcw size={15} /> Reset All Filters
          </button>
        </div>
      ) : (
        <section className="driver-list" aria-label="Driver contacts">
          {filteredDrivers.map((driver, index) => {
            const primaryWa = String(
              driver.whatsapp || driver.phones?.[0] || ''
            ).replace(/[^\d]/g, '');
            const waHref = primaryWa
              ? `https://wa.me/${primaryWa.length === 10 ? `91${primaryWa}` : primaryWa}`
              : null;
            const accentClass = `card-accent-${index % 5}`;

            return (
              <article key={driver.id} className={`driver-card user-card ${accentClass}`}>
                {/* Identity */}
                <div className="driver-identity">
                  <div className="identity-meta">
                    <div className="identity-title">
                      <strong>{driver.name}</strong>
                      <span className="identity-sep">|</span>
                      <span className="identity-vehicle">
                        {(driver.vehicles || []).join(', ') || 'Unspecified'}
                      </span>
                    </div>
                    <StarRating
                      value={driver.rating}
                      size={14}
                      filledColor="#F59E0B"
                      emptyColor="#FFFFFF"
                      strokeColor="#D1D5DB"
                    />
                  </div>
                </div>

                {/* Contact */}
                <div className="driver-contact-col">
                  <div className="phone-stack">
                    {(driver.phones || []).length > 0 ? (
                      driver.phones.map((phone) => (
                        <a
                          key={phone}
                          href={`tel:${phone}`}
                          className="phone-link"
                        >
                          <Phone size={14} />
                          {phone}
                        </a>
                      ))
                    ) : (
                      <span style={{ fontSize: '0.82rem', fontWeight: 600 }}>
                        No number
                      </span>
                    )}
                  </div>
                  {waHref && (
                    <div className="wa-mobile-wrap">
                      <span className="wa-divider" aria-hidden="true">|</span>
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="wa-link-group"
                        aria-label={`Message ${driver.name} on WhatsApp`}
                        title="Open WhatsApp"
                      >
                        <span className="btn-icon-circle wa-btn">
                          <MessageCircle size={16} />
                        </span>
                        <span className="wa-number-mobile">
                          {driver.whatsapp || driver.phones?.[0]}
                        </span>
                      </a>
                    </div>
                  )}
                </div>

                {/* Location */}
                <div className="driver-location-col">
                  <MapPin size={16} style={{ marginTop: 2, flexShrink: 0 }} />
                  <div>
                    <div className="loc-city">{driver.city || 'Unknown'}</div>
                    <div className="loc-area">{driver.area || 'Main Stand'}</div>
                  </div>
                </div>

                {/* Categories */}
                <div className="driver-categories-col">
                  <span className="col-micro-label">Categories</span>
                  <div className="badge-row">
                    {(driver.categories || []).map((cat) => (
                      <span key={cat} className={getBadgeClass(cat)}>
                        {cat}
                      </span>
                    ))}
                  </div>
                </div>

                {/* View Details Arrow */}
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="btn-icon"
                    onClick={() => onSelectDriver(driver)}
                    aria-label={`View details for ${driver.name}`}
                    title="View details"
                  >
                    <ArrowRight size={18} />
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </main>
  );
}
