import dotenv from 'dotenv';
import path from 'path';
dotenv.config();
dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

import { PrismaClient, UserRole } from '@prisma/client';
import * as argon2 from '@node-rs/argon2';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding LeadFinder database...');

  const orgName = process.env.DEFAULT_ORG_NAME || 'LeadFinder';
  const adminEmail = (process.env.DEFAULT_ADMIN_EMAIL || 'admin@leadfinder.app').toLowerCase();
  const adminPass = process.env.DEFAULT_ADMIN_PASSWORD || 'AdminSecurePassword123!';

  // Check or create organization
  let org = await prisma.organization.findFirst({
    where: { name: orgName },
  });

  if (!org) {
    org = await prisma.organization.create({
      data: {
        name: orgName,
        slug: 'leadfinder',
        plan: 'ENTERPRISE',
        settings: {
          websiteVerificationStrict: true,
          scoringVersion: '1.0',
        },
      },
    });
    console.log(`Created default organization: ${org.name} (${org.id})`);
  }

  // Check or create admin user
  let admin = await prisma.user.findUnique({
    where: { email: adminEmail },
  });

  if (!admin) {
    const passwordHash = await argon2.hash(adminPass);
    admin = await prisma.user.create({
      data: {
        email: adminEmail,
        passwordHash,
        firstName: 'LeadFinder',
        lastName: 'Admin',
      },
    });
    console.log(`Created admin user: ${admin.email}`);

    // Create Membership
    await prisma.membership.create({
      data: {
        organizationId: org.id,
        userId: admin.id,
        role: UserRole.OWNER,
      },
    });
    console.log(`Assigned OWNER membership to admin user in ${org.name}`);
  }

  console.log('Seeding completed successfully!');
}

main()
  .catch((e) => {
    console.error('Seeding error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
