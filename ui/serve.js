// Local stand-in for n8n: serves out/ and runs the Save step when the review page posts.
// Usage: node serve.js   (from ui-work, after node harness.js). Nothing is written anywhere.
const http = require('http');
const fs = require('fs');
const path = require('path');
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const out = path.join(__dirname, 'out');
const PAGES = { '/': 'review.html', '/form/matmissionen': 'review.html', '/webhook/matmissionen-review': 'review-queue.html' };
http.createServer(async (req, res) => {
  try {
    const u = req.url.split('?')[0];
    if (req.method === 'POST' && u === '/webhook/matmissionen-save') {
      let raw = '';
      for await (const c of req) raw += c;
      const body = Object.fromEntries(new URLSearchParams(raw));
      const r = await new AsyncFunction('$input', fs.readFileSync(path.join(out, 'apply-reviewer-fixes.js'), 'utf8'))({ first: () => ({ json: { body } }) });
      const j = r[0].json;
      console.log('SAVE rows:', j._nothing ? 0 : r.length, 'mistakes:', j._mistakes.length, 'queueId:', j._queueId, 'queueDone:', j._queueDone, 'log:', JSON.stringify(j._log));
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return res.end(j._savedHtml);
    }
    const f = path.join(out, PAGES[u] || path.basename(u));
    if (!fs.existsSync(f)) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'content-type': f.endsWith('.css') ? 'text/css' : 'text/html; charset=utf-8' });
    res.end(fs.readFileSync(f));
  } catch (e) { console.error(e); res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' }); res.end(String(e.message)); }
}).listen(8765, '127.0.0.1', () => console.log('http://127.0.0.1:8765/'));
