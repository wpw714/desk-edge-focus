'use strict';

(() => {
  const $ = (id) => document.getElementById(id);
  const api = window.deskGarden;
  const audio = new window.AmbientAudio();

  const SOUND_NAMES = ['rain', 'cafe', 'forest', 'keyboard'];
  const SOUND_LABELS = { rain: '雨声', cafe: '咖啡馆', forest: '森林', keyboard: '键盘' };
  const VERBS = ['打开', '写', '补', '读', '查', '改', '整理', '运行', '提交', '完成', '列出', '检查', '复习', '背诵', '计算', '画', '回复', '发送', '调试', '下载', '上传', '剪辑', '设计', '练习', '记录', '总结', '完善', '补充', '修改', '查看', '整理'];
  const VAGUE = ['学习', '写报告', '报告', '看看', '弄一下', '继续', '工作', '做作业', '做题', '阅读', '开会', '处理', '搞一下'];
  const SEASON_TONES = {
    spring: ['#dff0e2', '#f5f8ec'],
    summer: ['#d9eede', '#f4f6e5'],
    autumn: ['#efe3cf', '#f8f1e3'],
    winter: ['#e2eaf0', '#f4f7f8'],
  };
  const PLANT_SLOTS = [[22, 57], [50, 55], [78, 58], [106, 55], [134, 58], [162, 55], [190, 58], [218, 55], [246, 58], [274, 55], [36, 65], [92, 65], [148, 65], [204, 65], [260, 65]];

  let state = null;
  let selectedMinutes = 25;
  let currentScreen = 'compose';
  let expanded = false;
  let autoHidden = false;
  let voucherPending = false;
  let reviewShownThisExpansion = false;
  let toastTimer = null;
  let saveTimer = null;
  let dragging = false;
  let dragPointerId = null;
  let resizeFrame = null;
  let timer = {
    active: false,
    running: false,
    paused: false,
    plannedSeconds: 25 * 60,
    accumulated: 0,
    segmentStart: 0,
    interval: null,
    pauseCount: 0,
    leavesGrown: 0,
    startedAt: 0,
  };

  function dateKey(date = new Date()) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  function parseDay(key) {
    const [y, m, d] = String(key || '').split('-').map(Number);
    return y && m && d ? Date.UTC(y, m - 1, d) : null;
  }

  function dayDiff(from, to) {
    const a = parseDay(from);
    const b = parseDay(to);
    return a === null || b === null ? 0 : Math.round((b - a) / 86400000);
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  }

  function normalizeState(raw) {
    const today = dateKey();
    const s = Object.assign({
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
      focus: { active: false, paused: false, phase: 'idle', plannedMinutes: 25, startedAt: 0, endedAt: 0, actualSeconds: 0, pauseCount: 0, leavesGrown: 0, bloomed: false },
      garden: { leaves: 0, bloomsToday: 0, dry: false, lastWateredAt: 0, seasonTone: 'spring', lastFocusDate: null },
      settings: { hotkey: 'Control+Alt+Space', visibilityMode: 'always', hoverReveal: true, alwaysOnTop: true, autoHide: true, autoHideApps: [], soundPresets: {}, activePreset: '默认', lastMix: { rain: 0.45, cafe: 0, forest: 0, keyboard: 0 } },
    }, raw || {});
    if (!s.currentTask || typeof s.currentTask !== 'object') s.currentTask = { id: null, action: '', createdAt: 0, status: 'idle' };
    ['queue', 'vouchers', 'todayVouchers', 'dailyReviews'].forEach((key) => { if (!Array.isArray(s[key])) s[key] = []; });
    s.settings = Object.assign({ hotkey: 'Control+Alt+Space', visibilityMode: 'always', hoverReveal: true, alwaysOnTop: true, autoHide: true, autoHideApps: [], soundPresets: {}, activePreset: '默认', lastMix: {} }, s.settings || {});
    s.settings.lastMix = Object.assign({ rain: 0, cafe: 0, forest: 0, keyboard: 0 }, s.settings.lastMix || {});
    SOUND_NAMES.forEach((name) => {
      const value = s.settings.lastMix[name];
      s.settings.lastMix[name] = typeof value === 'number' ? Math.max(0, Math.min(1, value)) : (value ? 0.4 : 0);
    });
    if (!s.settings.soundPresets || typeof s.settings.soundPresets !== 'object') s.settings.soundPresets = {};
    if (!Array.isArray(s.settings.autoHideApps)) s.settings.autoHideApps = [];
    return s;
  }

  function saveSoon(delay = 180) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => saveNow(), delay);
  }

  function saveNow() {
    clearTimeout(saveTimer);
    return state ? api.saveState(state) : Promise.resolve();
  }

  function showToast(message, duration = 1800) {
    const toast = $('toast');
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), duration);
  }

  function isConcreteAction(text) {
    const value = String(text || '').trim();
    if (!value) return false;
    if (VAGUE.some((word) => value === word)) return false;
    if (/^[a-zA-Z\s]{10,}$/.test(value)) return true;
    const hasVerb = VERBS.some((verb) => value.includes(verb));
    const hasObject = value.length >= 6;
    return hasVerb && hasObject;
  }

  function getMinutes() {
    if (selectedMinutes === 'custom') {
      const value = Math.max(1, Math.min(180, Number($('customMinutes').value) || 35));
      $('customMinutes').value = value;
      return value;
    }
    return Number(selectedMinutes) || 25;
  }

  function currentMix() {
    return Object.assign({ rain: 0, cafe: 0, forest: 0, keyboard: 0 }, state.settings.lastMix || {});
  }

  function activeSoundCount(mix) {
    return SOUND_NAMES.filter((name) => (mix[name] || 0) > 0.04).length;
  }

  function enforceSoundLimit(mix) {
    if (activeSoundCount(mix) <= 3) return;
    const smallest = SOUND_NAMES.filter((name) => (mix[name] || 0) > 0.04)
      .sort((a, b) => mix[a] - mix[b])[0];
    if (smallest) mix[smallest] = 0;
  }

  function buildReviewFor(date) {
    const vouchers = state.todayVouchers.slice();
    const minutes = vouchers.reduce((sum, item) => sum + (item.durationMinutes || 0), 0);
    const blooms = vouchers.filter((item) => item.bloomed).length;
    const topAction = vouchers.length ? vouchers[vouchers.length - 1].what : '';
    let sentence;
    if (minutes >= 50) sentence = '你把注意力放在重要的事上，今天走得很稳。';
    else if (vouchers.length >= 2) sentence = '今天完成了几小段专注，值得被温柔记住。';
    else if (minutes > 0) sentence = '哪怕只是十几分钟，你也没有放弃照顾自己。';
    else sentence = '今天不必满分，留一点空白给明天也很好。';
    return {
      date,
      minutes,
      sessions: vouchers.length,
      blooms,
      topAction,
      sentence,
      gardenNote: state.garden.dry ? '花园有点干了，浇点水就会恢复' : `花园里已有 ${state.garden.leaves} 片新叶`,
      vouchers: vouchers.slice(-5),
    };
  }

  function rolloverIfNeeded() {
    const today = dateKey();
    if (state.today === today) return false;
    const review = buildReviewFor(state.today);
    if (!state.dailyReviews.some((item) => item.date === state.today)) state.dailyReviews.unshift(review);
    state.dailyReviews = state.dailyReviews.slice(0, 30);
    state.reviewPending = true;
    state.today = today;
    state.todayVouchers = [];
    state.garden.bloomsToday = 0;
    if (state.garden.lastFocusDate && dayDiff(state.garden.lastFocusDate, today) > 1) state.garden.dry = true;
    if (state.currentTask.action) state.currentTask.status = 'idle';
    return true;
  }

  function notifyFocusState() {
    api.sendFocusState({
      active: timer.active,
      paused: timer.paused,
      phase: currentScreen,
      pauseCount: timer.pauseCount,
      voucherPending,
    });
  }

  function resizePanel() {
    if (resizeFrame) cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => {
      if (!expanded || $('panelView').hidden) return;
      const height = Math.ceil($('panelView').getBoundingClientRect().height) + 14;
      api.resizeWindow({ width: 340, height: Math.min(560, Math.max(260, height)), expanded: true }).catch(() => {});
    });
  }

  function showScreen(name) {
    const ids = {
      compose: 'composeScreen', focus: 'focusScreen', voucher: 'voucherScreen',
      review: 'reviewScreen', sound: 'soundScreen', settings: 'settingsScreen',
    };
    Object.values(ids).forEach((id) => { $(id).hidden = true; });
    $(ids[name] || ids.compose).hidden = false;
    currentScreen = ids[name] ? name : 'compose';
    $('backBtn').hidden = currentScreen === 'compose' || currentScreen === 'focus';
    $('footerNote').textContent = currentScreen === 'focus' ? '不打扰，只陪着' : '不催你，只陪你';
    if (currentScreen === 'compose') renderCompose();
    if (currentScreen === 'focus') renderFocus();
    if (currentScreen === 'voucher') renderVoucher(state.lastVoucher);
    if (currentScreen === 'review') renderReview();
    if (currentScreen === 'sound') renderSound();
    if (currentScreen === 'settings') renderSettings();
    resizePanel();
    notifyFocusState();
  }

  function renderLeaf() {
    const elapsed = timer.active ? timer.accumulated + (timer.running ? (Date.now() - timer.segmentStart) / 1000 : 0) : 0;
    const progress = timer.active ? Math.min(1, elapsed / timer.plannedSeconds) : (voucherPending ? 1 : 0);
    $('leafRing').style.setProperty('--progress', `${(progress * 360).toFixed(1)}deg`);
    const count = Math.min(4, (state.garden.leaves || 0) + timer.leavesGrown);
    $('leafExtra').innerHTML = Array.from({ length: count }, (_, i) => `<circle cx="${13 + i * 6}" cy="33" r="1.6" fill="currentColor" opacity=".75" />`).join('');
    $('leafBadge').hidden = !(state.reviewPending || voucherPending);
    const mode = state.settings.visibilityMode === 'focus-only' ? '仅专注时显示' : '边缘小叶子';
    $('statusLine').textContent = timer.active ? '安静陪你专注' : mode;
  }

  function plantMarkup(x, baseY, variant, isNew, isBloom) {
    const h = 18 + (variant % 3) * 4;
    const cls = isNew ? 'leaf-new' : '';
    const flower = isBloom
      ? `<g class="bloom-new" transform="translate(0 ${-h - 3})"><circle cx="-3" cy="0" r="3" fill="#f2c7bd"/><circle cx="3" cy="0" r="3" fill="#f2c7bd"/><circle cx="0" cy="-3" r="3" fill="#ffe0ae"/><circle cx="0" cy="0" r="2" fill="#e6a95c"/></g>`
      : '';
    return `<g class="${cls}" transform="translate(${x} ${baseY})">
      <path d="M0 0V-${h}" stroke="#3e9a72" stroke-width="2.2" stroke-linecap="round" />
      <ellipse cx="-6" cy="-${h * 0.55}" rx="6" ry="3" fill="#8ed59f" transform="rotate(-25 -6 ${-h * 0.55})" />
      <ellipse cx="6" cy="-${h * 0.72}" rx="6" ry="3" fill="#a6e0ae" transform="rotate(22 6 ${-h * 0.72})" />
      ${flower}
    </g>`;
  }

  function renderGardenStrip(animate) {
    const tone = SEASON_TONES[state.garden.seasonTone] || SEASON_TONES.spring;
    $('stripSkyA').setAttribute('stop-color', tone[0]);
    $('stripSkyB').setAttribute('stop-color', tone[1]);
    const total = Math.min(PLANT_SLOTS.length, (state.garden.leaves || 0) + timer.leavesGrown);
    const newFrom = Math.max(0, total - timer.leavesGrown);
    $('stripPlants').innerHTML = Array.from({ length: total }, (_, i) => {
      const slot = PLANT_SLOTS[i];
      return plantMarkup(slot[0], slot[1], i, Boolean(animate === 'leaf' && i >= newFrom), Boolean(animate === 'bloom' && i === total - 1));
    }).join('');
    $('stripDry').hidden = !state.garden.dry;
    if (animate === 'water') {
      const fx = $('waterFx');
      fx.hidden = false;
      fx.innerHTML = '<i></i><i></i>';
      setTimeout(() => { fx.hidden = true; fx.innerHTML = ''; }, 500);
    }
  }

  function renderTimer() {
    let remaining = timer.plannedSeconds;
    if (timer.active) {
      const elapsed = timer.accumulated + (timer.running ? (Date.now() - timer.segmentStart) / 1000 : 0);
      remaining = Math.max(0, timer.plannedSeconds - elapsed);
    }
    const seconds = Math.ceil(remaining);
    $('timerDisplay').textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
    $('timerRing').style.setProperty('--progress', `${((1 - remaining / Math.max(1, timer.plannedSeconds)) * 360).toFixed(1)}deg`);
    $('timerSub').textContent = timer.paused ? '暂停也没关系' : '安静地走完这一小步';
    $('pauseBtn').textContent = timer.paused ? '继续' : '暂停';
    $('pauseMeta').textContent = `分心 ${timer.pauseCount} 次 · 不扣分`;
    $('leafMeta').textContent = `长叶 ${timer.leavesGrown} 片`;
  }

  function renderCompose() {
    $('taskInput').value = state.currentTask.action || '';
    const concrete = isConcreteAction(state.currentTask.action);
    $('taskHint').textContent = concrete ? '写下具体动作，而不是一个模糊目标。' : '再具体一点：打开什么？写到哪里？';
    $('taskHint').classList.toggle('warn', !concrete && Boolean(state.currentTask.action));
    $('forceStartBtn').hidden = concrete || !state.currentTask.action;
    document.querySelectorAll('#durationRow .chip').forEach((chip) => {
      chip.classList.toggle('active', chip.dataset.minutes === String(selectedMinutes));
    });
    $('customRow').hidden = selectedMinutes !== 'custom';
    renderLeaf();
  }

  function renderFocus() {
    $('focusTask').textContent = state.currentTask.action || '正在专注';
    renderTimer();
    renderGardenStrip();
    renderLeaf();
  }

  function renderVoucher(voucher) {
    if (!voucher) return;
    $('voucherTime').textContent = new Date(voucher.createdAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    $('voucherWhat').textContent = voucher.what || '这一小步';
    $('voucherDuration').textContent = voucher.durationMinutes || 0;
    $('voucherPause').textContent = voucher.pauseCount || 0;
    $('voucherLeaves').textContent = voucher.leaves || 0;
    $('nextStepInput').value = voucher.nextStep || '';
    $('voucherGarden').textContent = `这次长了 ${voucher.leaves || 0} 片新叶，还开了一朵花。${state.garden.dry ? '花园有点干，浇点水就好。' : ''}`;
    renderLeaf();
  }

  function renderReview() {
    const review = buildReviewFor(state.today);
    $('reviewDate').textContent = state.today.replaceAll('-', ' / ');
    $('reviewSentence').textContent = review.sentence;
    $('reviewMinutes').textContent = review.minutes;
    $('reviewSessions').textContent = review.sessions;
    $('reviewBlooms').textContent = review.blooms;
    $('reviewList').innerHTML = review.vouchers.length
      ? review.vouchers.slice().reverse().map((v) => `<div>${escapeHtml(v.what)} · ${v.durationMinutes} 分钟${v.nextStep ? ` · 下一步：${escapeHtml(v.nextStep)}` : ''}</div>`).join('')
      : '<div>今天还没有专注凭证。今天到这里就好。</div>';
    renderLeaf();
  }

  function renderSound() {
    const mix = currentMix();
    $('soundRows').innerHTML = SOUND_NAMES.map((name) => `
      <label class="sound-row" data-sound="${name}">
        <span>${SOUND_LABELS[name]}</span>
        <input type="range" min="0" max="100" value="${Math.round((mix[name] || 0) * 100)}" data-volume="${name}" />
        <span data-value="${name}">${Math.round((mix[name] || 0) * 100)}%</span>
      </label>`).join('');
    $('soundRows').querySelectorAll('input[type="range"]').forEach((input) => {
      input.addEventListener('input', () => {
        const name = input.dataset.volume;
        const next = currentMix();
        next[name] = Number(input.value) / 100;
        enforceSoundLimit(next);
        state.settings.lastMix = next;
        const row = input.closest('.sound-row');
        SOUND_NAMES.forEach((key) => {
          const slider = row.parentElement.querySelector(`[data-volume="${key}"]`);
          const label = row.parentElement.querySelector(`[data-value="${key}"]`);
          if (slider) slider.value = Math.round((next[key] || 0) * 100);
          if (label) label.textContent = `${Math.round((next[key] || 0) * 100)}%`;
        });
        audio.setMix(next, 0.12);
        saveSoon();
      });
    });
    const presets = Object.keys(state.settings.soundPresets || {});
    $('presetSelect').innerHTML = presets.map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('');
    if (presets.includes(state.settings.activePreset)) $('presetSelect').value = state.settings.activePreset;
  }

  function renderSettings() {
    $('visibilitySelect').value = state.settings.visibilityMode === 'focus-only' ? 'focus-only' : 'always';
    $('hoverToggle').checked = state.settings.hoverReveal !== false;
    $('topToggle').checked = state.settings.alwaysOnTop !== false;
    $('autoHideToggle').checked = state.settings.autoHide !== false;
    $('presentationToggle').checked = false;
    $('hotkeyInput').value = state.settings.hotkey || 'Control+Alt+Space';
    $('autoHideAppsInput').value = (state.settings.autoHideApps || []).join(', ');
  }

  function elapsedSeconds() {
    if (!timer.active) return 0;
    return timer.accumulated + (timer.running ? (Date.now() - timer.segmentStart) / 1000 : 0);
  }

  function tick() {
    if (!timer.active || !timer.running) return;
    const elapsed = elapsedSeconds();
    const leaves = Math.floor(elapsed / 300);
    if (leaves > timer.leavesGrown) {
      timer.leavesGrown = leaves;
      state.focus.leavesGrown = leaves;
      renderGardenStrip('leaf');
      renderTimer();
      renderLeaf();
      saveSoon();
    }
    if (elapsed >= timer.plannedSeconds) finishFocus();
    else renderTimer();
  }

  function startFocus(force = false) {
    if (timer.active) return;
    const action = String(state.currentTask.action || '').trim();
    if (!action) {
      $('taskHint').textContent = '先写一个小到可以开始的动作。';
      $('taskHint').classList.add('warn');
      $('taskInput').focus();
      return;
    }
    if (!force && !isConcreteAction(action)) {
      $('taskHint').textContent = '再具体一点：打开什么？写到哪里？';
      $('taskHint').classList.add('warn');
      $('forceStartBtn').hidden = false;
      $('taskInput').focus();
      return;
    }
    const minutes = getMinutes();
    timer = {
      active: true, running: true, paused: false,
      plannedSeconds: minutes * 60, accumulated: 0,
      segmentStart: Date.now(), interval: null,
      pauseCount: 0, leavesGrown: 0, startedAt: Date.now(),
    };
    state.currentTask.status = 'focusing';
    state.focus = { active: true, paused: false, phase: 'focus', plannedMinutes: minutes, startedAt: Date.now(), endedAt: 0, actualSeconds: 0, pauseCount: 0, leavesGrown: 0, bloomed: false };
    state.garden.dry = false;
    state.garden.lastWateredAt = Date.now();
    state.settings.lastMix = currentMix();
    audio.fadeIn(state.settings.lastMix, 0.8);
    clearInterval(timer.interval);
    timer.interval = setInterval(tick, 250);
    renderGardenStrip('water');
    showScreen('focus');
    notifyFocusState();
    saveNow();
    showToast('开始啦，先浇一点水', 1500);
  }

  function pauseFocus() {
    if (!timer.active || !timer.running) return;
    timer.accumulated = elapsedSeconds();
    timer.running = false;
    timer.paused = true;
    timer.pauseCount += 1;
    state.focus.paused = true;
    state.focus.pauseCount = timer.pauseCount;
    audio.fadeOutAll(0.6);
    renderTimer();
    notifyFocusState();
    saveSoon();
    showToast('暂停也可以，慢慢来');
  }

  function resumeFocus() {
    if (!timer.active || !timer.running) {
      if (!timer.active) { startFocus(); return; }
      timer.segmentStart = Date.now();
      timer.running = true;
      timer.paused = false;
      state.focus.paused = false;
      audio.fadeIn(currentMix(), 0.4);
      renderTimer();
      notifyFocusState();
      saveSoon();
      showToast('回来啦，继续这一小步就好');
    }
  }

  function finishFocus() {
    if (!timer.active) return;
    clearInterval(timer.interval);
    const elapsed = elapsedSeconds();
    const minutes = Math.max(1, Math.round(elapsed / 60));
    const leaves = timer.leavesGrown;
    const mix = currentMix();
    const voucher = {
      id: `v-${Date.now()}`,
      date: state.today,
      what: state.currentTask.action || '这一小步',
      durationMinutes: minutes,
      nextStep: '',
      pauseCount: timer.pauseCount,
      soundMix: Object.assign({}, mix),
      leaves,
      bloomed: true,
      createdAt: Date.now(),
    };
    state.garden.leaves = (state.garden.leaves || 0) + leaves;
    state.garden.bloomsToday = (state.garden.bloomsToday || 0) + 1;
    state.garden.lastFocusDate = state.today;
    state.garden.dry = false;
    state.currentTask.status = 'done';
    state.vouchers.unshift(voucher);
    state.vouchers = state.vouchers.slice(0, 100);
    state.todayVouchers.push(voucher);
    state.lastVoucher = voucher;
    state.focus = { active: false, paused: false, phase: 'voucher', plannedMinutes: getMinutes(), startedAt: voucher.createdAt - elapsed * 1000, endedAt: voucher.createdAt, actualSeconds: elapsed, pauseCount: timer.pauseCount, leavesGrown: leaves, bloomed: true };
    timer.active = false;
    timer.running = false;
    timer.paused = false;
    voucherPending = true;
    audio.fadeOutAll(0.8);
    if (!autoHidden) setTimeout(() => audio.playChime(), 280);
    renderGardenStrip('bloom');
    renderLeaf();
    showScreen('voucher');
    notifyFocusState();
    saveNow();
    if (state.settings.visibilityMode === 'focus-only') setTimeout(dismissVoucher, 5000);
  }

  function dismissVoucher() {
    voucherPending = false;
    notifyFocusState();
    saveSoon();
    if (state.settings.visibilityMode === 'focus-only') api.hideWindow().catch(() => {});
    showScreen('compose');
  }

  function copyText(text) {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    } else fallbackCopy(text);
  }

  function fallbackCopy(text) {
    const area = document.createElement('textarea');
    area.value = text;
    document.body.appendChild(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }

  function roundRect(ctx, x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + width, y, x + width, y + height, r);
    ctx.arcTo(x + width, y + height, x, y + height, r);
    ctx.arcTo(x, y + height, x, y, r);
    ctx.arcTo(x, y, x + width, y, r);
    ctx.closePath();
  }

  function wrap(ctx, text, x, y, maxWidth, lineHeight, maxLines = 3) {
    const chars = Array.from(String(text || ''));
    let line = '';
    let lines = 0;
    chars.forEach((char) => {
      if (ctx.measureText(line + char).width > maxWidth && line) {
        ctx.fillText(line, x, y + lines * lineHeight);
        lines += 1;
        line = char;
      } else line += char;
    });
    if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineHeight);
  }

  function drawCard(kind) {
    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 900;
    const ctx = canvas.getContext('2d');
    const bg = ctx.createLinearGradient(0, 0, 720, 900);
    bg.addColorStop(0, '#f6fbf7');
    bg.addColorStop(1, '#e5f1e8');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 720, 900);
    ctx.fillStyle = '#3e9a72';
    roundRect(ctx, 48, 48, 150, 40, 20);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '600 19px "Microsoft YaHei UI", sans-serif';
    ctx.fillText(kind === 'voucher' ? '专注凭证' : '每日复盘', 82, 75);
    ctx.fillStyle = '#6f8a80';
    ctx.font = '17px "Microsoft YaHei UI", sans-serif';
    ctx.fillText(state.today.replaceAll('-', ' / '), 48, 128);

    let stats;
    let mainText;
    let lines;
    if (kind === 'voucher') {
      const v = state.lastVoucher || {};
      mainText = v.what || '';
      stats = [[v.durationMinutes || 0, '专注分钟'], [v.pauseCount || 0, '次暂停'], [v.leaves || 0, '片新叶']];
      lines = [`下一步：${v.nextStep || '以后再定也没关系'}`, `花园：长了 ${v.leaves || 0} 片叶，开了一朵花`];
    } else {
      const r = buildReviewFor(state.today);
      mainText = r.sentence;
      stats = [[r.minutes, '专注分钟'], [r.sessions, '次专注'], [r.blooms, '朵花']];
      lines = r.vouchers.length ? r.vouchers.map((v) => `${v.what} · ${v.durationMinutes} 分钟`) : ['今天到这里就好。'];
    }
    ctx.fillStyle = '#223a34';
    ctx.font = 'bold 34px "Microsoft YaHei UI", sans-serif';
    wrap(ctx, mainText, 48, 198, 620, 48, 3);
    stats.forEach((item, index) => {
      const x = 48 + index * 212;
      ctx.fillStyle = 'rgba(255,255,255,.82)';
      roundRect(ctx, x, 350, 196, 112, 20);
      ctx.fill();
      ctx.fillStyle = '#2b7356';
      ctx.font = 'bold 38px "Microsoft YaHei UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(item[0]), x + 98, 410);
      ctx.fillStyle = '#6f8a80';
      ctx.font = '16px "Microsoft YaHei UI", sans-serif';
      ctx.fillText(item[1], x + 98, 442);
      ctx.textAlign = 'left';
    });
    ctx.fillStyle = 'rgba(255,255,255,.7)';
    roundRect(ctx, 48, 500, 624, 300, 24);
    ctx.fill();
    ctx.fillStyle = '#3e5f54';
    ctx.font = '18px "Microsoft YaHei UI", sans-serif';
    lines.slice(0, 8).forEach((line, index) => ctx.fillText(line.slice(0, 36), 76, 548 + index * 32));
    ctx.fillStyle = '#94a9a0';
    ctx.font = '15px "Microsoft YaHei UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('桌边小园 · 不比较，只生长', 360, 858);
    return canvas.toDataURL('image/png');
  }

  async function saveCard(kind) {
    const result = await api.saveCard({
      dataUrl: drawCard(kind),
      name: kind === 'voucher' ? `专注凭证-${state.today}.png` : `每日复盘-${state.today}.png`,
    });
    showToast(result.ok ? '已保存图片' : (result.canceled ? '已取消' : '保存失败'));
  }

  function bindEvents() {
    $('taskInput').addEventListener('input', () => {
      state.currentTask.action = $('taskInput').value;
      state.currentTask.createdAt = state.currentTask.createdAt || Date.now();
      renderCompose();
      saveSoon();
    });
    $('taskInput').addEventListener('keydown', (event) => {
      if (event.key === 'Enter') startFocus();
    });
    $('forceStartBtn').addEventListener('click', () => startFocus(true));

    document.querySelectorAll('#durationRow .chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        selectedMinutes = chip.dataset.minutes === 'custom' ? 'custom' : Number(chip.dataset.minutes);
        renderCompose();
      });
    });
    $('customMinutes').addEventListener('input', () => {
      selectedMinutes = 'custom';
      renderCompose();
    });

    $('startBtn').addEventListener('click', () => (timer.paused ? resumeFocus() : startFocus()));
    $('pauseBtn').addEventListener('click', () => (timer.paused ? resumeFocus() : pauseFocus()));
    $('stopBtn').addEventListener('click', finishFocus);

    $('soundLink').addEventListener('click', () => showScreen('sound'));
    $('settingsLink').addEventListener('click', () => showScreen('settings'));
    $('reviewLink').addEventListener('click', () => { state.reviewPending = false; saveSoon(); showScreen('review'); });
    $('voucherLink').addEventListener('click', () => showScreen('voucher'));
    $('backBtn').addEventListener('click', () => {
      if (currentScreen === 'voucher') dismissVoucher();
      else showScreen('compose');
    });
    $('hideBtn').addEventListener('click', () => api.hideWindow());

    $('leafView').addEventListener('click', () => api.showWindow().then(() => showScreen(timer.active ? 'focus' : 'compose')));
    $('leafView').addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') $('leafView').click();
    });

    $('copyVoucherBtn').addEventListener('click', () => {
      const v = state.lastVoucher || {};
      copyText(`【专注凭证】\n做了什么：${v.what || ''}\n专注时长：${v.durationMinutes || 0} 分钟\n下一步：${v.nextStep || '以后再定也没关系'}\n分心 ${v.pauseCount || 0} 次 · 长叶 ${v.leaves || 0} 片`);
      showToast('文案已复制');
    });
    $('saveVoucherBtn').addEventListener('click', () => saveCard('voucher'));
    $('dismissVoucherBtn').addEventListener('click', dismissVoucher);
    $('nextStepInput').addEventListener('input', () => {
      const next = $('nextStepInput').value;
      if (state.lastVoucher) state.lastVoucher.nextStep = next;
      state.currentTask.action = next;
      state.currentTask.status = next ? 'idle' : 'done';
      saveSoon();
    });
    $('copyReviewBtn').addEventListener('click', () => {
      const r = buildReviewFor(state.today);
      copyText(`【桌边小园 · 每日复盘 ${state.today}】\n${r.sentence}\n专注 ${r.minutes} 分钟 · ${r.sessions} 次专注 · 开 ${r.blooms} 朵花\n${r.vouchers.map((v) => `${v.what} · ${v.durationMinutes} 分钟`).join('\n')}`);
      showToast('文案已复制');
    });
    $('closeReviewBtn').addEventListener('click', () => {
      state.reviewPending = false;
      saveSoon();
      showScreen('compose');
    });

    $('presetSelect').addEventListener('change', () => {
      const name = $('presetSelect').value;
      const preset = state.settings.soundPresets[name];
      if (!preset) return;
      state.settings.lastMix = Object.assign({ rain: 0, cafe: 0, forest: 0, keyboard: 0 }, preset);
      state.settings.activePreset = name;
      audio.setMix(state.settings.lastMix, 0.25);
      renderSound();
      saveSoon();
    });
    $('savePresetBtn').addEventListener('click', () => {
      const name = $('presetSelect').value || '我的场景';
      state.settings.soundPresets[name] = Object.assign({}, currentMix());
      state.settings.activePreset = name;
      saveNow();
      showToast('已保存场景');
    });

    $('visibilitySelect').addEventListener('change', () => {
      state.settings.visibilityMode = $('visibilitySelect').value;
      api.setVisibilityMode(state.settings.visibilityMode);
      saveSoon();
    });
    $('hoverToggle').addEventListener('change', () => {
      state.settings.hoverReveal = $('hoverToggle').checked;
      api.setHoverReveal(state.settings.hoverReveal);
      saveSoon();
    });
    $('topToggle').addEventListener('change', () => {
      state.settings.alwaysOnTop = $('topToggle').checked;
      api.setAlwaysOnTop(state.settings.alwaysOnTop);
      saveSoon();
    });
    $('autoHideToggle').addEventListener('change', () => {
      state.settings.autoHide = $('autoHideToggle').checked;
      api.setAutoHide(state.settings.autoHide);
      saveSoon();
    });
    $('presentationToggle').addEventListener('change', () => {
      api.setPresentationMode($('presentationToggle').checked);
      showToast($('presentationToggle').checked ? '已进入投屏隐藏' : '已退出投屏隐藏');
    });
    $('applyHotkeyBtn').addEventListener('click', () => {
      const value = $('hotkeyInput').value.trim() || 'Control+Alt+Space';
      api.setHotkey(value).then(() => { state.settings.hotkey = value; saveSoon(); showToast('快捷键已更新'); });
    });
    $('autoHideAppsInput').addEventListener('change', () => {
      state.settings.autoHideApps = $('autoHideAppsInput').value.split(/[,，]/).map((item) => item.trim().toLowerCase()).filter(Boolean);
      saveSoon();
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && expanded && !timer.active) api.hideWindow();
    });
  }

  function bindDrag() {
    const handle = $('dragHandle');
    handle.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || event.target.closest('.no-drag')) return;
      dragging = true;
      dragPointerId = event.pointerId;
      handle.setPointerCapture(event.pointerId);
      api.dragStart({ x: event.screenX, y: event.screenY }).catch(() => {});
      event.preventDefault();
    });
    handle.addEventListener('pointermove', (event) => {
      if (!dragging || event.pointerId !== dragPointerId) return;
      api.dragMove({ x: event.screenX, y: event.screenY }).catch(() => {});
    });
    const end = (event) => {
      if (!dragging || (event && event.pointerId !== dragPointerId)) return;
      dragging = false;
      dragPointerId = null;
      api.dragEnd().then(() => saveNow()).catch(() => {});
    };
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  }

  function bindMainEvents() {
    api.on('view:expanded', () => {
      expanded = true;
      $('leafView').hidden = true;
      $('panelView').hidden = false;
      reviewShownThisExpansion = false;
      if (state.reviewPending && !timer.active && currentScreen === 'compose') {
        showScreen('review');
        reviewShownThisExpansion = true;
      } else {
        showScreen(currentScreen);
      }
    });
    api.on('view:collapsed', () => {
      expanded = false;
      $('panelView').hidden = true;
      $('leafView').hidden = false;
      renderLeaf();
    });
    api.on('global:toggle-focus', () => {
      if (timer.active) (timer.paused ? resumeFocus() : pauseFocus());
      else startFocus();
    });
    api.on('auto-hide-changed', (value) => {
      autoHidden = Boolean(value);
      renderLeaf();
    });
    api.on('review:ready', () => {
      state.reviewPending = true;
      renderLeaf();
      saveSoon();
    });
    api.on('review:open', () => {
      state.reviewPending = false;
      showScreen('review');
      saveSoon();
    });
    api.on('voucher:open-latest', () => showScreen('voucher'));
  }

  async function init() {
    state = normalizeState(await api.getState());
    if (rolloverIfNeeded()) await saveNow();
    bindEvents();
    bindDrag();
    bindMainEvents();
    renderSettings();
    renderSound();
    renderCompose();
    renderLeaf();
    notifyFocusState();
    await api.resizeWindow({ width: 44, height: 44, expanded: false }).catch(() => {});
  }

  init().catch((error) => {
    console.error('[desk-garden] init failed', error);
    document.body.innerHTML = '<div style="padding:16px;color:#334;background:#fff;border-radius:12px;font:12px sans-serif">小园加载失败，请重启应用。</div>';
  });
})();
