export function csvCell(value:unknown):string { let s=String(value??''); if(/^[\s]*[=+@-]/.test(s))s="'"+s; return `"${s.replaceAll('"','""')}"`; }
export function toCsv(rows:unknown[][]):string { return '\uFEFF'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n'); }
