import { useMemo } from 'react';
import { getAssessmentYearOptions } from '../../utils/financialYear';

export function AssessmentYearSelect({
  value = '',
  onChange,
  disabled = false,
  error = '',
  yearsBack = 12,
  ariaLabel = 'Assessment Year',
  className = '',
}) {
  const options = useMemo(
    () => getAssessmentYearOptions({ yearsBack, includeValue: value }),
    [yearsBack, value]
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
      <option value="">Not Applicable / None</option>
      {options.map((ay) => (
        <option key={ay} value={ay}>
          AY {ay}
        </option>
      ))}
    </select>
  );
}
