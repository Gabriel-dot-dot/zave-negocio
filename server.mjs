import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const pages = new Map([['/', 'index.html'], ['/proyecciones/', 'proyecciones/index.html']]);
const files = new Set([
  'index.html', 'styles.css', 'business-layout.css', 'app.mjs', 'business-view.mjs', 'business.mjs',
  'proyecciones/index.html', 'proyecciones/styles.css', 'proyecciones/panel.mjs', 'proyecciones/forecast.mjs',
]);
const types = { html: 'text/html', css: 'text/css', mjs: 'text/javascript' };
const port = Number(process.env.ZAVE_NEGOCIO_PORT ?? 4180);

createServer(async (request, response) => {
  if (!['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  const path = request.url.split('?')[0];
  if (path === '/proyecciones') {
    response.writeHead(308, { Location: '/proyecciones/' }).end();
    return;
  }
  const file = pages.get(path) ?? path.slice(1);
  if (!files.has(file)) {
    response.writeHead(404).end();
    return;
  }
  try {
    const body = await readFile(new URL(file, import.meta.url));
    response.writeHead(200, {
      'Content-Type': types[file.split('.').at(-1)] + '; charset=utf-8',
      'Content-Length': body.byteLength,
      'X-Content-Type-Options': 'nosniff',
    });
    response.end(request.method === 'HEAD' ? undefined : body);
  } catch (error) {
    console.error(error);
    response.writeHead(500).end();
  }
}).listen(port, '127.0.0.1', () => console.log(`Zave Negocio · http://127.0.0.1:${port}`));
