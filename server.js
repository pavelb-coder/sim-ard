#!/usr/bin/env node
/*
 * RoboSim — встроенный сервер (без зависимостей).
 *
 *   node server.js                 # порт 8080 (если занят — следующий свободный)
 *   node server.js --port 9000     # свой порт
 *   node server.js --no-open       # не открывать браузер
 *   node server.js --host 0.0.0.0  # пустить в локальную сеть (по умолчанию только этот компьютер)
 *
 * Этот же файл — точка входа для сборки robosim-server.exe (см. tools/build-exe.sh):
 * внутри exe страницы лежат в снапшоте, а рядом с exe их можно править как обычно.
 */
'use strict';

const http = require('http');
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const APP = 'RoboSim';
const VERSION = '1.0.12';

// ------------------------------------------------------------------ аргументы
function parseArgs(argv) {
  const out = { port: 8080, host: '127.0.0.1', open: true };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    const next = () => (i + 1 < argv.length ? argv[++i] : '');
    if (a === '--port' || a === '-p') out.port = Number(next());
    else if (a.startsWith('--port=')) out.port = Number(a.slice(7));
    else if (a === '--host') out.host = next() || out.host;
    else if (a.startsWith('--host=')) out.host = a.slice(7) || out.host;
    else if (a === '--no-open') out.open = false;
    else if (a === '--open') out.open = true;
    else if (a === '--help' || a === '-h') out.help = true;
    else if (/^\d+$/.test(a)) out.port = Number(a);
  }
  if (!Number.isFinite(out.port) || out.port < 1 || out.port > 65535) out.port = 8080;
  return out;
}

const HELP = `
${APP} ${VERSION} — локальный сервер симулятора

  robosim-server                 запуск на порту 8080 и открыть браузер
  robosim-server 9000            другой порт
  robosim-server --port 9000     то же самое
  robosim-server --no-open       не открывать браузер
  robosim-server --host 0.0.0.0  доступ из локальной сети (по умолчанию 127.0.0.1)
  robosim-server --help          эта справка

Остановить: Ctrl+C или просто закрыть окно. Ничего устанавливать не нужно.
`;

// ------------------------------------------------------- где лежат страницы
// 1) рядом с программой (портативная папка — файлы можно править);
// 2) внутри exe/снапшота (одиночный файл).
function siteRoot() {
  const here = path.dirname(process.execPath);
  const sub = ['robo', 'sim'].join('');   // склейка, чтобы pkg не искал папку при сборке
  const candidates = [
    path.join(here, sub),                 // exe + подпапка robosim
    here,                                 // exe рядом с index.html
    __dirname,                            // node server.js
    path.join(__dirname, sub),
  ];
  for (const dir of candidates) {
    try {
      if (fs.existsSync(path.join(dir, 'index.html'))) return dir;
    } catch { /* нет доступа — пробуем следующий */ }
  }
  return __dirname;
}

const ROOT = siteRoot();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.wasm': 'application/wasm',
  '.ino': 'text/plain; charset=utf-8',
  '.hex': 'text/plain; charset=utf-8',
};

// ------------------------------------------------------------------ отдача
async function resolveFile(urlPath) {
  // отсекаем «../» и нулевые байты, декодируем %20 и т.п.
  let clean;
  try {
    clean = decodeURIComponent(urlPath.split('?')[0].split('#')[0]);
  } catch {
    return null; // битый процентный код
  }
  if (clean.includes('\0')) return null;
  const rel = path.normalize(clean).replace(/^([/\\])+/, '');
  const abs = path.resolve(ROOT, rel);
  const rootAbs = path.resolve(ROOT);
  if (abs !== rootAbs && !abs.startsWith(rootAbs + path.sep)) return null; // выход за корень
  let st;
  try {
    st = await fsp.stat(abs);
  } catch {
    return null;
  }
  if (st.isDirectory()) {
    const idx = path.join(abs, 'index.html');
    try {
      const st2 = await fsp.stat(idx);
      return { file: idx, stat: st2 };
    } catch {
      return null;
    }
  }
  return { file: abs, stat: st };
}

function send(res, code, body, headers = {}) {
  res.writeHead(code, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  const started = Date.now();
  let code = 200;
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      code = 405;
      return send(res, 405, 'Только GET и HEAD\n', { Allow: 'GET, HEAD' });
    }
    const target = await resolveFile(req.url || '/');
    if (!target) {
      code = 404;
      return send(res, 404, `404 — нет файла: ${(req.url || '').slice(0, 200)}\n`);
    }
    const ext = path.extname(target.file).toLowerCase();
    const etag = `W/"${target.stat.size.toString(16)}-${Math.floor(target.stat.mtimeMs).toString(16)}"`;
    if (req.headers['if-none-match'] === etag) {
      code = 304;
      res.writeHead(304, { ETag: etag, 'Cache-Control': 'no-cache' });
      return res.end();
    }
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': target.stat.size,
      'Cache-Control': 'no-cache', // правки видно сразу после F5
      ETag: etag,
      'X-Content-Type-Options': 'nosniff',
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(target.file).on('error', () => res.destroy()).pipe(res);
  } catch (err) {
    code = 500;
    if (!res.headersSent) send(res, 500, `500 — ${err.message}\n`);
    else res.destroy();
  } finally {
    log(`${req.method} ${req.url} → ${code} (${Date.now() - started} мс)`);
  }
});

let verbose = !process.env.ROBOSIM_QUIET;
function log(line) {
  if (!verbose) return;
  const t = new Date().toLocaleTimeString('ru-RU');
  console.log(`  ${t}  ${line}`);
}

// ------------------------------------------------------------ открыть браузер
function openBrowser(url) {
  const cmd =
    process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] :
    process.platform === 'darwin' ? ['open', [url]] :
    ['xdg-open', [url]];
  try {
    const child = spawn(cmd[0], cmd[1], { stdio: 'ignore', detached: true });
    child.on('error', () => console.log(`  Откройте вручную: ${url}`));
    child.unref();
  } catch {
    console.log(`  Откройте вручную: ${url}`);
  }
}

// ------------------------------------------------------------ запуск сервера
function listen(port, host) {
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      server.removeListener('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.removeListener('error', onError);
      resolve(port);
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, host);
  });
}

function lanAddresses() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const ni of list || []) {
      if (ni.family === 'IPv4' && !ni.internal) out.push(ni.address);
    }
  }
  return out;
}

async function main() {
  const args = parseArgs(process.argv);
  if (args.help) {
    console.log(HELP);
    return;
  }

  console.log('');
  console.log(`  ${APP} ${VERSION} — симулятор Arduino`);
  console.log(`  Страницы: ${ROOT}`);
  console.log('');

  let port = args.port;
  for (let attempt = 0; attempt < 20; attempt++) {
    try {
      await listen(port, args.host);
      break;
    } catch (err) {
      if (err.code === 'EADDRINUSE' && attempt < 19) {
        console.log(`  Порт ${port} занят, пробую ${port + 1}…`);
        port += 1;
        continue;
      }
      console.error(`  Не удалось запустить сервер: ${err.message}`);
      process.exitCode = 1;
      return;
    }
  }

  const shownHost = args.host === '0.0.0.0' || args.host === '::' ? 'localhost' : args.host;
  const url = `http://${shownHost}:${port}/`;
  console.log(`  Сервер запущен: ${url}`);
  if (args.host === '0.0.0.0') {
    for (const ip of lanAddresses()) console.log(`  В локальной сети: http://${ip}:${port}/`);
  }
  console.log('  Ctrl+C или закрыть окно — остановить.');
  console.log('');
  if (args.open) openBrowser(url);
}

let stopping = false;
function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  console.log(`\n  ${APP}: остановлено (${signal}).`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}
process.on('SIGINT', () => shutdown('Ctrl+C'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

if (require.main === module) {
  main().catch((err) => {
    console.error(`  Ошибка: ${err && err.message ? err.message : err}`);
    process.exit(1);
  });
}

module.exports = { server, resolveFile, parseArgs, siteRoot, ROOT };
