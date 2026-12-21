import { useMemo } from 'react';
import { ClipboardList, Clock, PackageCheck, Percent, TrendingUp, Users } from 'lucide-react';
import type { OrderRow } from '../lib/types';
import { Panel, PanelHeader, Badge, Legend } from '../components/ui';
import { Kpi } from '../components/Kpi';
import { GroupedBars, HBarList, type CategoryDatum } from '../components/charts';
import { DataTable } from '../components/DataTable';
import { orderColumns, orderSearch } from '../components/ledgerColumns';
import { groupSum, monthlyTotals, periodFilter, sum, topEntries } from '../lib/analytics';
import { fmtDate, monthLabel, mt, num } from '../lib/format';
import { C } from '../lib/palette';
import { periodLabel, type ViewProps } from './helpers';

export function Orders({ data, period }: ViewProps) {
  const rows = data.orders;
  const months = useMemo(() => [...new Set(rows.map((r) => r.month))].sort(), [rows]);
  const scoped = periodFilter(rows, period);

  const booked = sum(scoped.map((r) => r.qty));
  const dispatched = sum(scoped.map((r) => r.dispatched));
  const pending = sum(scoped.map((r) => r.pending));
  const withRate = scoped.filter((r) => r.ratePerKg);
  const avgRate = withRate.length ? sum(withRate.map((r) => (r.ratePerKg ?? 0) * r.qty)) / sum(withRate.map((r) => r.qty)) : 0;
  const customers = new Set(scoped.map((r) => r.customer)).size;

  const bSeries = monthlyTotals(rows, months, (r) => r.month, (r) => r.qty);
  const dSeries = monthlyTotals(rows, months, (r) => r.month, (r) => r.dispatched);
  const rateSeries = months.map((m) => {
    const rs = rows.filter((r) => r.month === m && r.ratePerKg);
    const q = sum(rs.map((r) => r.qty));
    return q ? sum(rs.map((r) => (r.ratePerKg ?? 0) * r.qty)) / q : null;
  });

  const chart: CategoryDatum[] = months.map((m, i) => ({
    key: m,
    label: monthLabel(m, 'tiny'),
    bars: { booked: bSeries[i], dispatched: dSeries[i] },
    lines: { rate: rateSeries[i] },
  }));

  const pendingRows = rows.filter((r) => r.pending > 0.005);
  const topCustomers = topEntries(groupSum(scoped, (r) => r.customer, (r) => r.qty), 7);
  const forShare = sum(scoped.filter((r) => /for/i.test(r.term)).map((r) => r.qty));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Orders booked" value={booked} format={(n) => mt(n, 1)} sub={<span className="text-fog-300">{scoped.length} lines</span>} spark={bSeries} color={C.order} icon={<ClipboardList className="h-4 w-4" />} />
        <Kpi label="Dispatched" value={dispatched} format={(n) => mt(n, 1)} sub={<span className="text-fog-300">{booked ? ((dispatched / booked) * 100).toFixed(0) : 0}% of booked</span>} spark={dSeries} color={C.labsa} icon={<PackageCheck className="h-4 w-4" />} delay={0.05} />
        <Kpi label="Pending" value={pending} format={(n) => mt(n, 2)} sub={<span className="text-fog-300">{pendingRows.length} open lines</span>} color={C.due} icon={<Clock className="h-4 w-4" />} delay={0.1} invertDelta />
        <Kpi label="Average rate" value={avgRate} format={(n) => `₹${n.toFixed(1)}/kg`} sub={<span className="text-fog-300">≈ ₹{Math.round(avgRate * 1000).toLocaleString('en-IN')}/MT</span>} spark={rateSeries.map((r) => r ?? 0)} color={C.spent} icon={<TrendingUp className="h-4 w-4" />} delay={0.15} />
        <Kpi label="Customers" value={customers} format={(n) => num(n)} sub={<span className="text-fog-300">in this period</span>} color={C.lab} icon={<Users className="h-4 w-4" />} delay={0.2} />
        <Kpi label="On FOR terms" value={booked ? forShare / booked : 0} format={(n) => `${(n * 100).toFixed(1)}%`} sub={<span className="text-fog-300">{mt(forShare, 1)} booked</span>} color={C.trade} icon={<Percent className="h-4 w-4" />} delay={0.25} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-8" delay={0.1}>
          <PanelHeader title="Booked vs dispatched" subtitle="Order book by month with the weighted order rate" />
          <div className="px-4 pt-3 pb-2 sm:px-5">
            <Legend
              items={[
                { label: 'Booked', color: C.order },
                { label: 'Dispatched', color: C.labsa },
                { label: 'Rate ₹/kg', color: C.spent, shape: 'line' },
              ]}
            />
          </div>
          <div className="px-2 pb-3 sm:px-4">
            <GroupedBars
              data={chart}
              height={280}
              highlightKey={period === 'all' ? null : period}
              formatBar={(n) => num(n)}
              formatLine={(n) => n.toFixed(0)}
              barUnit="MT"
              series={[
                { key: 'booked', label: 'Booked', color: C.order },
                { key: 'dispatched', label: 'Dispatched', color: C.labsa },
              ]}
              lines={[{ key: 'rate', label: 'Rate ₹/kg', color: C.spent }]}
            />
          </div>
        </Panel>

        <Panel className="xl:col-span-4" delay={0.16}>
          <PanelHeader title="Still to dispatch" subtitle={`${mt(sum(pendingRows.map((r) => r.pending)), 2)} across ${pendingRows.length} lines`} />
          <div className="space-y-3 px-4 py-4 sm:px-5">
            {pendingRows.map((r, i) => (
              <div key={r.id} className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-fog-100">{r.customer}</p>
                    <p className="mt-0.5 font-mono text-[10.5px] text-fog-500">
                      {fmtDate(r.date)} · {r.term || '—'}
                    </p>
                  </div>
                  <span className="tabular shrink-0 rounded bg-order/15 px-2 py-0.5 font-mono text-xs text-order">{mt(r.pending, 2)}</span>
                </div>
                <div className="mt-2.5 flex items-center justify-between font-mono text-[10.5px] text-fog-500">
                  <span>
                    booked {num(r.qty, 2)} · sent {num(r.dispatched, 2)}
                  </span>
                  <span>{r.ratePerKg ? `₹${r.ratePerKg}/kg` : '—'}</span>
                </div>
                {r.remark && <p className="mt-2 truncate text-[11px] text-fog-700">{r.remark}</p>}
              </div>
            ))}
            {!pendingRows.length && <p className="py-6 text-center text-xs text-fog-500">Nothing pending in the workbook</p>}
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-6" delay={0.22}>
          <PanelHeader title="Customers by booked volume" subtitle={periodLabel(period, months)} />
          <div className="px-4 py-4 sm:px-5">
            <HBarList items={topCustomers} format={(n) => mt(n, 1)} color={C.order} />
          </div>
        </Panel>
        <Panel className="xl:col-span-6" delay={0.28}>
          <PanelHeader title="Rate ladder" subtitle="Weighted order rate per month, ₹ per kg" right={<Badge tone="teal">quoted ex-plant unless marked FOR</Badge>} />
          <div className="px-4 py-4 sm:px-5">
            <HBarList
              items={months.map((m, i) => ({ name: monthLabel(m, 'long'), value: rateSeries[i] ?? 0 }))}
              format={(n) => `₹${n.toFixed(1)}/kg`}
              color={C.spent}
            />
          </div>
        </Panel>
      </div>

      <Panel delay={0.34}>
        <PanelHeader title="Order book" subtitle={`${rows.length} lines parsed from the Orders sheet`} />
        <DataTable
          rows={scoped}
          columns={orderColumns(data.asOf)}
          rowKey={(r: OrderRow) => r.id}
          search={orderSearch}
          searchPlaceholder="Search customer, person, remark…"
          pageSize={12}
          exportName={`orders-${period}`}
          initialSort={{ key: 'date', dir: 'desc' }}
          emptyText="No orders in this period"
        />
      </Panel>
    </div>
  );
}