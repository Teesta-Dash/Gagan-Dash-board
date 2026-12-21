import XLSX from 'xlsx';
const wb = XLSX.readFile('1797572732619_pwymrxap5.xls', { cellDates: true, cellFormula: true });
const show = (name, maxRow=200) => {
  const ws = wb.Sheets[name];
  const ref = XLSX.utils.decode_range(ws['!ref']);
  console.log('\n=====', name);
  for (let r = ref.s.r; r <= Math.min(ref.e.r, maxRow); r++) {
    const parts = [];
    for (let c = ref.s.c; c <= ref.e.c; c++) {
      const cell = ws[XLSX.utils.encode_cell({r, c})];
      if (!cell) continue;
      let v = cell.v;
      if (v instanceof Date) v = v.toISOString().slice(0,10);
      parts.push(`${XLSX.utils.encode_col(c)}${r+1}=${typeof v === 'number' ? Math.round(v*1000)/1000 : JSON.stringify(v)}${cell.f ? ' {'+cell.f+'}' : ''}`);
    }
    if (parts.length) console.log(parts.join('  '));
  }
};
show('Summary');
