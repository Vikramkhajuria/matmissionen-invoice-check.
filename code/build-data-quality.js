// n8n Code node: "Build Data quality"
// Fills the "Data quality" tab when it is empty. Left: per freight company, how many shipments were correct, how many had
// invoice errors and how many had missing information. Right: the same for all shipments together (the pie chart reads it).
// All formulas, so it updates by itself. A shipment counts once, however many problems it had.
if ($input.all().some((i) => Object.keys(i.json).length)) return [];
const N = 15; // rows kept free for the company list
const none = 'Nothing recorded yet';
const ship = (cond) => `IFERROR(ROWS(UNIQUE(FILTER(Mistakes!A$2:A&"|"&Mistakes!C$2:C,${cond}))),0)`;
const companies = `=ARRAYFORMULA(IFERROR(LET(t,IF(Transport!E2:E<>"",Transport!E2:E,IF(Transport!A2:A<>"","Not on the invoice","")),` +
  `all,{t;Mistakes!B2:B},SORT(UNIQUE(FILTER(all,all<>"")))),"${none}"))`;
const rows = [];
for (let r = 2; r <= N + 1; r++) {
  const skip = `OR(A${r}="",A${r}="${none}")`;
  const shipments = `IF(A${r}="Not on the invoice",COUNTIFS(Transport!A$2:A,"<>",Transport!E$2:E,""),COUNTIF(Transport!E$2:E,A${r}))`;
  rows.push({
    'Freight company': r === 2 ? companies : '',
    'Shipments': `=IF(${skip},"",${shipments})`,
    'Correct': `=IF(${skip},"",MAX(0,B${r}-${ship(`Mistakes!B$2:B=A${r},Mistakes!C$2:C<>""`)}))`,
    'With invoice errors': `=IF(${skip},"",${ship(`Mistakes!B$2:B=A${r},Mistakes!E$2:E="Yes"`)})`,
    'With missing information': `=IF(${skip},"",${ship(`Mistakes!B$2:B=A${r},Mistakes!D$2:D="Missing information"`)})`,
    'Correct share': `=IF(OR(${skip},B${r}=0),"",SPARKLINE({C${r},B${r}-C${r}},{"charttype","bar";"max",B${r};"color1","#2F6B45";"color2","#F2A20D"}))`,
    '% correct': `=IF(OR(${skip},B${r}=0),"",TEXT(C${r}/B${r},"0%"))`,
    'All shipments': r === 2 ? 'Correct' : r === 3 ? 'With invoice errors' : r === 4 ? 'Only missing or unclear information' : '',
    'Number': r === 2 ? `=MAX(0,COUNTA(Transport!A2:A)-${ship('Mistakes!C$2:C<>""')})`
      : r === 3 ? `=${ship('Mistakes!E$2:E="Yes"')}`
      : r === 4 ? `=MAX(0,${ship('Mistakes!C$2:C<>""')}-I3)` : '',
  });
}
return rows.map((json) => ({ json }));
