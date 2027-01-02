import { useRef, useState } from 'react';
import { CheckCircle2, FileSpreadsheet, Upload, AlertTriangle, Info, Link2 } from 'lucide-react';
import { Panel, PanelHeader, Badge, Callout } from '../components/ui';
import { DataTable } from '../components/DataTable';
import { bytes, fmtDate, inr, monthLabel, mt, num } from '../lib/format';
import { C } from '../lib/palette';
import { TALLY_SHEET_URL } from '../data/useWorkbook';
import { continuity, periodTotals, type ContinuityRow } from '../lib/analytics';

/**
 * Closings read off the live Tally Stock Summary, as a second pair of eyes on the
 * CSV. Only LABSA was transcribed on 26-Dec-26; the rest are left undefined rather
 * than re-reading the same file and calling the zero difference a check.
 */
const TRANSCRIBED: Partial<Record<'labsa' | 'lab' | 'acid98' | 'acid7598', number>> = {
  labsa: -912.761,
};
import type { ViewProps } from './helpers';

export function Source({ data, onUpload }: ViewProps & { onUpload: (file: File) => void }) {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const checks = data.tallyChecks;
  const mismatches = checks.filter((c) => Math.abs(c.delta) > 0.051);
  const bySource = (src: string) => checks.filter((c) => c.source === src);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-7" delay={0.05}>
          <PanelHeader title="Sources" subtitle="Everything on screen is parsed in the browser from these two sources" icon={<FileSpreadsheet className="h-3.5 w-3.5 text-fog-500" />} />
          <div className="grid grid-cols-1 gap-3 px-4 py-4 sm:grid-cols-2 sm:px-5">
            <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
              <p className="font-mono text-[10px] tracking-[0.1em] text-fog-500 uppercase">Tally · Google Sheet</p>
              <p className="mt-1.5 text-xs text-fog-100">Sales register, purchase register and the four monthly stock summaries</p>
              <p className="mt-1 font-mono text-[10.5px] text-fog-500">{data.tally.period || 'period unavailable'}</p>
              <a
                href={TALLY_SHEET_URL}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex items-center gap-1.5 font-mono text-[10.5px] text-labsa hover:underline"
              >
                <Link2 className="h-3 w-3" />
                open the sheet
              </a>
              <p className="mt-2 font-mono text-[10.5px] text-fog-700">
                {data.sales.length} sales vouchers · {data.purchases.length} purchase vouchers
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5">
              <p className="font-mono text-[10px] tracking-[0.1em] text-fog-500 uppercase">Operations workbook</p>
              <p className="mt-1.5 truncate text-xs text-fog-100" title={data.fileName}>
                {data.fileName}
              </p>
              <p className="mt-1 font-mono text-[10.5px] text-fog-500">
                {bytes(data.fileSize)} · {data.sheets.length} sheets
              </p>
              <p className="mt-2 font-mono text-[10.5px] text-fog-700">Orders, daily batch log, tank report and debtors</p>
              <p className="mt-1 font-mono text-[10.5px] text-fog-700">report date {fmtDate(data.asOf)}</p>
            </div>
          </div>
          <div className="border-t border-white/[0.06] px-4 py-4 sm:px-5">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const f = e.dataTransfer.files?.[0];
                if (f) onUpload(f);
              }}
              className={`flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-6 py-6 text-center transition-colors ${
                dragging ? 'border-labsa bg-labsa/10' : 'border-white/15 bg-white/[0.02]'
              }`}
            >
              <Upload className="h-5 w-5 text-fog-500" />
              <p className="text-xs text-fog-300">Drop a newer copy of the operations workbook to re-run the dashboard</p>
              <p className="font-mono text-[10.5px] text-fog-700">.xls or .xlsx · Tally registers stay as loaded</p>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="mt-1 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs text-fog-100 transition-colors hover:border-white/30"
              >
                Choose file
              </button>
              <input
                ref={inputRef}
                type="file"
                accept=".xls,.xlsx"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUpload(f);
                  e.target.value = '';
                }}
              />
            </div>
          </div>
        </Panel>

        <Panel className="xl:col-span-5" delay={0.12}>
          <PanelHeader title="Data notes" subtitle="What the parser normalises, and where the sources disagree" />
          <div className="space-y-2.5 px-4 py-4 sm:px-5">
            {data.quality.map((q, i) => (
              <Callout key={i} tone={q.severity === 'warn' ? 'warn' : q.severity === 'ok' ? 'ok' : 'info'} title={q.message}>
                <span className="font-mono text-[10.5px] text-fog-700">{q.area}</span>
                {q.detail && <p className="mt-1">{q.detail}</p>}
              </Callout>
            ))}
          </div>
        </Panel>
      </div>

      <Panel delay={0.18}>
        <PanelHeader
          title="Checks against Tally"
          subtitle="Each row compares a figure on the dashboard with the Tally reference. Differences are shown, not hidden."
          right={
            mismatches.length ? (
              <Badge tone="rose">
                <AlertTriangle className="h-3 w-3" /> {mismatches.length} differ
              </Badge>
            ) : (
              <Badge tone="emerald">
                <CheckCircle2 className="h-3 w-3" /> all {checks.length} rows match
              </Badge>
            )
          }
        />
        <DataTable
          rows={checks}
          columns={[
            { key: 'area', label: 'Area', sort: (r) => r.area, render: (r) => <span className="text-fog-100">{r.area}</span>, csv: (r) => r.area },
            { key: 'label', label: 'Comparison', sort: (r) => r.label, render: (r) => <span className="text-fog-300">{r.label}</span>, csv: (r) => r.label },
            { key: 'month', label: 'Month', sort: (r) => r.month ?? '', render: (r) => <span className="font-mono text-[11px] text-fog-500">{r.month ? monthLabel(r.month) : '—'}</span>, csv: (r) => r.month ?? '' },
            { key: 'dashboard', label: 'Dashboard', align: 'right', sort: (r) => r.dashboard, render: (r) => <span className="tabular font-mono text-fog-100">{num(r.dashboard, 3)}</span>, csv: (r) => r.dashboard },
            { key: 'reference', label: 'Reference', align: 'right', sort: (r) => r.reference, render: (r) => <span className="tabular font-mono text-fog-300">{num(r.reference, 3)}</span>, csv: (r) => r.reference },
            {
              key: 'delta',
              label: 'Difference',
              align: 'right',
              sort: (r) => Math.abs(r.delta),
              render: (r) =>
                Math.abs(r.delta) < 0.051 ? (
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" /> match
                  </span>
                ) : (
                  <span className="tabular font-mono text-due">{num(r.delta, 3)}</span>
                ),
              csv: (r) => r.delta,
            },
            { key: 'unit', label: 'Unit', sort: (r) => r.unit, render: (r) => <span className="font-mono text-[10.5px] text-fog-700">{r.unit}</span>, csv: (r) => r.unit },
          ]}
          rowKey={(r) => `${r.area}-${r.label}-${r.month ?? 'all'}`}
          pageSize={14}
          exportName="tally-checks"
          initialSort={{ key: 'area', dir: 'asc' }}
        />
        <div className="grid grid-cols-1 gap-3 border-t border-white/[0.06] px-4 py-4 sm:grid-cols-3 sm:px-5">
          {(['Tally', 'Workbook vs Tally'] as const).map((src) => {
            const rows = bySource(src);
            const bad = rows.filter((r) => Math.abs(r.delta) > 0.051).length;
            return (
              <div key={src} className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2.5">
                <p className="font-mono text-[10px] tracking-[0.1em] text-fog-500 uppercase">{src}</p>
                <p className="tabular mt-1 font-mono text-xs text-fog-100">
                  {rows.length - bad} of {rows.length} match
                </p>
              </div>
            );
          })}
          <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2.5">
            <p className="font-mono text-[10px] tracking-[0.1em] text-fog-500 uppercase">Not verifiable</p>
            <p className="tabular mt-1 font-mono text-xs text-fog-100">{data.unverified.length} areas</p>
          </div>
        </div>
      </Panel>


      <Panel delay={0.21}>
        <PanelHeader
          title="Opening and closing, month by month"
          subtitle="Every month walked through: opening + inwards − outwards against the closing in the same Tally row. This tests the register's own continuity, not agreement with a second reading — where a figure was transcribed off the Tally screen it is named beneath the table."
        />
        <div className="flex flex-col gap-5 px-1 pb-1">
          {([
            ['labsa', 'LABSA 90% /SULPHONIC ACID'],
            ['lab', 'LAB (linear alkaline benzene)'],
            ['acid98', 'SULPHURIC ACID 98%'],
            ['acid7598', 'Sulphuric Acid 75-98%'],
          ] as const).map(([key, title]) => {
            const rows = continuity(data.tally.monthly[key], data.tally.opening[key].qty);
            const last = rows[rows.length - 1];
            const period = periodTotals(rows);
            return (
              <div key={key} className="flex flex-col gap-2">
                <p className="flex items-center gap-2 text-xs font-medium text-fog-100">
                  {title}
                  {last && (
                    <span className="font-mono text-[10.5px] text-fog-500">
                      closing {mt(last.closeQty, 3)} · {inr(last.closeValue)}
                    </span>
                  )}
                  {rows.some((r) => r.breaks) ? (
                    <Badge tone="rose">continuity breaks</Badge>
                  ) : (
                    <Badge tone="emerald">continuity holds</Badge>
                  )}
                </p>
                <DataTable
                  rows={rows}
                  columns={[
                    { key: 'month', label: 'Month', sort: (r: ContinuityRow) => r.month, render: (r: ContinuityRow) => monthLabel(r.month, 'long') },
                    { key: 'open', label: 'Opening', align: 'right' as const, sort: (r: ContinuityRow) => r.openQty, render: (r: ContinuityRow) => mt(r.openQty, 3) },
                    { key: 'in', label: 'Inwards', align: 'right' as const, sort: (r: ContinuityRow) => r.inQty, render: (r: ContinuityRow) => (r.inQty ? mt(r.inQty, 3) : <span className="text-fog-700">—</span>) },
                    { key: 'out', label: 'Outwards', align: 'right' as const, sort: (r: ContinuityRow) => r.outQty, render: (r: ContinuityRow) => (r.outQty ? mt(r.outQty, 3) : <span className="text-fog-700">—</span>) },
                    { key: 'close', label: 'Closing', align: 'right' as const, sort: (r: ContinuityRow) => r.closeQty, render: (r: ContinuityRow) => <span className={r.closeQty < 0 ? 'text-due' : undefined}>{mt(r.closeQty, 3)}</span> },
                    { key: 'value', label: 'Closing value', align: 'right' as const, sort: (r: ContinuityRow) => r.closeValue, render: (r: ContinuityRow) => <span className={r.closeValue < 0 ? 'text-due' : undefined}>{inr(r.closeValue)}</span> },
                    { key: 'check', label: 'Check', align: 'right' as const, sort: (r: ContinuityRow) => (r.breaks ? 1 : 0), render: (r: ContinuityRow) => (r.breaks ? <span className="text-due">off by {mt(r.expectedQty - r.closeQty, 3)}</span> : <span className="text-fog-700">ok</span>) },
                  ]}
                  rowKey={(r: ContinuityRow) => `${key}-${r.month}`}
                  pageSize={13}
                  exportName={`continuity-${key}`}
                  initialSort={{ key: 'month', dir: 'asc' }}
                />
                {period && (
                  <p className="tabular flex flex-wrap items-baseline gap-x-4 gap-y-1 border-t border-fog-800 pt-2 font-mono text-[11px] text-fog-400">
                    <span>
                      Period: opening <span className="text-fog-100">{mt(period.openQty, 3)}</span> + inwards{' '}
                      <span className="text-fog-100">{mt(period.inQty, 3)}</span> − outwards{' '}
                      <span className="text-fog-100">{mt(period.outQty, 3)}</span> = closing{' '}
                      <span className={period.closeQty < 0 ? 'text-due' : 'text-fog-100'}>{mt(period.closeQty, 3)}</span>
                    </span>
                    <span className="text-fog-600">{period.breaks ? 'does not tie' : 'ties'}</span>
                    <span className="ml-auto">
                      {TRANSCRIBED[key] === undefined ? (
                        <span className="text-fog-600">Tally closing not transcribed</span>
                      ) : (
                        <>
                          Tally screen 26-Dec-26:{' '}
                          <span className="text-fog-100">{mt(TRANSCRIBED[key]!, 3)}</span>{' '}
                          <span className={Math.abs(TRANSCRIBED[key]! - period.closeQty) > 0.002 ? 'text-due' : 'text-fog-600'}>
                            (difference {mt(TRANSCRIBED[key]! - period.closeQty, 3)})
                          </span>
                        </>
                      )}
                    </span>
                  </p>
                )}
              </div>
            );
          })}
        </div>
        <div className="px-1 pt-3">
          <Callout tone="warn" title="December is not a closed month">
            LABSA closes December at −912.761 MT because the stock journal that converts LAB into LABSA is posted on
            the last day of the month and has not been entered yet. LAB and acid 98% are overstated by the quantities
            that journal will consume. The arithmetic above still ties — the entry is simply missing.
          </Callout>
        </div>
      </Panel>
      <Panel delay={0.24}>
        <PanelHeader title="Not checked against Tally" subtitle="No Tally source is linked for these, so the dashboard shows the workbook figures without claiming verification" />
        <div className="grid grid-cols-1 gap-3 px-4 py-4 sm:grid-cols-2 sm:px-5">
          {data.unverified.map((u) => (
            <div key={u.area} className="flex items-start gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-3">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-fog-500" />
              <div>
                <p className="text-xs font-medium text-fog-100">{u.area}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-fog-500">{u.reason}</p>
              </div>
            </div>
          ))}
        </div>
      </Panel>

      <Panel delay={0.3}>
        <PanelHeader title="Source map" subtitle="What each source contributes" />
        <DataTable
          rows={data.sheetStats}
          columns={[
            { key: 'sheet', label: 'Source', sort: (r) => r.sheet, render: (r) => <span className="font-mono text-[11px] text-fog-100">{r.sheet}</span>, csv: (r) => r.sheet },
            { key: 'purpose', label: 'Used for', sort: (r) => r.purpose, render: (r) => <span className="text-fog-300">{r.purpose}</span>, csv: (r) => r.purpose },
            { key: 'used', label: 'Rows used', align: 'right', sort: (r) => r.rowsUsed, render: (r) => <span className="tabular font-mono text-fog-100">{r.rowsUsed}</span>, csv: (r) => r.rowsUsed },
            { key: 'note', label: 'Note', sort: (r) => r.note, render: (r) => <span className="text-fog-500">{r.note}</span>, csv: (r) => r.note, className: 'hidden lg:table-cell' },
          ]}
          rowKey={(r) => r.sheet}
          pageSize={12}
          exportName="source-map"
        />
      </Panel>

      {data.skippedRows.length > 0 && (
        <Panel delay={0.36}>
          <PanelHeader
            title="Workbook rows ignored"
            subtitle="Quantity rows that break the running cumulative of their month block — scratch workings below the registers"
            right={<Badge tone="neutral">{data.skippedRows.length} rows</Badge>}
          />
          <details className="px-4 py-3 sm:px-5">
            <summary className="cursor-pointer text-xs text-fog-300 hover:text-fog-100">Show the {data.skippedRows.length} ignored rows</summary>
            <ul className="mt-3 max-h-64 space-y-1 overflow-y-auto pr-2 font-mono text-[11px] text-fog-500">
              {data.skippedRows.map((r, i) => (
                <li key={i} className="flex items-start gap-2">
                  <Info className="mt-0.5 h-3 w-3 shrink-0 text-fog-700" />
                  {r}
                </li>
              ))}
            </ul>
          </details>
        </Panel>
      )}

      <p className="px-1 font-mono text-[10.5px] text-fog-700">
        Every panel's source, column by column, is written up in{' '}
        <a
          className="text-fog-500 underline underline-offset-2 hover:text-fog-300"
          href="https://github.com/Teesta-Dash/Gagan-Dash-board/blob/main/docs/DATA-SOURCES.md"
          target="_blank"
          rel="noreferrer"
        >
          DATA-SOURCES.md
        </a>
        .
      </p>

      <p className="px-1 font-mono text-[10.5px] text-fog-700">
        Parsed {new Date(data.parsedAt).toLocaleString('en-IN')} · colours used across the dashboard: <span style={{ color: C.labsa }}>LABSA</span>,{' '}
        <span style={{ color: C.spent }}>acid 75–98%</span>, <span style={{ color: C.lab }}>LAB</span>, <span style={{ color: C.acid }}>acid 98%</span>.
      </p>
    </div>
  );
}