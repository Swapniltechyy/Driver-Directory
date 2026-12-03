const ROLE_NAMES = ['Owner', 'Driver', 'Vendor'];

const AVATAR_PALETTE = [
  { bg: '#E0F2FE', color: '#0369A1' },
  { bg: '#DCFCE7', color: '#15803D' },
  { bg: '#F3E8FF', color: '#7E22CE' },
  { bg: '#FEF3C7', color: '#B45309' },
  { bg: '#CCFBF1', color: '#0F766E' },
  { bg: '#FEE2E2', color: '#B91C1C' },
  { bg: '#DBEAFE', color: '#1D4ED8' }
];

function cleanText(value) {
  return value === undefined || value === null ? '' : String(value).trim();
}

function buildInitials(name) {
  const parts = cleanText(name).split(/\s+/).filter(Boolean);
  if (!parts.length) return 'DR';
  return parts.map(part => part[0]).join('').slice(0, 2).toUpperCase();
}

function pickAvatarColors(name) {
  const seed = cleanText(name).split('').reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  return AVATAR_PALETTE[seed % AVATAR_PALETTE.length];
}

function slugify(value) {
  return cleanText(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function parseCategories(value) {
  const raw = Array.isArray(value) ? value : cleanText(value).split(/[,|+]/);
  const normalized = raw
    .map(item => cleanText(item).toLowerCase())
    .map(item => ROLE_NAMES.find(role => role.toLowerCase() === item))
    .filter(Boolean);
  return [...new Set(normalized)];
}

function matchesCarType(driver, carType) {
  if (!carType || carType === 'all') return true;
  const target = carType.toLowerCase().trim();
  const model = (driver.vehicleModel || '').toLowerCase().trim();
  const make = (driver.vehicleMake || '').toLowerCase().trim();
  const full = `${make} ${model}`.trim();
  const categoryName = (driver.vehicleCategoryName || '').toLowerCase().trim();

  if (categoryName && categoryName === target) return true;
  if (model === target || full === target) return true;
  if (model.includes(target) || full.includes(target)) return true;

  if (target === 'swift dezire') {
    return model.includes('swift') || model.includes('dzire') || model.includes('dezire') || full.includes('swift');
  }
  if (target === 'innova') {
    return model.includes('innova');
  }
  if (target === 'innova crysta') {
    return model.includes('crysta') || full.includes('innova crysta');
  }
  if (target === 'scorpio') {
    return model.includes('scorpio');
  }
  if (target === 'scorpio n') {
    return (model.includes('scorpio') && model.includes('n')) || full.includes('scorpio n');
  }
  if (target === 'wagenor') {
    return model.includes('wagon') || model.includes('wagen') || full.includes('wagon');
  }
  if (target.startsWith('tempo traveller')) {
    const seatMatch = target.match(/\d+/);
    if (seatMatch && (model.includes(seatMatch[0]) || full.includes(seatMatch[0]))) {
      return true;
    }
    return model.includes('traveller') || full.includes('traveller');
  }
  if (target === 'winger') {
    return model.includes('winger') || full.includes('winger');
  }
  if (target === 'sumo') {
    return model.includes('sumo') || full.includes('sumo');
  }
  if (target === 'bolero') {
    return model.includes('bolero') || full.includes('bolero');
  }
  if (target === 'ertiga') {
    return model.includes('ertiga') || full.includes('ertiga');
  }
  if (target === 'rumion') {
    return model.includes('rumion') || full.includes('rumion');
  }

  return false;
}

const DRIVER_INCLUDE = {
  city: true,
  area: true,
  contact: true,
  vehicles: {
    orderBy: { id: 'asc' },
    include: { vehicleCategory: true }
  },
  categories: {
    include: { category: true }
  },
  ratings: {
    where: { score: { gt: 0 } },
    select: { score: true, userId: true, adminId: true }
  }
};

function roundRating(value) {
  return Math.round(value * 10) / 10;
}

function mapDriverRecord(driver, actor = {}) {
  const primaryVehicle = driver.vehicles && driver.vehicles.length > 0 ? driver.vehicles[0] : null;
  const roleOrder = { Owner: 1, Driver: 2, Vendor: 3 };
  const categories = (driver.categories || [])
    .map(item => item.category?.name)
    .filter(Boolean)
    .sort((a, b) => (roleOrder[a] || 99) - (roleOrder[b] || 99));

  const ratingsList = (driver.ratings || []).filter(r => r && r.score > 0);
  const ratingCount = ratingsList.length;
  const avgRating = ratingCount > 0
    ? roundRating(ratingsList.reduce((sum, r) => sum + r.score, 0) / ratingCount)
    : roundRating(Number(driver.rating || 0));

  let userRating = 0;
  if (actor.userId) {
    userRating = ratingsList.find(r => r.userId === actor.userId)?.score || 0;
  } else if (actor.adminId) {
    userRating = ratingsList.find(r => r.adminId === actor.adminId)?.score || 0;
  }

  return {
    id: driver.id,
    name: driver.name,
    initials: driver.initials,
    avatarBg: driver.avatarBg,
    avatarColor: driver.avatarColor,
    vehicleMake: primaryVehicle?.make || '',
    vehicleModel: primaryVehicle?.model || '',
    vehicleCategoryId: primaryVehicle?.vehicleCategoryId || null,
    vehicleCategoryName: primaryVehicle?.vehicleCategory?.name || null,
    regNumber: primaryVehicle?.regNumber || null,
    phone: driver.contact?.phone || '',
    whatsapp: driver.contact?.whatsapp || '',
    cityId: driver.cityId,
    cityName: driver.city?.name || '',
    areaId: driver.areaId,
    areaName: driver.area?.name || '',
    categories,
    rating: avgRating,
    ratingCount,
    userRating,
    hidden: Boolean(driver.hidden)
  };
}

module.exports = {
  ROLE_NAMES,
  cleanText,
  buildInitials,
  pickAvatarColors,
  slugify,
  parseCategories,
  matchesCarType,
  DRIVER_INCLUDE,
  mapDriverRecord
};
