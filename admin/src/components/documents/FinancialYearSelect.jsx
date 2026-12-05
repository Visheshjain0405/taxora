import { useMemo } from 'react';
import { getFinancialYearOptions } from '../../utils/financialYear';

export function FinancialYearSelect({
  value = '',
  onChange,
  disabled = false,
  error = '',
  includeAllOption = false,
  allLabel = 'All FYs',
  yearsBack = 12,
  ariaLabel = 'Financial Year',
  className = '',
}) {
  const options = useMemo(
    () => getFinancialYearOptions({ yearsBack, includeValue: includeAllOption ? '' : value }),
    [yearsBack, includeAllOption, value]
  );

  return (
    <select
      value={value}
      disabled={disabled}
      onChange={(e) => onChange?.(e.target.value)}
      aria-label={ariaLabel}
      className={`w-full rounded-xl border bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 disabled:bg-slate-50 disabled:text-slate-500 ${
        error
          ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500/20'
          : 'border-slate-200 focus:border-blue-500 focus:ring-blue-500/20'
      } ${className}`}
    >
      {includeAllOption ? (
        <option value="all">{allLabel}</option>
      ) : (
        <option value="">Select Financial Year...</option>
      )}
      {options.map((fy) => (
        <option key={fy} value={fy}>
          FY {fy}
        </option>
      ))}
    </select>
  );
}
