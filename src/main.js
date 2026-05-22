import 'dotenv/config';
import electron from 'electron';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { GeminiLiveTurn, LIVE_MODELS } from './gemini-live-service.js';
import { getApiKey } from '../scripts/env.mjs';

const { app, BrowserWindow, ipcMain, session } = electron;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let mainWindow;
let currentTurn = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 430,
    height: 720,
    minWidth: 360,
    minHeight: 560,
    alwaysOnTop: true,
    title: 'Voice Chat Assistant',
    backgroundColor: '#101418',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  if (process.env.ELECTRON_DEV) {
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  }
}

function sendToRenderer(channel, payload) {
  if (!mainWindow?.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(permission === 'media');
  });

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  currentTurn?.close();
  currentTurn = null;

  if (process.platform !== 'darwin') {
    app.quit();
  }
});

ipcMain.handle('models:list', () => ({
  models: LIVE_MODELS,
  defaultModel: LIVE_MODELS[0],
}));

ipcMain.handle('turn:start', async (_event, { model } = {}) => {
  currentTurn?.close();

  const apiKey = getApiKey();
  currentTurn = new GeminiLiveTurn({
    apiKey,
    model,
    onUpdate: (payload) => sendToRenderer('turn:update', payload),
  });

  await currentTurn.start();
  return { ok: true, model: currentTurn.model };
});

ipcMain.handle('turn:audio', (_event, audioBytes) => {
  if (!currentTurn) {
    throw new Error('No active Live turn');
  }

  currentTurn.sendAudio(Buffer.from(audioBytes));
  return { ok: true };
});

ipcMain.handle('turn:finish', async () => {
  if (!currentTurn) {
    throw new Error('No active Live turn');
  }

  const turn = currentTurn;
  currentTurn = null;

  try {
    return await turn.finish();
  } catch (error) {
    turn.close();
    throw error;
  }
});

ipcMain.handle('turn:cancel', () => {
  currentTurn?.close();
  currentTurn = null;
  return { ok: true };
});
