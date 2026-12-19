
// Creates the first administrator for a fresh production database.
// Run: npm run db:create-admin (needs ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD).
import 'dotenv/config';
import { PrismaClient, UserRole } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const name = process.env.ADMIN_NAME;
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;

  if (!name || !email || !password) {
    throw new Error(
      'ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD are required.',
    );
  }

  if (password.length < 8) {
    throw new Error('Admin password must be at least 8 characters.');
  }

  const existingUsers = await prisma.user.count();

  if (existingUsers > 0) {
    throw new Error(
      'Users already exist. Initial administrator creation is disabled.',
    );
  }

  const hashedPassword = await bcrypt.hash(password, 12);

  const admin = await prisma.user.create({
    data: {
      name,
      email: email.toLowerCase().trim(),
      password: hashedPassword,
      role: UserRole.ADMIN,
      isActive: true,
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
    },
  });

  console.log('Administrator created successfully:');
  console.log(admin);
}

main()
  .catch((error) => {
    console.error('Administrator creation failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
