const { app, BrowserWindow, ipcMain, Notification, screen } = require('electron');
const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');
const { io } = require('socket.io-client');

const CONFIG_FILE = () => path.join(app.getPath('userData'), 'lavio-time.json');

let lockWin = null;
let hudWin = null;
let pairWin = null;
let socket = null;
let heartbeatTimer = null;
let lastState = null;

function readConfig() {
  try {
    return JSON.parse(fs.readFileSync(CONFIG_FILE(), 'utf8'));
  } catch {
    return null;
  }
}

function saveConfig(cfg) {
  fs.mkdirSync(path.dirname(CONFIG_FILE()), { recursive: true });
  fs.writeFileSync(CONFIG_FILE(), JSON.stringify(cfg, null, 2));
}

function createLockWindow() {
  if (lockWin && !lockWin.isDestroyed()) return lockWin;
  lockWin = new BrowserWindow({
    fullscreen: true,
    kiosk: true,
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    backgroundColor: '#090d16',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  lockWin.setMenuBarVisibility(false);
  lockWin.loadFile(path.join(__dirname, 'lock.html'));
  lockWin.on('close', (e) => {
    if (!app.isQuitting && lastState && lastState.status !== 'OCCUPIED') {
      e.preventDefault();
    }
  });
  return lockWin;
}

function createHudWindow() {
  if (hudWin && !hudWin.isDestroyed()) return hudWin;
  const { width } = screen.getPrimaryDisplay().workAreaSize;
  hudWin = new BrowserWindow({
    width: 250,
    height: 88,
    x: Math.max(12, width - 266),
    y: 16,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: false,
    skipTaskbar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  hudWin.loadFile(path.join(__dirname, 'hud.html'));
  return hudWin;
}

function openPairingWindow() {
  if (pairWin && !pairWin.isDestroyed()) {
    pairWin.focus();
    return;
  }
  pairWin = new BrowserWindow({
    width: 440,
    height: 480,
    resizable: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  pairWin.loadFile(path.join(__dirname, 'pair.html'));
}

function applyState(state) {
  lastState = state;
  const shouldLock =
    state.status === 'AVAILABLE' ||
    state.status === 'PAUSED' ||
    state.status === 'FINISHED' ||
    state.status === 'OUT_OF_SERVICE';

  if (shouldLock) {
    if (hudWin && !hudWin.isDestroyed()) hudWin.hide();
    const lw = createLockWindow();
    lw.show();
    lw.setAlwaysOnTop(true, 'screen-saver');
    lw.webContents.send('time:state', state);
  } else if (state.status === 'OCCUPIED') {
    if (lockWin && !lockWin.isDestroyed()) lockWin.hide();
    const hw = createHudWindow();
    hw.show();
    hw.webContents.send('time:state', state);
  }
}

function connectSocket(cfg) {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
  if (heartbeatTimer) clearInterval(heartbeatTimer);

  const base = cfg.serverUrl.replace(/\/+$/, '');
  socket = io(`${base}/time`, {
    auth: { deviceToken: cfg.deviceToken },
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1500,
    reconnectionDelayMax: 10000,
  });

  socket.on('connect', () => {
    if (lockWin && !lockWin.isDestroyed()) lockWin.webContents.send('time:connection', true);
    if (hudWin && !hudWin.isDestroyed()) hudWin.webContents.send('time:connection', true);
  });

  socket.on('disconnect', () => {
    if (lockWin && !lockWin.isDestroyed()) lockWin.webContents.send('time:connection', false);
    if (hudWin && !hudWin.isDestroyed()) hudWin.webContents.send('time:connection', false);
  });

  socket.on('resource:state', (state) => applyState(state));

  socket.on('resource:warning', (data) => {
    if (hudWin && !hudWin.isDestroyed()) hudWin.webContents.send('time:warning', data);
  });

  socket.on('resource:expired', () => {
    if (lastState && lastState.autoLockOnExpire) {
      applyState({ ...lastState, status: 'FINISHED' });
    }
  });

  socket.on('resource:command', ({ command, message }) => {
    if (command === 'SHUTDOWN') {
      const cmd = process.platform === 'win32' ? 'shutdown /s /t 5 /c "Apagado por Lavio Time"' : 'shutdown -h now';
      exec(cmd);
    } else if (command === 'RESTART') {
      const cmd = process.platform === 'win32' ? 'shutdown /r /t 5 /c "Reinicio por Lavio Time"' : 'shutdown -r now';
      exec(cmd);
    } else if (command === 'LOCK') {
      applyState({ ...(lastState || { name: 'Equipo', code: '', businessName: 'Lavio Time' }), status: 'AVAILABLE' });
    } else if (command === 'UNLOCK') {
      if (lockWin && !lockWin.isDestroyed()) lockWin.hide();
      if (hudWin && !hudWin.isDestroyed()) hudWin.hide();
    } else if (command === 'MESSAGE' && message) {
      if (Notification.isSupported()) new Notification({ title: 'Mensaje de mostrador', body: message }).show();
      if (lockWin && !lockWin.isDestroyed()) lockWin.webContents.send('time:message', message);
      if (hudWin && !hudWin.isDestroyed()) hudWin.webContents.send('time:message', message);
    }
  });

  heartbeatTimer = setInterval(() => {
    if (socket && socket.connected) socket.emit('device:heartbeat');
  }, 30000);
}

ipcMain.handle('time:pair', async (_evt, { serverUrl, tenantSlug, resourceCode, pairingCode }) => {
  const base = String(serverUrl || '').trim().replace(/\/+$/, '');
  const res = await fetch(`${base}/api/time/devices/pair`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tenantSlug, resourceCode, pairingCode }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'No se pudo vincular el equipo');
  const cfg = { serverUrl: base, deviceToken: data.deviceToken, resource: data.resource, tenant: data.tenant };
  saveConfig(cfg);
  if (pairWin && !pairWin.isDestroyed()) pairWin.close();
  connectSocket(cfg);
  return { ok: true };
});

ipcMain.handle('time:get-state', () => lastState);

app.on('before-quit', () => {
  app.isQuitting = true;
});

app.whenReady().then(() => {
  const cfg = readConfig();
  if (!cfg || !cfg.deviceToken || !cfg.serverUrl) {
    openPairingWindow();
  } else {
    createLockWindow();
    connectSocket(cfg);
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && app.isQuitting) app.quit();
});
