import { useState } from 'react';
import { ReceiptIndianRupee, Users } from 'lucide-react';
import { Kpi } from '../components/Kpi';
import { DataTable, type Column } from '../components/DataTable';
import { Callout, Panel, PanelHeader, Segmented } from '../components/ui';
import { inr, inrCompact, mt, num, pct } from '../lib/format';
import { C } from '../lib/palette';
import type { BillRow } from '../lib/outstandings';
import { nonTradeByType } from '../lib/outstandings';
import type { Txn } from '../lib/types';
import type { ViewProps } from './helpers';

const BUCKET_LABEL: Record<string, string> = {
  'lab-acid': 'LAB & acid',
  'other-raw': 'Other raw materials',
  other: 'Other',
  unclassified: 'Not in the register',
};

const money = (n: number | null) => (n === null ? <span className="text-fog-700">—</span> : inr(n));

function billColumns(showBucket: boolean): Column<BillRow>[] {
  const cols: Column<BillRow>[] = [
    { key: 'party', label: 'Party', sort: (r) => r.party, render: (r) => <span className="text-fog-100">{r.party}</span> },
    { key: 'ref', label: 'Bill no.', sort: (r) => r.ref },
    { key: 'date', label: 'Bill date', sort: (r) => r.date },
    { key: 'overdue', label: 'Days overdue', align: 'right', sort: (r) => r.overdueDays, render: (r) => num(r.overdueDays) },
    { key: 'taxable', label: 'Taxable', align: 'right', sort: (r) => r.taxable, render: (r) => money(r.taxable), csv: (r) => r.taxable ?? '' },
    { key: 'gst', label: 'GST', align: 'right', sort: (r) => r.gst, render: (r) => money(r.gst), csv: (r) => r.gst ?? '' },
    {
      key: 'invoiceTotal',
      label: 'Invoice total',
      align: 'right',
      sort: (r) => r.invoiceTotal,
      render: (r) => money(r.invoiceTotal),
      csv: (r) => r.invoiceTotal ?? '',
    },
    { key: 'amount', label: 'Outstanding', align: 'right', sort: (r) => r.amount, render: (r) => inr(r.amount), csv: (r) => r.amount },
  ];
  if (showBucket) {
    cols.splice(1, 0, {
      key: 'bucket',
      label: 'Group',
      sort: (r) => r.bucket ?? '',
      render: (r) => <span className="text-fog-300">{BUCKET_LABEL[r.bucket ?? 'unclassified']}</span>,
      csv: (r) => BUCKET_LABEL[r.bucket ?? 'unclassified'],
    });
  }
  return cols;
}

interface PartyRow {
  party: string;
  qty: number;
  value: number;
  rate: number | null;
  invoices: number;
  outstanding: number;
  overdue: number | null;
  share: number;
}

function partyRows(txns: Txn[], bills: BillRow[]): PartyRow[] {
  const by = new Map<string, PartyRow>();
  for (const t of txns) {
    const e = by.get(t.party) ?? { party: t.party, qty: 0, value: 0, rate: null, invoices: 0, outstanding: 0, overdue: null, share: 0 };
    e.qty += t.qty;
    e.value += t.basic;
    e.invoices += 1;
    by.set(t.party, e);
  }
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  for (const b of bills) {
    if (!b.isTrade) continue;
    let hit = [...by.values()].find((p) => norm(p.party) === norm(b.party));
    if (!hit) hit = [...by.values()].find((p) => norm(p.party).includes(norm(b.party)) || norm(b.party).includes(norm(p.party)));
    if (!hit) continue;
    hit.outstanding += b.amount;
    hit.overdue = Math.max(hit.overdue ?? 0, b.overdueDays);
  }
  const total = [...by.values()].reduce((a, p) => a + p.value, 0);
  return [...by.values()]
    .map((p) => ({ ...p, rate: p.qty > 0 ? p.value / p.qty : null, share: total ? p.value / total : 0 }))
    .sort((a, b) => b.value - a.value);
}

export function Parties({ data }: ViewProps) {
  const [side, setSide] = useState<'sales' | 'purchases'>('sales');
  const [bucket, setBucket] = useState<'all' | 'lab-acid' | 'other-raw' | 'unclassified'>('all');

  const receivable = data.tally.bills.receivable;
  const payable = data.tally.bills.payable;
  const tradeIn = receivable.filter((b) => b.isTrade);
  const tradeOut = payable.filter((b) => b.isTrade);
  const sum = (rows: BillRow[]) => rows.reduce((a, b) => a + b.amount, 0);

  const creditors = bucket === 'all' ? tradeOut : tradeOut.filter((b) => b.bucket === bucket);
  const nonTrade = [
    ...nonTradeByType(receivable).map((r) => ({ ...r, side: 'Receivable' })),
    ...nonTradeByType(payable).map((r) => ({ ...r, side: 'Payable' })),
  ];

  const parties = partyRows(side === 'sales' ? data.sales : data.purchases, side === 'sales' ? tradeIn : tradeOut).slice(0, 12);

  const partyCols: Column<PartyRow>[] = [
    { key: 'party', label: 'Party', sort: (r) => r.party, render: (r) => <span className="text-fog-100">{r.party}</span> },
    { key: 'qty', label: 'Tonnes', align: 'right', sort: (r) => r.qty, render: (r) => mt(r.qty, 1) },
    { key: 'value', label: 'Value ex-GST', align: 'right', sort: (r) => r.value, render: (r) => inrCompact(r.value) },
    { key: 'rate', label: 'Average rate', align: 'right', sort: (r) => r.rate, render: (r) => money(r.rate) },
    { key: 'invoices', label: 'Invoices', align: 'right', sort: (r) => r.invoices, render: (r) => num(r.invoices) },
    { key: 'outstanding', label: 'Outstanding', align: 'right', sort: (r) => r.outstanding, render: (r) => (r.outstanding ? inr(r.outstanding) : <span className="text-fog-700">—</span>) },
    {
      key: 'overdue',
      label: 'Oldest overdue',
      align: 'right',
      sort: (r) => r.overdue,
      render: (r) => (r.overdue === null ? <span className="text-fog-700">—</span> : `${num(r.overdue)} d`),
    },
    { key: 'share', label: 'Share', align: 'right', sort: (r) => r.share, render: (r) => pct(r.share) },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Trade receivable" value={sum(tradeIn)} format={(n) => inrCompact(n)}
          sub={<span className="text-fog-300">{tradeIn.length} bills · Tally</span>} color={C.order}
          icon={<ReceiptIndianRupee className="h-4 w-4" />} />
        <Kpi label="Trade payable" value={sum(tradeOut)} format={(n) => inrCompact(n)}
          sub={<span className="text-fog-300">{tradeOut.length} bills · Tally</span>} color={C.due}
          icon={<ReceiptIndianRupee className="h-4 w-4" />} delay={0.05} />
        <Kpi label="LAB & acid payable" value={sum(tradeOut.filter((b) => b.bucket === 'lab-acid'))} format={(n) => inrCompact(n)}
          sub={<span className="text-fog-300">{tradeOut.filter((b) => b.bucket === 'lab-acid').length} bills</span>} color={C.lab}
          icon={<ReceiptIndianRupee className="h-4 w-4" />} delay={0.1} />
        <Kpi label="Unadjusted references" value={sum(receivable.filter((b) => !b.isTrade)) + sum(payable.filter((b) => !b.isTrade))}
          format={(n) => inrCompact(n)} sub={<span className="text-fog-300">both sides · not trade</span>} color={C.spent}
          icon={<Users className="h-4 w-4" />} delay={0.15} />
      </div>

      <Panel>
        <PanelHeader
          title="Debtors"
          subtitle="Tally Bills Receivable, Sales vouchers only. Taxable + GST is the invoice; Outstanding is what is still due."
          right={<span className="text-xs text-fog-500">{inr(sum(tradeIn))}</span>}
        />
        <DataTable rows={tradeIn} columns={billColumns(false)} rowKey={(r) => `${r.ref}-${r.party}-${r.amount}`}
          search={(r) => `${r.party} ${r.ref}`} searchPlaceholder="Search party or bill…" pageSize={12}
          exportName="debtors" initialSort={{ key: 'amount', dir: 'desc' }} />
      </Panel>

      <Panel delay={0.05}>
        <PanelHeader
          title="Creditors"
          subtitle="Tally Bills Payable, Purchase vouchers only, grouped by what each supplier actually invoiced."
          right={
            <Segmented
              value={bucket}
              onChange={setBucket}
              options={[
                { value: 'all', label: 'All' },
                { value: 'lab-acid', label: 'LAB & acid' },
                { value: 'other-raw', label: 'Other raw' },
                { value: 'unclassified', label: 'Not in register' },
              ]}
            />
          }
        />
        <DataTable rows={creditors} columns={billColumns(true)} rowKey={(r) => `${r.ref}-${r.party}-${r.amount}`}
          search={(r) => `${r.party} ${r.ref}`} searchPlaceholder="Search supplier or bill…" pageSize={12}
          exportName="creditors" initialSort={{ key: 'amount', dir: 'desc' }} />
      </Panel>

      <Panel delay={0.1}>
        <PanelHeader
          title="Party comparison"
          subtitle="Top parties by value, with the rate achieved and what is still owed."
          right={
            <Segmented
              value={side}
              onChange={setSide}
              options={[
                { value: 'sales', label: 'Customers' },
                { value: 'purchases', label: 'Suppliers' },
              ]}
            />
          }
        />
        <DataTable rows={parties} columns={partyCols} rowKey={(r) => r.party} pageSize={12}
          exportName={`parties-${side}`} initialSort={{ key: 'value', dir: 'desc' }} />
      </Panel>

      <Panel delay={0.15}>
        <PanelHeader
          title="Open references that are not trade bills"
          subtitle="Payments, receipts and journals that were never knocked off against the bill they settle."
        />
        <DataTable
          rows={nonTrade}
          columns={[
            { key: 'side', label: 'Side', sort: (r) => r.side },
            { key: 'type', label: 'Voucher type', sort: (r) => r.type },
            { key: 'count', label: 'References', align: 'right', sort: (r) => r.count, render: (r) => num(r.count) },
            { key: 'amount', label: 'Amount', align: 'right', sort: (r) => r.amount, render: (r) => inr(r.amount) },
          ]}
          rowKey={(r) => `${r.side}-${r.type}`}
          pageSize={12}
          exportName="unadjusted-references"
          initialSort={{ key: 'amount', dir: 'desc' }}
        />
      </Panel>

      <Callout tone="warn" title="Why these totals are lower than Tally's own outstanding report">
        Run on All Items, Tally reports about ₹22.2 Cr receivable and ₹20.6 Cr payable. Most of the difference is
        payments, receipts and journals entered without being allocated against their bill, so each one stays open on
        the opposite side of the ledger. The tables above count only Sales vouchers as receivable and Purchase
        vouchers as payable; everything else is listed in the panel above rather than dropped. Eleven debtor bills
        predate the register export, so their tax split shows as — rather than a guessed figure.
      </Callout>
    </div>
  );
}
