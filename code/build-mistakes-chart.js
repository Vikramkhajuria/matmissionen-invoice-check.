// n8n Code node: "Build Mistakes chart"
// Fills the "Mistakes chart" tab when it is empty: which freight company makes the most real invoice mistakes,
// and which kinds of mistakes happen most, each with a bar drawn in the cell. All formulas, so it updates by itself.
if ($input.all().some((i) => Object.keys(i.json).length)) return [];
const N = 15; // rows kept free for each list
const bar = (col, r, color) => `=IF(${col}${r}="","",SPARKLINE(${col}${r},{"charttype","bar";"max",MAX(${col}$2:${col}$${N + 1});"color1","${color}"}))`;
const list = (what) => `=IFERROR(QUERY(Mistakes!A1:H,"select ${what}, count(D) where D is not null and E = 'Yes' group by ${what} order by count(D) desc limit ${N} label ${what} '', count(D) ''",1),"No invoice mistakes yet")`;
const rows = [];
for (let r = 2; r <= N + 1; r++) {
  rows.push({
    'Freight company': r === 2 ? list('B') : '',
    'Mistakes': '',
    'Mistakes (chart)': bar('B', r, '#F2A20D'),
    'Kind of mistake': r === 2 ? list('D') : '',
    'Times': '',
    'Times (chart)': bar('E', r, '#006F9B'),
  });
}
return rows.map((json) => ({ json }));
