import React from 'react';
import { Star } from 'lucide-react';

export function StarRating({
  value = 0,
  size = 14,
  showLabel = false,
  interactive = false,
  onChange,
  filledColor = '#000000',
  emptyColor = '#FFFFFF',
  strokeColor = '#000000',
}) {
  const safeVal = Number(value) || 0;

  return (
    <div className="stars-row" aria-label={`Rating ${safeVal} out of 5`}>
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= safeVal;
        if (interactive) {
          return (
            <button
              key={star}
              type="button"
              className="star-btn"
              onClick={() => onChange && onChange(star === safeVal ? 0 : star)}
              aria-label={`Set rating to ${star}`}
            >
              <Star
                size={size}
                color={filled ? filledColor : strokeColor}
                fill={filled ? filledColor : emptyColor}
                strokeWidth={2}
              />
            </button>
          );
        }
        return (
          <Star
            key={star}
            size={size}
            color={filled ? filledColor : strokeColor}
            fill={filled ? filledColor : emptyColor}
            strokeWidth={2}
          />
        );
      })}
      {showLabel && (
        <span className="rating-text">{safeVal > 0 ? `${safeVal}/5` : 'Unrated'}</span>
      )}
    </div>
  );
}
