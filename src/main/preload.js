'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const receiverChannels = new Set([
  'view:expanded',
  'view:collapsed',
  'global:toggle-focus',
  'auto-hide-changed',
  'review:ready',
  'review:open',
  'voucher:open-latest',
]);

contextBridge.exposeInMainWorld('deskGarden', {
  getState: () => ipcRenderer.invoke('state:get'),
  saveState: (patch) => ipcRenderer.invoke('state:save', patch),

  hideWindow: () => ipcRenderer.invoke('window:hide'),
  showWindow: () => ipcRenderer.invoke('window:show'),
  toggleWindow: () => ipcRenderer.invoke('window:toggle'),
  resizeWindow: (payload) => ipcRenderer.invoke('window:resize', payload),
  dragStart: (point) => ipcRenderer.invoke('window:drag-start', point),
  dragMove: (point) => ipcRenderer.invoke('window:drag-move', point),
  dragEnd: () => ipcRenderer.invoke('window:drag-end'),

  setVisibilityMode: (mode) => ipcRenderer.invoke('window:set-visibility-mode', mode),
  setHoverReveal: (enabled) => ipcRenderer.invoke('window:set-hover-reveal', enabled),
  setAlwaysOnTop: (enabled) => ipcRenderer.invoke('window:set-always-on-top', enabled),
  setAutoHide: (enabled) => ipcRenderer.invoke('window:set-auto-hide', enabled),
  setPresentationMode: (enabled) => ipcRenderer.invoke('window:set-presentation-mode', enabled),
  setHotkey: (accelerator) => ipcRenderer.invoke('settings:set-hotkey', accelerator),

  sendFocusState: (payload) => ipcRenderer.send('focus:state', payload),
  openReview: () => ipcRenderer.invoke('review:open'),
  openLatestVoucher: () => ipcRenderer.invoke('voucher:open-latest'),
  saveCard: (payload) => ipcRenderer.invoke('card:save', payload),

  on: (channel, callback) => {
    if (!receiverChannels.has(channel) || typeof callback !== 'function') return () => {};
    const listener = (_event, ...args) => callback(...args);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  },
});
