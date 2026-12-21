import { useState } from 'react';
import { Table } from 'lucide-react';
import type { RegisterId } from '../lib/types';
import { Panel, PanelHeader, Badge } from '../components/ui';
import { DataTable } from '../components/DataTable';
import { debtorColumns, debtorSearch, orderColumns, orderSearch, prodSearch, productionColumns, purchaseColumns, salesColumns, txnSearch } from '../components/ledgerColumns';
import { periodFilter } from '../lib/analytics';
import { REGISTER_META } from '../lib/palette';
import type { ViewProps } from './helpers';

type LedgerTab = RegisterId | 'orders' | 'production' | 'debtors';

export function Ledger({ data, period }: ViewProps) {
  const [tab, setTab] = useState<LedgerTab>('labsa-sale');

  const counts: Record<LedgerTab, number> = {
    'labsa-sale': data.sales.filter((t) => t.register === 'labsa-sale').length,
    'spent-sale': data.sales.filter((t) => t.register === 'spent-sale').length,
    'lab-purchase': data.purchases.filter((t) => t.register === 'lab-purchase').length,
    'acid-purchase': data.purchases.filter((t) => t.register === 'acid-purchase').length,
    'other-purchase': data.purchases.filter((t) => t.register === 'other-purchase').length,
    orders: data.orders.length,
    production: data.production.length,
    debtors: data.debtors.length,
  };

  const tabs: { id: LedgerTab; label: string; color: string }[] = [
    { id: 'labsa-sale', label: REGISTER_META['labsa-sale'].label, color: REGISTER_META['labsa-sale'].color },
    { id: 'spent-sale', label: REGISTER_META['spent-sale'].label, color: REGISTER_META['spent-sale'].color },
    { id: 'lab-purchase', label: REGISTER_META['lab-purchase'].label, color: REGISTER_META['lab-purchase'].color },
    { id: 'acid-purchase', label: REGISTER_META['acid-purchase'].label, color: REGISTER_META['acid-purchase'].color },
    { id: 'other-purchase', label: REGISTER_META['other-purchase'].label, color: REGISTER_META['other-purchase'].color },
    { id: 'orders', label: 'Order book', color: '#a78bfa' },
    { id: 'production', label: 'Production log', color: '#60a5fa' },
    { id: 'debtors', label: 'Debtors', color: '#fb7185' },
  ];

  const isTxn = (t: LedgerTab): t is RegisterId => t in REGISTER_META;

  return (
    <div className="space-y-4">
      <Panel delay={0.05}>
        <PanelHeader
          title="Transaction ledger"
          subtitle="Every parsed line, traceable to its sheet and row. The period filter at the top of the page applies here too."
          icon={<Table className="h-3.5 w-3.5 text-fog-500" />}
          right={<Badge tone="neutral">{data.sales.length + data.purchases.length + data.orders.length + data.production.length + data.debtors.length} rows parsed</Badge>}
        />
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto border-b border-white/[0.06] px-4 py-3 sm:px-5">
          {tabs.map((t) => {
            const active = t.id === tab;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs transition-colors ${
                  active ? 'border-white/25 bg-white/[0.07] text-fog-100' : 'border-white/10 bg-white/[0.02] text-fog-500 hover:text-fog-300'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <span className="h-2 w-2 rounded-[2px]" style={{ background: t.color }} />
                  {t.label}
                  <span className="font-mono text-[10.5px] text-fog-700">{counts[t.id]}</span>
                </span>
              </button>
            );
          })}
        </div>

        {isTxn(tab) && (
          <DataTable
            key={tab}
            rows={periodFilter(
              [...data.sales, ...data.purchases].filter((t) => t.register === tab),
              period,
            )}
            columns={tab === 'labsa-sale' || tab === 'spent-sale' ? salesColumns() : purchaseColumns()}
            rowKey={(r) => r.id}
            search={txnSearch}
            searchPlaceholder="Search document, party, tanker, remark…"
            pageSize={15}
            exportName={`${tab}-${period}`}
            initialSort={{ key: 'date', dir: 'desc' }}
          />
        )}

        {tab === 'orders' && (
          <DataTable
            key="orders"
            rows={periodFilter(data.orders, period)}
            columns={orderColumns(data.asOf)}
            rowKey={(r) => r.id}
            search={orderSearch}
            searchPlaceholder="Search customer, person, remark…"
            pageSize={15}
            exportName={`orders-${period}`}
            initialSort={{ key: 'date', dir: 'desc' }}
          />
        )}

        {tab === 'production' && (
          <DataTable
            key="production"
            rows={periodFilter(data.production, period)}
            columns={productionColumns()}
            rowKey={(r) => r.id}
            search={prodSearch}
            searchPlaceholder="Search date or remark…"
            pageSize={15}
            exportName={`production-${period}`}
            initialSort={{ key: 'date', dir: 'desc' }}
          />
        )}

        {tab === 'debtors' && (
          <DataTable
            key="debtors"
            rows={data.debtors}
            columns={debtorColumns(data.asOf)}
            rowKey={(r) => r.id}
            search={debtorSearch}
            searchPlaceholder="Search party or bill no…"
            pageSize={15}
            exportName="debtors"
            initialSort={{ key: 'out', dir: 'desc' }}
          />
        )}
      </Panel>
    </div>
  );
}