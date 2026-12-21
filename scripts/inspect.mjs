import XLSX from 'xlsx';
const wb = XLSX.readFile('1797572732619_pwymrxap5.xls', { cellDates: true, cellNF: true, cellStyles: false });
console.log('SHEETS:', JSON.stringify(wb.SheetNames));
for (const name of wb.SheetNames) {
  const ws = wb.Sheets[name];
  console.log('\n===== SHEET:', name, '| ref:', ws['!ref'], '| merges:', (ws['!merges']||[]).length, '| cols:', JSON.stringify(ws['!cols']||[]).slice(0,300));
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: false });
  console.log('rowcount', rows.length);
  rows.slice(0, 45).forEach((r, i) => console.log(i, JSON.stringify(r).slice(0, 400)));
}
