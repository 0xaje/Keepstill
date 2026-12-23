// The small typed bridge (spec section 8). The interface gets these functions and nothing else.

import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type { KeepstillBridge, SensingEvent, SensingState } from '../shared/messages.ts';

const bridge: KeepstillBridge = {
  start: () => ipcRenderer.invoke('ks:start'),
  stop: () => ipcRenderer.invoke('ks:stop'),
  rebase: () => ipcRenderer.send('ks:rebase'),
  note: (n) => ipcRenderer.send('ks:note', n),
  keyStatus: () => ipcRenderer.invoke('ks:key-status'),
  getSettings: () => ipcRenderer.invoke('ks:settings-get'),
  setSettings: (s) => ipcRenderer.invoke('ks:settings-set', s),
  deleteEverything: () => ipcRenderer.invoke('ks:delete-everything'),
  keepPicture: (meta, png) => ipcRenderer.invoke('ks:picture-keep', meta, png),
  listPictures: () => ipcRenderer.invoke('ks:pictures-list'),
  savePictureAs: (png) => ipcRenderer.invoke('ks:picture-save-as', png),
  saveKeyFromClipboard: () => ipcRenderer.invoke('ks:key-paste'),
  removeKey: () => ipcRenderer.invoke('ks:key-remove'),
  onEvent(listener) {
    const h = (_e: IpcRendererEvent, d: SensingEvent) => listener(d);
    ipcRenderer.on('ks:event', h);
    return () => { ipcRenderer.removeListener('ks:event', h); };
  },
  onState(listener) {
    const h = (_e: IpcRendererEvent, d: SensingState) => listener(d);
    ipcRenderer.on('ks:state', h);
    return () => { ipcRenderer.removeListener('ks:state', h); };
  },
};

contextBridge.exposeInMainWorld('keepstill', bridge);
