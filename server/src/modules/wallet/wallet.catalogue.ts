/**
 * Worker Wallet — catalogue types & pure helpers.
 *
 * The wallet "catalogue" is the set of `document_library` rows flagged
 * `wallet_eligible = true`. Each carries a small form schema (`wallet_fields`)
 * the worker fills when adding that document type to their wallet. These helpers
 * parse and validate that schema; they hold no I/O.
 */

export const WALLET_CATEGORY_IDS = [
  'identity',
  'right-to-work',
  'licences',
  'certifications',
] as const;
export type WalletCategoryId = (typeof WALLET_CATEGORY_IDS)[number];

export const WALLET_CATEGORY_LABELS: Record<WalletCategoryId, string> = {
  identity: 'Identity',
  'right-to-work': 'Right to work',
  licences: 'Licences',
  certifications: 'Certifications',
};

/** Per-category icon (Ionicon name). Document_library has no icon column, so the
 *  catalogue derives one from the category — good enough for V1. */
export const WALLET_CATEGORY_ICON: Record<WalletCategoryId, string> = {
  identity: 'person-circle-outline',
  'right-to-work': 'globe-outline',
  licences: 'card-outline',
  certifications: 'ribbon-outline',
};

/** Version string the worker must echo back when granting payroll (consent evidence). */
export const PAYROLL_PROMPT_COPY_VERSION = 'payroll-share/v1';

/** A single field the worker fills when adding a catalogue document. */
export type CatalogueField = {
  key: string;
  label: string;
  placeholder?: string;
  keyboardType?: 'default' | 'numeric';
  autoCapitalize?: 'none' | 'characters' | 'words';
  maxLength?: number;
  required?: boolean;
  /** Render hint: a date field (e.g. expiry). */
  type?: 'text' | 'date';
};

export function isWalletCategoryId(v: unknown): v is WalletCategoryId {
  return typeof v === 'string' && (WALLET_CATEGORY_IDS as readonly string[]).includes(v);
}

/** Safely coerce a `document_library.wallet_fields` JSON value into a field list. */
export function parseCatalogueFields(raw: unknown): CatalogueField[] {
  if (!Array.isArray(raw)) return [];
  const out: CatalogueField[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const f = item as Record<string, unknown>;
    if (typeof f.key !== 'string' || typeof f.label !== 'string') continue;
    out.push({
      key: f.key,
      label: f.label,
      placeholder: typeof f.placeholder === 'string' ? f.placeholder : undefined,
      keyboardType: f.keyboardType === 'numeric' ? 'numeric' : 'default',
      autoCapitalize:
        f.autoCapitalize === 'characters' || f.autoCapitalize === 'words' || f.autoCapitalize === 'none'
          ? f.autoCapitalize
          : undefined,
      maxLength: typeof f.maxLength === 'number' ? f.maxLength : undefined,
      required: f.required === true,
      type: f.type === 'date' ? 'date' : 'text',
    });
  }
  return out;
}

/** Validate submitted values against a field schema. Returns missing-required keys. */
export function validateValues(
  fields: CatalogueField[],
  values: Record<string, string>,
): { ok: boolean; missing: string[] } {
  const missing = fields
    .filter((f) => f.required && !String(values[f.key] ?? '').trim())
    .map((f) => f.label);
  return { ok: missing.length === 0, missing };
}

/** Pick the value shown (masked) as the row's preview on the wallet list. */
export function resolvePrimaryValue(
  fields: CatalogueField[],
  values: Record<string, string>,
): string | null {
  const preferred = ['number', 'cardNumber', 'certNumber', 'licenceNumber'];
  const key = preferred.find((k) => String(values[k] ?? '').trim()) ?? fields[0]?.key;
  if (!key) return null;
  return String(values[key] ?? '').trim() || null;
}

/** Keep only keys defined by the schema (drops anything unexpected the client sent). */
export function pickSchemaValues(
  fields: CatalogueField[],
  values: Record<string, unknown>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of fields) {
    const v = values[f.key];
    if (v == null) continue;
    out[f.key] = String(v).trim();
  }
  return out;
}
