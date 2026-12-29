/*
 * A small stand-in for a Free4Talk room, for testing on this computer:
 *   node dev/server.mjs   then open http://localhost:3456/
 * Add ?people=3 for more people.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain',
};
const pages = { '/': 'dev/room.html', '/external-app-client.html': 'dev/name.html' };

http
  .createServer((req, res) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    const file = path.join(
      root,
      pages[pathname] ?? (pathname.endsWith('/') ? `${pathname}index.html` : pathname),
    );
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile())
      return res.writeHead(404).end('Not found');
    res.writeHead(200, {
      'Content-Type': `${TYPES[path.extname(file)] ?? 'application/octet-stream'}; charset=utf-8`,
      'Cache-Control': 'no-store',
    });
    fs.createReadStream(file).pipe(res);
  })
  .listen(3456, '127.0.0.1', () => console.log('Test room: http://localhost:3456/'));
