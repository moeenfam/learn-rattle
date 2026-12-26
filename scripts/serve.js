// Shows the course on this computer: npm start
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.gz': 'application/gzip' };
const PUBLIC = /^\/(index\.html|favicon\.svg|checker\/(antt\.wasm\.gz|library\.json\.gz|LICENSE|NOTICE))$/;

export const server = createServer(async (request, response) => {
  const name = new URL(request.url, 'http://localhost').pathname.replace(/^\/$/, '/index.html');
  if (!PUBLIC.test(name)) { response.writeHead(404).end('Not found'); return; }
  const body = await readFile(path.join(root, name)).catch(() => null);
  if (!body) { response.writeHead(404).end('Not found'); return; }
  response.writeHead(200, { 'Content-Type': TYPES[path.extname(name)] ?? 'text/plain; charset=utf-8', 'Content-Length': body.length }).end(body);
});
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 4180);
  server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is in use. Try PORT=${port + 1} npm start` : e.message); process.exit(1); });
  server.listen(port, '127.0.0.1', () => console.log(`Open http://localhost:${port}`));
}
