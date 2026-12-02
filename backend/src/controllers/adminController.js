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

async function resolveCity(tx, cityInput) {
  const raw = cleanText(cityInput);
  if (!raw) return null;

  const numericId = Number(raw);
  if (Number.isInteger(numericId) && String(numericId) === raw) {
    const byId = await tx.city.findUnique({ where: { id: numericId } });
    if (byId) return byId;
  }

  const byName = await tx.city.findFirst({
    where: { name: { equals: raw, mode: 'insensitive' } }
  });
  if (byName) return byName;

  return tx.city.create({ data: { name: raw } });
}

async function resolveArea(tx, areaInput, cityId) {
  const raw = cleanText(areaInput);
  if (!raw) return null;

  const numericId = Number(raw);
  if (Number.isInteger(numericId) && String(numericId) === raw) {
    const byId = await tx.area.findFirst({ where: { id: numericId, cityId } });
    if (byId) return byId;
  }

  const byName = await tx.area.findFirst({
    where: { cityId, name: { equals: raw, mode: 'insensitive' } }
  });
  if (byName) return byName;

  return tx.area.create({ data: { cityId, name: raw } });
}

async function resolveVehicleCategory(tx, vehicleModel, vehicleMake, vehicleCategoryIdInput) {
  if (vehicleCategoryIdInput) {
    const parsed = Number.parseInt(vehicleCategoryIdInput, 10);
    if (!Number.isNaN(parsed)) {
      const byId = await tx.vehicleCategory.findUnique({ where: { id: parsed } });
      if (byId) return byId;
    }
  }

  const model = cleanText(vehicleModel);
  if (!model) return null;

  const categories = await tx.vehicleCategory.findMany();
  const matched = categories.find(vc =>
    matchesCarType({ vehicleMake, vehicleModel: model, vehicleCategoryName: '' }, vc.name)
  );
  if (matched) return matched;

  return null;
}

async function createDriverTx(tx, payload) {
  const name = cleanText(payload.name || payload.driverName);
  if (!name) {
    const error = new Error('Name is required');
    error.statusCode = 400;
    throw error;
  }

  const city = await resolveCity(tx, payload.cityId || payload.city || payload.cityName);
  if (!city) {
    const error = new Error('City is required');
    error.statusCode = 400;
    throw error;
  }

  const area = await resolveArea(tx, payload.areaId || payload.area || payload.areaName, city.id);
  if (!area) {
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

  const roleMap = await ensureRoleCategories(tx);
  const vehicleCategory = await resolveVehicleCategory(tx, vehicleModel, vehicleMake, payload.vehicleCategoryId);

  const created = await tx.driver.create({
    data: {
      name,
      initials: buildInitials(name),
      avatarBg: palette.bg,
      avatarColor: palette.color,
      cityId: city.id,
      areaId: area.id,
      rating,
      hidden,
      contact: {
        create: {
          phone,
          whatsapp: whatsappRaw
        }
      },
      categories: {
        create: categoryNames.map(catName => ({
          categoryId: roleMap.get(catName).id
        }))
      },
      ...(vehicleModel || vehicleMake
        ? {
            vehicles: {
              create: {
                make: vehicleMake,
                model: vehicleModel,
                regNumber,
                vehicleCategoryId: vehicleCategory ? vehicleCategory.id : null
              }
            }
          }
        : {}),
      ...(rating > 0
        ? {
            ratings: {
              create: {
                score: rating,
                source: 'admin'
              }
            }
          }
        : {})
    },
    include: DRIVER_INCLUDE
  });

  return created;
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

    const drivers = records.map(mapDriverRecord);
    res.json({ count: drivers.length, total, drivers });
  } catch (error) {
    console.error('[Admin] listDrivers error:', error);
    res.status(500).json({ error: 'Failed to load driver records' });
  }
};

exports.createDriver = async (req, res) => {
  try {
    const created = await prisma.$transaction(tx => createDriverTx(tx, req.body || {}));
    res.status(201).json(mapDriverRecord(created));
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
        driverUpdate.rating = score;

        await tx.rating.deleteMany({ where: { driverId: id, userId: null } });
        if (score > 0) {
          await tx.rating.create({
            data: { driverId: id, userId: null, score, source: 'admin' }
          });
        }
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
    });

    res.json(mapDriverRecord(updated));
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

      candidates = rows.map(row => ({
        name: row.Name || row.name || row['Driver Name'],
        phone: row.Phone || row.phone || row.Mobile,
        whatsapp: row.WhatsApp || row.whatsapp,
        city: row.City || row.city,
        area: row.Area || row.area || row.Stand,
        categories: row.Categories || row.categories || row.Category,
        vehicleMake: row['Vehicle Make'] || row.vehicleMake || row.Make,
        vehicleModel: row['Vehicle Model'] || row.vehicleModel || row.Model,
        rating: row.Rating || row.rating
      }));
    }

    const validCandidates = candidates.filter(row => cleanText(row.name) && cleanText(row.city) && cleanText(row.area));

    const createdDrivers = await prisma.$transaction(async tx => {
      const createdList = [];
      for (const item of validCandidates) {
        const created = await createDriverTx(tx, item);
        createdList.push(mapDriverRecord(created));
      }
      return createdList;
    });

    res.status(201).json({
      imported: createdDrivers.length,
      skipped: Math.max(0, totalRows - createdDrivers.length),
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
