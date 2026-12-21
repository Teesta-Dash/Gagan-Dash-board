import { build } from 'esbuild';
import fs from 'fs';
await build({
  entryPoints: ['src/lib/parse.ts'],
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: 'scripts/out/parse.bundle.mjs',
  logLevel: 'error',
  external: ['xlsx'],
});
const { parseWorkbook } = await import('./out/parse.bundle.mjs');
const buf = fs.readFileSync('1797572732619_pwymrxap5.xls');
const data = parseWorkbook(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), 'test.xls');

console.log('company:', data.company, '| asOf:', data.asOf, '| gstin:', data.gstin);
console.log('months:', data.months.join(','));
console.log('counts: sales', data.sales.length, 'purchases', data.purchases.length, 'orders', data.orders.length, 'prod', data.production.length, 'debtors', data.debtors.length);
console.log('\nSUMMARY series:');
data.summary.series.forEach(s => console.log(' ', s.label, s.values.map(v=>v.toFixed(2)).join(' | '), '=> FY', s.fy.toFixed(2)));
console.log('\nSUMMARY stock:', JSON.stringify(data.summary.stock));
console.log('pending:', JSON.stringify(data.summary.pending));
console.log('position:', JSON.stringify(data.summary.position));
console.log('economics:', JSON.stringify(data.summary.economics));
console.log('stockLabels:', data.summary.stockLabels, 'asOfLabel:', data.summary.asOfLabel);

console.log('\nRECONCILIATION mismatches:');
const bad = data.reconciliation.filter(r => Math.abs(r.delta) > 0.01);
console.log(' total cells', data.reconciliation.length, 'mismatch', bad.length);
bad.forEach(r => console.log('  ', r.series, r.month, 'sheet', r.summary.toFixed(3), 'parsed', r.parsed.toFixed(3)));

console.log('\nSALES by register/month:');
for (const reg of ['labsa-sale','spent-sale']) {
  const rows = data.sales.filter(t=>t.register===reg);
  const byM = {};
  rows.forEach(t => { byM[t.month] = (byM[t.month]||0) + t.qty; });
  console.log(' ', reg, Object.entries(byM).map(([m,v])=>`${m}:${v.toFixed(2)}`).join(' '), '| value', (rows.reduce((a,t)=>a+t.gross,0)/1e7).toFixed(2), 'Cr');
}
console.log('\nPURCHASES by register/month:');
for (const reg of ['lab-purchase','acid-purchase','labsa-purchase']) {
  const rows = data.purchases.filter(t=>t.register===reg);
  const byM = {};
  rows.forEach(t => { byM[t.month] = (byM[t.month]||0) + t.qty; });
  console.log(' ', reg, Object.entries(byM).map(([m,v])=>`${m}:${v.toFixed(2)}`).join(' '), '| value', (rows.reduce((a,t)=>a+t.gross,0)/1e7).toFixed(2), 'Cr');
}
console.log('\nflags:', data.quality.map(q=>`[${q.severity}] ${q.area}: ${q.message}`).join('\n       '));
console.log('\nflagged rows:');
data.sales.concat(data.purchases).filter(t=>t.flags.length).slice(0,25).forEach(t=>console.log('  ', t.sheet, t.row, t.docNo, t.party, t.qty, 'gross', Math.round(t.gross), t.flags.join(',')));
console.log('\nreturns:', data.sales.filter(t=>t.isReturn).map(t=>`${t.sheet}!${t.row} ${t.party} ${t.qty}`).join(' | '));
console.log('\nSTOCK:', JSON.stringify(data.stock, null, 1).slice(0, 2600));
console.log('\nORDERS sample:', JSON.stringify(data.orders.slice(0,2)), 'pending total', data.orders.reduce((a,o)=>a+o.pending,0).toFixed(2), 'qty total', data.orders.reduce((a,o)=>a+o.qty,0).toFixed(2));
console.log('\nPROD months:', [...new Set(data.production.map(p=>p.month))].join(','), 'rows', data.production.length, 'labsa sum', data.production.reduce((a,p)=>a+p.labsa,0).toFixed(1));
console.log('\nDEBTORS total', data.debtors.reduce((a,d)=>a+d.overdueAmount,0).toLocaleString('en-IN'), 'rows', data.debtors.length);
console.log('\nTop LABSA customers:');
const byParty = {};
data.sales.filter(t=>t.register==='labsa-sale').forEach(t=>{ byParty[t.party] = (byParty[t.party]||0)+t.qty; });
Object.entries(byParty).sort((a,b)=>b[1]-a[1]).slice(0,12).forEach(([p,v])=>console.log('  ', p, v.toFixed(1)));
console.log('\nLABSA rate stats: monthly weighted basic rate');
const byMonth = {};
data.sales.filter(t=>t.register==='labsa-sale' && t.rate).forEach(t=>{ (byMonth[t.month] ||= []).push(t); });
Object.entries(byMonth).sort().forEach(([m,rows])=>{
  const q = rows.reduce((a,t)=>a+t.qty,0); const v = rows.reduce((a,t)=>a+t.basic,0);
  console.log('  ', m, 'qty', q.toFixed(1), 'weighted rate', Math.round(v/q).toLocaleString('en-IN'), 'rows', rows.length);
});
console.log('\nSKIPPED ROWS:', data.skippedRows.length);
data.skippedRows.slice(0,40).forEach(r=>console.log('  ', r));
