#!/usr/bin/env node
/*
 * Проверки встроенного сервера (node server.js).
 * Не трогает браузерные тесты: запустите отдельно —
 *
 *   node tests/server_test.mjs
 */
import { createRequire } from 'node:module';
import http from 'node:http';

const require = createRequire(import.meta.url);
const { server, parseArgs, resolveFile, ROOT } = require('../server.js');

let ok = 0;
const fails = [];
const check = (name, cond, extra = '') => {
  if (cond) { ok++; console.log(`  ✓ ${name}`); }
  else { fails.push(name); console.log(`  ✗ ${name}${extra ? ` — ${extra}` : ''}`); }
};

const range = (a, b) => a >= b;

// ------------------------------------------------------------------ аргументы
console.log('\nАргументы командной строки');
check('по умолчанию порт 8080 и 127.0.0.1', (() => {
  const a = parseArgs(['node', 'server.js']);
  return a.port === 8080 && a.host === '127.0.0.1' && a.open === true;
})());
check('--port 9000', parseArgs(['node', 's', '--port', '9000']).port === 9000);
check('--port=9000', parseArgs(['node', 's', '--port=9000']).port === 9000);
check('голое число как порт', parseArgs(['node', 's', '9100']).port === 9100);
check('--no-open выключает браузер', parseArgs(['node', 's', '--no-open']).open === false);
check('--host 0.0.0.0', parseArgs(['node', 's', '--host', '0.0.0.0']).host === '0.0.0.0');
check('мусорный порт откатывается на 8080', parseArgs(['node', 's', '--port', 'типа']).port === 8080);
check('порт 70000 откатывается на 8080', parseArgs(['node', 's', '--port', '70000']).port === 8080);

// ------------------------------------------------------------------ файлы
console.log('\nОтдача файлов');
const root = await resolveFile('/');
check('корень отдаёт index.html', Boolean(root && root.file.endsWith('index.html')), String(root && root.file));
const js = await resolveFile('/js/parts.js');
check('js/parts.js найден', Boolean(js && js.stat.size > 10000));
check('вложенный путь js/../index.html разрешён внутрь корня',
  Boolean(await resolveFile('/js/../index.html')));
const up = await resolveFile('/../server.js');
check('«..» в начале не выводит за папку (схлопывается в корень)',
  up !== null && up.file === `${ROOT}/server.js`, String(up && up.file));
check('кодированный ../ заблокирован', (await resolveFile('/..%2f..%2fetc/passwd')) === null);
check('нулевой байт заблокирован', (await resolveFile('/index.html%00.png')) === null);
check('несуществующий файл — null', (await resolveFile('/nope.js')) === null);
check('битый процентный код — null', (await resolveFile('/%zz')) === null);

// ------------------------------------------------------------------ по HTTP
console.log('\nHTTP');
const port = 8099;
await new Promise((res, rej) => {
  server.once('error', rej);
  server.listen(port, '127.0.0.1', res);
});

const get = (path, opts = {}) => new Promise((resolve, reject) => {
  const req = http.request({ host: '127.0.0.1', port, path, method: opts.method || 'GET', headers: opts.headers || {} },
    (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
  req.on('error', reject);
  req.end();
});

const idx = await get('/');
check('GET / → 200', idx.status === 200);
check('тип text/html; charset=utf-8', /text\/html; charset=utf-8/.test(idx.headers['content-type']), idx.headers['content-type']);
check('страница — это симулятор', idx.body.toString('utf8').includes('RoboSim'));
const partsJs = await get('/js/parts.js');
check('GET /js/parts.js → 200 и text/javascript', partsJs.status === 200
  && /text\/javascript/.test(partsJs.headers['content-type']));
const css = await get('/styles.css');
check('GET /styles.css → 200 и text/css', css.status === 200 && /text\/css/.test(css.headers['content-type']));
check('404 на отсутствующий файл', (await get('/nope.js')).status === 404);
check('404 на выход из папки', (await get('/..%2f..%2fetc/passwd')).status === 404);
check('405 на POST', (await get('/', { method: 'POST' })).status === 405);
const head = await get('/', { method: 'HEAD' });
check('HEAD / → 200 без тела', head.status === 200 && head.body.length === 0);
check('есть ETag', Boolean(idx.headers.etag));
const cached = await get('/', { headers: { 'If-None-Match': idx.headers.etag } });
check('повторный запрос → 304', cached.status === 304);
check('Cache-Control: no-cache (правки видно сразу)', idx.headers['cache-control'] === 'no-cache');
check('X-Content-Type-Options: nosniff', idx.headers['x-content-type-options'] === 'nosniff');
check('Content-Length совпадает с телом', Number(idx.headers['content-length']) === idx.body.length);
check('размер index.html правдоподобный', range(idx.body.length, 5000));

await new Promise((r) => server.close(r));

console.log(`\nИтого: ${ok} ок, ${fails.length} провалено`);
if (fails.length) {
  console.log(`Провалились: ${fails.join(', ')}`);
  process.exit(1);
}
