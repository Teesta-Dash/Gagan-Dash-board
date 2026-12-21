import type { Column } from './DataTable';
import type { DebtorRow, OrderRow, ProductionRow, Txn } from '../lib/types';
import { fmtDate, fmtDateShort, inr, inrCompact, monthLabel, mt, num, rate } from '../lib/format';
import { Badge, SourceTag } from './ui';
import { C } from '../lib/palette';
import { AlertTriangle } from 'lucide-react';

function FlagBadges({ flags }: { flags: string[] }) {
  if (!flags.length) return null;
  const map: Record<string, { label: string; tone: 'amber' | 'rose' | 'neutral'; title: string }> = {
    'value-outlier': {
      label: 'value slip',
      tone: 'rose',
      title: 'The recorded invoice amount implies a rate far above the register median. The value shown is rebuilt from the sheet rate column.',
    },
    'date-shifted': { label: 'date re-aligned', tone: 'amber', title: 'Invoice day kept, month taken from the block the Summary sheet points at.' },
    undated: { label: 'no date', tone: 'neutral', title: 'The row carries a quantity and cumulative but no date in the workbook.' },
  };
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {flags.map((f) => {
        const m = map[f];
        if (!m) return null;
        return (
          <Badge key={f} tone={m.tone} title={m.title}>
            {m.label}
          </Badge>
        );
      })}
    </span>
  );
}

export function salesColumns(): Column<Txn>[] {
  return [
    {
      key: 'date',
      label: 'Date',
      sort: (r) => r.date ?? '',
      render: (r) => (
        <span className="tabular whitespace-nowrap text-fog-100">
          {fmtDate(r.date)}
          {r.isReturn && (
            <Badge tone="rose" title="Return / credit line">
              return
            </Badge>
          )}
        </span>
      ),
      csv: (r) => r.date ?? '',
    },
    { key: 'doc', label: 'Invoice', sort: (r) => r.docNo, render: (r) => <span className="font-mono text-[11px] text-fog-300">{r.docNo || '—'}</span>, csv: (r) => r.docNo },
    {
      key: 'party',
      label: 'Party',
      sort: (r) => r.party,
      render: (r) => (
        <span className="block max-w-[230px] truncate text-fog-100" title={r.party}>
          {r.party || '—'}
        </span>
      ),
      csv: (r) => r.party,
    },
    { key: 'tanker', label: 'Tanker', sort: (r) => r.tanker, render: (r) => <span className="font-mono text-[11px] text-fog-500">{r.tanker || '—'}</span>, csv: (r) => r.tanker, className: 'hidden xl:table-cell' },
    { key: 'qty', label: 'Qty (MT)', align: 'right', sort: (r) => r.qty, render: (r) => <span className="tabular font-mono text-fog-100">{num(r.qty, 2)}</span>, csv: (r) => r.qty },
    { key: 'rate', label: 'Rate ₹/MT', align: 'right', sort: (r) => r.rate, render: (r) => <span className="tabular font-mono text-fog-300">{r.rate ? inr(r.rate) : '—'}</span>, csv: (r) => r.rate ?? '' },
    {
      key: 'basic',
      label: 'Value ex-GST',
      align: 'right',
      sort: (r) => r.basic,
      render: (r) => (
        <span className="tabular font-mono text-fog-100" title={inr(r.basic)}>
          {r.basic ? inrCompact(r.basic) : '—'}
        </span>
      ),
      csv: (r) => Math.round(r.basic),
    },
    {
      key: 'term',
      label: 'Carriage',
      sort: (r) => r.freight ?? 0,
      render: (r) =>
        r.freight ? (
          <span className="tabular font-mono text-labsa" title="Carriage outward billed in this voucher">
            {inrCompact(r.freight)}
          </span>
        ) : (
          <span className="font-mono text-[11px] text-fog-700">ex-plant</span>
        ),
      csv: (r) => r.freight ?? 0,
    },
    {
      key: 'flags',
      label: 'Notes',
      sort: (r) => r.flags.length,
      render: (r) => <FlagBadges flags={r.flags} />,
      csv: (r) => r.flags.join(' '),
      className: 'hidden lg:table-cell',
    },
    { key: 'src', label: 'Source', sort: (r) => r.row, render: (r) => <SourceTag sheet={r.sheet} row={r.row} />, csv: (r) => `${r.sheet}!${r.row}`, className: 'hidden md:table-cell' },
  ];
}

export function purchaseColumns(): Column<Txn>[] {
  return [
    {
      key: 'date',
      label: 'Date',
      sort: (r) => r.date ?? '',
      render: (r) => <span className="tabular whitespace-nowrap text-fog-100">{fmtDate(r.date)}</span>,
      csv: (r) => r.date ?? '',
    },
    { key: 'doc', label: 'Bill / ref', sort: (r) => r.docNo, render: (r) => <span className="font-mono text-[11px] text-fog-300">{r.docNo || '—'}</span>, csv: (r) => r.docNo },
    {
      key: 'party',
      label: 'Supplier',
      sort: (r) => r.party,
      render: (r) => (
        <span className="block max-w-[220px] truncate text-fog-100" title={r.party}>
          {r.party || '—'}
        </span>
      ),
      csv: (r) => r.party,
    },
    {
      key: 'item',
      label: 'Item',
      sort: (r) => r.item ?? '',
      render: (r) => <Badge tone={/^lab$/i.test(r.item ?? '') ? 'blue' : /98/.test(r.item ?? '') ? 'lime' : 'neutral'}>{r.item ?? '—'}</Badge>,
      csv: (r) => r.item ?? '',
    },
    { key: 'qty', label: 'Qty (MT)', align: 'right', sort: (r) => r.qty, render: (r) => <span className="tabular font-mono text-fog-100">{num(r.qty, 2)}</span>, csv: (r) => r.qty },
    { key: 'rate', label: 'Rate ₹/MT', align: 'right', sort: (r) => r.rate, render: (r) => <span className="tabular font-mono text-fog-300">{r.rate ? inr(r.rate) : '—'}</span>, csv: (r) => r.rate ?? '' },
    {
      key: 'basic',
      label: 'Value ex-GST',
      align: 'right',
      sort: (r) => r.basic,
      render: (r) => (
        <span className="tabular font-mono text-fog-100" title={inr(r.basic)}>
          {r.basic ? inrCompact(r.basic) : '—'}
        </span>
      ),
      csv: (r) => Math.round(r.basic),
    },
    { key: 'src', label: 'Source', sort: (r) => r.row, render: (r) => <SourceTag sheet={r.sheet} row={r.row} />, csv: (r) => `${r.sheet}!${r.row}`, className: 'hidden md:table-cell' },
  ];
}


export function orderColumns(asOf: string): Column<OrderRow>[] {
  return [
    { key: 'date', label: 'Order date', sort: (r) => r.date ?? '', render: (r) => <span className="tabular whitespace-nowrap text-fog-100">{fmtDate(r.date)}</span>, csv: (r) => r.date ?? '' },
    {
      key: 'customer',
      label: 'Customer',
      sort: (r) => r.customer,
      render: (r) => (
        <span className="block max-w-[230px] truncate text-fog-100" title={r.customer}>
          {r.customer}
        </span>
      ),
      csv: (r) => r.customer,
    },
    { key: 'qty', label: 'Booked (MT)', align: 'right', sort: (r) => r.qty, render: (r) => <span className="tabular font-mono text-fog-100">{num(r.qty, 2)}</span>, csv: (r) => r.qty },
    { key: 'disp', label: 'Dispatched', align: 'right', sort: (r) => r.dispatched, render: (r) => <span className="tabular font-mono text-fog-300">{num(r.dispatched, 2)}</span>, csv: (r) => r.dispatched },
    {
      key: 'pending',
      label: 'Pending',
      align: 'right',
      sort: (r) => r.pending,
      render: (r) =>
        r.pending > 0.005 ? (
          <span className="tabular inline-flex items-center gap-1 rounded bg-order/15 px-1.5 py-0.5 font-mono text-order">{num(r.pending, 2)}</span>
        ) : (
          <span className="font-mono text-fog-700">—</span>
        ),
      csv: (r) => r.pending,
    },
    { key: 'rate', label: 'Rate ₹/kg', align: 'right', sort: (r) => r.ratePerKg ?? 0, render: (r) => <span className="tabular font-mono text-fog-300">{r.ratePerKg ? num(r.ratePerKg, 1) : '—'}</span>, csv: (r) => r.ratePerKg ?? '' },
    { key: 'term', label: 'Freight', sort: (r) => r.term, render: (r) => (r.term ? <Badge tone={/for/i.test(r.term) ? 'amber' : 'teal'}>{r.term}</Badge> : <span className="text-fog-700">—</span>), csv: (r) => r.term },
    {
      key: 'remark',
      label: 'Remark',
      sort: (r) => r.remark,
      render: (r) => (
        <span className="block max-w-[260px] truncate text-fog-500" title={r.remark}>
          {r.remark || '—'}
        </span>
      ),
      csv: (r) => r.remark,
      className: 'hidden lg:table-cell',
    },
    { key: 'src', label: 'Source', sort: (r) => r.row, render: (r) => <SourceTag sheet={r.sheet} row={r.row} />, csv: (r) => `${r.sheet}!${r.row}`, className: 'hidden md:table-cell' },
  ];
  void asOf;
}

export function productionColumns(): Column<ProductionRow>[] {
  return [
    {
      key: 'date',
      label: 'Date',
      sort: (r) => r.date ?? r.month,
      render: (r) => (
        <span className="tabular flex items-center gap-1.5 whitespace-nowrap text-fog-100">
          {r.date ? fmtDateShort(r.date) : r.label}
          {r.dateFixed && (
            <Badge tone="amber" title={`The sheet labels this row “${r.rawLabel}” but it sits inside the ${r.month} block`}>
              sheet: {r.rawLabel}
            </Badge>
          )}
        </span>
      ),
      csv: (r) => r.date ?? r.label,
    },
    { key: 'month', label: 'Month', sort: (r) => r.month, render: (r) => <span className="font-mono text-[11px] text-fog-500">{monthLabel(r.month)}</span>, csv: (r) => r.month, className: 'hidden md:table-cell' },
    { key: 'batches', label: 'Batches', align: 'right', sort: (r) => r.batches, render: (r) => <span className="tabular font-mono text-fog-100">{r.batches}</span>, csv: (r) => r.batches },
    { key: 'lab', label: 'LAB used', align: 'right', sort: (r) => r.lab, render: (r) => <span className="tabular font-mono text-lab">{num(r.lab, 2)}</span>, csv: (r) => r.lab },
    { key: 'acid', label: 'Acid used', align: 'right', sort: (r) => r.acid, render: (r) => <span className="tabular font-mono text-acid">{num(r.acid, 2)}</span>, csv: (r) => r.acid },
    { key: 'labsa', label: 'LABSA made', align: 'right', sort: (r) => r.labsa, render: (r) => <span className="tabular font-mono text-labsa">{num(r.labsa, 2)}</span>, csv: (r) => r.labsa },
    { key: 'spent', label: 'Spent made', align: 'right', sort: (r) => r.spent, render: (r) => <span className="tabular font-mono text-spent">{num(r.spent, 2)}</span>, csv: (r) => r.spent },
    {
      key: 'yield',
      label: 'Yield',
      align: 'right',
      sort: (r) => r.yield,
      render: (r) => (
        <span className={`tabular font-mono ${r.yield < 1.4 ? 'text-due' : r.yield > 1.55 ? 'text-emerald-300' : 'text-fog-100'}`}>{r.yield.toFixed(3)}</span>
      ),
      csv: (r) => r.yield,
    },
    { key: 'ratio', label: 'Acid/LAB', align: 'right', sort: (r) => r.acidLabRatio, render: (r) => <span className="tabular font-mono text-fog-300">{r.acidLabRatio.toFixed(3)}</span>, csv: (r) => r.acidLabRatio },
    { key: 'sp', label: 'Spent/Acid', align: 'right', sort: (r) => r.spentAcidPct, render: (r) => <span className="tabular font-mono text-fog-300">{(r.spentAcidPct * 100).toFixed(1)}%</span>, csv: (r) => r.spentAcidPct, className: 'hidden xl:table-cell' },
    {
      key: 'remark',
      label: 'Remark',
      sort: (r) => r.remark,
      render: (r) => (
        <span className="block max-w-[240px] truncate text-fog-500" title={r.remark}>
          {r.remark || '—'}
        </span>
      ),
      csv: (r) => r.remark,
      className: 'hidden lg:table-cell',
    },
  ];
}

export function debtorColumns(asOf: string): Column<DebtorRow>[] {
  const days = (r: DebtorRow) => (r.overdueDate ? Math.round((Date.parse(asOf) - Date.parse(r.overdueDate)) / 86400000) : null);
  return [
    { key: 'bill', label: 'Bill date', sort: (r) => r.billDate ?? '', render: (r) => <span className="tabular whitespace-nowrap text-fog-100">{fmtDate(r.billDate)}</span>, csv: (r) => r.billDate ?? '' },
    { key: 'no', label: 'Bill no.', sort: (r) => r.billNo, render: (r) => <span className="font-mono text-[11px] text-fog-300">{r.billNo}</span>, csv: (r) => r.billNo },
    {
      key: 'party',
      label: 'Party',
      sort: (r) => r.party,
      render: (r) => (
        <span className="block max-w-[240px] truncate text-fog-100" title={r.party}>
          {r.party}
        </span>
      ),
      csv: (r) => r.party,
    },
    { key: 'amt', label: 'Invoice', align: 'right', sort: (r) => r.amount, render: (r) => <span className="tabular font-mono text-fog-300">{inr(r.amount)}</span>, csv: (r) => r.amount },
    { key: 'out', label: 'Outstanding', align: 'right', sort: (r) => r.overdueAmount, render: (r) => <span className="tabular font-mono text-fog-100">{inr(r.overdueAmount)}</span>, csv: (r) => r.overdueAmount },
    { key: 'terms', label: 'Terms', sort: (r) => r.terms, render: (r) => <span className="font-mono text-[11px] text-fog-500">{r.terms || '—'}</span>, csv: (r) => r.terms },
    { key: 'due', label: 'Due date', sort: (r) => r.overdueDate ?? '', render: (r) => <span className="tabular whitespace-nowrap text-fog-300">{fmtDate(r.overdueDate)}</span>, csv: (r) => r.overdueDate ?? '' },
    {
      key: 'age',
      label: 'Ageing',
      align: 'right',
      sort: (r) => days(r) ?? -9999,
      render: (r) => {
        const d = days(r);
        if (d === null) return <Badge tone="neutral">no due date</Badge>;
        if (d <= 0) return <Badge tone="emerald">{Math.abs(d)}d to go</Badge>;
        if (d <= 30) return <Badge tone="amber">{d}d overdue</Badge>;
        if (d <= 60) return <Badge tone="rose">{d}d overdue</Badge>;
        return (
          <Badge tone="rose">
            <span className="font-semibold">{d}d overdue</span>
          </Badge>
        );
      },
      csv: (r) => days(r) ?? '',
    },
  ];
}

export const txnSearch = (r: Txn) => `${r.docNo} ${r.party} ${r.tanker} ${r.transport} ${r.remarks} ${r.sheet} ${r.term} ${r.movement ?? ''}`;
export const orderSearch = (r: OrderRow) => `${r.customer} ${r.dealingPerson} ${r.mobile} ${r.remark} ${r.term}`;
export const prodSearch = (r: ProductionRow) => `${r.label} ${r.remark} ${r.month}`;
export const debtorSearch = (r: DebtorRow) => `${r.party} ${r.billNo} ${r.terms}`;

export { mt, rate, C };