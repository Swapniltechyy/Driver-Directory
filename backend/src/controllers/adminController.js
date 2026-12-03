const XLSX = require('xlsx');
const pdfParse = require('pdf-parse');
// Ensure Vercel file tracing includes pdf-parse's dynamically resolved pdf.js bundle.
try {
  require.resolve('pdf-parse/lib/pdf.js/v1.10.100/build/pdf.js');
} catch {
  // Ignore if resolved via another version path.
}
const PDFDocument = require('pdfkit');
const bcrypt = require('bcryptjs');
const prisma = require('../lib/prisma');
const { computeExpiryDate, signAdminToken } = require('../lib/jwt');
const {
  DRIVER_INCLUDE,
  ROLE_NAMES,
  buildInitials,
  cleanText,
  mapDriverRecord,
  matchesCarType,
  parseCategories,
  pickAvatarColors,
  slugify
} = require('../utils/driverMapper');

const authController = require('./authController');

exports.signup = (req, res) => {
  req.body = { ...(req.body || {}), role: 'admin' };
  return authController.signup(req, res);
};

exports.login = async (req, res) => {
  try {
    const rawIdentifier = req.body?.email ?? req.body?.username ?? '';
    const email = String(rawIdentifier).trim().toLowerCase();
    const password = String(req.body?.password ?? '');

    if (!email || !password) {
      return res.status(400).json({ error: 'Admin ID and password are required' });
    }

    const admin = await prisma.admin.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } }
    });

    if (!admin || !admin.isActive) {
      return res.status(401).json({ error: 'Invalid admin credentials' });
    }

    const passwordValid = await bcrypt.compare(password, admin.passwordHash);
    if (!passwordValid) {
      return res.status(401).json({ error: 'Invalid admin credentials' });
    }

    const session = await prisma.adminSession.create({
      data: {
        adminId: admin.id,
        expiresAt: computeExpiryDate()
      }
    });

    const token = signAdminToken(admin, session.id);

    res.json({
      token,
      user: {
        id: admin.id,
        email: admin.email,
        name: admin.name,
        role: 'admin'
      }
    });
  } catch (error) {
    console.error('[Admin] Login error:', error);
    res.status(500).json({ error: 'Unable to authenticate administrator' });
  }
};

exports.logout = async (req, res) => {
  try {
    if (req.adminSessionId) {
      await prisma.adminSession.updateMany({
        where: { id: req.adminSessionId, revokedAt: null },
        data: { revokedAt: new Date() }
      });
    }
    res.json({ ok: true });
  } catch (error) {
    console.error('[Admin] Logout error:', error);
    res.status(500).json({ error: 'Unable to sign out' });
  }
};

exports.me = (req, res) => {
  res.json({
    user: {
      id: req.admin.id,
      email: req.admin.email,
      name: req.admin.name,
      role: 'admin'
    }
  });
};

async function ensureRoleCategories(tx) {
  const existing = await tx.category.findMany();
  const byName = new Map(existing.map(c => [c.name, c]));

  for (const name of ROLE_NAMES) {
    if (!byName.has(name)) {
      const created = await tx.category.upsert({
        where: { code: name.toLowerCase() },
        update: { name },
        create: { code: name.toLowerCase(), name }
      });
      byName.set(name, created);
    }
  }
  return byName;
}

async function resolveCity(tx, cityInput, cityCache = null) {
  const raw = cleanText(cityInput);
  if (!raw) return null;

  const cacheKey = raw.toLowerCase();
  if (cityCache && cityCache.has(cacheKey)) {
    return cityCache.get(cacheKey);
  }

  const numericId = Number(raw);
  if (Number.isInteger(numericId) && String(numericId) === raw) {
    const byId = await tx.city.findUnique({ where: { id: numericId } });
    if (byId) {
      if (cityCache) cityCache.set(byId.name.toLowerCase(), byId);
      return byId;
    }
  }

  const byName = await tx.city.findFirst({
    where: { name: { equals: raw, mode: 'insensitive' } }
  });
  if (byName) {
    if (cityCache) cityCache.set(cacheKey, byName);
    return byName;
  }

  try {
    const created = await tx.city.create({ data: { name: raw } });
    if (cityCache) cityCache.set(cacheKey, created);
    return created;
  } catch (err) {
    if (err.code === 'P2002') {
      const existing = await tx.city.findFirst({ where: { name: { equals: raw, mode: 'insensitive' } } });
      if (existing) {
        if (cityCache) cityCache.set(cacheKey, existing);
        return existing;
      }
    }
    throw err;
  }
}

async function resolveArea(tx, areaInput, cityId, areaCache = null) {
  const raw = cleanText(areaInput);
  if (!raw) return null;

  const cacheKey = cityId + ':' + raw.toLowerCase();
  if (areaCache && areaCache.has(cacheKey)) {
    return areaCache.get(cacheKey);
  }

  const numericId = Number(raw);
  if (Number.isInteger(numericId) && String(numericId) === raw) {
    const byId = await tx.area.findFirst({ where: { id: numericId, cityId } });
    if (byId) {
      if (areaCache) areaCache.set(cityId + ':' + byId.name.toLowerCase(), byId);
      return byId;
    }
  }

  const byName = await tx.area.findFirst({
    where: { cityId, name: { equals: raw, mode: 'insensitive' } }
  });
  if (byName) {
    if (areaCache) areaCache.set(cacheKey, byName);
    return byName;
  }

  try {
    const created = await tx.area.create({ data: { cityId, name: raw } });
    if (areaCache) areaCache.set(cacheKey, created);
    return created;
  } catch (err) {
    if (err.code === 'P2002') {
      const existing = await tx.area.findFirst({ where: { cityId, name: { equals: raw, mode: 'insensitive' } } });
      if (existing) {
        if (areaCache) areaCache.set(cacheKey, existing);
        return existing;
      }
    }
    throw err;
  }
}

async function resolveVehicleCategory(tx, vehicleModel, vehicleMake, vehicleCategoryIdInput, cachedCategories = null) {
  if (vehicleCategoryIdInput) {
    const parsed = Number.parseInt(vehicleCategoryIdInput, 10);
    if (!Number.isNaN(parsed)) {
      const cachedMatch = cachedCategories?.find(vc => vc.id === parsed);
      if (cachedMatch) return cachedMatch;
      const byId = await tx.vehicleCategory.findUnique({ where: { id: parsed } });
      if (byId) return byId;
    }
  }

  const model = cleanText(vehicleModel);
  if (!model) return null;

  const categories = cachedCategories || await tx.vehicleCategory.findMany();
  const matched = categories.find(vc =>
    matchesCarType({ vehicleMake, vehicleModel: model, vehicleCategoryName: '' }, vc.name)
  );
  if (matched) return matched;

  return null;
}

async function createDriverTx(tx, payload, options = {}) {
  const name = cleanText(payload.name || payload.driverName);
  if (!name) {
    const error = new Error('Name is required');
    error.statusCode = 400;
    throw error;
  }

  const cityInput = payload.cityId || payload.city || payload.cityName;
  if (!cleanText(cityInput)) {
    const error = new Error('City is required');
    error.statusCode = 400;
    throw error;
  }

  const areaInput = payload.areaId || payload.area || payload.areaName;
  if (!cleanText(areaInput)) {
    const error = new Error('Area / Stand is required');
    error.statusCode = 400;
    throw error;
  }

  const phone = cleanText(payload.phone);
  const whatsappRaw = cleanText(payload.whatsapp || payload.phone).replace(/\D/g, '');
  const vehicleMake = cleanText(payload.vehicleMake || payload.make);
  const vehicleModel = cleanText(payload.vehicleModel || payload.model);
  const regNumber = cleanText(payload.regNumber) || null;
  const parsedCategories = parseCategories(payload.categories || payload.category);
  const categoryNames = parsedCategories.length ? parsedCategories : ['Driver'];
  const ratingValue = Number(payload.rating ?? 0);
  const rating = Number.isFinite(ratingValue) ? Math.min(5, Math.max(0, Math.round(ratingValue))) : 0;
  const hidden = Boolean(payload.hidden);
  const palette = pickAvatarColors(name);

  const [city, roleMap, vehicleCategory] = await Promise.all([
    resolveCity(tx, cityInput, options.cityCache),
    options.roleMap ? Promise.resolve(options.roleMap) : ensureRoleCategories(tx),
    resolveVehicleCategory(tx, vehicleModel, vehicleMake, payload.vehicleCategoryId, options.vehicleCategories)
  ]);

  if (!city) {
    const error = new Error('City is required');
    error.statusCode = 400;
    throw error;
  }

  const area = await resolveArea(tx, areaInput, city.id, options.areaCache);
  if (!area) {
    const error = new Error('Area / Stand is required');
    error.statusCode = 400;
    throw error;
  }

  const createdDriver = await tx.driver.create({
    data: {
      name,
      initials: buildInitials(name),
      avatarBg: palette.bg,
      avatarColor: palette.color,
      cityId: city.id,
      areaId: area.id,
      rating,
      hidden
    }
  });

  try {
    const childWrites = [
      tx.contact.create({
        data: {
          driverId: createdDriver.id,
          phone,
          whatsapp: whatsappRaw
        }
      }),
      tx.driverCategory.createMany({
        data: categoryNames.map(catName => ({
          driverId: createdDriver.id,
          categoryId: roleMap.get(catName).id
        }))
      })
    ];

    if (vehicleModel || vehicleMake) {
      childWrites.push(
        tx.vehicle.create({
          data: {
            driverId: createdDriver.id,
            make: vehicleMake,
            model: vehicleModel,
            regNumber,
            vehicleCategoryId: vehicleCategory ? vehicleCategory.id : null
          }
        })
      );
    }

    if (rating > 0) {
      childWrites.push(
        tx.rating.create({
          data: {
            driverId: createdDriver.id,
            adminId: options.adminId || null,
            score: rating,
            source: 'admin'
          }
        })
      );
    }

    await Promise.all(childWrites);
  } catch (childError) {
    if (tx === prisma) {
      await prisma.driver.delete({ where: { id: createdDriver.id } }).catch(() => {});
    }
    throw childError;
  }

  return {
    ...createdDriver,
    city,
    area,
    contact: { phone, whatsapp: whatsappRaw },
    vehicles: vehicleModel || vehicleMake
      ? [{
          make: vehicleMake,
          model: vehicleModel,
          regNumber,
          vehicleCategoryId: vehicleCategory ? vehicleCategory.id : null,
          vehicleCategory: vehicleCategory || null
        }]
      : [],
    categories: categoryNames.map(catName => ({ category: roleMap.get(catName) })),
    ratings: rating > 0 ? [{ score: rating, userId: null, adminId: options.adminId || null }] : []
  };
}

exports.listDrivers = async (req, res) => {
  try {
    const query = cleanText(req.query.search);
    const where = query
      ? {
          OR: [
            { name: { contains: query, mode: 'insensitive' } },
            { city: { name: { contains: query, mode: 'insensitive' } } },
            { area: { name: { contains: query, mode: 'insensitive' } } },
            { contact: { phone: { contains: query, mode: 'insensitive' } } }
          ]
        }
      : {};

    const [records, total] = await Promise.all([
      prisma.driver.findMany({
        where,
        include: DRIVER_INCLUDE,
        orderBy: { id: 'asc' }
      }),
      prisma.driver.count()
    ]);

    const actor = { adminId: req.admin?.id };
    const drivers = records.map(record => mapDriverRecord(record, actor));
    res.json({ count: drivers.length, total, drivers });
  } catch (error) {
    console.error('[Admin] listDrivers error:', error);
    res.status(500).json({ error: 'Failed to load driver records' });
  }
};

exports.createDriver = async (req, res) => {
  try {
    const payload = req.body || {};
    const [roleMap, vehicleCategories] = await Promise.all([
      ensureRoleCategories(prisma),
      prisma.vehicleCategory.findMany()
    ]);

    const created = await createDriverTx(prisma, payload, { roleMap, vehicleCategories, adminId: req.admin?.id });
    res.status(201).json(mapDriverRecord(created, { adminId: req.admin?.id }));
  } catch (error) {
    console.error('[Admin] createDriver error:', error);
    res.status(error.statusCode || 500).json({ error: error.message || 'Failed to create driver' });
  }
};

exports.updateDriver = async (req, res) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
      return res.status(400).json({ error: 'Invalid driver ID' });
    }

    const body = req.body || {};

    const updated = await prisma.$transaction(async tx => {
      const existing = await tx.driver.findUnique({
        where: { id },
        include: DRIVER_INCLUDE
      });

      if (!existing) {
        const error = new Error('Driver not found');
        error.statusCode = 404;
        throw error;
      }

      const nextName = body.name !== undefined || body.driverName !== undefined
        ? cleanText(body.name ?? body.driverName)
        : existing.name;

      if (!nextName) {
        const error = new Error('Name is required');
        error.statusCode = 400;
        throw error;
      }

      let cityId = existing.cityId;
      if (body.cityId !== undefined || body.city !== undefined || body.cityName !== undefined) {
        const resolvedCity = await resolveCity(tx, body.cityId || body.city || body.cityName);
        if (!resolvedCity) {
          const error = new Error('City is required');
          error.statusCode = 400;
          throw error;
        }
        cityId = resolvedCity.id;
      }

      let areaId = existing.areaId;
      if (body.areaId !== undefined || body.area !== undefined || body.areaName !== undefined) {
        const resolvedArea = await resolveArea(tx, body.areaId || body.area || body.areaName, cityId);
        if (!resolvedArea) {
          const error = new Error('Area / Stand is required');
          error.statusCode = 400;
          throw error;
        }
        areaId = resolvedArea.id;
      }

      const driverUpdate = {
        name: nextName,
        initials: buildInitials(nextName),
        cityId,
        areaId
      };

      if (body.hidden !== undefined) {
        driverUpdate.hidden = Boolean(body.hidden);
      }

      if (body.rating !== undefined) {
        const numeric = Number(body.rating);
        if (!Number.isFinite(numeric) || numeric < 0 || numeric > 5) {
          const error = new Error('Rating must be between 0 and 5');
          error.statusCode = 400;
          throw error;
        }
        const score = Math.round(numeric);

        if (req.admin?.id) {
          if (score === 0) {
            await tx.rating.deleteMany({ where: { driverId: id, adminId: req.admin.id } });
          } else {
            await tx.rating.upsert({
              where: { driverId_adminId: { driverId: id, adminId: req.admin.id } },
              update: { score, source: 'admin' },
              create: { driverId: id, adminId: req.admin.id, score, source: 'admin' }
            });
          }
        }

        const allRatings = await tx.rating.findMany({
          where: { driverId: id, score: { gt: 0 } },
          select: { score: true }
        });
        driverUpdate.rating = allRatings.length
          ? Math.round((allRatings.reduce((sum, r) => sum + r.score, 0) / allRatings.length) * 10) / 10
          : 0;
      }

      if (body.phone !== undefined || body.whatsapp !== undefined) {
        const phone = body.phone !== undefined ? cleanText(body.phone) : (existing.contact?.phone || '');
        const whatsapp = body.whatsapp !== undefined
          ? cleanText(body.whatsapp).replace(/\D/g, '')
          : (existing.contact?.whatsapp || cleanText(phone).replace(/\D/g, ''));

        await tx.contact.upsert({
          where: { driverId: id },
          update: { phone, whatsapp },
          create: { driverId: id, phone, whatsapp }
        });
      }

      if (body.categories !== undefined || body.category !== undefined) {
        const parsed = parseCategories(body.categories ?? body.category);
        if (!parsed.length) {
          const error = new Error('At least one valid category (Owner, Driver, Vendor) is required');
          error.statusCode = 400;
          throw error;
        }
        const roleMap = await ensureRoleCategories(tx);
        await tx.driverCategory.deleteMany({ where: { driverId: id } });
        await tx.driverCategory.createMany({
          data: parsed.map(catName => ({
            driverId: id,
            categoryId: roleMap.get(catName).id
          }))
        });
      }

      if (
        body.vehicleMake !== undefined ||
        body.make !== undefined ||
        body.vehicleModel !== undefined ||
        body.model !== undefined ||
        body.vehicleCategoryId !== undefined ||
        body.regNumber !== undefined
      ) {
        const primaryVehicle = existing.vehicles[0];
        const make = body.vehicleMake !== undefined || body.make !== undefined
          ? cleanText(body.vehicleMake ?? body.make)
          : (primaryVehicle?.make || '');
        const model = body.vehicleModel !== undefined || body.model !== undefined
          ? cleanText(body.vehicleModel ?? body.model)
          : (primaryVehicle?.model || '');
        const regNumber = body.regNumber !== undefined
          ? (cleanText(body.regNumber) || null)
          : (primaryVehicle?.regNumber || null);
        const vehicleCategory = await resolveVehicleCategory(tx, model, make, body.vehicleCategoryId);

        if (primaryVehicle) {
          await tx.vehicle.update({
            where: { id: primaryVehicle.id },
            data: {
              make,
              model,
              regNumber,
              vehicleCategoryId: vehicleCategory ? vehicleCategory.id : null
            }
          });
        } else if (model || make) {
          await tx.vehicle.create({
            data: {
              driverId: id,
              make,
              model,
              regNumber,
              vehicleCategoryId: vehicleCategory ? vehicleCategory.id : null
            }
          });
        }
      }

      return tx.driver.update({
        where: { id },
        data: driverUpdate,
        include: DRIVER_INCLUDE
      });
    }, { maxWait: 10000, timeout: 20000 });

    res.json(mapDriverRecord(updated, { adminId: req.admin?.id }));
  } catch (error) {
    console.error('[Admin] updateDriver error:', error);
    res.status(error.statusCode || 500).json({ error: error.message || 'Failed to update driver' });
  }
};

exports.deleteDriver = async (req, res) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    if (Number.isNaN(id)) {
      return res.status(400).json({ error: 'Invalid driver ID' });
    }

    const existing = await prisma.driver.findUnique({
      where: { id },
      include: DRIVER_INCLUDE
    });

    if (!existing) {
      return res.status(404).json({ error: 'Driver not found' });
    }

    await prisma.driver.delete({ where: { id } });
    res.json({ deleted: mapDriverRecord(existing) });
  } catch (error) {
    console.error('[Admin] deleteDriver error:', error);
    res.status(500).json({ error: 'Failed to delete driver' });
  }
};

function normalizeRowKeys(row) {
  const normalized = {};
  for (const [key, value] of Object.entries(row || {})) {
    const cleanKey = String(key).trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
    if (cleanKey && normalized[cleanKey] === undefined) {
      normalized[cleanKey] = value;
    }
  }
  return normalized;
}

function pickField(normRow, ...keys) {
  for (const key of keys) {
    const val = normRow[key];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return val;
    }
  }
  return '';
}

exports.importDrivers = async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Upload an Excel, CSV, or PDF file' });
  }

  const isPdf = req.file.mimetype === 'application/pdf' || req.file.originalname.toLowerCase().endsWith('.pdf');

  try {
    let candidates = [];
    let totalRows = 0;

    if (isPdf) {
      const parsed = await pdfParse(req.file.buffer);
      const rows = parsed.text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
      const dataRows = rows.filter(line => !/^name\s*[|,\t]/i.test(line));
      totalRows = dataRows.length;

      candidates = dataRows.map(line => {
        const columns = line.split(/\s*\|\s*|\t|\s{2,}/).map(item => item.trim());
        return {
          name: columns[0],
          phone: columns[1],
          city: columns[2],
          area: columns[3],
          categories: columns[4],
          vehicleMake: columns[5],
          vehicleModel: columns[6],
          rating: columns[7]
        };
      });

      if (!candidates.some(item => cleanText(item.name))) {
        return res.status(422).json({
          error: 'No selectable driver text found. Use a text-based PDF or upload Excel/CSV.'
        });
      }
    } else {
      const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
      totalRows = rows.length;

      candidates = rows.map(row => {
        const n = normalizeRowKeys(row);
        return {
          name: pickField(n, 'name', 'fullname', 'drivername', 'driver'),
          phone: pickField(n, 'phone', 'phonenumber', 'mobile', 'mobilenumber', 'contact', 'contactnumber'),
          whatsapp: pickField(n, 'whatsapp', 'whatsappnumber', 'wa'),
          city: pickField(n, 'city', 'cityname', 'town'),
          area: pickField(n, 'area', 'areaname', 'stand', 'areastand', 'standname', 'location'),
          categories: pickField(n, 'categories', 'category', 'roles', 'role', 'type'),
          vehicleMake: pickField(n, 'vehiclemake', 'make', 'brand'),
          vehicleModel: pickField(n, 'vehiclemodel', 'model', 'vehicle', 'car', 'cartype'),
          regNumber: pickField(n, 'regnumber', 'registration', 'registrationnumber', 'vehiclenumber', 'plate'),
          rating: pickField(n, 'rating', 'stars', 'score')
        };
      });
    }

    const validCandidates = candidates.filter(row => cleanText(row.name) && cleanText(row.city) && cleanText(row.area));
    if (!validCandidates.length) {
      return res.status(422).json({
        error: 'No valid driver rows found. Ensure columns include Name, City, and Area / Stand.'
      });
    }

    const [roleMap, vehicleCategories, existingCities, existingAreas] = await Promise.all([
      ensureRoleCategories(prisma),
      prisma.vehicleCategory.findMany(),
      prisma.city.findMany(),
      prisma.area.findMany()
    ]);

    const cityCache = new Map(existingCities.map(c => [c.name.toLowerCase(), c]));
    const areaCache = new Map(existingAreas.map(a => [a.cityId + ':' + a.name.toLowerCase(), a]));
    const actor = { adminId: req.admin?.id };

    const createdDrivers = [];
    const errors = [];
    const BATCH_SIZE = 5;

    for (let i = 0; i < validCandidates.length; i += BATCH_SIZE) {
      const batch = validCandidates.slice(i, i + BATCH_SIZE);
      const results = await Promise.allSettled(
        batch.map(item => createDriverTx(prisma, item, { roleMap, vehicleCategories, cityCache, areaCache, adminId: req.admin?.id }))
      );
      results.forEach((result, offset) => {
        if (result.status === 'fulfilled') {
          createdDrivers.push(mapDriverRecord(result.value, actor));
        } else {
          const failedName = cleanText(batch[offset]?.name) || ('Row ' + (i + offset + 1));
          errors.push(failedName + ': ' + (result.reason?.message || 'Import failed'));
        }
      });
    }

    res.status(201).json({
      imported: createdDrivers.length,
      skipped: Math.max(0, totalRows - createdDrivers.length),
      errors: errors.slice(0, 10),
      drivers: createdDrivers,
      format: isPdf ? 'pdf' : 'spreadsheet'
    });
  } catch (error) {
    console.error('[Admin] importDrivers error:', error);
    res.status(400).json({ error: error.message || 'Could not import this file' });
  }
};

exports.exportSpreadsheet = async (req, res) => {
  try {
    const records = await prisma.driver.findMany({
      include: DRIVER_INCLUDE,
      orderBy: { id: 'asc' }
    });
    const drivers = records.map(mapDriverRecord);

    const worksheet = XLSX.utils.json_to_sheet(drivers.map(driver => ({
      Name: driver.name,
      Phone: driver.phone,
      WhatsApp: driver.whatsapp,
      City: driver.cityName,
      Area: driver.areaName,
      Categories: driver.categories.join(', '),
      'Vehicle Make': driver.vehicleMake,
      'Vehicle Model': driver.vehicleModel,
      Rating: driver.rating || 0,
      Hidden: driver.hidden ? 'Yes' : 'No'
    })));

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Drivers');
    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
    res.setHeader('Content-Disposition', 'attachment; filename="driver-directory.xlsx"');
    res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(buffer);
  } catch (error) {
    console.error('[Admin] exportSpreadsheet error:', error);
    res.status(500).json({ error: 'Failed to export Excel spreadsheet' });
  }
};

exports.exportCsv = async (req, res) => {
  try {
    const records = await prisma.driver.findMany({
      include: DRIVER_INCLUDE,
      orderBy: { id: 'asc' }
    });
    const drivers = records.map(mapDriverRecord);

    const worksheet = XLSX.utils.json_to_sheet(drivers.map(driver => ({
      ID: driver.id,
      Name: driver.name,
      Phone: driver.phone,
      WhatsApp: driver.whatsapp,
      City: driver.cityName,
      Area: driver.areaName,
      Categories: driver.categories.join(', '),
      VehicleMake: driver.vehicleMake,
      VehicleModel: driver.vehicleModel,
      Rating: driver.rating || 0,
      Hidden: driver.hidden ? 'Yes' : 'No'
    })));

    const csv = XLSX.utils.sheet_to_csv(worksheet);
    res.setHeader('Content-Disposition', 'attachment; filename="driver-directory.csv"');
    res.type('text/csv').send(csv);
  } catch (error) {
    console.error('[Admin] exportCsv error:', error);
    res.status(500).json({ error: 'Failed to export CSV' });
  }
};

exports.exportPdf = async (req, res) => {
  try {
    const records = await prisma.driver.findMany({
      include: DRIVER_INCLUDE,
      orderBy: { id: 'asc' }
    });
    const drivers = records.map(mapDriverRecord);

    const document = new PDFDocument({ margin: 42, size: 'A4' });
    res.setHeader('Content-Disposition', 'attachment; filename="driver-directory.pdf"');
    res.type('application/pdf');
    document.pipe(res);
    document.fontSize(18).fillColor('#0F172A').text('Driver Directory', { continued: false });
    document.fontSize(9).fillColor('#64748B').text(`Exported records: ${drivers.length}`);
    document.moveDown();

    drivers.forEach((driver, index) => {
      if (index > 0) document.moveDown(0.4);
      document.fontSize(11).fillColor('#0F172A').text(`${index + 1}. ${driver.name}`);
      document.fontSize(9).fillColor('#334155').text(`${driver.phone || 'No phone'}  |  ${driver.cityName}, ${driver.areaName}`);
      document.text(`Roles: ${driver.categories.join(', ')}  |  Rating: ${driver.rating || 'Not rated'}/5`);
      document.text(`Vehicle: ${[driver.vehicleMake, driver.vehicleModel].filter(Boolean).join(' ') || 'Not specified'}`);
    });

    document.end();
  } catch (error) {
    console.error('[Admin] exportPdf error:', error);
    res.status(500).json({ error: 'Failed to export PDF' });
  }
};

// Reference Data Management (Cities, Areas, Vehicle Categories)
exports.createCity = async (req, res) => {
  try {
    const name = cleanText(req.body?.name);
    const state = cleanText(req.body?.state) || 'West Bengal';
    if (!name) return res.status(400).json({ error: 'City name is required' });

    const existing = await prisma.city.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } }
    });
    if (existing) return res.status(409).json({ error: 'City already exists' });

    const city = await prisma.city.create({ data: { name, state } });
    res.status(201).json(city);
  } catch (error) {
    console.error('[Admin] createCity error:', error);
    res.status(500).json({ error: 'Failed to create city' });
  }
};

exports.deleteCity = async (req, res) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'Invalid city ID' });
    await prisma.city.delete({ where: { id } });
    res.json({ deletedId: id });
  } catch (error) {
    if (error.code === 'P2003') {
      return res.status(409).json({ error: 'Cannot delete a city that still has drivers assigned' });
    }
    res.status(500).json({ error: 'Failed to delete city' });
  }
};

exports.createArea = async (req, res) => {
  try {
    const cityId = Number.parseInt(req.body?.cityId, 10);
    const name = cleanText(req.body?.name);
    if (Number.isNaN(cityId) || !name) {
      return res.status(400).json({ error: 'Valid cityId and area name are required' });
    }

    const existing = await prisma.area.findFirst({
      where: { cityId, name: { equals: name, mode: 'insensitive' } }
    });
    if (existing) return res.status(409).json({ error: 'Area already exists in this city' });

    const area = await prisma.area.create({ data: { cityId, name } });
    res.status(201).json(area);
  } catch (error) {
    console.error('[Admin] createArea error:', error);
    res.status(500).json({ error: 'Failed to create area' });
  }
};

exports.deleteArea = async (req, res) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'Invalid area ID' });
    await prisma.area.delete({ where: { id } });
    res.json({ deletedId: id });
  } catch (error) {
    if (error.code === 'P2003') {
      return res.status(409).json({ error: 'Cannot delete an area that still has drivers assigned' });
    }
    res.status(500).json({ error: 'Failed to delete area' });
  }
};

exports.createVehicleCategory = async (req, res) => {
  try {
    const name = cleanText(req.body?.name);
    if (!name) return res.status(400).json({ error: 'Vehicle category name is required' });
    const slug = slugify(name);

    const existing = await prisma.vehicleCategory.findFirst({
      where: {
        OR: [
          { name: { equals: name, mode: 'insensitive' } },
          { slug }
        ]
      }
    });
    if (existing) return res.status(409).json({ error: 'Vehicle category already exists' });

    const created = await prisma.vehicleCategory.create({ data: { name, slug } });
    res.status(201).json(created);
  } catch (error) {
    console.error('[Admin] createVehicleCategory error:', error);
    res.status(500).json({ error: 'Failed to create vehicle category' });
  }
};

exports.deleteVehicleCategory = async (req, res) => {
  try {
    const id = Number.parseInt(req.params.id, 10);
    if (Number.isNaN(id)) return res.status(400).json({ error: 'Invalid vehicle category ID' });
    await prisma.vehicleCategory.delete({ where: { id } });
    res.json({ deletedId: id });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete vehicle category' });
  }
};
