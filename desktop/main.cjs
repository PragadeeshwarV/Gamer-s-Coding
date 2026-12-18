const { app, BrowserWindow, dialog, session, shell } = require('electron');
const { spawn } = require('child_process');
const http = require('http');
const net = require('net');
const path = require('path');
const fs = require('fs');

let mainWindow = null;
let backendProcess = null;

function findFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 18420;
      srv.close(() => resolve(port));
    });
  });
}

function waitForHealth(port, timeoutMs = 45000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const req = http.get(`http://127.0.0.1:${port}/api/health`, (res) => {
        res.resume();
        if (res.statusCode === 200) {
          resolve();
        } else if (Date.now() - start > timeoutMs) {
          reject(new Error(`Backend returned HTTP ${res.statusCode}`));
        } else {
          setTimeout(attempt, 250);
        }
      });
      req.on('error', () => {
        if (Date.now() - start > timeoutMs) {
          reject(new Error('Backend server timed out starting.'));
        } else {
          setTimeout(attempt, 250);
        }
      });
    };
    attempt();
  });
}

function startBackend(port) {
  const userDataDir = app.getPath('userData');
  fs.mkdirSync(userDataDir, { recursive: true });
  const dbPath = path.join(userDataDir, 'codesight.db').replace(/\\/g, '/');
  const distPath = app.isPackaged
    ? path.join(process.resourcesPath, 'frontend-dist')
    : path.resolve(__dirname, '..', 'frontend', 'dist');

  const env = {
    ...process.env,
    GAMERS_CODING_PORT: String(port),
    GAMERS_CODING_HOST: '127.0.0.1',
    GAMERS_CODING_FRONTEND_DIST: distPath,
    GAMERS_CODING_ENGINE_DIR: app.isPackaged
      ? path.join(process.resourcesPath, 'execution-engine')
      : path.resolve(__dirname, '..', 'execution-engine'),
    DATABASE_URL: `sqlite:///${dbPath}`,
  };

  if (app.isPackaged) {
    const exePath = path.join(process.resourcesPath, 'backend-bin', 'gamers-coding-backend.exe');
    backendProcess = spawn(exePath, [], { env, windowsHide: true });
  } else {
    const entryPy = path.join(__dirname, 'backend_entry.py');
    backendProcess = spawn('python', [entryPy], { env, windowsHide: true });
  }

  backendProcess.on('error', (err) => {
    dialog.showErrorBox("Gamer's Coding Backend Error", String(err));
  });
}

function stopBackend() {
  if (backendProcess && !backendProcess.killed) {
    try {
      backendProcess.kill();
    } catch {
      // ignore exit error
    }
    backendProcess = null;
  }
}

async function createWindow() {
  const port = await findFreePort();
  startBackend(port);
  await waitForHealth(port);

  const allowedOriginPrefix = `http://127.0.0.1:${port}`;
  session.defaultSession.setPermissionCheckHandler((_webContents, permission, requestingOrigin) => {
    if ((permission === 'media' || permission === 'audioCapture' || permission === 'videoCapture') &&
        requestingOrigin && requestingOrigin.startsWith(allowedOriginPrefix)) {
      return true;
    }
    return false;
  });
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    const reqUrl = webContents?.getURL() || '';
    const isAppOrigin = reqUrl.startsWith(allowedOriginPrefix);
    const isMediaPerm = permission === 'media' || permission === 'audioCapture' || permission === 'videoCapture';
    callback(Boolean(isAppOrigin && isMediaPerm));
  });

  mainWindow = new BrowserWindow({
    title: "Gamer's Coding",
    width: 1280,
    height: 820,
    minWidth: 360,
    minHeight: 540,
    icon: path.join(__dirname, 'assets', 'icon.ico'),
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  await mainWindow.loadURL(`http://127.0.0.1:${port}/`);
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    createWindow().catch((err) => {
      dialog.showErrorBox("Gamer's Coding Startup Error", String(err));
      app.quit();
    });
  });

  app.on('window-all-closed', () => {
    stopBackend();
    if (process.platform !== 'darwin') app.quit();
  });

  app.on('before-quit', () => {
    stopBackend();
  });
}
