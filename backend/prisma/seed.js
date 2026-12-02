require('dotenv').config();
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const ROLE_CATEGORIES = [
  { code: 'owner', name: 'Owner' },
  { code: 'driver', name: 'Driver' },
  { code: 'vendor', name: 'Vendor' }
];

const VEHICLE_CATEGORIES = [
  'Swift Dezire',
  'Innova',
  'Innova Crysta',
  'Scorpio',
  'Scorpio N',
  'Wagenor',
  'Winger',
  'Sumo',
  'Bolero',
  'Ertiga',
  'Rumion',
  'Tempo Traveller 13 seater',
  'Tempo Traveller 17 seater',
  'Tempo Traveller 26 seater'
];

const REFERENCE_LOCATIONS = [
  { name: 'Darjeeling', state: 'West Bengal', areas: ['Mall Road Stand', 'Chowrasta Stand', 'Lloyds Stand'] },
  { name: 'Kalimpong', state: 'West Bengal', areas: ['Taxi Stand'] },
  { name: 'Mirik', state: 'West Bengal', areas: ['Bus Stand'] },
  { name: 'Siliguri', state: 'West Bengal', areas: ['SNT Stand', 'Junction Stand'] }
];

function slugify(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

async function main() {
  for (const role of ROLE_CATEGORIES) {
    await prisma.category.upsert({
      where: { code: role.code },
      update: { name: role.name },
      create: role
    });
  }

  for (const name of VEHICLE_CATEGORIES) {
    const slug = slugify(name);
    await prisma.vehicleCategory.upsert({
      where: { slug },
      update: { name },
      create: { name, slug }
    });
  }

  for (const cityEntry of REFERENCE_LOCATIONS) {
    const city = await prisma.city.upsert({
      where: { name: cityEntry.name },
      update: { state: cityEntry.state },
      create: { name: cityEntry.name, state: cityEntry.state }
    });

    for (const areaName of cityEntry.areas) {
      await prisma.area.upsert({
        where: { cityId_name: { cityId: city.id, name: areaName } },
        update: {},
        create: { cityId: city.id, name: areaName }
      });
    }
  }

  const adminEmail = (process.env.BOOTSTRAP_ADMIN_EMAIL || '').trim().toLowerCase();
  const adminPassword = process.env.BOOTSTRAP_ADMIN_PASSWORD || '';
  if (adminEmail && adminPassword) {
    const passwordHash = await bcrypt.hash(adminPassword, 12);
    await prisma.admin.upsert({
      where: { email: adminEmail },
      update: { passwordHash, isActive: true },
      create: { email: adminEmail, name: 'Administrator', passwordHash, isActive: true }
    });
    console.log(`[Seed] Bootstrapped admin account: ${adminEmail}`);
  }

  const userEmail = (process.env.BOOTSTRAP_USER_EMAIL || '').trim().toLowerCase();
  const userPassword = process.env.BOOTSTRAP_USER_PASSWORD || '';
  if (userEmail && userPassword) {
    const passwordHash = await bcrypt.hash(userPassword, 12);
    await prisma.user.upsert({
      where: { email: userEmail },
      update: { passwordHash, isActive: true },
      create: { email: userEmail, name: 'Directory User', passwordHash, isActive: true }
    });
    console.log(`[Seed] Bootstrapped user account: ${userEmail}`);
  }

  console.log('[Seed] Reference categories, vehicle categories, and locations synchronized (0 dummy drivers seeded).');
}

main()
  .catch((error) => {
    console.error('[Seed] Failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
