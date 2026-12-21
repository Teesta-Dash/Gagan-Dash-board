import XLSX from 'xlsx';
const wb = XLSX.readFile('1797572732619_pwymrxap5.xls', { cellDates: true });
const dump = (sheet, r1, r2) => {
  const ws = wb.Sheets[sheet];
  console.log('\n==', sheet, r1, '-', r2);
  for (let r = r1 - 1; r <= r2 - 1; r++) {
    const parts = [];
    for (let c = 0; c <= 26; c++) {
      const cell = ws[XLSX.utils.encode_cell({ r, c })];
      if (!cell || cell.v === null || cell.v === '') continue;
      let v = cell.v; if (v instanceof Date) v = v.toISOString().slice(0, 10);
      parts.push(`${XLSX.utils.encode_col(c)}=${typeof v === 'number' ? Math.round(v * 1000) / 1000 : JSON.stringify(v)}`);
    }
    if (parts.length) console.log(String(r + 1).padStart(3), parts.join(' '));
  }
};
dump('ACID 98%', 41, 54);
dump('ACID 98%', 59, 84);
dump('LABSA PURCHASE', 1, 20);
dump('LAB', 125, 155);
dump('Orders', 84, 100);
