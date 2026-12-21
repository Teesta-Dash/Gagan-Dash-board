import { motion } from 'framer-motion';
import { AlertTriangle, ArrowRight, CheckCircle2, Cylinder, Gauge } from 'lucide-react';
import { Panel, PanelHeader, Badge } from '../components/ui';
import { Tank } from '../components/charts';
import { fmtDate, monthLabel, mt, num } from '../lib/format';
import { C } from '../lib/palette';
import type { ViewProps } from './helpers';

const tankColor = (name: string) =>
  /labsa/i.test(name) ? C.labsa : /acid 98|sulphuric/i.test(name) ? C.acid : /diluted|spent/i.test(name) ? C.spent : C.lab;

export function Stock({ data }: ViewProps) {
  const stock = data.stock;
  const storage = stock.tanks.filter((t) => t.group === 'Storage');
  const process = stock.tanks.filter((t) => t.group === 'Process');
  const M = data.tally.monthly;
  const labOut = M.lab.reduce((a, r) => a + r.outQty, 0);
  const labsaIn = M.labsa.reduce((a, r) => a + r.inQty, 0);
  const conversionRows = M.labsa.map((r) => ({
    month: r.month,
    label: monthLabel(r.month, 'short'),
    labsaIn: r.inQty,
    labOut: M.lab.find((x) => x.month === r.month)?.outQty ?? 0,
  }));
  const maxBalance = Math.max(...data.summary.stock.map((s) => s.opening + s.inflow), 1);

  const balanceColor: Record<string, string> = { LAB: C.lab, 'Acid 98%': C.acid, Labsa: C.labsa, Spent: C.spent };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-8" delay={0.05}>
          <PanelHeader
            title="Storage tanks"
            subtitle={`Dip readings from the daily stock report dated ${fmtDate(stock.asOf ?? data.asOf)}`}
            right={<Badge tone="neutral">{storage.length} tanks</Badge>}
            icon={<Cylinder className="h-3.5 w-3.5 text-fog-500" />}
          />
          <div className="grid grid-cols-2 gap-4 px-4 py-5 sm:grid-cols-3 sm:px-5">
            {storage.map((t) => (
              <Tank key={t.name} name={t.name} capacity={t.capacity} qty={t.qty} color={tankColor(t.name)} height={168} sub={t.size} />
            ))}
          </div>
        </Panel>

        <Panel className="xl:col-span-4" delay={0.12}>
          <PanelHeader title="Process tanks" subtitle="In-plant holding capacity" />
          <div className="grid grid-cols-2 gap-4 px-4 py-5 sm:px-5">
            {process.map((t) => (
              <Tank key={`${t.name}-${t.row}`} name={t.name} capacity={t.capacity} qty={t.qty} color={tankColor(t.name)} height={150} sub={t.size} />
            ))}
          </div>
          <div className="border-t border-white/[0.06] px-4 py-3 sm:px-5">
            <p className="font-mono text-[10px] tracking-[0.12em] text-fog-500 uppercase">Total capacity vs stock</p>
            <div className="mt-2.5 space-y-2">
              {stock.capacity.map((c) => (
                <div key={c.name} className="flex items-center justify-between gap-3 text-xs">
                  <span className="text-fog-300">{c.name}</span>
                  <span className="tabular font-mono text-fog-100">
                    {num(c.stock, 1)} <span className="text-fog-700">/ {num(c.capacity)} MT</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Panel className="xl:col-span-7" delay={0.18}>
          <PanelHeader
            title="Material balance for the month"
            subtitle={`Opening ${data.summary.stockLabels[0]?.replace('Op. Stock Dt ', '') ?? ''} → closing ${data.summary.stockLabels[3]?.replace('Closing Stock Dt ', '') ?? ''}`}
          />
          <div className="space-y-4 px-4 py-4 sm:px-5">
            {data.summary.stock.map((s, i) => {
              const color = balanceColor[s.product] ?? C.labsa;
              const total = s.opening + s.inflow;
              return (
                <div key={s.product}>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-xs font-medium text-fog-100">{s.product}</span>
                    <span className="tabular font-mono text-xs text-fog-100">
                      {mt(s.closing, 2)} <span className="text-fog-700">closing</span>
                    </span>
                  </div>
                  <div className="mt-2 flex h-2.5 w-full overflow-hidden rounded-full bg-white/[0.05]">
                    <motion.div
                      className="h-full"
                      style={{ background: color, opacity: 0.45 }}
                      initial={{ width: 0 }}
                      animate={{ width: `${(s.opening / maxBalance) * 100}%` }}
                      transition={{ duration: 0.9, delay: 0.1 + i * 0.08 }}
                      title={`Opening ${mt(s.opening, 2)}`}
                    />
                    <motion.div
                      className="h-full"
                      style={{ background: color }}
                      initial={{ width: 0 }}
                      animate={{ width: `${(s.inflow / maxBalance) * 100}%` }}
                      transition={{ duration: 0.9, delay: 0.2 + i * 0.08 }}
                      title={`Inflow ${mt(s.inflow, 2)}`}
                    />
                  </div>
                  <div className="mt-2 grid grid-cols-4 gap-2 font-mono text-[10.5px]">
                    <span className="text-fog-500">
                      open <span className="tabular text-fog-300">{num(s.opening, 1)}</span>
                    </span>
                    <span className="text-fog-500">
                      + in <span className="tabular text-fog-300">{num(s.inflow, 1)}</span>
                    </span>
                    <span className="text-fog-500">
                      − out <span className="tabular text-fog-300">{num(s.outflow, 1)}</span>
                    </span>
                    <span className="text-right text-fog-500">
                      = <span className="tabular text-fog-100">{num(s.closing, 1)}</span>
                    </span>
                  </div>
                  <p className="mt-1 flex items-center gap-1 font-mono text-[10.5px] text-fog-700">
                    {Math.abs(total - s.outflow - s.closing) < 0.02 ? (
                      <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                    ) : (
                      <AlertTriangle className="h-3 w-3 text-labsa" />
                    )}
                    open + in − out = {num(total - s.outflow, 2)} MT
                  </p>
                </div>
              );
            })}
          </div>
        </Panel>

        <Panel className="xl:col-span-5" delay={0.24}>
          <PanelHeader title="LAB → LABSA conversion" subtitle="Tally stock ledger, July to December" icon={<Gauge className="h-3.5 w-3.5 text-fog-500" />} />
          <div className="px-4 py-4 sm:px-5">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-4">
              <div>
                <p className="font-mono text-[10px] tracking-[0.12em] text-fog-500 uppercase">LAB consumed</p>
                <p className="tabular mt-1 text-lg font-semibold text-lab">{mt(labOut, 1)}</p>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-fog-700" />
              <div className="text-right">
                <p className="font-mono text-[10px] tracking-[0.12em] text-fog-500 uppercase">LABSA produced</p>
                <p className="tabular mt-1 text-lg font-semibold text-labsa">{mt(labsaIn, 1)}</p>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between rounded-xl border border-order/25 bg-order/[0.07] px-4 py-3">
              <span className="text-xs text-fog-300">Conversion (LABSA ÷ LAB)</span>
              <span className="tabular font-mono text-sm font-semibold text-order">{labOut ? (labsaIn / labOut).toFixed(4) : '—'}</span>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.07] font-mono text-[10px] tracking-[0.12em] text-fog-500 uppercase">
                    <th className="py-2">Month</th>
                    <th className="py-2 text-right">LAB out</th>
                    <th className="py-2 text-right">LABSA in</th>
                    <th className="py-2 text-right">Ratio</th>
                  </tr>
                </thead>
                <tbody>
                  {conversionRows.map((r) => (
                    <tr key={r.month} className="border-b border-white/[0.04]">
                      <td className="py-2 font-mono text-[11px] text-fog-300">{r.label}</td>
                      <td className="tabular py-2 text-right font-mono text-lab">{num(r.labOut, 1)}</td>
                      <td className="tabular py-2 text-right font-mono text-labsa">{num(r.labsaIn, 1)}</td>
                      <td className="tabular py-2 text-right font-mono text-fog-100">{r.labOut ? (r.labsaIn / r.labOut).toFixed(3) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-fog-700">
              LAB outwards and LABSA inwards come from the Tally monthly summaries; the workbook stock report only carries financial-year totals.
            </p>
          </div>
        </Panel>
      </div>

      <p className="px-1 font-mono text-[10.5px] text-fog-700">
        Tank dips, capacity and the November material balance come from the workbook stock report dated {fmtDate(stock.asOf ?? data.asOf)}; conversion is calculated from the Tally stock ledger.
      </p>
    </div>
  );
}