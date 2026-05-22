import electron from 'electron';

const { contextBridge, ipcRenderer } = electron;

contextBridge.exposeInMainWorld('voiceAssistant', {
  listModels: () => ipcRenderer.invoke('models:list'),
  startTurn: (model) => ipcRenderer.invoke('turn:start', { model }),
  sendAudio: (bytes) => ipcRenderer.invoke('turn:audio', bytes),
  finishTurn: () => ipcRenderer.invoke('turn:finish'),
  cancelTurn: () => ipcRenderer.invoke('turn:cancel'),
  onTurnUpdate: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('turn:update', listener);
    return () => ipcRenderer.removeListener('turn:update', listener);
  },
});
