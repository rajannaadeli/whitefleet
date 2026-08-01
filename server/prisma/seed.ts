import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding platform data...');

  // 1. Create Companies with Subscription Data
  // const companiesData = [
  //   {
  //     name: 'BrightWave Innovations',
  //     abn: '12345678901',
  //     suburb: 'Sydney',
  //     billing_status: 'active',
  //     plan_tier: 'advanced_monthly',
  //     subscription_current_period_end: new Date('2024-10-11'),
  //     registration_approval_status: 'approved',
  //   },
  // ];

  // for (const data of companiesData) {
  //   await prisma.companies.upsert({
  //     where: { name: data.name },
  //     update: data as any,
  //     create: data as any,
  //   });
  // }

  // 2. Create some dummy users (Workers)
  // const usersData = [
  //   { email: 'michael@example.com', first_name: 'Michael', last_name: 'Scott' },
  //   { email: 'sophie@example.com', first_name: 'Sophie', last_name: 'Turner' },
  //   { email: 'cameron@example.com', first_name: 'Cameron', last_name: 'Diaz' },
  //   { email: 'doris@example.com', first_name: 'Doris', last_name: 'Day' },
  //   { email: 'thomas@example.com', first_name: 'Thomas', last_name: 'Edison' },
  // ];

  // for (const data of usersData) {
  //   const existing = await prisma.users.findFirst({
  //     where: { email: { equals: data.email, mode: 'insensitive' } },
  //   });
  //   if (!existing) {
  //     await prisma.users.create({ data });
  //   } else {
  //     await prisma.users.update({
  //       where: { id: existing.id },
  //       data,
  //     });
  //   }
  // }

  console.log('Seed completed successfully.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });


  

//   # In the server directory
// npm run platform:seed-test-admin
// npx prisma db seed
