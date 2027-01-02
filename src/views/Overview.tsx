import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Boxes,
  Factory,
  FlaskConical,
  IndianRupee,
  PackageCheck,
  ReceiptIndianRupee,
  TrendingUp,
} from 'lucide-react';
import { Panel, PanelHeader, Badge, Segmented, Legend } from '../components/ui';
import { Kpi } from '../components/Kpi';
import { Donut, GroupedBars, HBarList, Tank, type CategoryDatum } from '../components/charts';
import { DataTable } from '../components/DataTable';
import { orderColumns, orderSearch } from '../components/ledgerColumns';
import { agingBuckets, groupSum, periodFilter, sum, topEntries } from '../lib/analytics';
import { fmtDate, inr, inrCompact, monthLabel, mt, num } from '../lib/format';
import { C } from '../lib/palette';
import { periodLabel, seriesPick, sumPick, tallyRate, tallyRateTrend, type ViewProps } from './helpers';

export function Overview({ data, period, onSelectPeriod }: ViewProps) {
  const months = data.months;
  const M = data.tally.monthly;
  const [flowMode, setFlowMode] = useState<'volume' | 'value'>('volume');

  const labsaOut = sumPick(M.labsa, period, (r) => r.outQty);
  const labsaOutV = sumPick(M.labsa, period, (r) => r.outValue);
  const acidOut = sumPick(M.acid7598, period, (r) => r.outQty);
  const acidOutV = sumPick(M.acid7598, period, (r) => r.outValue);
  const labIn = sumPick(M.lab, period, (r) => r.inQty);
  const acidIn = sumPick(M.acid98, period, (r) => r.inQty);
  const labsaIn = sumPick(M.labsa, period, (r) => r.inQty);

  const flow: CategoryDatum[] = months.map((m, i) => ({
    key: m,
    label: monthLabel(m, 'tiny'),
    bars:
      flowMode === 'volume'
        ? {
            labsa: seriesPick(M.labsa, months, (r) => r.outQty)[i],
            acid: seriesPick(M.acid7598, months, (r) => r.outQty)[i],
            lab: seriesPick(M.lab, months, (r) => r.inQty)[i],
            acidIn: seriesPick(M.acid98, months, (r) => r.inQty)[i],
          }
        : {
            labsa: seriesPick(M.labsa, months, (r) => r.outValue)[i],
            acid: seriesPick(M.acid7598, months, (r) => r.outValue)[i],
            lab: seriesPick(M.lab, months, (r) => r.inValue)[i],
            acidIn: seriesPick(M.acid98, months, (r) => r.inValue)[i],
          },
  }));

  const rateT = tallyRateTrend(M.labsa, months, period, 'out');
  const labsaRate = tallyRate(M.labsa, period, 'out');
  const labsaSeries = seriesPick(M.labsa, months, (r) => r.outQty);
  const peakIdx = labsaSeries.indexOf(Math.max(...labsaSeries));

  const salesRows = periodFilter(data.sales, period);
  const topCustomers = topEntries(groupSum(salesRows.filter((t) => t.register === 'labsa-sale'), (t) => t.party, (t) => t.basic), 7);
  const aging = agingBuckets(data.debtors, data.asOf);
  const outstanding = sum(data.debtors.map((d) => d.overdueAmount));
  const overdue = sum(aging.filter((a) => ['1-30', '31-60', '60+'].includes(a.key)).map((a) => a.amount));
  const overdueBills = sum(aging.filter((a) => ['1-30', '31-60', '60+'].includes(a.key)).map((a) => a.count));
  const pendingOrders = data.orders.filter((o) => o.pending > 0.005);

  const pos = data.summary.position;
  const posMax = Math.max(...pos.map((p) => p.value), 1);
  const totalLabsa = pos.find((p) => /total labsa/i.test(p.label))?.value ?? 0;
  const booked = pos.find((p) => /orders booked/i.test(p.label))?.value ?? 0;
  const free = pos.find((p) => /free labsa/i.test(p.label))?.value ?? 0;

  const firstRate = tallyRate(M.labsa, months[0], 'out');
  const lastRate = tallyRate(M.labsa, months[months.length - 1], 'out');
  const labsaTotalV = sum(salesRows.filter((t) => t.register === 'labsa-sale').map((t) => t.basic));

  const insights = [
    {
      label: 'Peak dispatch',
      text: `${monthLabel(months[peakIdx], 'long')} — ${mt(labsaSeries[peakIdx], 1)} of LABSA 90%`,
      color: C.labsa,
    },
    {
      label: 'Rate movement',
      text:
        firstRate && lastRate
          ? `${inr(firstRate)} → ${inr(lastRate)} per MT (${monthLabel(months[0], 'tiny')} to ${monthLabel(months[months.length - 1], 'tiny')})`
          : '—',
      color: C.order,
    },
    {
      label: 'Concentration',
      text: topCustomers[0] && labsaTotalV ? `${topCustomers[0].name} is ${((topCustomers[0].value / labsaTotalV) * 100).toFixed(0)}% of LABSA value` : '—',
      color: C.spent,
    },
    { label: 'Collections', text: `${inrCompact(overdue)} overdue on ${overdueBills} bills`, color: C.due },
  ];

  const tankColor = (name: string) =>
    /labsa/i.test(name) ? C.labsa : /acid 98/i.test(name) ? C.acid : /diluted/i.test(name) ? C.spent : C.lab;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi
          label="LABSA 90% sold"
          value={labsaOut}
          format={(n) => mt(n, 1)}
          sub={<span className="text-fog-300">{inrCompact(labsaOutV)} ex-GST</span>}
          spark={seriesPick(M.labsa, months, (r) => r.outQty)}
          color={C.labsa}
          icon={<PackageCheck className="h-4 w-4" />}
        />
        <Kpi
          label="Acid 75–98% sold"
          value={acidOut}
          format={(n) => mt(n, 1)}
          sub={<span className="text-fog-300">{inrCompact(acidOutV)} ex-GST</span>}
          spark={seriesPick(M.acid7598, months, (r) => r.outQty)}
          color={C.spent}
          icon={<FlaskConical className="h-4 w-4" />}
          delay={0.05}
        />
        <Kpi
          label="Raw material in"
          value={labIn + acidIn}
          format={(n) => mt(n, 1)}
          sub={<span className="text-fog-300">LAB {num(labIn)} · acid {num(acidIn)}</span>}
          spark={months.map((_, i) => seriesPick(M.lab, months, (r) => r.inQty)[i] + seriesPick(M.acid98, months, (r) => r.inQty)[i])}
          color={C.lab}
          icon={<Boxes className="h-4 w-4" />}
          delay={0.1}
        />
        <Kpi
          label="LABSA produced"
          value={labsaIn}
          format={(n) => mt(n, 1)}
          sub={<span className="text-fog-300">Tally inwards</span>}
          spark={seriesPick(M.labsa, months, (r) => r.inQty)}
          color={C.acid}
          icon={<Factory className="h-4 w-4" />}
          delay={0.15}
        />
        <Kpi
          label="Average LABSA rate"
          value={labsaRate ?? 0}
          format={(n) => (labsaRate ? inr(n) : '—')}
          delta={period === 'all' ? null : rateT.delta}
          deltaLabel={period === 'all' ? undefined : rateT.label}
          sub={<span className="text-fog-300">{period === 'all' ? 'FY to date · ex-carriage' : 'ex-carriage'}</span>}
          spark={months.map((m) => tallyRate(M.labsa, m, 'out') ?? 0)}
          color={C.order}
          icon={<TrendingUp className="h-4 w-4" />}
          delay={0.2}
        />
        <Kpi
          label="Receivables"
          value={outstanding}
          format={(n) => inrCompact(n)}
          sub={<span className="text-fog-300">{data.debtors.length} bills · as on {fmtDate(data.asOf)}</span>}
          color={C.due}
          icon={<ReceiptIndianRupee className="h-4 w-4" />}
          delay={0.25}
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {insights.map((ins, i) => (
          <motion.div
            key={ins.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.3 + i * 0.06 }}
            className="flex items-start gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] px-3.5 py-3"
          >
            <span className="mt-1 h-2 w-2 shrink-0 rounded-full" style={{ background: ins.color }} />
            <div className="min-w-0">
              <p className="font-mono text-[10px] tracking-[0.14em] text-fog-500 uppercase">{ins.label}</p>
              <p className="mt-1 text-xs leading-relaxed text-fog-300">{ins.text}</p>
            </div>
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-8" delay={0.1}>
          <PanelHeader
            title="Material flow by month"
            subtitle={`Tally sales outwards and purchase inwards · ${periodLabel(period, months)}. Click a month to filter the dashboard.`}
            right={
              <Segmented
                value={flowMode}
                onChange={setFlowMode}
                options={[
                  { value: 'volume', label: 'Volume' },
                  { value: 'value', label: 'Value' },
                ]}
              />
            }
          />
          <div className="px-4 pt-3 pb-2 sm:px-5">
            <Legend
              items={[
                { label: 'LABSA 90% sale', color: C.labsa },
                { label: 'Acid 75–98% sale', color: C.spent },
                { label: 'LAB purchase', color: C.lab },
                { label: 'Acid 98% in', color: C.acid },
              ]}
            />
          </div>
          <div className="px-2 pb-3 sm:px-4">
            <GroupedBars
              data={flow}
              height={290}
              highlightKey={period === 'all' ? null : period}
              onSelectCategory={(k) => onSelectPeriod(period === k ? 'all' : k)}
              formatBar={flowMode === 'volume' ? (n) => num(n) : (n) => inrCompact(n).replace('₹', '')}
              barUnit={flowMode === 'volume' ? 'MT' : ''}
              series={[
                { key: 'labsa', label: 'LABSA 90% sale', color: C.labsa },
                { key: 'acid', label: 'Acid 75–98% sale', color: C.spent },
                { key: 'lab', label: 'LAB purchase', color: C.lab },
                { key: 'acidIn', label: 'Acid 98% in', color: C.acid },
              ]}
            />
          </div>
        </Panel>

        <Panel className="xl:col-span-4" delay={0.16}>
          <PanelHeader title="Tank farm" subtitle={`Stock report dated ${fmtDate(data.stock.asOf ?? data.asOf)}`} />
          <div className="grid grid-cols-2 gap-3 px-3 py-4">
            {data.stock.capacity.map((t) => (
              <Tank
                key={t.name}
                name={t.name}
                capacity={t.capacity}
                qty={t.stock}
                color={tankColor(t.name)}
                height={150}
                sub={`${t.free.toFixed(1)} MT free`}
              />
            ))}
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-4" delay={0.2}>
          <PanelHeader title="LABSA position" subtitle="How the plant’s LABSA cover builds up, from the workbook Summary sheet" />
          <div className="space-y-3 px-4 py-4 sm:px-5">
            {pos.map((p, i) => (
              <div key={p.label}>
                <div className="flex items-baseline justify-between gap-3 text-xs">
                  <span className="text-fog-300">{p.label}</span>
                  <span className="tabular font-mono text-fog-100">{mt(p.value, 1)}</span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.05]">
                  <motion.div
                    className="h-full rounded-full"
                    style={{ background: /free/i.test(p.label) ? C.good : /booked/i.test(p.label) ? C.order : C.labsa }}
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.max(1, (p.value / posMax) * 100)}%` }}
                    transition={{ duration: 0.9, delay: 0.1 + i * 0.07, ease: [0.22, 1, 0.36, 1] }}
                  />
                </div>
              </div>
            ))}
            {totalLabsa > 0 && (
              <div className="pt-2">
                <p className="mb-1.5 font-mono text-[10px] tracking-[0.12em] text-fog-500 uppercase">Total LABSA cover</p>
                <div className="flex h-3 w-full overflow-hidden rounded-full bg-white/[0.05]">
                  <motion.div
                    className="h-full"
                    style={{ background: C.order }}
                    initial={{ width: 0 }}
                    animate={{ width: `${(booked / totalLabsa) * 100}%` }}
                    transition={{ duration: 0.9, delay: 0.5 }}
                    title={`Orders booked ${mt(booked, 2)}`}
                  />
                  <motion.div
                    className="h-full"
                    style={{ background: C.good }}
                    initial={{ width: 0 }}
                    animate={{ width: `${(free / totalLabsa) * 100}%` }}
                    transition={{ duration: 0.9, delay: 0.6 }}
                    title={`Free stock ${mt(free, 2)}`}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between font-mono text-[10.5px] text-fog-500">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-[2px]" style={{ background: C.order }} />
                    booked {mt(booked, 2)}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-[2px]" style={{ background: C.good }} />
                    free {mt(free, 2)}
                  </span>
                </div>
              </div>
            )}
          </div>
        </Panel>

        <Panel className="xl:col-span-4" delay={0.26}>
          <PanelHeader
            title="Top LABSA customers"
            subtitle={`By value · ${periodLabel(period, months)}`}
            right={<Badge tone="amber">{salesRows.filter((t) => t.register === 'labsa-sale').length} vouchers</Badge>}
          />
          <div className="px-4 py-4 sm:px-5">
            <HBarList items={topCustomers} format={(n) => inrCompact(n)} color={C.labsa} />
          </div>
        </Panel>

        <Panel className="xl:col-span-4" delay={0.32}>
          <PanelHeader title="Receivables ageing" subtitle={`Outstanding ${inr(outstanding)} as on ${fmtDate(data.asOf)}`} />
          <div className="px-4 py-5 sm:px-5">
            <Donut
              slices={aging.filter((a) => a.amount > 0).map((a) => ({ label: `${a.label} (${a.count})`, value: a.amount, color: a.color }))}
              centerTop={inrCompact(outstanding)}
              centerBottom="outstanding"
            />
            <div className="mt-4 space-y-1.5 border-t border-white/[0.06] pt-3">
              {aging
                .filter((a) => a.amount > 0)
                .map((a) => (
                  <div key={a.key} className="flex items-center justify-between text-xs">
                    <span className="text-fog-300">{a.label}</span>
                    <span className="tabular font-mono text-fog-100">{inr(a.amount)}</span>
                  </div>
                ))}
            </div>
          </div>
        </Panel>
      </div>

      <Panel delay={0.38}>
        <PanelHeader
          title="Pending orders"
          subtitle={`${pendingOrders.length} open lines · ${mt(sum(pendingOrders.map((o) => o.pending)), 2)} still to dispatch`}
          right={
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-fog-500">
              Orders sheet
              <ArrowRight className="h-3 w-3" />
            </span>
          }
        />
        <DataTable
          rows={pendingOrders}
          columns={orderColumns(data.asOf).filter((c) => ['date', 'customer', 'qty', 'disp', 'pending', 'rate', 'term', 'remark'].includes(c.key))}
          rowKey={(r) => r.id}
          search={orderSearch}
          searchPlaceholder="Search pending orders…"
          pageSize={8}
          exportName="pending-orders"
          emptyText="No pending orders in the workbook"
        />
      </Panel>

      <p className="flex items-center gap-2 px-1 font-mono text-[10.5px] text-fog-700">
        <IndianRupee className="h-3 w-3" />
        Sales and purchases are Tally figures (ex-GST, carriage shown separately). Orders, debtors and tanks come from the workbook.
      </p>
    </div>
  );
}