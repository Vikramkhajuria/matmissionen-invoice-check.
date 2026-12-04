// n8n Code node: "Build Stats formulas"
// Fills the Stats tab with formulas, only when it is still empty, so running setup again never doubles them.
// Everything is a formula, so it updates by itself when rows are added.
if ($input.all().some((i) => Object.keys(i.json).length)) return [];
// Each table is a QUERY that spills down and to the right, so it gets empty rows reserved below it.
const T = (q, empty) => `=IFERROR(QUERY(${q}),"${empty}")`;
const rows = [];
const add = (a, b = '') => rows.push({ 'Matmissionen statistics': a, 'Value': b });
const gap = (n) => { for (let i = 0; i < n; i++) add(''); };

add('OVERVIEW');
add('Shipments in the sheet', '=COUNTA(Transport!A2:A)');
add('Invoices', '=COUNTUNIQUE(Transport!M2:M)');
add('Total cost excl. VAT (SEK)', '=SUM(Transport!I2:I)');
add('Total cost incl. VAT (SEK)', '=SUM(Transport!J2:J)');
add('Pallets', '=SUM(Transport!G2:G)');
add('Hauling weight (kg)', '=SUM(Transport!H2:H)');
add('Average price per pallet (SEK)', '=IFERROR(ROUND(SUM(Transport!I2:I)/SUM(Transport!G2:G),2),"-")');
add('Average price per kg (SEK)', '=IFERROR(ROUND(SUMIFS(Transport!I2:I,Transport!H2:H,">0")/SUM(Transport!H2:H),2),"-")');
add('Documents handled', '=COUNTA(Log!E2:E)');
add('Documents that needed a person', '=COUNTA(Log!D2:D)-COUNTIF(Log!D2:D,"Not needed (all checks passed)")');
add('Mistakes found on invoices', '=COUNTIF(Mistakes!E2:E,"Yes")');
add('Reading problems (not the company\'s fault)', '=COUNTIF(Mistakes!E2:E,"No")');
gap(1);

add('COST PER FREIGHT COMPANY (Booked at)');
add(T(`Transport!A1:M,"select E, count(A), sum(G), sum(I), sum(I)/sum(G) where A is not null group by E order by sum(I) desc limit 15 label E 'Freight company', count(A) 'Shipments', sum(G) 'Pallets', sum(I) 'Cost excl. VAT (SEK)', sum(I)/sum(G) 'Per pallet (SEK)' format sum(I)/sum(G) '0.00'",1`, 'No shipments yet'));
gap(17);

add('COST PER DESTINATION (To)');
add(T(`Transport!A1:M,"select D, count(A), sum(G), sum(I), sum(I)/sum(G) where A is not null group by D order by sum(I) desc limit 15 label D 'Destination', count(A) 'Shipments', sum(G) 'Pallets', sum(I) 'Cost excl. VAT (SEK)', sum(I)/sum(G) 'Per pallet (SEK)' format sum(I)/sum(G) '0.00'",1`, 'No shipments yet'));
gap(17);

add('COST PER MONTH');
add(T(`Transport!A1:M,"select year(A), month(A)+1, count(A), sum(G), sum(I) where A is not null group by year(A), month(A)+1 order by year(A), month(A)+1 limit 24 label year(A) 'Year', month(A)+1 'Month', count(A) 'Shipments', sum(G) 'Pallets', sum(I) 'Cost excl. VAT (SEK)' format year(A) '0'",1`, 'No shipments yet'));
gap(26);

add('WHICH COMPANY MAKES THE MOST MISTAKES (only real invoice errors)');
add(T(`Mistakes!A1:H,"select B, count(D) where D is not null and E = 'Yes' group by B order by count(D) desc limit 15 label B 'Freight company', count(D) 'Mistakes'",1`, 'No mistakes recorded yet'));
gap(17);

add('KINDS OF MISTAKES');
add(T(`Mistakes!A1:H,"select D, E, count(D) where D is not null group by D, E order by count(D) desc label D 'Kind of mistake', E 'Invoice error?', count(D) 'Times'",1`, 'No mistakes recorded yet'));
gap(12);

add('MISTAKES PER COMPANY AND KIND (only real invoice errors)');
add(T(`Mistakes!A1:H,"select B, count(F) where D is not null and E = 'Yes' group by B pivot D label B 'Freight company'",1`, 'No mistakes recorded yet'));
gap(17);

return rows.map((json) => ({ json }));
