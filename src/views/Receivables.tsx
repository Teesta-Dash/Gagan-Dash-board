import { motion } from 'framer-motion';
import { AlertCircle, CalendarClock, ReceiptIndianRupee, Users } from 'lucide-react';
import { Panel, PanelHeader, Badge, Callout } from '../components/ui';
import { Kpi } from '../components/Kpi';
import { Donut, HBarList } from '../components/charts';
import { DataTable } from '../components/DataTable';
import { debtorColumns, debtorSearch } from '../components/ledgerColumns';
import { agingBuckets, groupSum, sum, topEntries } from '../lib/analytics';
import { fmtDate, inr, inrCompact } from '../lib/format';
import { C } from '../lib/palette';
import type { ViewProps } from './helpers';

export function Receivables({ data }: ViewProps) {
  const debtors = data.debtors;
  const aging = agingBuckets(debtors, data.asOf);
  const outstanding = sum(debtors.map((d) => d.overdueAmount));
  const overdue = sum(aging.filter((a) => ['1-30', '31-60', '60+'].includes(a.key)).map((a) => a.amount));
  const notDue = sum(aging.filter((a) => a.key === 'current').map((a) => a.amount));
  const parties = new Set(debtors.map((d) => d.party)).size;
  const withTerms = debtors.filter((d) => d.termsDays);
  const avgTerms = withTerms.length ? sum(withTerms.map((d) => d.termsDays ?? 0)) / withTerms.length : 0;
  const largest = [...debtors].sort((a, b) => b.overdueAmount - a.overdueAmount)[0];

  const byParty = topEntries(groupSum(debtors, (d) => d.party, (d) => d.overdueAmount), 8);
  const byTerms = topEntries(groupSum(debtors.filter((d) => d.terms), (d) => d.terms, (d) => d.overdueAmount), 6);

  return (
    <div className="space-y-4">
      <Callout tone="info" title="These figures are the workbook's snapshot, dated 30 November 2026">
        This tab reads the operations workbook's Debtors sheet. Tally's own trade receivables at 26 December 2026 are
        ₹16.01 Cr across 70 bills, including December dispatches that the workbook snapshot predates. The Parties tab
        carries the Tally figures with the taxable and GST split on each bill.
      </Callout>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Outstanding" value={outstanding} format={(n) => inrCompact(n)} sub={<span className="text-fog-300">{debtors.length} bills</span>} color={C.due} icon={<ReceiptIndianRupee className="h-4 w-4" />} />
        <Kpi label="Overdue" value={overdue} format={(n) => inrCompact(n)} sub={<span className="text-fog-300">{outstanding ? ((overdue / outstanding) * 100).toFixed(0) : 0}% of outstanding</span>} color={C.labsa} icon={<AlertCircle className="h-4 w-4" />} delay={0.05} invertDelta />
        <Kpi label="Not yet due" value={notDue} format={(n) => inrCompact(n)} sub={<span className="text-fog-300">within terms</span>} color={C.good} icon={<CalendarClock className="h-4 w-4" />} delay={0.1} />
        <Kpi label="Parties" value={parties} format={(n) => n.toFixed(0)} sub={<span className="text-fog-300">with open bills</span>} color={C.lab} icon={<Users className="h-4 w-4" />} delay={0.15} />
        <Kpi label="Average terms" value={avgTerms} format={(n) => `${n.toFixed(0)} days`} sub={<span className="text-fog-300">{withTerms.length} bills carry terms</span>} color={C.order} icon={<CalendarClock className="h-4 w-4" />} delay={0.2} />
        <Kpi label="Largest bill" value={largest?.overdueAmount ?? 0} format={(n) => inrCompact(n)} sub={<span className="truncate text-fog-300">{largest?.party}</span>} color={C.spent} icon={<ReceiptIndianRupee className="h-4 w-4" />} delay={0.25} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-5" delay={0.1}>
          <PanelHeader title="Ageing" subtitle={`Measured against ${fmtDate(data.asOf)}`} />
          <div className="px-4 py-5 sm:px-5">
            <Donut
              slices={aging.filter((a) => a.amount > 0).map((a) => ({ label: a.label, value: a.amount, color: a.color }))}
              centerTop={inrCompact(outstanding)}
              centerBottom="outstanding"
            />
            <div className="mt-5 border-t border-white/[0.06] pt-4">
              <p className="mb-2 font-mono text-[10px] tracking-[0.12em] text-fog-500 uppercase">Share of outstanding</p>
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-white/[0.05]">
                {aging
                  .filter((a) => a.amount > 0)
                  .map((a, i) => (
                    <motion.div
                      key={a.key}
                      className="h-full"
                      style={{ background: a.color }}
                      initial={{ width: 0 }}
                      animate={{ width: `${(a.amount / outstanding) * 100}%` }}
                      transition={{ duration: 0.9, delay: 0.2 + i * 0.08 }}
                      title={`${a.label}: ${inr(a.amount)}`}
                    />
                  ))}
              </div>
            </div>
            <div className="mt-5 space-y-2 border-t border-white/[0.06] pt-4">
              {aging
                .filter((a) => a.amount > 0)
                .map((a) => (
                  <div key={a.key} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 text-fog-300">
                      <span className="h-2 w-2 rounded-[2px]" style={{ background: a.color }} />
                      {a.label}
                      <span className="font-mono text-[10.5px] text-fog-700">{a.count} bills</span>
                    </span>
                    <span className="tabular font-mono text-fog-100">{inr(a.amount)}</span>
                  </div>
                ))}
            </div>
          </div>
        </Panel>

        <Panel className="xl:col-span-7" delay={0.16}>
          <PanelHeader title="Concentration by party" subtitle="Outstanding amount per customer" right={<Badge tone="rose">{parties} parties</Badge>} />
          <div className="px-4 py-4 sm:px-5">
            <HBarList items={byParty} format={(n) => inrCompact(n)} color={C.due} />
          </div>
          <div className="border-t border-white/[0.06] px-4 py-4 sm:px-5">
            <p className="mb-3 font-mono text-[10px] tracking-[0.12em] text-fog-500 uppercase">By payment terms</p>
            <HBarList items={byTerms} format={(n) => inrCompact(n)} color={C.order} />
          </div>
        </Panel>
      </div>

      <Panel delay={0.22}>
        <PanelHeader title="Open bills" subtitle="Parsed from the Debtors sheet · ageing shown against the report date" />
        <DataTable
          rows={debtors}
          columns={debtorColumns(data.asOf)}
          rowKey={(r) => r.id}
          search={debtorSearch}
          searchPlaceholder="Search party or bill no…"
          pageSize={12}
          exportName="receivables"
          initialSort={{ key: 'out', dir: 'desc' }}
        />
      </Panel>
    </div>
  );
}