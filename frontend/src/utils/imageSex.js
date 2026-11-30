// ============================================================
// FFDB - Image Sex / Specimen Sex Helpers
// Shared across AddSpeciesPage, AdminPage, and SpeciesDetailPage
// ============================================================

export function normalizeImageSex(value) {
  if (typeof value !== 'string') return null;
  const v = value.trim().toLowerCase();
  if (!v) return null;
  if (v === 'male' || v === 'm' || v === '♂') return 'male';
  if (v === 'female' || v === 'f' || v === '♀') return 'female';
  if (v === 'both' || v === 'pair' || v === 'male & female' || v === 'male and female' || v === 'm/f' || v === '♂♀') return 'both';
  return null;
}

export function getImageSexMeta(sex) {
  const normalized = normalizeImageSex(sex);
  if (normalized === 'male') {
    return {
      value: 'male',
      symbol: '♂',
      label: 'Male',
      shortLabel: '♂ Male',
      badgeClass: 'sex-badge-male',
    };
  }
  if (normalized === 'female') {
    return {
      value: 'female',
      symbol: '♀',
      label: 'Female',
      shortLabel: '♀ Female',
      badgeClass: 'sex-badge-female',
    };
  }
  if (normalized === 'both') {
    return {
      value: 'both',
      symbol: '♂♀',
      label: 'Male & Female',
      shortLabel: '♂♀ Male & Female',
      badgeClass: 'sex-badge-both',
    };
  }
  return null;
}
