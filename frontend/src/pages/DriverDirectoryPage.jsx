import React, { useState, useEffect, useCallback, useRef, useTransition } from 'react';
import { computeOptimisticRating } from '../utils/optimisticRating';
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

  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [drivers, setDrivers] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [isPending, startTransition] = useTransition();
  const loadSeqRef = useRef(0);
  const ratingTimersRef = useRef(new Map());
  const ratingSeqRef = useRef(new Map());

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

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 280);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const loadDrivers = useCallback(async (overrideSearch) => {
    const seq = ++loadSeqRef.current;
    const activeSearch = overrideSearch !== undefined ? overrideSearch : debouncedSearch;
    setError('');
    if (drivers.length === 0) {
      setLoading(true);
    } else {
      setIsRefreshing(true);
    }
    try {
      const data = await fetchDrivers({
        searchQuery: activeSearch,
        selectedCity,
        selectedArea,
        selectedCarCategory,
        selectedCategories,
        sortOption
      });
      if (seq !== loadSeqRef.current) return;
      startTransition(() => {
        setDrivers(data.drivers || []);
        setTotalCount(data.total ?? (data.drivers ? data.drivers.length : 0));
      });
    } catch (err) {
      if (seq !== loadSeqRef.current) return;
      setError(err.message || 'Failed to load drivers directory');
      if (drivers.length === 0) {
        setDrivers([]);
        setTotalCount(0);
      }
    } finally {
      if (seq === loadSeqRef.current) {
        setLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [debouncedSearch, selectedCity, selectedArea, selectedCarCategory, selectedCategories, sortOption]);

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

  const handleUpdateRating = (driverId, newRating) => {
    const snapshot = drivers.find(d => d.id === driverId) || (selectedDriver?.id === driverId ? selectedDriver : null);
    if (snapshot) {
      const optimistic = computeOptimisticRating(snapshot, newRating);
      setDrivers(prevDrivers => prevDrivers.map(d => (d.id === driverId ? optimistic : d)));
      setSelectedDriver(prev => (prev && prev.id === driverId ? optimistic : prev));
    }

    const existingTimer = ratingTimersRef.current.get(driverId);
    if (existingTimer) clearTimeout(existingTimer);

    const nextSeq = (ratingSeqRef.current.get(driverId) || 0) + 1;
    ratingSeqRef.current.set(driverId, nextSeq);

    const timer = setTimeout(async () => {
      ratingTimersRef.current.delete(driverId);
      try {
        const updated = await updateDriverRating(driverId, newRating);
        if (ratingSeqRef.current.get(driverId) !== nextSeq) return;
        setDrivers(prevDrivers => prevDrivers.map(d => (d.id === driverId ? updated : d)));
        setSelectedDriver(prev => (prev && prev.id === driverId ? updated : prev));
      } catch (err) {
        if (ratingSeqRef.current.get(driverId) !== nextSeq) return;
        if (snapshot) {
          setDrivers(prevDrivers => prevDrivers.map(d => (d.id === driverId ? snapshot : d)));
          setSelectedDriver(prev => (prev && prev.id === driverId ? snapshot : prev));
        }
        setError(err.message || 'Failed to update driver rating');
      }
    }, 320);

    ratingTimersRef.current.set(driverId, timer);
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
        onSearch={() => { setDebouncedSearch(searchQuery); loadDrivers(searchQuery); }}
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

        {(isRefreshing || isPending) && (
          <span className="sync-pill" role="status" aria-live="polite">
            <i className="fa-solid fa-circle-notch fa-spin"></i> Updating...
          </span>
        )}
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

      {loading && drivers.length === 0 ? (
        <div className="db-loader-card" role="status" aria-live="polite">
          <div className="db-loader-spinner">
            <i className="fa-solid fa-circle-notch fa-spin"></i>
          </div>
          <div>
            <strong>Loading drivers from database...</strong>
            <span>Fetching verified drivers, stands, and ratings</span>
          </div>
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
