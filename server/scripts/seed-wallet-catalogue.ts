/**
 * Seed the worker Wallet document catalogue.
 *
 * Upserts a standard AU set of GLOBAL `document_library` rows flagged
 * `wallet_eligible = true`, each with a `wallet_category` and a `wallet_fields`
 * form schema. Idempotent: matches an existing global wallet row by name and
 * updates it, otherwise creates it. Safe to re-run.
 *
 * Usage (from server/): npx tsx scripts/seed-wallet-catalogue.ts
 */
import { config } from 'dotenv';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient, type Prisma } from '@prisma/client';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: join(__dirname, '../.env') });

const prisma = new PrismaClient();

type Field = {
  key: string;
  label: string;
  required?: boolean;
  type?: 'text' | 'date';
  keyboardType?: 'default' | 'numeric';
};

type SeedDoc = {
  name: string;
  category: 'identity' | 'right-to-work' | 'licences' | 'certifications';
  description: string;
  requiresUpload: boolean;
  fields: Field[];
};

const CATALOGUE: SeedDoc[] = [
  // ── Identity ──
  {
    name: 'Passport',
    category: 'identity',
    description: 'Australian or international passport.',
    requiresUpload: true,
    fields: [
      { key: 'number', label: 'Passport number', required: true },
      { key: 'expiry', label: 'Expiry date', type: 'date' },
    ],
  },
  {
    name: 'Driver Licence',
    category: 'identity',
    description: 'State or territory driver licence.',
    requiresUpload: true,
    fields: [
      { key: 'number', label: 'Licence number', required: true },
      { key: 'state', label: 'State/Territory' },
      { key: 'expiry', label: 'Expiry date', type: 'date', required: true },
    ],
  },
  {
    name: 'Proof of Age / Photo Card',
    category: 'identity',
    description: 'Government-issued proof-of-age or photo card.',
    requiresUpload: true,
    fields: [
      { key: 'number', label: 'Card number' },
      { key: 'expiry', label: 'Expiry date', type: 'date' },
    ],
  },

  // ── Right to work ──
  {
    name: 'Visa / Work Rights',
    category: 'right-to-work',
    description: 'Visa grant or work-rights evidence.',
    requiresUpload: false,
    fields: [
      { key: 'number', label: 'Visa grant number' },
      { key: 'subclass', label: 'Visa subclass' },
      { key: 'expiry', label: 'Expiry date', type: 'date' },
    ],
  },
  {
    name: 'Unique Student Identifier (USI)',
    category: 'right-to-work',
    description: 'Your USI for nationally recognised training.',
    requiresUpload: false,
    fields: [{ key: 'number', label: 'USI', required: true }],
  },

  // ── Licences ──
  {
    name: 'White Card (Construction Induction)',
    category: 'licences',
    description: 'General construction induction card.',
    requiresUpload: true,
    fields: [
      { key: 'number', label: 'Card number', required: true },
      { key: 'state', label: 'State/Territory' },
    ],
  },
  {
    name: 'Security Licence',
    category: 'licences',
    description: 'State security/crowd-control licence.',
    requiresUpload: true,
    fields: [
      { key: 'number', label: 'Licence number', required: true },
      { key: 'state', label: 'State/Territory' },
      { key: 'expiry', label: 'Expiry date', type: 'date', required: true },
    ],
  },
  {
    name: 'Forklift Licence (HRWL)',
    category: 'licences',
    description: 'High-risk work licence — forklift.',
    requiresUpload: true,
    fields: [
      { key: 'number', label: 'Licence number', required: true },
      { key: 'class', label: 'Class (e.g. LF)' },
      { key: 'expiry', label: 'Expiry date', type: 'date' },
    ],
  },

  // ── Certifications ──
  {
    name: 'First Aid Certificate',
    category: 'certifications',
    description: 'Provide First Aid (HLTAID011) or equivalent.',
    requiresUpload: true,
    fields: [
      { key: 'number', label: 'Certificate number' },
      { key: 'provider', label: 'Issuing provider' },
      { key: 'expiry', label: 'Expiry date', type: 'date', required: true },
    ],
  },
  {
    name: 'National Police Check',
    category: 'certifications',
    description: 'Nationally coordinated criminal history check.',
    requiresUpload: true,
    fields: [
      { key: 'reference', label: 'Reference number' },
      { key: 'issued', label: 'Issued date', type: 'date' },
    ],
  },
];

async function main() {
  let created = 0;
  let updated = 0;

  for (const doc of CATALOGUE) {
    const expiryRequired = doc.fields.some((f) => f.type === 'date' && f.required);
    const data = {
      name: doc.name,
      details: doc.description,
      type: 'wallet',
      global: true,
      wallet_eligible: true,
      wallet_category: doc.category,
      wallet_fields: doc.fields as unknown as Prisma.InputJsonValue,
      file: doc.requiresUpload,
      expiry_required: expiryRequired,
      // Required for the company import endpoint (/api/documents/templates only
      // returns globals with status start|active).
      status: 'start' as const,
      updated_at: new Date(),
    };

    const existing = await prisma.document_library.findFirst({
      where: { name: doc.name, global: true, wallet_eligible: true },
      select: { id: true },
    });

    if (existing) {
      await prisma.document_library.update({ where: { id: existing.id }, data });
      updated += 1;
    } else {
      await prisma.document_library.create({ data });
      created += 1;
    }
    console.log(`  ✓ ${doc.category.padEnd(14)} ${doc.name}`);
  }

  console.log(`\nWallet catalogue seeded: ${created} created, ${updated} updated, ${CATALOGUE.length} total.`);

  // Proof the import endpoint (/api/documents/templates) will now return them:
  // it requires global + status in (start|active).
  const importable = await prisma.document_library.count({
    where: { global: true, wallet_eligible: true, status: { in: ['start', 'active'] } },
  });
  console.log(`Importable now (global + wallet_eligible + status start/active): ${importable}`);
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
