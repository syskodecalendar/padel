import React from 'react';
import { ChevronUp, ChevronDown, ChevronsUpDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export interface Column<T> {
  key: string;
  header: string;
  render?: (value: T[keyof T], row: T) => React.ReactNode;
  sortable?: boolean;
  className?: string;
  headerClassName?: string;
  /** Hide this column on mobile card rows */
  mobileHidden?: boolean;
}

interface DataTableProps<T extends Record<string, unknown>> {
  columns: Column<T>[];
  data: T[];
  keyField: keyof T;
  onSort?: (key: string, dir: 'asc' | 'desc') => void;
  sortKey?: string;
  sortDir?: 'asc' | 'desc';
  emptyMessage?: string;
  loading?: boolean;
  rowClassName?: (row: T) => string;
  onRowClick?: (row: T) => void;
}

function isActionsColumn<T>(col: Column<T>) {
  if (col.key === 'actions') return true;
  const header = col.header.trim().toLowerCase();
  return header === 'action' || header === 'actions' || header === '';
}

function renderCell<T extends Record<string, unknown>>(col: Column<T>, row: T) {
  const value = row[col.key as keyof T] as T[keyof T];
  return col.render ? col.render(value, row) : String(value ?? '-');
}

function MobileCardSkeleton({ fieldCount }: { fieldCount: number }) {
  return (
    <div className="rounded-xl border border-slate-100 bg-white p-4">
      <div className="space-y-3">
        {Array.from({ length: fieldCount }).map((_, index) => (
          <div key={index} className="grid grid-cols-[38%_1fr] gap-3">
            <div className="h-3 rounded bg-slate-100 animate-pulse" />
            <div className="h-4 rounded bg-slate-100 animate-pulse" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function DataTable<T extends Record<string, unknown>>({
  columns,
  data,
  keyField,
  onSort,
  sortKey,
  sortDir,
  emptyMessage,
  loading = false,
  rowClassName,
  onRowClick,
}: DataTableProps<T>) {
  const { t } = useTranslation('common');
  const resolvedEmptyMessage = emptyMessage ?? t('noRecords');

  const handleSort = (col: Column<T>) => {
    if (!col.sortable || !onSort) return;
    const newDir = sortKey === col.key && sortDir === 'asc' ? 'desc' : 'asc';
    onSort(col.key, newDir);
  };

  const actionColumns = columns.filter(isActionsColumn);
  const dataColumns = columns.filter(col => !isActionsColumn(col) && !col.mobileHidden);
  const mobileFieldCount = Math.max(dataColumns.length, 3);

  return (
    <>
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-100">
              {columns.map(col => (
                <th
                  key={col.key}
                  className={`text-left py-3 px-4 text-xs font-semibold text-slate-500 uppercase tracking-wide whitespace-nowrap ${col.sortable ? 'cursor-pointer select-none hover:text-slate-700' : ''} ${col.headerClassName || ''}`}
                  onClick={() => handleSort(col)}
                >
                  <div className="flex items-center gap-1">
                    {col.header}
                    {col.sortable && (
                      <span className="text-slate-300">
                        {sortKey === col.key ? (
                          sortDir === 'asc' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />
                        ) : (
                          <ChevronsUpDown className="w-3 h-3" />
                        )}
                      </span>
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i} className="border-b border-slate-50">
                  {columns.map(col => (
                    <td key={col.key} className="py-3 px-4">
                      <div className="h-4 bg-slate-100 rounded animate-pulse" />
                    </td>
                  ))}
                </tr>
              ))
            ) : data.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="py-12 text-center text-slate-400 text-sm">
                  {resolvedEmptyMessage}
                </td>
              </tr>
            ) : (
              data.map(row => (
                <tr
                  key={String(row[keyField])}
                  className={`border-b border-slate-50 hover:bg-slate-50/60 transition-colors duration-100 ${onRowClick ? 'cursor-pointer' : ''} ${rowClassName ? rowClassName(row) : ''}`}
                  onClick={() => onRowClick?.(row)}
                >
                  {columns.map(col => (
                    <td key={col.key} className={`py-3 px-4 text-slate-700 ${col.className || ''}`}>
                      {renderCell(col, row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="md:hidden p-4 space-y-3">
        {loading ? (
          Array.from({ length: 4 }).map((_, index) => (
            <MobileCardSkeleton key={index} fieldCount={mobileFieldCount} />
          ))
        ) : data.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-10 text-center text-sm text-slate-400">
            {resolvedEmptyMessage}
          </div>
        ) : (
          data.map(row => (
            <div
              key={String(row[keyField])}
              className={`rounded-xl border border-slate-100 bg-white p-4 shadow-sm transition-colors ${onRowClick ? 'cursor-pointer active:bg-slate-50' : ''} ${rowClassName ? rowClassName(row) : ''}`}
              onClick={() => onRowClick?.(row)}
            >
              <dl className="space-y-2.5">
                {dataColumns.map(col => (
                  <div key={col.key} className="grid grid-cols-[minmax(0,34%)_1fr] gap-x-3 gap-y-1 items-start">
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      {col.header}
                    </dt>
                    <dd className="min-w-0 text-sm text-slate-700 break-words">
                      {renderCell(col, row)}
                    </dd>
                  </div>
                ))}
              </dl>

              {actionColumns.length > 0 ? (
                <div
                  className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3"
                  onClick={event => event.stopPropagation()}
                >
                  {actionColumns.map(col => (
                    <div key={col.key} className="min-w-0">
                      {renderCell(col, row)}
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ))
        )}
      </div>
    </>
  );
}
