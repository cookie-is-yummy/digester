// The only things the app's page can ask of the shell (search-loop A-063). Named operations, no Node, no paths.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('digestr', {
  shell: 'electron',
  keys: {
    /** -> {set: {openai, anthropic, gemini, youtube: boolean}, kept: 'keychain' | 'run'}. Never a key itself. */
    status: () => ipcRenderer.invoke('keys:status'),
    /** Keeps a key and starts the app's server again with it. -> the status. */
    set: (name, value) => ipcRenderer.invoke('keys:set', String(name), String(value)),
    clear: (name) => ipcRenderer.invoke('keys:clear', String(name)),
  },
});
