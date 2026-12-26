import { TrendingUp } from 'lucide-react';
import { Kpi } from '../components/Kpi';
import { DataTable, type Column } from '../components/DataTable';
import { GroupedBars, type CategoryDatum } from '../components/charts';
import { Callout, Legend, Panel, PanelHeader } from '../components/ui';
import { fyWeightedRate, indexVsAverage, monthlyRates, type RatePoint } from '../lib/analytics';
import { inr, monthLabel, mt, pct } from '../lib/format';
import { C } from '../lib/palette';
import type { TallyMonthRow } from '../lib/tally';
import type { ViewProps } from './helpers';

interface Line {
  id: string;
  label: string;
  rows: TallyMonthRow[];
  dir: 'in' | 'out';
  color: string;
}

interface IndexRow {
  month: string;
  [key: string]: string | number | null;
}

export function Pricing({ data }: ViewProps) {
  const M = data.tally.monthly;

  const lines: Line[] = [
    { id: 'labsa', label: 'LABSA 90% sold', rows: M.labsa, dir: 'out', color: C.labsa },
    { id: 'acidSale', label: 'Acid 75–98% sold', rows: M.acid7598, dir: 'out', color: C.spent },
    { id: 'lab', label: 'LAB bought', rows: M.lab, dir: 'in', color: C.lab },
    { id: 'acid98', label: 'Acid 98% bought', rows: M.acid98, dir: 'in', color: C.acid },
  ];

  const series = lines.map((l) => ({ ...l, points: monthlyRates(l.rows, l.dir), fy: fyWeightedRate(l.rows, l.dir) }));
  const months = [...new Set(series.flatMap((s) => s.points.map((p) => p.month)))].sort();

  const chartFor = (ids: string[]): CategoryDatum[] =>
    months.map((m) => {
      const bars: Record<string, number> = {};
      const lns: Record<string, number | null> = {};
      for (const s of series.filter((x) => ids.includes(x.id))) {
        const p = s.points.find((q: RatePoint) => q.month === m);
        bars[s.id] = p?.qty ?? 0;
        lns[s.id] = p?.rate ?? null;
      }
      return { key: m, label: monthLabel(m), bars, lines: lns };
    });

  const indexRows: IndexRow[] = months.map((m) => {
    const row: IndexRow = { month: m };
    for (const s of series) {
      const p = s.points.find((q: RatePoint) => q.month === m);
      row[s.id] = p?.rate ?? null;
      row[`${s.id}_idx`] = indexVsAverage(p?.rate ?? null, s.fy);
    }
    return row;
  });

  const idxCols: Column<IndexRow>[] = [
    { key: 'month', label: 'Month', render: (r) => monthLabel(String(r.month), 'long'), sort: (r) => String(r.month) },
    ...series.flatMap((s): Column<IndexRow>[] => [
      {
        key: s.id,
        label: s.label,
        align: 'right',
        render: (r) => (r[s.id] == null ? <span className="text-fog-700">—</span> : inr(Number(r[s.id]))),
        sort: (r) => (r[s.id] == null ? null : Number(r[s.id])),
        csv: (r) => (r[s.id] == null ? '' : Number(r[s.id]).toFixed(2)),
      },
      {
        key: `${s.id}_idx`,
        label: 'vs FY',
        align: 'right',
        render: (r) =>
          r[`${s.id}_idx`] == null ? (
            <span className="text-fog-700">—</span>
          ) : (
            <span className={Number(r[`${s.id}_idx`]) >= 0 ? 'text-emerald-300' : 'text-due'}>
              {Number(r[`${s.id}_idx`]) >= 0 ? '+' : ''}
              {pct(Number(r[`${s.id}_idx`]))}
            </span>
          ),
        sort: (r) => (r[`${s.id}_idx`] == null ? null : Number(r[`${s.id}_idx`])),
        csv: (r) => (r[`${s.id}_idx`] == null ? '' : Number(r[`${s.id}_idx`]).toFixed(2)),
      },
    ]),
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {series.map((s, i) => (
          <Kpi
            key={s.id}
            label={`${s.label} · avg`}
            value={s.fy ?? 0}
            format={(n) => (s.fy ? inr(n) : '—')}
            sub={<span className="text-fog-300">FY to date · per MT</span>}
            spark={s.points.map((p) => p.rate ?? 0)}
            color={s.color}
            icon={<TrendingUp className="h-4 w-4" />}
            delay={i * 0.05}
          />
        ))}
      </div>

      <Panel>
        <PanelHeader
          title="Sales price movement"
          subtitle="Bars: tonnes dispatched. Line: average rate that month (Tally monthly summary value ÷ tonnes). Every month of the register period, whatever period is selected above."
          right={
            <Legend
              items={[
                { label: 'LABSA 90%', color: C.labsa, shape: 'bar' },
                { label: 'Acid 75–98%', color: C.spent, shape: 'bar' },
              ]}
            />
          }
        />
        <GroupedBars
          data={chartFor(['labsa', 'acidSale'])}
          series={[
            { key: 'labsa', label: 'LABSA 90%', color: C.labsa },
            { key: 'acidSale', label: 'Acid 75–98%', color: C.spent },
          ]}
          lines={[
            { key: 'labsa', label: 'LABSA rate', color: C.labsa },
            { key: 'acidSale', label: 'Acid rate', color: C.spent },
          ]}
          formatBar={(n) => mt(n, 0)}
          formatLine={(n) => inr(n)}
          barUnit="MT"
        />
      </Panel>

      <Panel delay={0.05}>
        <PanelHeader
          title="Purchase price movement"
          subtitle="Bars: tonnes received. Line: average rate that month. Every month of the register period, whatever period is selected above."
          right={
            <Legend
              items={[
                { label: 'LAB', color: C.lab, shape: 'bar' },
                { label: 'Acid 98%', color: C.acid, shape: 'bar' },
              ]}
            />
          }
        />
        <GroupedBars
          data={chartFor(['lab', 'acid98'])}
          series={[
            { key: 'lab', label: 'LAB', color: C.lab },
            { key: 'acid98', label: 'Acid 98%', color: C.acid },
          ]}
          lines={[
            { key: 'lab', label: 'LAB rate', color: C.lab },
            { key: 'acid98', label: 'Acid 98% rate', color: C.acid },
          ]}
          formatBar={(n) => mt(n, 0)}
          formatLine={(n) => inr(n)}
          barUnit="MT"
        />
      </Panel>

      <Panel delay={0.1}>
        <PanelHeader
          title="Month against its own FY average"
          subtitle="Each rate indexed to that product's own FY-to-date average, so four very different price levels can be read on one scale."
        />
        <DataTable
          rows={indexRows}
          columns={idxCols}
          rowKey={(r) => String(r.month)}
          pageSize={12}
          exportName="pricing-by-month"
          initialSort={{ key: 'month', dir: 'asc' }}
        />
      </Panel>

      <Callout tone="warn" title="This is month-on-month movement, not a seasonal pattern">
        The registers and stock summaries cover July to December 2026 — six months, less than one annual
        cycle. Nothing here can distinguish a seasonal effect from a one-off move, and a month with no
        movement shows no rate rather than a zero. December's figures are also distorted: the month-end
        production journal has not been posted, so LABSA shows dispatches against no production.
      </Callout>
    </div>
  );
}
