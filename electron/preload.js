'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const invoke = (channel, payload) => ipcRenderer.invoke(channel, payload);

contextBridge.exposeInMainWorld('api', {
  init: () => invoke('app:init'),
  fetchImages: (source, page, force) => invoke('source:images', { source, page, force }),
  setWallpaper: (target, item) => invoke('wallpaper:set', { target, item }),
  rotate: (target, excludeId) => invoke('wallpaper:rotate', { target, excludeId }),
  updateConfig: (patch) => invoke('config:update', patch),
  detectProxy: () => invoke('proxy:detect'),
  applyProxy: (proxy) => invoke('proxy:apply', { proxy }),
  toggleFavorite: (item) => invoke('favorite:toggle', item),
  dislike: (id) => invoke('dislike:add', id),
  getQuote: (force) => invoke('quote:get', force),
  pickFolder: () => invoke('dialog:pickFolder'),
  openExternal: (url) => invoke('open:external', url),
  clearCache: () => invoke('cache:clear'),
  windowMinimize: () => invoke('window:minimize'),
  windowMaximize: () => invoke('window:maximize'),
  windowClose: () => invoke('window:close'),

  on: (channel, handler) => {
    const wrapped = (_event, payload) => handler(payload);
    ipcRenderer.on(channel, wrapped);
    return () => ipcRenderer.removeListener(channel, wrapped);
  },
});
