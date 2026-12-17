'use strict';

const {
  app,
  BrowserWindow,
  ipcMain,
  screen,
  Tray,
  Menu,
  nativeImage,
  dialog,
  shell,
  globalShortcut,
} = require('electron');
const fs = require('fs');
const path = require('path');
const { getForegroundInfo } = require('./foreground-window');

const APP_ID = 'com.deskedge.garden';
const STATE_FILE = 'focus-state.json';
const OLD_STATE_FILE = 'garden-state.json';
const EDGE_MARGIN = 8;
const LEAF_SIZE = 44;
const HOVER_THRESHOLD = 16;
const EXPANDED_WIDTH = 340;
const SOUND_NAMES = ['rain', 'cafe', 'forest', 'keyboard'];

let mainWindow = null;
let tray = null;
let dragState = null;
let state = null;
let manualHidden = false;
let autoHidden = false;
let focusActive = false;
let voucherPending = false;
let presentationMode = false;
let uiExpanded = false;
let hoverTimer = null;
let collapseTimer = null;
let saveWindowTimer = null;
let nightlyTimer = null;
let foregroundTimer = null;
let foregroundBusy = false;
let suppressHoverUntil = 0;

app.setAppUserModelId(APP_ID);

function dateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function deepMerge(base, patch) {
  if (!patch || typeof patch !== 'object') return base;
  Object.keys(patch).forEach((key) => {
    const value = patch[key];
    if (value && typeof value === 'object' && !Array.isArray(value) && base[key] && typeof base[key] === 'object' && !Array.isArray(base[key])) {
      deepMerge(base[key], value);
    } else {
      base[key] = value;
    }
  });
  return base;
}

function defaultSoundMix() {
  return { rain: 0.45, cafe: 0, forest: 0, keyboard: 0 };
}

function defaultState() {
  const today = dateKey();
  return {
    version: 2,
    today,
    currentTask: { id: null, action: '', createdAt: 0, status: 'idle' },
    queue: [],
    vouchers: [],
    todayVouchers: [],
    dailyReviews: [],
    reviewShownDate: null,
    reviewPending: false,
    lastVoucher: null,
    focus: {
      active: false,
      paused: false,
      phase: 'idle',
      plannedMinutes: 25,
      startedAt: 0,
      endedAt: 0,
      actualSeconds: 0,
      pauseCount: 0,
      leavesGrown: 0,
      bloomed: false,
    },
    garden: {
      leaves: 0,
      bloomsToday: 0,
      dry: false,
      lastWateredAt: 0,
      seasonTone: 'spring',
      lastFocusDate: null,
    },
    settings: {
      hotkey: 'Control+Alt+Space',
      visibilityMode: 'always',
      hoverReveal: true,
      alwaysOnTop: true,
      autoHide: true,
      autoHideApps: [
        'zoom', 'teams', 'ms-teams', 'wemeet', 'tencent meeting', 'dingtalk',
        'steam', 'epicgames', 'vlc', 'mpv', 'potplayer', 'wmplayer',
      ],
      soundPresets: {
        '默认': { rain: 0.45, cafe: 0, forest: 0, keyboard: 0 },
        '深度': { rain: 0.5, cafe: 0, forest: 0.16, keyboard: 0 },
        '轻陪伴': { rain: 0, cafe: 0.32, forest: 0, keyboard: 0.12 },
      },
      activePreset: '默认',
      lastMix: defaultSoundMix(),
    },
    window: {
      width: 44,
      height: 44,
      expandedHeight: 340,
      anchor: 'bottom-right',
      displayId: null,
      dpiScale: 1,
      offsetX: 0,
      offsetY: 0,
    },
  };
}

function normalizeState(raw) {
  const base = defaultState();
  if (!raw || typeof raw !== 'object') return base;
  Object.keys(raw).forEach((key) => {
    if (raw[key] && typeof raw[key] === 'object' && !Array.isArray(raw[key]) && base[key] && typeof base[key] === 'object' && !Array.isArray(base[key])) {
      Object.assign(base[key], raw[key]);
    } else {
      base[key] = raw[key];
    }
  });
  if (!Array.isArray(base.queue)) base.queue = [];
  if (!Array.isArray(base.vouchers)) base.vouchers = [];
  if (!Array.isArray(base.todayVouchers)) base.todayVouchers = [];
  if (!Array.isArray(base.dailyReviews)) base.dailyReviews = [];
  if (!base.currentTask || typeof base.currentTask !== 'object') base.currentTask = defaultState().currentTask;
  if (!base.settings.soundPresets || typeof base.settings.soundPresets !== 'object') base.settings.soundPresets = defaultState().settings.soundPresets;
  if (!base.settings.lastMix || typeof base.settings.lastMix !== 'object') base.settings.lastMix = defaultSoundMix();
  SOUND_NAMES.forEach((name) => {
    const value = base.settings.lastMix[name];
    base.settings.lastMix[name] = typeof value === 'number' ? clamp(value, 0, 1) : (value ? 0.4 : 0);
  });
  if (!Array.isArray(base.settings.autoHideApps)) base.settings.autoHideApps = defaultState().settings.autoHideApps;
  if (!base.window.expandedHeight || Number(base.window.expandedHeight) < 260) base.window.expandedHeight = 340;
  return base;
}

function migrateOldState() {
  const oldPath = path.join(app.getPath('userData'), OLD_STATE_FILE);
  if (!fs.existsSync(oldPath)) return null;
  try {
    const old = JSON.parse(fs.readFileSync(oldPath, 'utf8'));
    const fresh = defaultState();
    const pending = Array.isArray(old.todos) ? old.todos.find((item) => item && !item.done) : null;
    fresh.currentTask = {
      id: pending?.id || null,
      action: pending?.text || '',
      createdAt: Date.now(),
      status: pending ? 'idle' : 'done',
    };
    fresh.garden.leaves = Number(old.plants) || 0;
    fresh.garden.lastFocusDate = old.lastFocusDate || null;
    fresh.garden.dry = Boolean(old.dry);
    fresh.window = Object.assign(fresh.window, old.window || {});
    if (old.settings?.sounds) {
      SOUND_NAMES.forEach((name) => {
        fresh.settings.lastMix[name] = old.settings.sounds[name] ? 0.4 : 0;
      });
    }
    return fresh;
  } catch (_) {
    return null;
  }
}

function loadState() {
  const file = path.join(app.getPath('userData'), STATE_FILE);
  if (fs.existsSync(file)) {
    try {
      state = normalizeState(JSON.parse(fs.readFileSync(file, 'utf8')));
      return state;
    } catch (_) {
      state = defaultState();
      return state;
    }
  }
  state = migrateOldState() || defaultState();
  return state;
}

function saveState() {
  if (!state) return;
  const file = path.join(app.getPath('userData'), STATE_FILE);
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(state, null, 2), 'utf8');
  } catch (error) {
    console.error('[desk-garden] save state failed', error);
  }
}

function patchState(patch) {
  state = normalizeState(deepMerge(state || defaultState(), patch || {}));
  saveState();
  return state;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function findDisplay(displayId) {
  const displays = screen.getAllDisplays();
  return displays.find((item) => String(item.id) === String(displayId)) || screen.getPrimaryDisplay();
}

function computeBounds(width, height, windowState = state.window, displayOverride = null) {
  const display = displayOverride || findDisplay(windowState.displayId);
  const area = display.workArea;
  const anchor = windowState.anchor || 'bottom-right';
  const w = Math.max(44, Math.min(340, Math.round(width || 44)));
  const h = Math.max(44, Math.round(height || 44));
  let x;
  let y;
  if (anchor.includes('left')) x = area.x + EDGE_MARGIN;
  else if (anchor.includes('right')) x = area.x + area.width - w - EDGE_MARGIN;
  else x = area.x + (area.width - w) / 2;
  if (anchor.includes('top')) y = area.y + EDGE_MARGIN;
  else if (anchor.includes('bottom')) y = area.y + area.height - h - EDGE_MARGIN;
  else y = area.y + (area.height - h) / 2;
  x += Number(windowState.offsetX) || 0;
  y += Number(windowState.offsetY) || 0;
  return {
    x: Math.round(clamp(x, area.x + EDGE_MARGIN, area.x + area.width - w - EDGE_MARGIN)),
    y: Math.round(clamp(y, area.y + EDGE_MARGIN, area.y + area.height - h - EDGE_MARGIN)),
    width: w,
    height: h,
  };
}

function applyWindowBounds() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.setBounds(computeBounds(state.window.width, state.window.height));
}

function scheduleWindowSave() {
  if (saveWindowTimer) clearTimeout(saveWindowTimer);
  saveWindowTimer = setTimeout(() => {
    saveWindowTimer = null;
    saveState();
  }, 240);
}

function showWindow({ focus = false, force = false } = {}) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (autoHidden && !force) return;
  manualHidden = false;
  suppressHoverUntil = Date.now() + 700;
  if (!mainWindow.isVisible()) mainWindow.showInactive();
  if (focus) mainWindow.focus();
}

function hideWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  manualHidden = true;
  clearTimeout(hoverTimer);
  clearTimeout(collapseTimer);
  mainWindow.hide();
}

function toggleWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isVisible()) hideWindow();
  else showWindow();
}

function setExpanded(expanded, expandedHeight, notify = true) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  uiExpanded = Boolean(expanded);
  if (uiExpanded && Number(expandedHeight) > 0) state.window.expandedHeight = Math.min(560, Math.max(260, Math.round(expandedHeight)));
  state.window.width = uiExpanded ? EXPANDED_WIDTH : LEAF_SIZE;
  state.window.height = uiExpanded ? state.window.expandedHeight : LEAF_SIZE;
  applyWindowBounds();
  scheduleWindowSave();
  if (notify) mainWindow.webContents.send(uiExpanded ? 'view:expanded' : 'view:collapsed');
}

function rebuildTrayMenu() {
  if (!tray) return;
  const modeLabel = state.settings.visibilityMode === 'focus-only' ? '仅专注时显示' : '始终显示边缘小叶子';
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: mainWindow && mainWindow.isVisible() ? '隐藏小园' : '显示小园', click: () => toggleWindow() },
    {
      label: '开始 / 暂停专注',
      accelerator: 'Ctrl+Alt+Space',
      click: () => {
        if (autoHidden) return;
        showWindow({ force: true });
        mainWindow?.webContents.send('global:toggle-focus');
      },
    },
    { type: 'separator' },
    {
      label: '查看今日复盘',
      click: () => {
        showWindow({ force: true });
        setExpanded(true, state.window.expandedHeight);
        mainWindow?.webContents.send('review:open');
      },
    },
    {
      label: '查看最近凭证',
      click: () => {
        showWindow({ force: true });
        setExpanded(true, state.window.expandedHeight);
        mainWindow?.webContents.send('voucher:open-latest');
      },
    },
    { type: 'separator' },
    {
      label: `显示模式：${modeLabel}`,
      click: () => {
        const next = state.settings.visibilityMode === 'focus-only' ? 'always' : 'focus-only';
        patchState({ settings: { visibilityMode: next } });
        syncVisibilityMode();
        rebuildTrayMenu();
      },
    },
    {
      label: state.settings.autoHide ? '关闭全屏/会议自动隐藏' : '开启全屏/会议自动隐藏',
      click: () => {
        patchState({ settings: { autoHide: !state.settings.autoHide } });
        rebuildTrayMenu();
      },
    },
    { type: 'separator' },
    { label: '退出桌边小园', click: () => app.quit() },
  ]));
}

function createTray() {
  const icon = nativeImage.createFromPath(path.join(__dirname, '../../assets/tray.png'));
  tray = new Tray(icon.isEmpty() ? nativeImage.createFromPath(path.join(__dirname, '../../assets/icon.png')) : icon);
  tray.setToolTip('桌边小园 · 专注伴侣');
  tray.on('click', () => toggleWindow());
  rebuildTrayMenu();
}

function createWindow() {
  const initial = computeBounds(state.window.width, state.window.height);
  mainWindow = new BrowserWindow({
    ...initial,
    frame: false,
    transparent: true,
    resizable: false,
    movable: true,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: state.settings.alwaysOnTop !== false,
    hasShadow: false,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });
  mainWindow.setAlwaysOnTop(state.settings.alwaysOnTop !== false, 'floating');
  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function isPointInside(point, bounds, padding = 0) {
  return point.x >= bounds.x - padding && point.x <= bounds.x + bounds.width + padding && point.y >= bounds.y - padding && point.y <= bounds.y + bounds.height + padding;
}

function startHoverWatcher() {
  setInterval(() => {
    if (!mainWindow || mainWindow.isDestroyed() || dragState || autoHidden) return;
    if (state.settings.visibilityMode === 'focus-only' && !focusActive && !voucherPending) {
      if (mainWindow.isVisible()) mainWindow.hide();
      return;
    }
    if (manualHidden || !state.settings.hoverReveal || Date.now() < suppressHoverUntil) return;
    const point = screen.getCursorScreenPoint();
    const bounds = mainWindow.getBounds();
    const inside = isPointInside(point, bounds, 0);
    const near = isPointInside(point, bounds, uiExpanded ? 8 : HOVER_THRESHOLD);
    clearTimeout(hoverTimer);
    clearTimeout(collapseTimer);
    if (!uiExpanded && near) {
      hoverTimer = setTimeout(() => {
        if (!mainWindow || autoHidden || manualHidden || uiExpanded) return;
        showWindow();
        setExpanded(true, state.window.expandedHeight);
      }, 120);
    } else if (uiExpanded && !inside && !mainWindow.isFocused()) {
      collapseTimer = setTimeout(() => {
        if (!mainWindow || !uiExpanded || autoHidden || manualHidden) return;
        if (isPointInside(screen.getCursorScreenPoint(), mainWindow.getBounds(), 0) || mainWindow.isFocused()) return;
        setExpanded(false);
      }, 400);
    }
  }, 120);
}

function isOurProcess(name) {
  if (!name) return false;
  const exe = path.basename(process.execPath, '.exe').toLowerCase();
  return name === exe || name.includes('desk') || name.includes('garden') || name === 'electron';
}

function isFullscreenRect(rect) {
  return screen.getAllDisplays().some((display) => {
    const scale = display.scaleFactor || 1;
    const left = display.bounds.x * scale;
    const top = display.bounds.y * scale;
    const right = left + display.bounds.width * scale;
    const bottom = top + display.bounds.height * scale;
    const centerX = (rect.left + rect.right) / 2;
    const centerY = (rect.top + rect.bottom) / 2;
    const containsCenter = centerX >= left && centerX <= right && centerY >= top && centerY <= bottom;
    const coverX = (rect.right - rect.left) / Math.max(1, right - left);
    const coverY = (rect.bottom - rect.top) / Math.max(1, bottom - top);
    return containsCenter && coverX >= 0.92 && coverY >= 0.92;
  });
}

function shouldAutoHide(info) {
  if (presentationMode) return true;
  if (!info || !state.settings.autoHide) return false;
  if (isOurProcess(info.processName)) return false;
  if ((state.settings.autoHideApps || []).some((key) => info.processName.includes(String(key).toLowerCase()))) return true;
  return isFullscreenRect(info.rect);
}

async function checkForeground() {
  if (foregroundBusy) return;
  foregroundBusy = true;
  try {
    const info = await getForegroundInfo();
    const obstruct = shouldAutoHide(info);
    if (obstruct && !autoHidden) {
      autoHidden = true;
      clearTimeout(hoverTimer);
      clearTimeout(collapseTimer);
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.hide();
      mainWindow?.webContents.send('auto-hide-changed', true);
      rebuildTrayMenu();
    } else if (!obstruct && autoHidden) {
      autoHidden = false;
      mainWindow?.webContents.send('auto-hide-changed', false);
      if (!manualHidden && (state.settings.visibilityMode === 'always' || focusActive || voucherPending)) showWindow({ force: true });
      rebuildTrayMenu();
    }
  } finally {
    foregroundBusy = false;
  }
}

function syncVisibilityMode() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (state.settings.visibilityMode === 'focus-only' && !focusActive && !voucherPending) mainWindow.hide();
  else if (!manualHidden && !autoHidden) showWindow();
}

function registerHotkeys() {
  globalShortcut.unregisterAll();
  const accel = state.settings.hotkey || 'Control+Alt+Space';
  try {
    globalShortcut.register(accel, () => {
      if (autoHidden) return;
      if (state.settings.visibilityMode === 'focus-only' && !mainWindow?.isVisible()) showWindow({ force: true });
      mainWindow?.webContents.send('global:toggle-focus');
    });
  } catch (error) {
    console.error('[desk-garden] hotkey register failed', error);
  }
}

function snapWindow() {
  if (!mainWindow || mainWindow.isDestroyed() || !dragState) return null;
  const bounds = mainWindow.getBounds();
  const display = screen.getDisplayNearestPoint({ x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 });
  const area = display.workArea;
  const anchorX = Math.abs(bounds.x - area.x) <= Math.abs(area.x + area.width - (bounds.x + bounds.width)) ? 'left' : 'right';
  const anchorY = Math.abs(bounds.y - area.y) <= Math.abs(area.y + area.height - (bounds.y + bounds.height)) ? 'top' : 'bottom';
  const anchor = `${anchorY}-${anchorX}`;
  const base = computeBounds(bounds.width, bounds.height, {
    ...state.window, anchor, displayId: display.id, dpiScale: display.scaleFactor, offsetX: 0, offsetY: 0,
  }, display);
  Object.assign(state.window, {
    anchor,
    displayId: display.id,
    dpiScale: display.scaleFactor,
    offsetX: bounds.x - base.x,
    offsetY: bounds.y - base.y,
    width: bounds.width,
    height: bounds.height,
  });
  applyWindowBounds();
  saveState();
  dragState = null;
  return anchor;
}

function checkNightlyReview() {
  const now = new Date();
  if (now.getHours() < 21) return;
  const key = dateKey(now);
  if (state.reviewShownDate === key) return;
  patchState({ reviewShownDate: key, reviewPending: true });
  mainWindow?.webContents.send('review:ready');
}

function registerIpc() {
  ipcMain.handle('state:get', () => state || loadState());
  ipcMain.handle('state:save', (_event, patch) => patchState(patch || {}));
  ipcMain.handle('window:hide', () => hideWindow());
  ipcMain.handle('window:show', () => showWindow());
  ipcMain.handle('window:toggle', () => toggleWindow());
  ipcMain.handle('window:resize', (_event, payload) => {
    if (payload?.expanded && payload?.height) state.window.expandedHeight = Math.round(payload.height);
    setExpanded(Boolean(payload?.expanded), payload?.height, false);
    return mainWindow?.getBounds();
  });
  ipcMain.handle('window:drag-start', (_event, point) => {
    if (!mainWindow) return null;
    dragState = { x: Number(point?.x) || 0, y: Number(point?.y) || 0, bounds: mainWindow.getBounds() };
    return dragState.bounds;
  });
  ipcMain.handle('window:drag-move', (_event, point) => {
    if (!mainWindow || !dragState) return null;
    const x = Math.round(dragState.bounds.x + ((Number(point?.x) || 0) - dragState.x));
    const y = Math.round(dragState.bounds.y + ((Number(point?.y) || 0) - dragState.y));
    mainWindow.setPosition(x, y);
    return { x, y };
  });
  ipcMain.handle('window:drag-end', () => snapWindow());
  ipcMain.on('focus:state', (_event, payload) => {
    focusActive = Boolean(payload?.active);
    voucherPending = Boolean(payload?.voucherPending);
    if (state.focus.active !== focusActive) patchState({ focus: { active: focusActive, paused: Boolean(payload?.paused), phase: payload?.phase || 'idle' } });
    syncVisibilityMode();
    rebuildTrayMenu();
  });
  ipcMain.handle('window:set-visibility-mode', (_event, mode) => {
    const value = mode === 'focus-only' ? 'focus-only' : 'always';
    patchState({ settings: { visibilityMode: value } });
    syncVisibilityMode();
    rebuildTrayMenu();
    return value;
  });
  ipcMain.handle('window:set-hover-reveal', (_event, enabled) => {
    patchState({ settings: { hoverReveal: Boolean(enabled) } });
    return state.settings.hoverReveal;
  });
  ipcMain.handle('window:set-always-on-top', (_event, enabled) => {
    const value = Boolean(enabled);
    mainWindow?.setAlwaysOnTop(value, 'floating');
    patchState({ settings: { alwaysOnTop: value } });
    return value;
  });
  ipcMain.handle('window:set-auto-hide', (_event, enabled) => {
    patchState({ settings: { autoHide: Boolean(enabled) } });
    rebuildTrayMenu();
    return state.settings.autoHide;
  });
  ipcMain.handle('window:set-presentation-mode', (_event, enabled) => {
    presentationMode = Boolean(enabled);
    checkForeground();
    return presentationMode;
  });
  ipcMain.handle('settings:set-hotkey', (_event, accel) => {
    const value = typeof accel === 'string' && accel.trim() ? accel.trim() : 'Control+Alt+Space';
    patchState({ settings: { hotkey: value } });
    registerHotkeys();
    rebuildTrayMenu();
    return value;
  });
  ipcMain.handle('review:open', () => {
    showWindow({ force: true });
    setExpanded(true, state.window.expandedHeight);
    mainWindow?.webContents.send('review:open');
  });
  ipcMain.handle('voucher:open-latest', () => {
    showWindow({ force: true });
    setExpanded(true, state.window.expandedHeight);
    mainWindow?.webContents.send('voucher:open-latest');
  });
  ipcMain.handle('card:save', async (_event, payload) => {
    try {
      const dataUrl = String(payload?.dataUrl || '');
      if (!dataUrl.startsWith('data:image/png;base64,')) return { ok: false, error: '不是有效的 PNG 数据' };
      const result = await dialog.showSaveDialog({
        title: '保存卡片',
        defaultPath: path.join(app.getPath('Pictures'), payload?.name || '专注凭证.png'),
        filters: [{ name: 'PNG 图片', extensions: ['png'] }],
      });
      if (result.canceled || !result.filePath) return { ok: false, canceled: true };
      fs.writeFileSync(result.filePath, Buffer.from(dataUrl.slice('data:image/png;base64,'.length), 'base64'));
      shell.showItemInFolder(result.filePath);
      return { ok: true, filePath: result.filePath };
    } catch (error) {
      return { ok: false, error: String(error?.message || error) };
    }
  });
}

app.whenReady().then(() => {
  loadState();
  registerIpc();
  createWindow();
  createTray();
  registerHotkeys();
  startHoverWatcher();
  foregroundTimer = setInterval(checkForeground, 900);
  nightlyTimer = setInterval(checkNightlyReview, 60 * 1000);
  setTimeout(checkForeground, 600);
  setTimeout(checkNightlyReview, 1200);
  screen.on('display-metrics-changed', () => applyWindowBounds());
  screen.on('display-added', () => applyWindowBounds());
  screen.on('display-removed', () => applyWindowBounds());
});

app.on('window-all-closed', (event) => event.preventDefault());
app.on('activate', () => showWindow());
app.on('before-quit', () => {
  globalShortcut.unregisterAll();
  if (foregroundTimer) clearInterval(foregroundTimer);
  if (nightlyTimer) clearInterval(nightlyTimer);
  if (saveWindowTimer) clearTimeout(saveWindowTimer);
  saveState();
});
