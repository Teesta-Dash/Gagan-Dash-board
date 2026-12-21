import { useMemo, useState } from 'react';
import { Factory, FlaskConical, Gauge, Layers, TrendingUp } from 'lucide-react';
import type { ProductionRow } from '../lib/types';
import { Panel, PanelHeader, Badge, Segmented, Legend } from '../components/ui';
import { Kpi } from '../components/Kpi';
import { GroupedBars, type CategoryDatum } from '../components/charts';
import { DataTable } from '../components/DataTable';
import { prodSearch, productionColumns } from '../components/ledgerColumns';
import { periodFilter, sum } from '../lib/analytics';
import { fmtDateShort, monthLabel, mt, num } from '../lib/format';
import { C } from '../lib/palette';
import { periodLabel, type ViewProps } from './helpers';

const MONTH_COLORS: Record<string, string> = {
  '2026-08': '#60a5fa',
  '2026-09': '#a78bfa',
  '2026-10': '#2dd4bf',
  '2026-11': '#f5b041',
};

export function Production({ data, period }: ViewProps) {
  const rows = data.production;
  const months = useMemo(() => [...new Set(rows.map((r) => r.month))].sort(), [rows]);
  const [dailyMonth, setDailyMonth] = useState<string>(() => months[months.length - 1] ?? '');
  const activeMonth = period !== 'all' && months.includes(period) ? period : dailyMonth;

  const scoped = periodFilter(rows, period);
  const daily = useMemo(() => rows.filter((r) => r.month === activeMonth), [rows, activeMonth]);

  const lab = sum(scoped.map((r) => r.lab));
  const acid = sum(scoped.map((r) => r.acid));
  const labsa = sum(scoped.map((r) => r.labsa));
  const spent = sum(scoped.map((r) => r.spent));
  const batches = sum(scoped.map((r) => r.batches));

  const dailyChart: CategoryDatum[] = daily.map((r) => ({
    key: r.id,
    label: r.date ? fmtDateShort(r.date).split(' ')[0] : r.label.slice(0, 2),
    bars: { labsa: r.labsa, spent: r.spent },
    lines: { yield: r.yield },
  }));

  const tallyIn = new Map(data.tally.monthly.labsa.map((r) => [r.month, r.inQty]));
  const monthly: CategoryDatum[] = months.map((m) => {
    const rs = rows.filter((r) => r.month === m);
    const l = sum(rs.map((r) => r.lab));
    return {
      key: m,
      label: monthLabel(m, 'tiny'),
      bars: { labsa: sum(rs.map((r) => r.labsa)), spent: sum(rs.map((r) => r.spent)), tally: tallyIn.get(m) ?? 0 },
      lines: { yield: l ? sum(rs.map((r) => r.labsa)) / l : null },
    };
  });

  const lowYield = scoped.filter((r) => r.yield < 1.4);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Batches run" value={batches} format={(n) => num(n)} sub={<span className="text-fog-300">{scoped.length} production days</span>} color={C.lab} icon={<Layers className="h-4 w-4" />} />
        <Kpi label="LAB consumed" value={lab} format={(n) => mt(n, 1)} spark={months.map((m) => sum(rows.filter((r) => r.month === m).map((r) => r.lab)))} color={C.lab} icon={<FlaskConical className="h-4 w-4" />} delay={0.05} />
        <Kpi label="Acid consumed" value={acid} format={(n) => mt(n, 1)} spark={months.map((m) => sum(rows.filter((r) => r.month === m).map((r) => r.acid)))} color={C.acid} icon={<FlaskConical className="h-4 w-4" />} delay={0.1} />
        <Kpi label="LABSA produced" value={labsa} format={(n) => mt(n, 1)} spark={months.map((m) => sum(rows.filter((r) => r.month === m).map((r) => r.labsa)))} color={C.labsa} icon={<Factory className="h-4 w-4" />} delay={0.15} />
        <Kpi label="Spent acid produced" value={spent} format={(n) => mt(n, 1)} spark={months.map((m) => sum(rows.filter((r) => r.month === m).map((r) => r.spent)))} color={C.spent} icon={<Factory className="h-4 w-4" />} delay={0.2} />
        <Kpi
          label="LABSA yield"
          value={lab ? labsa / lab : 0}
          format={(n) => n.toFixed(3)}
          sub={<span className="text-fog-300">acid/LAB {lab ? (acid / lab).toFixed(2) : '—'}</span>}
          spark={monthly.map((m) => (m.lines?.yield as number) ?? 0)}
          color={C.order}
          icon={<Gauge className="h-4 w-4" />}
          delay={0.25}
        />
      </div>

      <div className="grid grid-cols-1 gap-4">
        <Panel delay={0.1}>
          <PanelHeader
            title="Daily production"
            subtitle="LABSA and spent acid per batch day, with the LABSA yield line"
            right={
              <Segmented
                size="xs"
                value={activeMonth}
                onChange={setDailyMonth}
                options={months.map((m) => ({ value: m, label: monthLabel(m, 'tiny') }))}
              />
            }
          />
          <div className="px-4 pt-3 pb-2 sm:px-5">
            <Legend
              items={[
                { label: 'LABSA', color: C.labsa },
                { label: 'Spent acid', color: C.spent },
                { label: 'Yield', color: C.order, shape: 'line' },
              ]}
            />
          </div>
          <div className="px-2 pb-3 sm:px-4">
            <GroupedBars
              data={dailyChart}
              height={270}
              formatBar={(n) => num(n)}
              formatLine={(n) => n.toFixed(2)}
              barUnit="MT"
              labelEvery={dailyChart.length > 16 ? 2 : 1}
              series={[
                { key: 'labsa', label: 'LABSA', color: C.labsa },
                { key: 'spent', label: 'Spent acid', color: C.spent },
              ]}
              lines={[{ key: 'yield', label: 'Yield', color: C.order }]}
            />
          </div>
        </Panel>

      </div>

      <Panel delay={0.22}>
        <PanelHeader title="Month on month" subtitle="Batch-log totals against the Tally LABSA inwards, with blended yield" />
        <div className="px-4 pt-3 pb-2 sm:px-5">
          <Legend
            items={[
              { label: 'LABSA (batch log)', color: C.labsa },
              { label: 'Spent acid (batch log)', color: C.spent },
              { label: 'Tally LABSA inwards', color: C.lab },
              { label: 'Yield', color: C.order, shape: 'line' },
            ]}
          />
        </div>
        <div className="px-2 pb-3 sm:px-4">
          <GroupedBars
            data={monthly}
            height={230}
            highlightKey={period === 'all' ? null : period}
            formatBar={(n) => num(n)}
            formatLine={(n) => n.toFixed(2)}
            barUnit="MT"
            series={[
              { key: 'labsa', label: 'LABSA (batch log)', color: C.labsa },
              { key: 'spent', label: 'Spent acid', color: C.spent },
              { key: 'tally', label: 'Tally LABSA inwards', color: C.lab },
            ]}
            lines={[{ key: 'yield', label: 'Yield', color: C.order }]}
          />
        </div>
      </Panel>

      <Panel delay={0.28}>
        <PanelHeader
          title="Production log"
          subtitle={`${periodLabel(period, months)} · parsed from the Production sheet`}
          icon={<TrendingUp className="h-3.5 w-3.5 text-fog-500" />}
        />
        <DataTable
          rows={scoped}
          columns={productionColumns()}
          rowKey={(r: ProductionRow) => r.id}
          search={prodSearch}
          searchPlaceholder="Search date or remark…"
          pageSize={12}
          exportName={`production-${period}`}
          initialSort={{ key: 'date', dir: 'desc' }}
          emptyText="The production log starts in Aug 2026 — no rows for this period"
        />
      </Panel>
    </div>
  );
}