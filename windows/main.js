const { app, BrowserWindow, dialog, ipcMain, Menu, protocol, session } = require('electron');
const fs = require('node:fs/promises');
const { mkdirSync } = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const ORIGIN = 'app://biblioteca';
// Único servidor al que la app puede conectarse: la cuenta compartida en Supabase.
const SERVER = process.env.MIBIBLIOTECA_SERVIDOR ?? 'https://ssawndsdxlkzlegrnuib.supabase.co';
const APP_DIR = path.join(__dirname, 'app');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json',
  '.ttf': 'font/ttf', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
};
const CSP = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' blob: data:",
  "font-src 'self' data:", `connect-src 'self' blob: ${SERVER}`, "media-src 'self' blob:", "object-src 'none'", "frame-src 'none'",
].join('; ');

app.setName('Mi Biblioteca');
if (process.env.MIBIBLIOTECA_DATOS) app.setPath('userData', process.env.MIBIBLIOTECA_DATOS);
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

const dataDir = () => app.getPath('userData');
const coversDir = () => path.join(dataDir(), 'portadas');
const isCoverName = (name) => typeof name === 'string' && /^[\w-]{1,80}\.jpg$/.test(name);

/** Sirve los archivos de la app y las portadas guardadas. */
async function serve(request) {
  const { host, pathname } = new URL(request.url);
  const route = decodeURIComponent(pathname);
  let file;
  if (host !== 'biblioteca') return new Response(null, { status: 404 });
  if (route.startsWith('/portadas/')) {
    const name = route.slice('/portadas/'.length);
    if (!isCoverName(name)) return new Response(null, { status: 404 });
    file = path.join(coversDir(), name);
  } else {
    file = path.join(APP_DIR, route === '/' ? 'index.html' : route);
    if (!file.startsWith(APP_DIR + path.sep)) return new Response(null, { status: 404 });
  }
  try {
    return new Response(await fs.readFile(file), {
      headers: { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'content-security-policy': CSP },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}

// --- Datos ---------------------------------------------------------------------

let db = null;

function registerHandlers(window) {
  const handle = (channel, task) =>
    ipcMain.handle(channel, (event, ...args) => {
      if (!event.senderFrame || !event.senderFrame.url.startsWith(`${ORIGIN}/`)) throw new Error('Origen no permitido');
      return task(...args);
    });

  handle('db:open', (name) => {
    if (db) return;
    if (!/^[\w-]+\.db$/.test(name)) throw new Error('Nombre no válido');
    db = new DatabaseSync(path.join(dataDir(), name));
  });
  handle('db:exec', (sql) => { db.exec(sql); });
  handle('db:run', (sql, params) => { db.prepare(sql).run(...params); });
  handle('db:all', (sql, params) => db.prepare(sql).all(...params).map((row) => ({ ...row })));

  const cover = (name) => {
    if (!isCoverName(name)) throw new Error('Nombre no válido');
    return path.join(coversDir(), name);
  };
  handle('cover:write', (name, bytes) => fs.writeFile(cover(name), bytes));
  handle('cover:read', (name) => fs.readFile(cover(name)).then((b) => new Uint8Array(b), () => null));
  handle('cover:list', async () => (await fs.readdir(coversDir())).filter(isCoverName));
  handle('cover:remove', (name) => fs.rm(cover(name), { force: true }));

  const filters = [{ name: 'Respaldo de Mi Biblioteca', extensions: ['zip'] }];
  handle('zip:save', async (name, bytes) => {
    const { canceled, filePath } = await dialog.showSaveDialog(window, {
      title: 'Guardar respaldo', defaultPath: path.join(app.getPath('documents'), path.basename(name)), filters,
    });
    if (canceled || !filePath) return null;
    await fs.writeFile(filePath, bytes);
    return path.basename(filePath);
  });
  handle('zip:open', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(window, { title: 'Elegir respaldo', properties: ['openFile'], filters });
    return canceled ? null : new Uint8Array(await fs.readFile(filePaths[0]));
  });
}

// --- Ventana ---------------------------------------------------------------------

let window = null;

function createWindow() {
  window = new BrowserWindow({
    width: 1120, height: 800, minWidth: 380, minHeight: 560,
    title: 'Mi Biblioteca', backgroundColor: '#FEF9E7', icon: path.join(__dirname, 'icon.png'), show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  });
  window.once('ready-to-show', () => window.show());
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  registerHandlers(window);
  void window.loadURL(`${ORIGIN}/`);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!window) return;
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  app.whenReady().then(() => {
    mkdirSync(coversDir(), { recursive: true });
    Menu.setApplicationMenu(null);
    protocol.handle('app', serve);
    session.defaultSession.webRequest.onBeforeRequest((details, callback) =>
      callback({ cancel: !/^(app|blob|data|devtools):/.test(details.url) && !details.url.startsWith(`${SERVER}/`) }));
    // Solo se permite la cámara, para fotografiar portadas.
    session.defaultSession.setPermissionRequestHandler((_contents, permission, callback, details) =>
      callback(permission === 'media' && !(details.mediaTypes ?? []).includes('audio')));
    createWindow();
  });
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => { if (db) db.close(); });
}
