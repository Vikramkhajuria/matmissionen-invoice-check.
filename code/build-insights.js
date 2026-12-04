// n8n Code node: "Build Insights"
// Fills the "Insights" tab when it is empty: short sentences about costs, worked out by formulas from the
// Transport and Mistakes tabs. No AI, so nothing is guessed, and the sentences update by themselves.
if ($input.all().some((i) => Object.keys(i.json).length)) return [];
const H = 'Insights (updated automatically from the sheet)';
const month = `LET(d,Transport!A2:A,p,Transport!G2:G,c,Transport!I2:I,last,EOMONTH(MAX(d),-1)+1,prev,EOMONTH(MAX(d),-2)+1,nxt,EOMONTH(last,0)+1,` +
  `n,COUNTIFS(d,">="&last,d,"<"&nxt),cost,SUMIFS(c,d,">="&last,d,"<"&nxt),pal,SUMIFS(p,d,">="&last,d,"<"&nxt),` +
  `pcost,SUMIFS(c,d,">="&prev,d,"<"&last),ppal,SUMIFS(p,d,">="&prev,d,"<"&last),` +
  `ppp,IF(pal>0,cost/pal,0),old,IF(ppal>0,pcost/ppal,0),` +
  `TEXT(last,"mmmm yyyy")&": "&n&" shipments, "&TEXT(cost,"0")&" SEK in total"&IF(ppp>0,", "&TEXT(ppp,"0")&" SEK per pallet","")&` +
  `IF(OR(ppp=0,old=0),". There is no earlier month to compare with yet.",` +
  `IF(ROUND(ppp)>ROUND(old),", which is "&TEXT(ppp/old-1,"0%")&" more per pallet than in "&TEXT(prev,"mmmm")&".",` +
  `IF(ROUND(ppp)<ROUND(old),", which is "&TEXT(1-ppp/old,"0%")&" less per pallet than in "&TEXT(prev,"mmmm")&".",", the same per pallet as in "&TEXT(prev,"mmmm")&"."))))`;
const ranked = (col, order, what) => `LET(t,QUERY(Transport!A1:M,"select ${col}, sum(I)/sum(G) where ${col} != '' and G > 0 group by ${col} order by sum(I)/sum(G) ${order} limit 1",1),` +
  `"${what} "&INDEX(t,2,1)&", "&TEXT(INDEX(t,2,2),"0")&" SEK per pallet on average.")`;
const f = (body, empty) => `=IFERROR(${body},"${empty}")`;
const rows = [
  f(month, 'No shipments in the sheet yet.'),
  f(ranked('E', 'desc', 'Most expensive freight company per pallet:'), 'Not enough shipments yet to compare freight companies.'),
  f(ranked('E', 'asc', 'Cheapest freight company per pallet:'), 'Not enough shipments yet to compare freight companies.'),
  f(ranked('D', 'desc', 'Most expensive destination per pallet:'), 'Not enough shipments yet to compare destinations.'),
  f(`LET(t,QUERY(Mistakes!A1:H,"select B, count(D) where E = 'Yes' group by B order by count(D) desc limit 1",1),"Most invoice mistakes so far: "&INDEX(t,2,1)&" ("&INDEX(t,2,2)&"). See the Data quality tab.")`, 'No invoice mistakes found so far.'),
  '',
  'These sentences are worked out by formulas from the Transport and Mistakes tabs, never by AI.',
];
return rows.map((v) => ({ json: { [H]: v } }));
