import React, { useState, useEffect, useCallback } from 'react';
import Header from '../components/Header';
import SearchFilters from '../components/SearchFilters';
import DriverCard from '../components/DriverCard';
import DriverModal from '../components/DriverModal';
import EmptyState from '../components/EmptyState';
import {
  fetchCities,
  fetchAreas,
  fetchVehicleCategories,
  fetchDrivers,
  updateDriverRating
} from '../services/api';

export default function DriverDirectoryPage({ onLogout }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [cities, setCities] = useState([]);
  const [selectedCity, setSelectedCity] = useState('all');
  const [areas, setAreas] = useState([]);
  const [selectedArea, setSelectedArea] = useState('all');
  const [vehicleCategories, setVehicleCategories] = useState([]);
  const [selectedCarCategory, setSelectedCarCategory] = useState('all');
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const [sortOption, setSortOption] = useState('name-asc');

  const [drivers, setDrivers] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedDriver, setSelectedDriver] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 80);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    Promise.all([fetchCities(), fetchVehicleCategories()])
      .then(([cityData, vehicleCatData]) => {
        setCities(cityData);
        setVehicleCategories(vehicleCatData);
      })
      .catch(err => setError(err.message || 'Failed to load filter options'));
  }, []);

  useEffect(() => {
    fetchAreas(selectedCity)
      .then(data => {
        setAreas(data);
        setSelectedArea('all');
      })
      .catch(err => setError(err.message || 'Failed to load area options'));
  }, [selectedCity]);

  const loadDrivers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchDrivers({
        searchQuery,
        selectedCity,
        selectedArea,
        selectedCarCategory,
        selectedCategories,
        sortOption
      });
      setDrivers(data.drivers || []);
      setTotalCount(data.total ?? (data.drivers ? data.drivers.length : 0));
    } catch (err) {
      setError(err.message || 'Failed to load drivers directory');
      setDrivers([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  }, [searchQuery, selectedCity, selectedArea, selectedCarCategory, selectedCategories, sortOption]);

  useEffect(() => {
    loadDrivers();
  }, [loadDrivers]);

  const handleCategoryToggle = (categoryName) => {
    setSelectedCategories(prev => (
      prev.includes(categoryName)
        ? prev.filter(c => c !== categoryName)
        : [...prev, categoryName]
    ));
  };

  const handleClearFilters = () => {
    setSearchQuery('');
    setSelectedCity('all');
    setSelectedArea('all');
    setSelectedCarCategory('all');
    setSelectedCategories([]);
    setSortOption('name-asc');
    setIsPopoverOpen(false);
  };

  const handleSelectDriver = (driver) => {
    setSelectedDriver(driver);
    setIsModalOpen(true);
  };

  const handleUpdateRating = async (driverId, newRating) => {
    try {
      const updated = await updateDriverRating(driverId, newRating);
      setDrivers(prevDrivers =>
        prevDrivers.map(d => d.id === driverId ? updated : d)
      );
      setSelectedDriver(prev => (prev && prev.id === driverId ? updated : prev));
    } catch (err) {
      setError(err.message || 'Failed to update driver rating');
    }
  };

  return (
    <div className="app-container">
      <Header onLogout={onLogout} />

      <SearchFilters
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        cities={cities}
        selectedCity={selectedCity}
        setSelectedCity={setSelectedCity}
        areas={areas}
        selectedArea={selectedArea}
        setSelectedArea={setSelectedArea}
        vehicleCategories={vehicleCategories}
        selectedCarCategory={selectedCarCategory}
        setSelectedCarCategory={setSelectedCarCategory}
        selectedCategories={selectedCategories}
        onCategoryToggle={handleCategoryToggle}
        isPopoverOpen={isPopoverOpen}
        setIsPopoverOpen={setIsPopoverOpen}
        onSearch={loadDrivers}
        onClear={handleClearFilters}
      />

      {error && (
        <div className="admin-status" role="alert" style={{ background: '#FEF2F2', borderColor: '#FECACA', color: '#B91C1C', display: 'block', marginBottom: '14px' }}>
          {error}
        </div>
      )}

      <section className="results-bar">
        <div className="results-heading">
          <i className="fa-solid fa-users"></i>
          <div>
            <span className="results-count">
              {drivers.length} {drivers.length === 1 ? 'driver found' : 'drivers found'}
            </span>
            <small>Showing all available drivers</small>
          </div>
        </div>

        <div className="sort-wrapper">
          <select
            className="sort-select-btn"
            aria-label="Sort drivers list"
            value={sortOption}
            onChange={(e) => setSortOption(e.target.value)}
          >
            <option value="name-asc">Sort by: Name (A-Z)</option>
            <option value="name-desc">Sort by: Name (Z-A)</option>
            <option value="rating">Sort by: Ratings</option>
          </select>
        </div>
      </section>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '40px', color: '#64748B' }}>
          <i className="fa-solid fa-spinner fa-spin fa-2x"></i>
          <p style={{ marginTop: '12px', fontWeight: '500' }}>Loading drivers directory...</p>
        </div>
      ) : drivers.length > 0 ? (
        <main className="driver-list" aria-live="polite">
          {drivers.map(driver => (
            <DriverCard
              key={driver.id}
              driver={driver}
              selectedCategories={selectedCategories}
              onSelectDriver={handleSelectDriver}
            />
          ))}
        </main>
      ) : (
        <EmptyState onReset={handleClearFilters} />
      )}

      <footer className="footer-bar">
        <span>Showing {drivers.length} of {totalCount} drivers</span>
      </footer>

      <DriverModal
        driver={selectedDriver}
        selectedCategories={selectedCategories}
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onUpdateRating={handleUpdateRating}
      />

      <button
        type="button"
        className={`scroll-to-top-btn ${showScrollTop ? 'visible' : ''}`}
        onClick={scrollToTop}
        aria-label="Scroll to top of page"
        title="Back to top"
      >
        <i className="fa-solid fa-arrow-up"></i>
      </button>
    </div>
  );
}
