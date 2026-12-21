import { useMemo, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download, Search } from 'lucide-react';

export interface Column<T> {
  key: string;
  label: string;
  align?: 'left' | 'right' | 'center';
  sort?: (row: T) => number | string | null;
  render?: (row: T) => ReactNode;
  csv?: (row: T) => string | number;
  className?: string;
  width?: string;
}

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  search,
  searchPlaceholder = 'Search…',
  pageSize = 12,
  exportName,
  emptyText = 'No rows match this filter',
  initialSort,
  toolbar,
  maxHeight,
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (r: T) => string;
  search?: (r: T) => string;
  searchPlaceholder?: string;
  pageSize?: number;
  exportName?: string;
  emptyText?: string;
  initialSort?: { key: string; dir: 'asc' | 'desc' };
  toolbar?: ReactNode;
  maxHeight?: number;
}) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<{ key: string; dir: 'asc' | 'desc' } | null>(initialSort ?? null);
  const [page, setPage] = useState(0);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || !search) return rows;
    return rows.filter((r) => search(r).toLowerCase().includes(q));
  }, [rows, query, search]);

  const sorted = useMemo(() => {
    if (!sort) return filtered;
    const col = columns.find((c) => c.key === sort.key);
    if (!col?.sort) return filtered;
    const dir = sort.dir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const va = col.sort!(a);
      const vb = col.sort!(b);
      if (va === null || va === undefined) return 1;
      if (vb === null || vb === undefined) return -1;
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
      return String(va).localeCompare(String(vb)) * dir;
    });
  }, [filtered, sort, columns]);

  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const slice = sorted.slice(safePage * pageSize, safePage * pageSize + pageSize);

  const toggleSort = (key: string) => {
    setPage(0);
    setSort((s) => (s?.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'desc' }));
  };

  const exportCsv = () => {
    const head = columns.map((c) => `"${c.label.replace(/"/g, '""')}"`).join(',');
    const body = sorted
      .map((r) =>
        columns
          .map((c) => {
            const v = c.csv ? c.csv(r) : c.sort ? c.sort(r) : '';
            return `"${String(v ?? '').replace(/"/g, '""')}"`;
          })
          .join(','),
      )
      .join('\n');
    const blob = new Blob([`${head}\n${body}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${exportName ?? 'export'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {search && (
            <label className="relative min-w-0 flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-fog-700" />
              <input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(0);
                }}
                placeholder={searchPlaceholder}
                className="w-full rounded-lg border border-white/10 bg-ink-950/70 py-1.5 pr-3 pl-8 text-xs text-fog-100 placeholder:text-fog-700 focus:border-white/25 focus:outline-none"
              />
            </label>
          )}
          {toolbar}
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] text-fog-500">
            {sorted.length.toLocaleString('en-IN')} row{sorted.length === 1 ? '' : 's'}
          </span>
          {exportName && (
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-fog-300 transition-colors hover:border-white/25 hover:text-fog-100"
            >
              <Download className="h-3 w-3" />
              CSV
            </button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto" style={maxHeight ? { maxHeight, overflowY: 'auto' } : undefined}>
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10 bg-ink-900/95 backdrop-blur">
            <tr className="border-b border-white/[0.07]">
              {columns.map((c) => (
                <th
                  key={c.key}
                  onClick={() => c.sort && toggleSort(c.key)}
                  style={c.width ? { width: c.width } : undefined}
                  className={`whitespace-nowrap px-3 py-2 font-mono text-[10px] tracking-[0.12em] text-fog-500 uppercase ${
                    c.align === 'right' ? 'text-right' : c.align === 'center' ? 'text-center' : 'text-left'
                  } ${c.sort ? 'cursor-pointer select-none hover:text-fog-300' : ''} ${c.className ?? ''}`}
                >
                  <span className="inline-flex items-center gap-1">
                    {c.label}
                    {sort?.key === c.key && (sort.dir === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {slice.map((r) => (
              <tr key={rowKey(r)} className="border-b border-white/[0.04] transition-colors hover:bg-white/[0.025]">
                {columns.map((c) => (
                  <td
                    key={c.key}
                    className={`px-3 py-2 align-middle ${
                      c.align === 'right' ? 'text-right' : c.align === 'center' ? 'text-center' : 'text-left'
                    } ${c.className ?? ''}`}
                  >
                    {c.render ? c.render(r) : String(c.sort ? c.sort(r) ?? '' : '')}
                  </td>
                ))}
              </tr>
            ))}
            {!slice.length && (
              <tr>
                <td colSpan={columns.length} className="px-4 py-10 text-center text-xs text-fog-500">
                  {emptyText}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {pageCount > 1 && (
        <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] px-4 py-2">
          <span className="font-mono text-[11px] text-fog-500">
            Page {safePage + 1} of {pageCount}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={safePage === 0}
              className="rounded-md border border-white/10 p-1 text-fog-300 transition-colors hover:border-white/25 disabled:opacity-30"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
              disabled={safePage >= pageCount - 1}
              className="rounded-md border border-white/10 p-1 text-fog-300 transition-colors hover:border-white/25 disabled:opacity-30"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}