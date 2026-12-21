import { parseWorkbook } from './out/parse.bundle.mjs';
import fs from 'fs';
const buf = fs.readFileSync('1797572732619_pwymrxap5.xls');
const d = parseWorkbook(buf.buffer.slice(buf.byteOffset, buf.byteOffset+buf.byteLength), 't.xls');
console.log('ACID rows parsed:', d.purchases.filter(t=>t.register==='acid-purchase').length);
d.purchases.filter(t=>t.register==='acid-purchase' && t.month==='2026-11').forEach(t=>console.log(t.row, t.docNo, t.movement, t.qty, t.dateRaw));
console.log('--- spent nov');
d.sales.filter(t=>t.register==='spent-sale' && t.month==='2026-11').forEach(t=>console.log(t.row, t.docNo, t.party, t.qty, t.dateRaw));
