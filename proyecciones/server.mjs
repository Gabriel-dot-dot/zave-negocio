import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const files = new Map([
  ['/', ['index.html', 'text/html']],
  ['/panel.mjs', ['panel.mjs', 'text/javascript']],
  ['/forecast.mjs', ['forecast.mjs', 'text/javascript']],
  ['/business.mjs', ['../business.mjs', 'text/javascript']],
  ['/styles.css', ['styles.css', 'text/css']],
]);
const port = Number(process.env.PROYECCIONES_PORT ?? 4175);

createServer(async (request, response) => {
  if (!['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  const file = files.get(request.url.split('?')[0]);
  if (!file) {
    response.writeHead(404).end();
    return;
  }
  try {
    const [path, type] = file;
    const data = await readFile(new URL(path, import.meta.url));
    response.writeHead(200, {
      'Content-Type': type + '; charset=utf-8',
      'Content-Length': data.length,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    response.end(request.method === 'HEAD' ? undefined : data);
  } catch (error) {
    console.error(error);
    response.writeHead(500).end();
  }
}).listen(port, '127.0.0.1', () => console.log('Proyecciones · http://127.0.0.1:' + port));
