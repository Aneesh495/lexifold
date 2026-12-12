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
const portText = process.env.PORT ?? '4173';
const port = Number(portText);
if (!/^\d+$/.test(portText) || !Number.isInteger(port) || port < 0 || port > 65535) {
  console.error(`Invalid PORT ${JSON.stringify(portText)}: expected an integer from 0 to 65535.`);
  process.exit(1);
}
const mount = process.env.LEXIFOLD_MOUNT ?? '';
if (mount && !/^\/[a-zA-Z0-9_-]+$/.test(mount)) {
  console.error('Invalid LEXIFOLD_MOUNT ' + JSON.stringify(mount) + ': use one path segment such as /lexifold.');
  process.exit(1);
}
const server = createServer(async (request, response) => {
  try {
    const urlPath = new URL(request.url, 'http://localhost').pathname;
    if (!urlPath.startsWith(mount + '/')) throw Error();
    const pathname = urlPath.slice(mount.length);
    const allowed = /^\/(?:web|src|data|evidence|docs)\/[a-zA-Z0-9_./-]+$/;
    const built = Boolean(process.env.LEXIFOLD_SITE);
    const index = built ? '/index.html' : '/web/index.html';
    const worker = built ? '/sw.mjs' : '/web/sw.mjs';
    const relative = pathname === '/' ? index : pathname === '/sw.mjs' ? worker : pathname;
    if (relative !== index && relative !== worker
        && (!allowed.test(relative) || relative.split('/').some(part => part.startsWith('.')))) throw Error();
    const file = resolve(site, '.' + relative);
    if (!file.startsWith(site + sep)) throw Error();
    const info = await stat(file);
    if (!info.isFile() || !['GET', 'HEAD'].includes(request.method)) throw Error();
    const mime = content[file.slice(file.lastIndexOf('.'))];
    if (!mime) throw Error();
    response.writeHead(200, { 'Content-Type': mime, 'Content-Length': info.size,
      'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'",
      'Service-Worker-Allowed': mount + '/' });
    if (request.method === 'HEAD') response.end();
    else createReadStream(file).on('error', () => response.destroy()).pipe(response);
  } catch {
    response.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
  }
});
server.listen(port, '127.0.0.1', () => console.log(`Lexifold http://127.0.0.1:${server.address().port}${mount}/`));
