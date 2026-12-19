import React from 'react';
import {
  X,
  Phone,
  MessageCircle,
  MapPin,
  Car,
  ShieldCheck,
} from 'lucide-react';
import { StarRating } from './StarRating';

export function getInitials(name) {
  const words = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'DC';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

export function getBadgeClass(category) {
  const lower = String(category || '').toLowerCase();
  if (lower === 'owner') return 'badge badge-owner';
  if (lower === 'vendor') return 'badge badge-vendor';
  return 'badge badge-driver';
}

export function DriverDetailModal({ driver, onClose }) {
  if (!driver) return null;

  const waNumber = String(driver.whatsapp || driver.phones?.[0] || '').replace(/[^\d]/g, '');
  const waHref = waNumber ? `https://wa.me/${waNumber.length === 10 ? `91${waNumber}` : waNumber}` : null;

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal-card user-detail-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="driver-identity">
            <div className="identity-meta">
              <div className="identity-title">
                <strong>{driver.name}</strong>
              </div>
              <StarRating
                value={driver.rating}
                size={15}
                showLabel
                filledColor="#F59E0B"
                emptyColor="#FFFFFF"
                strokeColor="#D1D5DB"
              />
            </div>
          </div>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        <div className="badge-row" style={{ marginBottom: 16 }}>
          {(driver.categories || []).map((cat) => (
            <span key={cat} className={getBadgeClass(cat)}>
              {cat}
            </span>
          ))}
          <span className="badge badge-plate">{driver.numberPlate || 'COMMERCIAL'}</span>
        </div>

        <div className="modal-detail-grid">
          <div className="detail-item">
            <span>City / Place</span>
            <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <MapPin size={14} /> {driver.city || '—'}
            </strong>
          </div>
          <div className="detail-item">
            <span>Stand Name / Area</span>
            <strong>{driver.area || '—'}</strong>
          </div>
          <div className="detail-item">
            <span>Car Category</span>
            <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Car size={14} /> {(driver.vehicles || []).join(', ') || '—'}
            </strong>
          </div>
          <div className="detail-item">
            <span>Vehicle Number</span>
            <strong>{driver.vehicleNumber || 'Not Provided'}</strong>
          </div>
          <div className="detail-item">
            <span>Number Plate</span>
            <strong>{driver.numberPlate || 'COMMERCIAL'}</strong>
          </div>
          <div className="detail-item">
            <span>Vehicle Quality</span>
            <strong>{driver.vehicleQuality || 'UNKNOWN'}</strong>
          </div>
          <div className="detail-item">
            <span>Driver Behavior</span>
            <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <ShieldCheck size={14} /> {driver.driverBehavior || 'UNKNOWN'}
            </strong>
          </div>
        </div>

        <div className="detail-item" style={{ marginBottom: 12 }}>
          <span>Contact Number(s)</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 6 }}>
            {(driver.phones || []).length > 0 ? (
              driver.phones.map((num) => (
                <a key={num} href={`tel:${num}`} className="btn btn-secondary btn-sm">
                  <Phone size={14} /> {num}
                </a>
              ))
            ) : (
              <strong>No phone listed</strong>
            )}
            {waHref && (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary btn-sm wa-btn"
              >
                <MessageCircle size={14} /> WhatsApp
              </a>
            )}
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
