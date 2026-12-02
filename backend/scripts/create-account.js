require('dotenv').config();
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

function readArg(flag) {
  const index = process.argv.indexOf(flag);
  if (index === -1 || index + 1 >= process.argv.length) return '';
  return process.argv[index + 1];
}

async function main() {
  const role = (readArg('--role') || 'user').trim().toLowerCase();
  const email = readArg('--email').trim().toLowerCase();
  const password = readArg('--password');
  const name = readArg('--name').trim() || (role === 'admin' ? 'Administrator' : 'Directory User');

  if (!email || !password || !['admin', 'user'].includes(role)) {
    console.error('Usage: node scripts/create-account.js --role <admin|user> --email <email> --password <password> [--name <name>]');
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash(password, 12);

  if (role === 'admin') {
    const admin = await prisma.admin.upsert({
      where: { email },
      update: { name, passwordHash, isActive: true },
      create: { email, name, passwordHash, isActive: true }
    });
    console.log(`Admin account ready: ${admin.email} (id=${admin.id})`);
  } else {
    const user = await prisma.user.upsert({
      where: { email },
      update: { name, passwordHash, isActive: true },
      create: { email, name, passwordHash, isActive: true }
    });
    console.log(`User account ready: ${user.email} (id=${user.id})`);
  }
}

main()
  .catch((error) => {
    console.error('Failed to create account:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
