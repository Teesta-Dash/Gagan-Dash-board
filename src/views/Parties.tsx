import { useState } from 'react';
import { ReceiptIndianRupee, Users } from 'lucide-react';
import { Kpi } from '../components/Kpi';
import { DataTable, type Column } from '../components/DataTable';
import { Callout, Panel, PanelHeader, Segmented } from '../components/ui';
import { inr, inrCompact, mt, num, pct } from '../lib/format';
import { C } from '../lib/palette';
import type { BillRow } from '../lib/outstandings';
import { nonTradeByType } from '../lib/outstandings';
import { partyTable, type PartyRow } from '../lib/parties';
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

  const table = partyTable(side === 'sales' ? data.sales : data.purchases, side === 'sales' ? tradeIn : tradeOut);
  const parties = table.rows.slice(0, 12);
  const loose = table.unmatched;
  // The table is cut to the top twelve by value, so outstanding on the parties below
  // that is off screen too. Report both, or the Outstanding column hides money.
  const belowCut = table.rows.slice(12).reduce((a, r) => ({ total: a.total + r.outstanding, bills: a.bills + r.openBills }), { total: 0, bills: 0 });
  const offTable = { total: belowCut.total + loose.outstanding, bills: belowCut.bills + loose.bills };
  const bucketTotals = (['lab-acid', 'other-raw', 'other', 'unclassified'] as const)
    .map((k) => ({ k, bills: tradeOut.filter((b) => b.bucket === k), total: sum(tradeOut.filter((b) => b.bucket === k)) }))
    .filter((x) => x.bills.length > 0);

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
          subtitle="Tally Bills Receivable, Sales vouchers only. Taxable + GST is the register's own invoice total; Outstanding is what is still due. All open bills, whatever period is selected above."
          right={<span className="text-xs text-fog-500">{inr(sum(tradeIn))}</span>}
        />
        <DataTable rows={tradeIn} columns={billColumns(false)} rowKey={(r) => `${r.ref}-${r.party}-${r.amount}-${r.date}`}
          search={(r) => `${r.party} ${r.ref}`} searchPlaceholder="Search party or bill…" pageSize={12}
          exportName="debtors" initialSort={{ key: 'amount', dir: 'desc' }} />
      </Panel>

      <Panel delay={0.05}>
        <PanelHeader
          title="Creditors"
          subtitle="Tally Bills Payable, Purchase vouchers only, grouped by what each supplier actually invoiced. All open bills, whatever period is selected above."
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
        <DataTable rows={creditors} columns={billColumns(true)} rowKey={(r) => `${r.ref}-${r.party}-${r.amount}-${r.date}`}
          search={(r) => `${r.party} ${r.ref}`} searchPlaceholder="Search supplier or bill…" pageSize={12}
          exportName="creditors" initialSort={{ key: 'amount', dir: 'desc' }} />
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 border-t border-fog-800 pt-2 text-xs text-fog-400">
          {bucketTotals.map((x) => (
            <span key={x.k}>
              {BUCKET_LABEL[x.k]}: <span className="text-fog-100">{inr(x.total)}</span>{' '}
              <span className="text-fog-600">({x.bills.length})</span>
            </span>
          ))}
          <span className="ml-auto">
            Total: <span className="text-fog-100">{inr(sum(tradeOut))}</span>{' '}
            <span className="text-fog-600">({tradeOut.length} bills)</span>
          </span>
        </div>
      </Panel>

      <Panel delay={0.1}>
        <PanelHeader
          title="Party comparison"
          subtitle="Top parties by value over the whole register period (Jul–Dec), with the rate achieved and what is still owed."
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
        {offTable.bills > 0 && (
          <p className="mt-2 border-t border-fog-800 pt-2 text-xs text-fog-400">
            Not in this table: <span className="text-fog-100">{inr(offTable.total)}</span> outstanding on{' '}
            {num(offTable.bills)} {offTable.bills === 1 ? 'bill' : 'bills'}
            {belowCut.bills > 0 && (
              <>
                {' '}
                — <span className="text-fog-100">{inr(belowCut.total)}</span> on {num(belowCut.bills)} belonging to
                parties below the top twelve by value
              </>
            )}
            {loose.bills > 0 && (
              <>
                {belowCut.bills > 0 ? ', and ' : ' — '}
                <span className="text-fog-100">{inr(loose.outstanding)}</span> on {num(loose.bills)} whose party raised
                no voucher in the register period, so there is no activity to compare it against (
                {loose.parties.slice(0, 3).join(', ')}
                {loose.parties.length > 3 ? ` and ${num(loose.parties.length - 3)} more` : ''})
              </>
            )}
            .
          </p>
        )}
      </Panel>

      <Panel delay={0.15}>
        <PanelHeader
          title="Open references that are not trade bills"
          subtitle="Open references that are not Sales or Purchase vouchers: payments, receipts, journals, debit and credit notes never knocked off against the bill they settle."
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
