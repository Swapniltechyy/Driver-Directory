/**
 * Computes an optimistic driver object with updated userRating, average rating,
 * and ratingCount so star clicks feel instantaneous while syncing in the background.
 */
export function computeOptimisticRating(driver, nextUserRating) {
  const prevUserRating = Number(driver.userRating) || 0;
  const prevAvg = Number(driver.rating) || 0;
  const prevCount = Number(driver.ratingCount) || (prevAvg > 0 ? 1 : 0);

  let nextCount = prevCount;
  let nextAvg = prevAvg;

  if (prevUserRating > 0 && nextUserRating === 0) {
    nextCount = Math.max(0, prevCount - 1);
    nextAvg = nextCount > 0 ? (prevAvg * prevCount - prevUserRating) / nextCount : 0;
  } else if (prevUserRating > 0 && nextUserRating > 0) {
    nextCount = Math.max(1, prevCount);
    nextAvg = (prevAvg * nextCount - prevUserRating + nextUserRating) / nextCount;
  } else if (prevUserRating === 0 && nextUserRating > 0) {
    nextCount = prevCount + 1;
    nextAvg = (prevAvg * prevCount + nextUserRating) / nextCount;
  }

  return {
    ...driver,
    userRating: nextUserRating,
    rating: Math.round(Math.max(0, Math.min(5, nextAvg)) * 10) / 10,
    ratingCount: nextCount
  };
}
