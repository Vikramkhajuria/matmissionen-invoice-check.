// n8n Code node: "Detect file type"
// Works out what was uploaded so the Switch can send it down the right path.
const item = $input.first();
const binaries = item.binary || {};
const key = Object.keys(binaries)[0];
const file = key ? binaries[key] : null;
const pasted = String(item.json['Pasted text'] || '').trim();

let kind = 'none';
let sourceFile = null;
if (file) {
  sourceFile = file.fileName || 'uploaded file';
  const mime = String(file.mimeType || '').toLowerCase();
  const ext = String(sourceFile.split('.').pop() || '').toLowerCase();
  if (mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext)) kind = 'image';
  else if (mime === 'application/pdf' || ext === 'pdf') kind = 'pdf';
  else if (['xlsx', 'xls'].includes(ext) || mime.includes('spreadsheet') || mime.includes('excel')) kind = 'excel';
  else if (['csv', 'txt'].includes(ext) || mime.startsWith('text/')) kind = 'textfile';
  else kind = 'unsupported';
} else if (pasted) {
  kind = 'pasted';
  sourceFile = 'pasted text';
}

return [{
  json: { kind, source_file: sourceFile, text: kind === 'pasted' ? pasted : null },
  binary: file ? { data: file } : {},
}];
