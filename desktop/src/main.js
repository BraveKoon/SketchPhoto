import { app, BrowserWindow, dialog, ipcMain, session, shell } from 'electron';
import { access, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { safeBaseName } from './shared/export.js';

const here = path.dirname(fileURLToPath(import.meta.url));

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 980,
    minHeight: 640,
    backgroundColor: '#F4F1EA',
    title: 'SketchPhoto',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(here, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.loadFile(path.join(here, 'renderer', 'index.html'));
}

// The editor needs no camera, microphone, location… so nothing is ever granted.
function lockDownPermissions() {
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => cb(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
}

/**
 * Where the next export goes. The renderer never sends paths: the user picks a target in a native
 * dialog here, and `export:write` only ever writes inside that choice.
 * @type {{kind: 'file', path: string} | {kind: 'dir', path: string} | null}
 */
let target = null;

ipcMain.handle('export:choose', async (event, { count, defaultName, ext }) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  target = null;
  if (count > 1) {
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
      title: `사진 ${count}장을 저장할 폴더`,
      defaultPath: app.getPath('pictures'),
      properties: ['openDirectory', 'createDirectory'],
    });
    if (canceled || !filePaths[0]) return { ok: false };
    target = { kind: 'dir', path: filePaths[0] };
    return { ok: true, kind: 'dir' };
  }
  const ext1 = String(ext || 'jpg').replace(/[^a-z0-9]/gi, '').slice(0, 5) || 'jpg';
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    title: '사진 저장',
    defaultPath: path.join(app.getPath('pictures'), `${safeBaseName(defaultName)}.${ext1}`),
    filters: [{ name: '이미지', extensions: [ext1] }],
  });
  if (canceled || !filePath) return { ok: false };
  target = { kind: 'file', path: filePath };
  return { ok: true, kind: 'file' };
});

async function uniquePath(dir, fileName) {
  const ext = path.extname(fileName);
  const base = path.basename(fileName, ext);
  for (let n = 0; n < 1000; n++) {
    const p = path.join(dir, n === 0 ? fileName : `${base} (${n})${ext}`);
    try { await access(p); } catch { return p; }   // free name
  }
  throw new Error('같은 이름의 파일이 너무 많아요');
}

ipcMain.handle('export:write', async (_e, { name, bytes }) => {
  if (!target) throw new Error('저장 위치가 정해지지 않았어요');
  if (!(bytes instanceof Uint8Array) && !(bytes instanceof ArrayBuffer)) throw new Error('잘못된 데이터예요');
  const buf = Buffer.from(bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : bytes);
  let out;
  if (target.kind === 'file') out = target.path;
  else out = await uniquePath(target.path, path.basename(String(name || 'photo.jpg')));
  await writeFile(out, buf);
  return { path: out, size: buf.length };
});

ipcMain.handle('file:reveal', (_e, filePath) => {
  if (typeof filePath === 'string') shell.showItemInFolder(filePath);
});

app.whenReady().then(() => {
  lockDownPermissions();
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
