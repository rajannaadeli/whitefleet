import type { Prisma } from '@prisma/client';

export type CompanyDocumentsSettings = {
  invoice: {
    prefix: string;
    nextNumber: number;
    paymentTermsDays: number;
    taxLabel: string;
    footerNote: string;
  };
  header: {
    tagline: string;
    additionalLine: string;
    showLogoOnDocuments: boolean;
  };
  policies: {
    handbook: string;
    safety: string;
    leaveAndConduct: string;
  };
  globalEmployeeDocuments: {
    requiredDocuments: string;
    onboardingPack: string;
    notes: string;
    showOnEmployeeProfiles: boolean;
  };
};

const DEFAULTS: CompanyDocumentsSettings = {
  invoice: {
    prefix: 'INV',
    nextNumber: 1,
    paymentTermsDays: 14,
    taxLabel: 'GST',
    footerNote: '',
  },
  header: {
    tagline: '',
    additionalLine: '',
    showLogoOnDocuments: true,
  },
  policies: {
    handbook: '',
    safety: '',
    leaveAndConduct: '',
  },
  globalEmployeeDocuments: {
    requiredDocuments: '',
    onboardingPack: '',
    notes: '',
    showOnEmployeeProfiles: true,
  },
};

function isRecord(v: unknown): v is Record<string, unknown> {
  return v != null && typeof v === 'object' && !Array.isArray(v);
}

function clampInt(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

function defaultSettings(): CompanyDocumentsSettings {
  return {
    invoice: { ...DEFAULTS.invoice },
    header: { ...DEFAULTS.header },
    policies: { ...DEFAULTS.policies },
    globalEmployeeDocuments: { ...DEFAULTS.globalEmployeeDocuments },
  };
}

export function parseCompanyDocumentsSettings(
  raw: Prisma.JsonValue | null | undefined,
): CompanyDocumentsSettings {
  if (!isRecord(raw)) {
    return defaultSettings();
  }
  const inv = isRecord(raw.invoice) ? raw.invoice : {};
  const hdr = isRecord(raw.header) ? raw.header : {};
  const pol = isRecord(raw.policies) ? raw.policies : {};
  const ged = isRecord(raw.globalEmployeeDocuments) ? raw.globalEmployeeDocuments : {};
  const nextNum =
    typeof inv.nextNumber === 'number'
      ? clampInt(inv.nextNumber, 1, 999_999_999)
      : typeof inv.nextNumber === 'string'
        ? clampInt(Number.parseInt(inv.nextNumber, 10), 1, 999_999_999)
        : DEFAULTS.invoice.nextNumber;
  const terms =
    typeof inv.paymentTermsDays === 'number'
      ? clampInt(inv.paymentTermsDays, 0, 365)
      : typeof inv.paymentTermsDays === 'string'
        ? clampInt(Number.parseInt(inv.paymentTermsDays, 10), 0, 365)
        : DEFAULTS.invoice.paymentTermsDays;
  const prefix =
    typeof inv.prefix === 'string' ? inv.prefix.trim().slice(0, 32) : DEFAULTS.invoice.prefix;
  const taxLabel =
    typeof inv.taxLabel === 'string' ? inv.taxLabel.trim().slice(0, 64) : DEFAULTS.invoice.taxLabel;
  const footerNote =
    typeof inv.footerNote === 'string'
      ? inv.footerNote.trim().slice(0, 2000)
      : DEFAULTS.invoice.footerNote;
  const tagline =
    typeof hdr.tagline === 'string' ? hdr.tagline.trim().slice(0, 255) : DEFAULTS.header.tagline;
  const additionalLine =
    typeof hdr.additionalLine === 'string'
      ? hdr.additionalLine.trim().slice(0, 2000)
      : DEFAULTS.header.additionalLine;
  const showLogo =
    typeof hdr.showLogoOnDocuments === 'boolean'
      ? hdr.showLogoOnDocuments
      : DEFAULTS.header.showLogoOnDocuments;
  const handbook =
    typeof pol.handbook === 'string' ? pol.handbook.trim().slice(0, 4000) : DEFAULTS.policies.handbook;
  const safety =
    typeof pol.safety === 'string' ? pol.safety.trim().slice(0, 4000) : DEFAULTS.policies.safety;
  const leaveAndConduct =
    typeof pol.leaveAndConduct === 'string'
      ? pol.leaveAndConduct.trim().slice(0, 4000)
      : DEFAULTS.policies.leaveAndConduct;
  const requiredDocuments =
    typeof ged.requiredDocuments === 'string'
      ? ged.requiredDocuments.trim().slice(0, 4000)
      : DEFAULTS.globalEmployeeDocuments.requiredDocuments;
  const onboardingPack =
    typeof ged.onboardingPack === 'string'
      ? ged.onboardingPack.trim().slice(0, 4000)
      : DEFAULTS.globalEmployeeDocuments.onboardingPack;
  const notes =
    typeof ged.notes === 'string'
      ? ged.notes.trim().slice(0, 4000)
      : DEFAULTS.globalEmployeeDocuments.notes;
  const showOnEmployeeProfiles =
    typeof ged.showOnEmployeeProfiles === 'boolean'
      ? ged.showOnEmployeeProfiles
      : DEFAULTS.globalEmployeeDocuments.showOnEmployeeProfiles;

  return {
    invoice: {
      prefix: prefix || DEFAULTS.invoice.prefix,
      nextNumber: nextNum || 1,
      paymentTermsDays: terms,
      taxLabel: taxLabel || DEFAULTS.invoice.taxLabel,
      footerNote,
    },
    header: {
      tagline,
      additionalLine,
      showLogoOnDocuments: showLogo,
    },
    policies: {
      handbook,
      safety,
      leaveAndConduct,
    },
    globalEmployeeDocuments: {
      requiredDocuments,
      onboardingPack,
      notes,
      showOnEmployeeProfiles,
    },
  };
}

export type CompanyDocumentsSettingsInput = {
  invoice?: Partial<CompanyDocumentsSettings['invoice']>;
  header?: Partial<CompanyDocumentsSettings['header']>;
  policies?: Partial<CompanyDocumentsSettings['policies']>;
  globalEmployeeDocuments?: Partial<CompanyDocumentsSettings['globalEmployeeDocuments']>;
};

export function mergeAndNormalizeDocumentsSettings(
  existingRaw: Prisma.JsonValue | null | undefined,
  patch: CompanyDocumentsSettingsInput | null | undefined,
): CompanyDocumentsSettings | null {
  if (patch == null) {
    return null;
  }
  const base = parseCompanyDocumentsSettings(existingRaw);
  const merged = {
    invoice: { ...base.invoice, ...(patch.invoice ?? {}) },
    header: { ...base.header, ...(patch.header ?? {}) },
    policies: { ...base.policies, ...(patch.policies ?? {}) },
    globalEmployeeDocuments: {
      ...base.globalEmployeeDocuments,
      ...(patch.globalEmployeeDocuments ?? {}),
    },
  };
  return parseCompanyDocumentsSettings(merged);
}
