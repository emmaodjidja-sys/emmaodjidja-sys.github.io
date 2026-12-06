// Static file server for local preview and for the browser tests.
// It serves the repository root, so the tracker is at /praxis/financing/ and its links to the other PRAXIS pages work.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(HERE, '../../..');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.bin': 'application/octet-stream', '.pdf': 'application/pdf',
  '.mp4': 'video/mp4', '.vtt': 'text/vtt; charset=utf-8', '.mp3': 'audio/mpeg'
};

// port 0 picks a free port. The server listens on 127.0.0.1 only; open it as http://localhost:<port>/.
export function startServer({ root = REPO_ROOT, port = 0 } = {}) {
  const base = path.resolve(root);
  const server = http.createServer((req, res) => {
    let rel;
    try { rel = decodeURIComponent(new URL(req.url, 'http://x').pathname); }
    catch { res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Bad request'); return; }
    let file = path.resolve(base, '.' + rel);
    if (file !== base && !file.startsWith(base + path.sep)) { res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Forbidden'); return; }
    fs.stat(file, (err, st) => {
      if (!err && st.isDirectory()) {
        if (!rel.endsWith('/')) { res.writeHead(301, { Location: rel + '/' }).end(); return; }
        file = path.join(file, 'index.html');
      }
      fs.readFile(file, (readErr, buf) => {
        if (readErr) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found'); return; }
        const head = { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store', 'Accept-Ranges': 'bytes' };
        // a browser asks for a film in parts, and seeks in it by byte range, as the host of the site lets it
        const part = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
        if (part && (part[1] || part[2])) {
          const from = part[1] ? +part[1] : Math.max(0, buf.length - +part[2]), to = part[1] && part[2] ? Math.min(+part[2], buf.length - 1) : buf.length - 1;
          if (from > to || from >= buf.length) { res.writeHead(416, { 'Content-Range': 'bytes */' + buf.length }).end(); return; }
          res.writeHead(206, { ...head, 'Content-Range': `bytes ${from}-${to}/${buf.length}` });
          res.end(buf.subarray(from, to + 1));
          return;
        }
        res.writeHead(200, head);
        res.end(buf);
      });
    });
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      const p = server.address().port;
      resolve({
        port: p,
        origin: `http://localhost:${p}`,
        url: `http://localhost:${p}/praxis/financing/`,
        close: () => new Promise(done => { server.closeAllConnections?.(); server.close(() => done()); })
      });
    });
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--port');
  const s = await startServer({ port: i > 0 ? Number(process.argv[i + 1]) : 8765 });
  console.log('Serving ' + REPO_ROOT);
  console.log('Tracker: ' + s.url);
}
