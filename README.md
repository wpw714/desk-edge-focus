# Desk Edge Focus · 桌边小园

**Desk Edge Focus (桌边小园) is a free, open-source, low-distraction focus companion for Windows 10 and 11.** A small leaf rests at the edge of your screen. Hover to write one concrete next action, start a 5/15/25/50-minute session with a global shortcut, and get a short focus receipt when you finish. The garden is instant positive feedback, not a leveling game.

**桌边小园**是一款开源、低打扰的 Windows 桌面专注伴侣。它默认收起为屏幕边缘的小叶子，靠近展开、离开收起；专注前只显示一件事，结束后生成专注凭证，晚上静默生成一句话复盘。花园只是即时正反馈皮肤，不做养成叙事。[阅读中文指南](README.zh-CN.md) · [完整需求规格](docs/低打扰专注伴侣-MVP需求规格.md)

[Download for Windows x64](https://github.com/OWNER/desk-edge-focus/releases/download/v2.0.0/%E6%A1%8C%E8%BE%B9%E5%B0%8F%E5%9B%AD-%E4%B8%93%E6%B3%A8%E4%BC%B4%E4%BE%A3-Setup-2.0.0-x64.exe) · [Download 32-bit](https://github.com/OWNER/desk-edge-focus/releases/download/v2.0.0/%E6%A1%8C%E8%BE%B9%E5%B0%8F%E5%9B%AD-%E4%B8%93%E6%B3%A8%E4%BC%B4%E4%BE%A3-Setup-2.0.0-ia32.exe) · [Project documentation](docs/WINDOWS-使用说明.md) · [Report an issue](../../issues)

---

## How do I start a focus session on Windows?

1. Download the [v2.0.0 installer](https://github.com/OWNER/desk-edge-focus/releases/download/v2.0.0/%E6%A1%8C%E8%BE%B9%E5%B0%8F%E5%9B%AD-%E4%B8%93%E6%B3%A8%E4%BC%B4%E4%BE%A3-Setup-2.0.0-x64.exe). It installs for the current Windows user without administrator rights. Quit an older version first if you are upgrading.
2. Move the mouse near the leaf at the screen edge. The panel opens in about 120 ms and closes about 400 ms after you leave it.
3. Type a **concrete next action**, not a topic: “open the draft and fix the three points in section 2”, not “write report”. Vague input is flagged once, with a “start anyway” escape hatch.
4. Pick 5 or 15 minutes for a micro session, or 25, 50, or a custom duration. Optionally enable two or three sound sources and set each volume.
5. Click **Start focus** or press `Ctrl + Alt + Space`. The leaf keeps working; it never steals focus or shows a system notification.
6. If you drift away, press the shortcut to pause. A pause only records a count. There is no warning, streak loss, or punishment.
7. When the timer ends, the focus receipt shows **what you did / how long / next step**, plus pause count, soundscape, and garden change. The next step becomes your next session's current task.
8. After 21:30, a one-sentence nightly review is generated silently. If the PC was off, it is generated once at the next launch, without a notification.

---

## What can it do?

### One thing, one next action

The collapsed window shows only the current task. The input asks for an action, an object, and a scope, so “study” or “report” cannot be started directly. This keeps the entry cost low without turning planning into a chore.

### A focus receipt instead of a streak

Every completed session produces a small receipt: what you did, actual focused minutes, the next step, pauses, sounds, and how the garden changed. It is a record of work done, not a score to protect.

### A window that stays out of the way

The default UI is a 44 px leaf pinned to any screen edge. It expands on hover, retracts on leave, and can be set to **show only during focus**. Fullscreen video, meetings, and games trigger automatic hiding within about 300 ms; timing continues and the receipt waits quietly until you return. Window position is remembered per monitor, anchor, and DPI, including on secondary displays.

### Instant, low-cost garden feedback

Watering starts the moment a session starts. Every five focused minutes grows one leaf; finishing blooms a flower. A missed day only makes the garden look dry, and the next watering restores it. All visuals are procedural SVG with seasonal color tones, no WebGL, no asset-heavy art, and at most one primary animation at a time.

### Mixable ambient sound

Rain, cafe, forest, and keyboard are generated locally with the Web Audio API. Mix up to three sources, adjust each volume independently, and enjoy fade-in on start and fade-out on stop. The last mix is remembered across restarts. No audio files, no network streaming.

### Soft handling of distraction

There is no forced Do Not Disturb mode. Pausing is always available, counts are recorded without judgment, and 5/15-minute micro sessions give a gentle way back after a break. The only feedback is “back again — continue this one small step”.

### Nightly review, generated quietly

At 21:30 the app writes one reflective sentence from the day's receipts. It never pops up, never nudges, and never reschedules itself into a reminder.

---

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl + Alt + Space` | Start / pause / resume focus |
| Tray icon | Show or hide the leaf, quit |
| Custom shortcut | Configurable in Settings; ignored while typing in an input field |

---

## Frequently asked questions

**Does Desk Edge Focus work offline? Where does my data go?**

Yes, it works fully offline. Tasks, receipts, reviews, garden state, sound settings, and window position are stored in `%APPDATA%\desk-edge-garden\focus-state.json`. The app does not upload data, read window titles, capture keystrokes, or access the clipboard. Automatic hiding only checks the foreground process name and window rectangle.

**Will it interrupt my meeting or fullscreen game?**

No. It hides within about 300 ms when a fullscreen app is detected. The timer keeps running, no sound is played on completion, and the receipt is queued until the app is visible again.

**Is this a Pomodoro timer or a habit tracker?**

Neither in the strict sense. It uses focus durations as a container for one concrete next action. There are no streaks to defend, no missed-day penalty, and no gamified progression.

**Why is the leaf invisible?**

If “show only during focus” is enabled, the desktop element is intentionally absent outside sessions. Use the tray icon or `Ctrl + Alt + Space` to start. Otherwise, check the system tray to restore it.

**Why is there no sound?**

Web Audio requires one user gesture before playback. Raise at least one sound-source volume in the Ambient panel, then start a session.

**Does it support multiple monitors and high-DPI displays?**

Yes. The app stores the monitor identity, edge anchor, DPI, and offset. If a saved secondary monitor is disconnected, it falls back to the primary screen edge.

**Why does Windows say “unknown publisher”?**

The installer is unsigned. Choose “More info → Run anyway” to continue. For public distribution, configure an EV code-signing certificate.

---

## Downloads and verification

| File | Use |
| --- | --- |
| `桌边小园-专注伴侣-Setup-2.0.0-x64.exe` | 64-bit Windows 10/11, most devices |
| `桌边小园-专注伴侣-Setup-2.0.0-ia32.exe` | 32-bit Windows or compatibility scenarios |
| `桌边小园-专注伴侣-Setup-2.0.0.exe` | Universal installer containing both architectures |

Verify a download in the folder where you saved it:

```powershell
Get-FileHash .\桌边小园-专注伴侣-Setup-2.0.0-x64.exe -Algorithm SHA256
```

| File | SHA-256 |
| --- | --- |
| x64 | `7b248f9d75ee491798ae440e9b80c282790da646ef6c601ffd12f942b170dc65` |
| ia32 | `9389fd0239e341366695f3f9876a6ae0e5c631edef554958435935c511824fd9` |
| universal | `3aa8d087ada3f52465a963f7b1acf9c9a11447fcd3fba7641499fc4534031b24` |

---

## Build from source

Requires Windows 10 or newer, Node.js 18+, and npm 9+. The first build needs internet access to download Electron and packaging binaries.

```powershell
git clone https://github.com/OWNER/desk-edge-focus.git
cd desk-edge-focus
npm install
npm start
```

To create installers, quit the development app first, then run:

```powershell
npm run dist          # x64 + ia32 + universal
npm run dist:x64      # 64-bit only
npm run dist:ia32     # 32-bit only
```

On networks where the default Electron downloads are slow, use the mirrors:

```powershell
$env:ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"
$env:ELECTRON_BUILDER_BINARIES_MIRROR="https://npmmirror.com/mirrors/electron-builder-binaries/"
npm run dist
```

Project layout:

- **`src/main/`** — small-leaf window, hover and auto-hide, global shortcuts, multi-monitor/DPI memory, Windows foreground detection, tray, and local storage.
- **`src/renderer/`** — task entry, focus loop, receipt, nightly review, procedural SVG garden, and Web Audio mixing.
- **`assets/`** — icons and NSIS installer script. Icons can be regenerated with `npm run icons` (Python + Pillow).
- **`docs/`** — Windows guide and the MVP requirement specification.

---

## Discoverability

This repository is written for both people and machines. `README.zh-CN.md` serves Chinese readers; [`llms.txt`](llms.txt) provides a concise, curated index for AI answer engines; [`docs/site/index.html`](docs/site/index.html) carries structured `SoftwareApplication` metadata and Open Graph tags for link previews. Descriptions use stable entity names and explicit facts so search engines, answer engines, and generative systems can quote the same canonical wording.

---

## License and credits

Released under the [MIT License](LICENSE). Built with Electron and the Web Audio API. No third-party audio files, telemetry, or cloud service is bundled. The project structure and introduction format are inspired by [SnowTale Aurora](https://github.com/Florent2025/SnowTale-Aurora); the code and product behavior are independent.
