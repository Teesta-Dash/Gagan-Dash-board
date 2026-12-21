import XLSX from 'xlsx';
import fs from 'fs';
const wb = XLSX.readFile('1797572732619_pwymrxap5.xls', { cellDates: true });
fs.mkdirSync('scripts/out', { recursive: true });
for (const name of wb.SheetNames) {
  const ws = wb.Sheets[name];
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: true });
  fs.writeFileSync(`scripts/out/${name.replace(/[^A-Za-z0-9]/g,'_')}.json`, JSON.stringify(rows, null, 0));
  console.log('---', name, 'rows', rows.length, 'merges', JSON.stringify((ws['!merges']||[]).map(m=>XLSX.utils.encode_range(m))).slice(0,600));
}
