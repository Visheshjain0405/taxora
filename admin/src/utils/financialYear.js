/**
 * Indian Financial Year (April to March) and Assessment Year utilities.
 * Format preserved for backend compatibility: "YYYY-YY" (e.g., "2026-27").
 */

export function getCurrentIndianFinancialYear(date = new Date()) {
  const year = date.getFullYear();
  const month = date.getMonth(); // 0 = Jan, 3 = April
  const startYear = month >= 3 ? year : year - 1;
  const endShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endShort}`;
}

export function calculateAssessmentYear(financialYear) {
  if (!financialYear || !/^\d{4}-\d{2}$/.test(financialYear)) return '';
  const startYear = parseInt(financialYear.slice(0, 4), 10);
  const ayStart = startYear + 1;
  const ayEndShort = String((ayStart + 1) % 100).padStart(2, '0');
  return `${ayStart}-${ayEndShort}`;
}

export function getFinancialYearOptions({ yearsBack = 12, includeValue = '' } = {}) {
  const currentFy = getCurrentIndianFinancialYear();
  const currentStart = parseInt(currentFy.slice(0, 4), 10);

  const options = [];
  for (let i = 0; i <= yearsBack; i += 1) {
    const start = currentStart - i;
    const endShort = String((start + 1) % 100).padStart(2, '0');
    options.push(`${start}-${endShort}`);
  }

  if (includeValue && /^\d{4}-\d{2}$/.test(includeValue) && !options.includes(includeValue)) {
    options.push(includeValue);
    options.sort((a, b) => b.localeCompare(a));
  }

  return options;
}

export function getAssessmentYearOptions({ yearsBack = 12, includeValue = '' } = {}) {
  const currentFy = getCurrentIndianFinancialYear();
  const currentAyStart = parseInt(currentFy.slice(0, 4), 10) + 1;

  const options = [];
  for (let i = 0; i <= yearsBack + 1; i += 1) {
    const start = currentAyStart - i;
    const endShort = String((start + 1) % 100).padStart(2, '0');
    options.push(`${start}-${endShort}`);
  }

  if (includeValue && /^\d{4}-\d{2}$/.test(includeValue) && !options.includes(includeValue)) {
    options.push(includeValue);
    options.sort((a, b) => b.localeCompare(a));
  }

  return options;
}
