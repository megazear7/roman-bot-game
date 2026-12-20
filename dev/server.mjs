import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../docs/', import.meta.url));
const devRoot = fileURLToPath(new URL('./', import.meta.url));
const devFiles = new Set(['desk.js', 'desk.css', 'campaign.js', 'shortcuts.js']);
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png',
  '.gif': 'image/gif', '.svg': 'image/svg+xml', '.mp4': 'video/mp4',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
};
const gamePage = (await readFile(new URL('../docs/index.html', import.meta.url), 'utf8'))
  .replace(/^.*rel="manifest".*\r?\n/m, '')
  .replace('src="./js/main.js"', 'src="./frame.js"');

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' }).end(body);
}

function byteRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2])) return;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  if (start <= end && start < size) return { start, end };
}

async function serveFile(req, res, base, relativePath) {
  const file = resolve(base, relativePath);
  if (!file.startsWith(resolve(base) + sep)) return send(res, 404, 'Not found');
  const type = types[extname(file)];
  if (!type) return send(res, 404, 'Not found');
  const info = await stat(file).catch(() => null);
  if (!info?.isFile()) return send(res, 404, 'Not found');
  res.setHeader('Content-Type', type);
  const asset = relativePath.startsWith('assets/');
  res.setHeader('Cache-Control', asset ? 'private, no-cache' : 'no-store');
  if (asset) {
    const etag = '"' + info.size + '-' + info.mtimeMs + '"';
    res.setHeader('ETag', etag);
    if (req.headers['if-none-match'] === etag && !req.headers.range) return res.writeHead(304).end();
  }
  res.setHeader('Accept-Ranges', 'bytes');
  let range;
  if (req.headers.range) {
    range = byteRange(req.headers.range, info.size);
    if (!range) return res.writeHead(416, { 'Content-Range': 'bytes */' + info.size }).end();
    res.setHeader('Content-Range', `bytes ${range.start}-${range.end}/${info.size}`);
  }
  res.setHeader('Content-Length', range ? range.end - range.start + 1 : info.size);
  res.writeHead(range ? 206 : 200);
  if (req.method === 'HEAD') return res.end();
  const stream = createReadStream(file, range);
  res.on('close', () => stream.destroy());
  stream.on('error', () => res.destroy());
  stream.pipe(res);
}

const port = Number(process.env.PLAYTEST_PORT ?? 8124);
const server = createServer(async (req, res) => {
  const boundPort = server.address().port;
  if (![`localhost:${boundPort}`, `127.0.0.1:${boundPort}`].includes(req.headers.host)) {
    return send(res, 403, 'The playtest server requires a localhost address.');
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  if (!['GET', 'HEAD'].includes(req.method)) return send(res, 405, 'Method not allowed');

  try {
    const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (path === '/') return await serveFile(req, res, devRoot, 'index.html');
    if (path === '/docs/') {
      res.writeHead(200, { 'Content-Type': types['.html'], 'Cache-Control': 'no-store' });
      return res.end(req.method === 'HEAD' ? undefined : gamePage);
    }
    if (path === '/docs/frame.js') return await serveFile(req, res, devRoot, 'frame.js');
    if (path.startsWith('/dev/') && devFiles.has(path.slice(5))) {
      return await serveFile(req, res, devRoot, path.slice(5));
    }
    if (path === '/docs/style.css' || /^\/docs\/(js|assets|icons)\//.test(path)) {
      return await serveFile(req, res, root, path.slice(6));
    }
    send(res, 404, 'Not found');
  } catch {
    if (res.headersSent) res.destroy();
    else send(res, 400, 'Invalid request');
  }
});
server.listen(port, '127.0.0.1', () => {
  console.log(`Last Legionary playtest at http://127.0.0.1:${server.address().port}/`);
});
