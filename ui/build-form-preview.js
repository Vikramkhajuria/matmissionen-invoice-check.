// Builds out/form.html: a local copy of the n8n form page with the new texts and CSS. Submitting goes to the local review page.
const fs = require('fs');
const P = JSON.parse(fs.readFileSync('out/upload-document.params.json', 'utf8'));
let h = fs.readFileSync('assets/live-form.html', 'utf8');
const once = (a, b) => { if (h.split(a).length !== 2) throw new Error('not once: ' + a); h = h.replace(a, () => b); };
const i = h.indexOf('<style>', h.indexOf('</style>')), j = h.indexOf('</style>', i);
h = h.slice(0, i) + '<style>\n' + P.options.customCss + h.slice(j);
h = h.replace(/<script>[\s\S]*?<\/script>/g, '');
h = h.split('Matmissionen: add a document').join(P.formTitle);
h = h.replace(/<p style="white-space: pre-line">[\s\S]*?<\/p>/, () => '<p style="white-space: pre-line">' + P.formDescription + '</p>');
const F = P.formFields.values;
h = h.replace(/<div class='form-group'>\s*<label class='form-label ' for='field-3'>[\s\S]*?<\/div>/, '').replace("<label class='form-label ' for='field-2'>", "<label class='form-label form-required' for='field-2'>");
F.forEach((f, n) => { h = h.replace(new RegExp("(for='field-" + n + "'>)[^<]*"), (m, a) => a + f.fieldLabel + ' '); });
h = h.replace('placeholder="So we know who added this document"', 'placeholder=""').replace('placeholder="Or paste the invoice text here"', 'placeholder=""');
h = h.replace(/(<\/svg><\/span>\s*)Read and check/, (m, a) => a + P.options.buttonLabel);
once('</body>', "<script>document.getElementById('n8n-form').addEventListener('submit',function(e){e.preventDefault();location.href='/review.html';});</script></body>");
fs.writeFileSync('out/form.html', h);
console.log('form.html', h.length);
