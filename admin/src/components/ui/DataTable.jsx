import { EmptyState } from './EmptyState';

export function DataTable({
  columns,
  data,
  keyExtractor = (row) => row.id,
  emptyTitle,
  emptyDescription,
  emptyAction,
  onRowClick,
}) {
  if (!data || data.length === 0) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
      />
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-slate-100 bg-slate-50/80 text-xs font-semibold uppercase tracking-wider text-slate-500">
            {columns.map((col) => (
              <th
                key={col.key}
                className={`px-6 py-3.5 ${col.align === 'right' ? 'text-right' : ''} ${
                  col.headerClassName || ''
                }`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {data.map((row) => (
            <tr
              key={keyExtractor(row)}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={`transition hover:bg-slate-50/70 ${onRowClick ? 'cursor-pointer' : ''}`}
            >
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={`px-6 py-4 ${col.align === 'right' ? 'text-right' : ''} ${
                    col.cellClassName || ''
                  }`}
                >
                  {col.render ? col.render(row) : row[col.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
