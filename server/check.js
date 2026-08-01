const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const users = await prisma.users.findMany();
  console.log(users.map(u => ({ id: u.id, email: u.email, first: u.first_name })));
}
main();
