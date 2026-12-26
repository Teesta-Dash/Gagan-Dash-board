import { useMemo, useState } from 'react';
import { FlaskConical, PackageCheck, RotateCcw, TrendingUp, Truck, Users } from 'lucide-react';
import { Panel, PanelHeader, Badge, Segmented, Legend } from '../components/ui';
import { Kpi } from '../components/Kpi';
import { Donut, GroupedBars, HBarList, type CategoryDatum } from '../components/charts';
import { DataTable } from '../components/DataTable';
import { salesColumns, txnSearch } from '../components/ledgerColumns';
import { groupSum, periodFilter, sum, topEntries } from '../lib/analytics';
import { inr, inrCompact, monthLabel, mt, num } from '../lib/format';
import { C } from '../lib/palette';
import { periodLabel, seriesPick, sumPick, tallyRate, tallyRateTrend, type ViewProps } from './helpers';

export function Sales({ data, period }: ViewProps) {
  const months = data.months;
  const M = data.tally.monthly;
  const [register, setRegister] = useState<'labsa-sale' | 'spent-sale'>('labsa-sale');

  const rows = periodFilter(data.sales, period);
  const labsaRows = rows.filter((t) => t.register === 'labsa-sale');
  const acidRows = rows.filter((t) => t.register === 'spent-sale');

  const labsaQty = sumPick(M.labsa, period, (r) => r.outQty);
  const labsaVal = sumPick(M.labsa, period, (r) => r.outValue);
  const acidQty = sumPick(M.acid7598, period, (r) => r.outQty);
  const acidVal = sumPick(M.acid7598, period, (r) => r.outValue);
  const labsaRate = tallyRate(M.labsa, period, 'out');
  const acidRate = tallyRate(M.acid7598, period, 'out');
  const labsaT = tallyRateTrend(M.labsa, months, period, 'out');
  const acidT = tallyRateTrend(M.acid7598, months, period, 'out');

  const chart: CategoryDatum[] = months.map((m, i) => ({
    key: m,
    label: monthLabel(m, 'tiny'),
    bars: {
      labsa: seriesPick(M.labsa, months, (r) => r.outQty)[i],
      acid: seriesPick(M.acid7598, months, (r) => r.outQty)[i],
    },
    lines: { rate: tallyRate(M.labsa, m, 'out') },
  }));

  const carriage = sum(labsaRows.map((t) => t.freight ?? 0));
  const withCarriage = sum(labsaRows.filter((t) => (t.freight ?? 0) > 0).map((t) => t.basic));
  const labsaRowValue = sum(labsaRows.map((t) => t.basic));
  const parties = new Set(rows.map((t) => t.party).filter(Boolean));
  const returns = rows.filter((t) => t.isReturn);

  const activeRows = register === 'labsa-sale' ? labsaRows : acidRows;
  const partyMap = groupSum(activeRows, (t) => t.party, (t) => t.basic);
  const transportMap = groupSum(activeRows, (t) => t.transport || 'Unspecified', (t) => t.basic);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Kpi
          label="LABSA 90% sold"
          value={labsaQty}
          format={(n) => mt(n, 1)}
          sub={<span className="text-fog-300">{inrCompact(labsaVal)} ex-GST</span>}
          spark={seriesPick(M.labsa, months, (r) => r.outQty)}
          color={C.labsa}
          icon={<PackageCheck className="h-4 w-4" />}
        />
        <Kpi
          label="Average LABSA rate"
          value={labsaRate ?? 0}
          format={(n) => (labsaRate ? inr(n) : '—')}
          delta={period === 'all' ? null : labsaT.delta}
          deltaLabel={period === 'all' ? undefined : labsaT.label}
          sub={<span className="text-fog-300">{period === 'all' ? 'FY to date · ex-carriage' : 'ex-carriage'}</span>}
          spark={months.map((m) => tallyRate(M.labsa, m, 'out') ?? 0)}
          color={C.order}
          icon={<TrendingUp className="h-4 w-4" />}
          delay={0.05}
        />
        <Kpi
          label="Acid 75–98% sold"
          value={acidQty}
          format={(n) => mt(n, 1)}
          sub={<span className="text-fog-300">{inrCompact(acidVal)} ex-GST</span>}
          spark={seriesPick(M.acid7598, months, (r) => r.outQty)}
          color={C.spent}
          icon={<FlaskConical className="h-4 w-4" />}
          delay={0.1}
        />
        <Kpi
          label="Average acid rate"
          value={acidRate ?? 0}
          format={(n) => (acidRate ? inr(n) : '—')}
          delta={period === 'all' ? null : acidT.delta}
          deltaLabel={period === 'all' ? undefined : acidT.label}
          sub={period === 'all' ? <span className="text-fog-300">FY to date</span> : undefined}
          spark={months.map((m) => tallyRate(M.acid7598, m, 'out') ?? 0)}
          color={C.spent}
          icon={<TrendingUp className="h-4 w-4" />}
          delay={0.15}
        />
        <Kpi
          label="Carriage outward"
          value={carriage}
          format={(n) => inrCompact(n)}
          sub={<span className="text-fog-300">{labsaRowValue ? ((carriage / labsaRowValue) * 100).toFixed(1) : 0}% of LABSA value</span>}
          color={C.trade}
          icon={<Truck className="h-4 w-4" />}
          delay={0.2}
        />
        <Kpi
          label="Returns & credits"
          value={sum(returns.map((t) => Math.abs(t.qty)))}
          format={(n) => mt(n, 1)}
          sub={<span className="text-fog-300">{returns.length} lines · {parties.size} parties</span>}
          color={C.due}
          icon={<RotateCcw className="h-4 w-4" />}
          delay={0.25}
          invertDelta
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-8" delay={0.1}>
          <PanelHeader
            title="Dispatch volume and average rate"
            subtitle="Tally sales outwards per month. Line: LABSA 90% average rate (sales value ÷ tonnes, carriage excluded)."
          />
          <div className="px-4 pt-3 pb-2 sm:px-5">
            <Legend
              items={[
                { label: 'LABSA 90%', color: C.labsa },
                { label: 'Acid 75–98%', color: C.spent },
                { label: 'LABSA rate ₹/MT', color: C.order, shape: 'line' },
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
                { key: 'labsa', label: 'LABSA 90%', color: C.labsa },
                { key: 'acid', label: 'Acid 75–98%', color: C.spent },
              ]}
              lines={[{ key: 'rate', label: 'LABSA rate', color: C.order }]}
            />
          </div>
        </Panel>

        <Panel className="xl:col-span-4" delay={0.16}>
          <PanelHeader title="Freight terms" subtitle={`LABSA 90% value split · ${periodLabel(period, months)}`} />
          <div className="px-4 py-5 sm:px-5">
            <Donut
              slices={[
                { label: 'Carriage billed in invoice', value: withCarriage, color: C.labsa },
                { label: 'Ex-plant / no carriage', value: Math.max(0, labsaRowValue - withCarriage), color: C.spent },
              ]}
              centerTop={`${labsaRowValue ? ((withCarriage / labsaRowValue) * 100).toFixed(0) : 0}%`}
              centerBottom="with carriage"
            />
            <div className="mt-5 space-y-2 border-t border-white/[0.06] pt-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-fog-500">Carriage outward (Tally)</span>
                <span className="tabular font-mono text-fog-100">{inr(carriage)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-fog-500">Vouchers carrying carriage</span>
                <span className="tabular font-mono text-fog-100">{labsaRows.filter((t) => (t.freight ?? 0) > 0).length}</span>
              </div>
              <p className="pt-1 text-[11px] leading-relaxed text-fog-700">
                Tally books carriage outward as a separate ledger, so the average rate above is the clean ex-carriage price.
              </p>
            </div>
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-6" delay={0.22}>
          <PanelHeader
            title="Customer by value"
            subtitle="Tally sales value per buyer, ex-GST"
            right={
              <Segmented
                size="xs"
                value={register}
                onChange={setRegister}
                options={[
                  { value: 'labsa-sale', label: 'LABSA' },
                  { value: 'spent-sale', label: 'Acid' },
                ]}
              />
            }
          />
          <div className="px-4 py-4 sm:px-5">
            <HBarList items={topEntries(partyMap, 8)} format={(n) => inrCompact(n)} color={register === 'labsa-sale' ? C.labsa : C.spent} />
          </div>
        </Panel>

        <Panel className="xl:col-span-6" delay={0.28}>
          <PanelHeader
            title="Despatch through"
            subtitle="Sales value moved per carrier"
            right={<Badge tone="neutral">{transportMap.size} carriers</Badge>}
          />
          <div className="px-4 py-4 sm:px-5">
            <HBarList items={topEntries(transportMap, 8)} format={(n) => inrCompact(n)} color={C.lab} />
          </div>
        </Panel>
      </div>

      <Panel delay={0.34}>
        <PanelHeader
          title="Sales register"
          subtitle="Tally sales vouchers with their source row in the register"
          right={
            <Segmented
              size="xs"
              value={register}
              onChange={setRegister}
              options={[
                { value: 'labsa-sale', label: 'LABSA 90%' },
                { value: 'spent-sale', label: 'Acid 75–98%' },
              ]}
            />
          }
          icon={<Users className="h-3.5 w-3.5 text-fog-500" />}
        />
        <DataTable
          rows={activeRows}
          columns={salesColumns()}
          rowKey={(r) => r.id}
          search={txnSearch}
          searchPlaceholder="Search voucher, buyer, destination…"
          pageSize={12}
          exportName={`${register}-${period}`}
          initialSort={{ key: 'date', dir: 'desc' }}
        />
      </Panel>
    </div>
  );
}