const prisma = require('../lib/prisma');

exports.getCities = async (req, res) => {
  try {
    const cities = await prisma.city.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, name: true, state: true }
    });
    res.json(cities);
  } catch (error) {
    console.error('[Locations] getCities error:', error);
    res.status(500).json({ error: 'Failed to fetch cities from database' });
  }
};

exports.getAreas = async (req, res) => {
  try {
    const { cityId } = req.query;
    const where = {};

    if (cityId && cityId !== 'all' && cityId !== '') {
      const parsedCityId = Number.parseInt(cityId, 10);
      if (Number.isNaN(parsedCityId)) {
        return res.status(400).json({ error: 'Invalid cityId parameter' });
      }
      where.cityId = parsedCityId;
    }

    const areas = await prisma.area.findMany({
      where,
      orderBy: { name: 'asc' },
      select: { id: true, cityId: true, name: true }
    });
    res.json(areas);
  } catch (error) {
    console.error('[Locations] getAreas error:', error);
    res.status(500).json({ error: 'Failed to fetch areas from database' });
  }
};

exports.getVehicleCategories = async (req, res) => {
  try {
    const vehicleCategories = await prisma.vehicleCategory.findMany({
      orderBy: { id: 'asc' },
      select: { id: true, name: true, slug: true }
    });
    res.json(vehicleCategories);
  } catch (error) {
    console.error('[Locations] getVehicleCategories error:', error);
    res.status(500).json({ error: 'Failed to fetch vehicle categories from database' });
  }
};

exports.getCategories = async (req, res) => {
  try {
    const categories = await prisma.category.findMany({
      orderBy: { id: 'asc' },
      select: { id: true, code: true, name: true }
    });
    res.json(categories);
  } catch (error) {
    console.error('[Locations] getCategories error:', error);
    res.status(500).json({ error: 'Failed to fetch categories from database' });
  }
};
