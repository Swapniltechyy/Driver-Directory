const prisma = require('../lib/prisma');
const {
  DRIVER_INCLUDE,
  mapDriverRecord,
  matchesCarType,
  parseCategories
} = require('../utils/driverMapper');

exports.getDrivers = async (req, res) => {
  try {
    const { search, cityId, areaId, carCategory, categories, sort } = req.query;

    const where = { hidden: false };

    if (search && search.trim() !== '') {
      where.name = { contains: search.trim(), mode: 'insensitive' };
    }

    if (cityId && cityId !== 'all' && cityId !== '') {
      const parsedCityId = Number.parseInt(cityId, 10);
      if (Number.isNaN(parsedCityId)) {
        return res.status(400).json({ error: 'Invalid cityId parameter' });
      }
      where.cityId = parsedCityId;
    }

    if (areaId && areaId !== 'all' && areaId !== '') {
      const parsedAreaId = Number.parseInt(areaId, 10);
      if (Number.isNaN(parsedAreaId)) {
        return res.status(400).json({ error: 'Invalid areaId parameter' });
      }
      where.areaId = parsedAreaId;
    }

    if (categories) {
      const catArray = parseCategories(categories);
      if (catArray.length > 0) {
        where.AND = catArray.map(catName => ({
          categories: {
            some: {
              category: { name: catName }
            }
          }
        }));
      }
    }

    let orderBy = [{ name: 'asc' }];
    if (sort === 'name-desc') {
      orderBy = [{ name: 'desc' }];
    } else if (sort === 'rating' || sort === 'rating-desc') {
      orderBy = [{ rating: 'desc' }, { name: 'asc' }];
    }

    const [records, totalVisible] = await Promise.all([
      prisma.driver.findMany({
        where,
        include: DRIVER_INCLUDE,
        orderBy
      }),
      prisma.driver.count({ where: { hidden: false } })
    ]);

    let drivers = records.map(mapDriverRecord);

    if (carCategory && carCategory !== 'all' && carCategory !== '') {
      drivers = drivers.filter(driver => matchesCarType(driver, carCategory));
    }

    res.json({
      count: drivers.length,
      total: totalVisible,
      drivers
    });
  } catch (error) {
    console.error('[Drivers] getDrivers error:', error);
    res.status(500).json({ error: 'Failed to fetch drivers from database' });
  }
};

exports.getDriverById = async (req, res) => {
  try {
    const driverId = Number.parseInt(req.params.id, 10);
    if (Number.isNaN(driverId)) {
      return res.status(400).json({ error: 'Invalid driver ID' });
    }

    const driver = await prisma.driver.findFirst({
      where: { id: driverId, hidden: false },
      include: DRIVER_INCLUDE
    });

    if (!driver) {
      return res.status(404).json({ error: 'Driver not found' });
    }

    res.json(mapDriverRecord(driver));
  } catch (error) {
    console.error('[Drivers] getDriverById error:', error);
    res.status(500).json({ error: 'Failed to fetch driver details' });
  }
};

exports.updateRating = async (req, res) => {
  try {
    const driverId = Number.parseInt(req.params.id, 10);
    if (Number.isNaN(driverId)) {
      return res.status(400).json({ error: 'Invalid driver ID' });
    }

    const numericRating = Number(req.body?.rating);
    if (!Number.isFinite(numericRating) || numericRating < 0 || numericRating > 5) {
      return res.status(400).json({ error: 'Rating must be between 0 and 5' });
    }
    const score = Math.round(numericRating);

    const existing = await prisma.driver.findFirst({
      where: req.admin ? { id: driverId } : { id: driverId, hidden: false }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Driver not found' });
    }

    const updatedDriver = await prisma.$transaction(async tx => {
      if (req.user) {
        if (score === 0) {
          await tx.rating.deleteMany({
            where: { driverId, userId: req.user.id }
          });
        } else {
          await tx.rating.upsert({
            where: {
              driverId_userId: { driverId, userId: req.user.id }
            },
            update: { score, source: 'user' },
            create: { driverId, userId: req.user.id, score, source: 'user' }
          });
        }

        const remainingRatings = await tx.rating.findMany({
          where: { driverId, score: { gt: 0 } },
          select: { score: true }
        });

        const avg = remainingRatings.length
          ? Math.round(remainingRatings.reduce((sum, r) => sum + r.score, 0) / remainingRatings.length)
          : 0;

        return tx.driver.update({
          where: { id: driverId },
          data: { rating: avg },
          include: DRIVER_INCLUDE
        });
      }

      // Admin direct rating override
      await tx.rating.deleteMany({
        where: { driverId, userId: null }
      });
      if (score > 0) {
        await tx.rating.create({
          data: { driverId, userId: null, score, source: 'admin' }
        });
      }
      return tx.driver.update({
        where: { id: driverId },
        data: { rating: score },
        include: DRIVER_INCLUDE
      });
    });

    res.json(mapDriverRecord(updatedDriver));
  } catch (error) {
    console.error('[Drivers] updateRating error:', error);
    res.status(500).json({ error: 'Failed to update driver rating' });
  }
};
