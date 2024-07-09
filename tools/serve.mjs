import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, sep } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const site = resolve(root, process.env.LEXIFOLD_SITE ?? '.');
const content = {
  '.html': 'text/html', '.css': 'text/css', '.mjs': 'text/javascript', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.md': 'text/plain', '.txt': 'text/plain',
};
const port = Number(process.env.PORT ?? 4173);
const server = createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, 'http://localhost').pathname;
    const allowed = /^\/(?:web|src|data|evidence|docs)\/[a-zA-Z0-9_./-]+$/;
    const relative = pathname === '/' ? '/web/index.html' : pathname;
    if (!allowed.test(relative) || relative.split('/').some(part => part.startsWith('.'))) throw Error();
    const file = resolve(site, '.' + relative);
    if (!file.startsWith(site + sep)) throw Error();
    const info = await stat(file);
    if (!info.isFile() || !['GET', 'HEAD'].includes(request.method)) throw Error();
    const mime = content[file.slice(file.lastIndexOf('.'))];
    if (!mime) throw Error();
    response.writeHead(200, { 'Content-Type': mime, 'Content-Length': info.size,
      'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'",
      'Service-Worker-Allowed': '/' });
    if (request.method === 'HEAD') response.end();
    else createReadStream(file).on('error', () => response.destroy()).pipe(response);
  } catch {
    response.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
  }
});
server.listen(port, '127.0.0.1', () => console.log(`Lexifold http://127.0.0.1:${server.address().port}`));
