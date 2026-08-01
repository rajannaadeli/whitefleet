/**
 * One-off: create inventory_assignment_logs for items that already have user_inventory
 * but no log rows (pre-feature data).
 *
 * Usage (from whitefleet-backend): npx tsx scripts/backfill-inventory-assignment-logs.ts
 */
import { config } from 'dotenv';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: join(__dirname, '../.env') });

const prisma = new PrismaClient();

function pickStart(
  uiCreated: Date | null | undefined,
  itemCreated: Date | null | undefined
): Date {
  if (uiCreated && itemCreated) return uiCreated >= itemCreated ? uiCreated : itemCreated;
  return uiCreated ?? itemCreated ?? new Date();
}

async function main() {
  const rows = await prisma.user_inventory.findMany({
    where: { inventory_item_id: { not: null }, user_id: { not: null } },
    include: { inventory_items: { select: { id: true, created_at: true } } },
    orderBy: { created_at: 'desc' },
  });

  const latestByItem = new Map<string, (typeof rows)[number]>();
  for (const row of rows) {
    const id = row.inventory_item_id!;
    if (!latestByItem.has(id)) latestByItem.set(id, row);
  }

  let created = 0;
  let skipped = 0;

  for (const [itemId, ui] of latestByItem) {
    const existing = await prisma.inventory_assignment_logs.count({
      where: { inventory_item_id: itemId },
    });
    if (existing > 0) {
      skipped += 1;
      continue;
    }

    const started = pickStart(ui.created_at, ui.inventory_items?.created_at);
    const rentalStart = new Date(
      Date.UTC(started.getUTCFullYear(), started.getUTCMonth(), started.getUTCDate(), 0, 0, 0, 0)
    );

    await prisma.inventory_assignment_logs.create({
      data: {
        inventory_item_id: itemId,
        user_id: ui.user_id!,
        started_at: started,
        ended_at: null,
        rental_start_at: rentalStart,
        rental_end_at: null,
        notes: null,
        assigned_by: null,
      },
    });
    created += 1;
  }

  console.log(`Backfill complete. Created ${created} log row(s), skipped ${skipped} item(s) that already had logs.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
