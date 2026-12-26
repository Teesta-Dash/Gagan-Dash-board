import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowDownLeft, ArrowUpRight, Boxes, FlaskConical, Package, TrendingUp } from 'lucide-react';
import { Panel, PanelHeader, Badge, Segmented, Legend } from '../components/ui';
import { Kpi } from '../components/Kpi';
import { GroupedBars, HBarList, type CategoryDatum } from '../components/charts';
import { DataTable } from '../components/DataTable';
import { purchaseColumns, txnSearch } from '../components/ledgerColumns';
import { groupSum, periodFilter, sum, topEntries } from '../lib/analytics';
import { inr, inrCompact, monthLabel, mt, num } from '../lib/format';
import { C } from '../lib/palette';
import { periodLabel, seriesPick, sumPick, tallyRate, tallyRateTrend, type ViewProps } from './helpers';

export function Purchases({ data, period }: ViewProps) {
  const months = data.months;
  const M = data.tally.monthly;
  const [register, setRegister] = useState<'lab-purchase' | 'acid-purchase' | 'other-purchase'>('lab-purchase');

  const rows = periodFilter(data.purchases, period);
  const labRows = rows.filter((t) => t.register === 'lab-purchase');
  const acidRows = rows.filter((t) => t.register === 'acid-purchase');

  const labQty = sumPick(M.lab, period, (r) => r.inQty);
  const labVal = sumPick(M.lab, period, (r) => r.inValue);
  const acidIn = sumPick(M.acid98, period, (r) => r.inQty);
  const acidInV = sumPick(M.acid98, period, (r) => r.inValue);
  const acidOut = sumPick(M.acid98, period, (r) => r.outQty);
  const labRate = tallyRate(M.lab, period, 'in');
  const acidRate = tallyRate(M.acid98, period, 'in');
  const labT = tallyRateTrend(M.lab, months, period, 'in');
  const acidT = tallyRateTrend(M.acid98, months, period, 'in');
  const allValue = sum(rows.map((t) => t.basic));

  const chart: CategoryDatum[] = months.map((m, i) => ({
    key: m,
    label: monthLabel(m, 'tiny'),
    bars: {
      lab: seriesPick(M.lab, months, (r) => r.inQty)[i],
      acid: seriesPick(M.acid98, months, (r) => r.inQty)[i],
    },
    lines: { rate: tallyRate(M.lab, m, 'in') },
  }));

  const movementRows = period === 'all' ? M.acid98 : M.acid98.filter((r) => r.month === period);
  const moveMax = Math.max(...movementRows.map((r) => Math.max(r.inQty, r.outQty)), 1);

  const supplierMap = groupSum(rows, (t) => t.party, (t) => t.gross);
  const itemMap = groupSum(rows, (t) => t.item || 'Other', (t) => t.basic);
  const itemColor = (name: string) => (/^lab$/i.test(name) ? C.lab : /98/.test(name) ? C.acid : /diluted/i.test(name) ? C.spent : C.trade);

  const activeRows = rows.filter((t) => t.register === register);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi
          label="LAB purchased"
          value={labQty}
          format={(n) => mt(n, 1)}
          sub={<span className="text-fog-300">{inrCompact(labVal)} ex-GST</span>}
          spark={seriesPick(M.lab, months, (r) => r.inQty)}
          color={C.lab}
          icon={<Boxes className="h-4 w-4" />}
        />
        <Kpi
          label="Average LAB rate"
          value={labRate ?? 0}
          format={(n) => (labRate ? inr(n) : '—')}
          delta={period === 'all' ? null : labT.delta}
          deltaLabel={period === 'all' ? undefined : labT.label}
          spark={months.map((m) => tallyRate(M.lab, m, 'in') ?? 0)}
          color={C.lab}
          icon={<TrendingUp className="h-4 w-4" />}
          delay={0.05}
        />
        <Kpi
          label="Acid 98% in"
          value={acidIn}
          format={(n) => mt(n, 1)}
          sub={<span className="text-fog-300">{inrCompact(acidInV)} ex-GST</span>}
          spark={seriesPick(M.acid98, months, (r) => r.inQty)}
          color={C.acid}
          icon={<FlaskConical className="h-4 w-4" />}
          delay={0.1}
        />
        <Kpi
          label="Average acid rate"
          value={acidRate ?? 0}
          format={(n) => (acidRate ? inr(n) : '—')}
          delta={period === 'all' ? null : acidT.delta}
          deltaLabel={period === 'all' ? undefined : acidT.label}
          spark={months.map((m) => tallyRate(M.acid98, m, 'in') ?? 0)}
          color={C.acid}
          icon={<TrendingUp className="h-4 w-4" />}
          delay={0.15}
        />
        <Kpi
          label="Acid 98% out"
          value={acidOut}
          format={(n) => mt(n, 1)}
          sub={<span className="text-fog-300">net {mt(acidIn - acidOut, 1)}</span>}
          spark={seriesPick(M.acid98, months, (r) => r.outQty)}
          color={C.spent}
          icon={<ArrowUpRight className="h-4 w-4" />}
          delay={0.2}
        />
        <Kpi
          label="All purchases"
          value={allValue}
          format={(n) => inrCompact(n)}
          sub={<span className="text-fog-300">{rows.length} vouchers, ex-GST</span>}
          color={C.trade}
          icon={<Package className="h-4 w-4" />}
          delay={0.25}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-8" delay={0.1}>
          <PanelHeader
            title="Inwards by month"
            subtitle="Tally monthly summary inwards. Line: average LAB purchase rate (value ÷ tonnes)."
          />
          <div className="px-4 pt-3 pb-2 sm:px-5">
            <Legend
              items={[
                { label: 'LAB', color: C.lab },
                { label: 'Acid 98%', color: C.acid },
                { label: 'LAB rate ₹/MT', color: C.order, shape: 'line' },
              ]}
            />
          </div>
          <div className="px-2 pb-3 sm:px-4">
            <GroupedBars
              data={chart}
              height={290}
              highlightKey={period === 'all' ? null : period}
              formatBar={(n) => num(n)}
              formatLine={(n) => `${(n / 1000).toFixed(0)}k`}
              barUnit="MT"
              series={[
                { key: 'lab', label: 'LAB', color: C.lab },
                { key: 'acid', label: 'Acid 98%', color: C.acid },
              ]}
              lines={[{ key: 'rate', label: 'LAB rate', color: C.order }]}
            />
          </div>
        </Panel>

        <Panel className="xl:col-span-4" delay={0.16}>
          <PanelHeader title="Acid 98% tank movements" subtitle={`Tally stock ledger · ${periodLabel(period, months)}`} />
          <div className="space-y-3.5 px-4 py-4 sm:px-5">
            {movementRows.map((r, i) => (
              <div key={r.month}>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono text-[11px] text-fog-300">{monthLabel(r.month, 'short')}</span>
                  <span className="tabular font-mono text-[11px] text-fog-500">closing {mt(r.closeQty, 1)}</span>
                </div>
                <div className="mt-1.5 space-y-1">
                  <div className="flex items-center gap-2">
                    <ArrowDownLeft className="h-3 w-3 shrink-0 text-acid" />
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.05]">
                      <motion.div
                        className="h-full rounded-full"
                        style={{ background: C.acid }}
                        initial={{ width: 0 }}
                        animate={{ width: `${(r.inQty / moveMax) * 100}%` }}
                        transition={{ duration: 0.9, delay: 0.1 + i * 0.06, ease: [0.22, 1, 0.36, 1] }}
                      />
                    </div>
                    <span className="tabular w-20 text-right font-mono text-[11px] text-fog-100">{mt(r.inQty, 1)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <ArrowUpRight className="h-3 w-3 shrink-0 text-spent" />
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.05]">
                      <motion.div
                        className="h-full rounded-full"
                        style={{ background: C.spent }}
                        initial={{ width: 0 }}
                        animate={{ width: `${(r.outQty / moveMax) * 100}%` }}
                        transition={{ duration: 0.9, delay: 0.16 + i * 0.06, ease: [0.22, 1, 0.36, 1] }}
                      />
                    </div>
                    <span className="tabular w-20 text-right font-mono text-[11px] text-fog-300">{mt(r.outQty, 1)}</span>
                  </div>
                </div>
              </div>
            ))}
            <div className="flex items-center justify-between border-t border-white/[0.06] pt-3 text-xs">
              <span className="text-fog-500">Net movement</span>
              <span className="tabular font-mono text-fog-100">{mt(acidIn - acidOut, 2)}</span>
            </div>
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-7" delay={0.22}>
          <PanelHeader title="Supplier by value" subtitle="Tally purchase register, gross voucher value" right={<Badge tone="neutral">{supplierMap.size} suppliers</Badge>} />
          <div className="px-4 py-4 sm:px-5">
            <HBarList items={topEntries(supplierMap, 9)} format={(n) => inrCompact(n)} color={C.lab} />
          </div>
        </Panel>

        <Panel className="xl:col-span-5" delay={0.28}>
          <PanelHeader title="Purchase mix" subtitle="Value by item purchased, ex-GST" />
          <div className="px-4 py-4 sm:px-5">
            <HBarList
              items={topEntries(itemMap, 7).map((i) => ({ name: i.name, value: i.value, color: itemColor(i.name) }))}
              format={(n) => inrCompact(n)}
            />
            <p className="mt-4 text-[11px] leading-relaxed text-fog-700">
              {labRows.length} LAB and {acidRows.length} acid 98% vouchers are shown in the register below; barrels, stores and expenses sit under “Other”.
            </p>
          </div>
        </Panel>
      </div>

      <Panel delay={0.34}>
        <PanelHeader
          title="Purchase register"
          subtitle="Tally purchase vouchers with their source row"
          right={
            <Segmented
              size="xs"
              value={register}
              onChange={setRegister}
              options={[
                { value: 'lab-purchase', label: 'LAB' },
                { value: 'acid-purchase', label: 'Acid 98%' },
                { value: 'other-purchase', label: 'Other' },
              ]}
            />
          }
        />
        <DataTable
          rows={activeRows}
          columns={purchaseColumns()}
          rowKey={(r) => r.id}
          search={txnSearch}
          searchPlaceholder="Search voucher, supplier, item…"
          pageSize={12}
          exportName={`${register}-${period}`}
          initialSort={{ key: 'date', dir: 'desc' }}
          emptyText="No vouchers for this register in the selected period"
        />
      </Panel>
    </div>
  );
}