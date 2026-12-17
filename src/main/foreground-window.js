'use strict';

const { execFile } = require('child_process');
const path = require('path');

const PS_SCRIPT = String.raw`
$src = @'
using System;
using System.Runtime.InteropServices;
public class DeskGardenWin32 {
  [StructLayout(LayoutKind.Sequential)]
  public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
}
'@
Add-Type -TypeDefinition $src -ErrorAction SilentlyContinue
$hWnd = [DeskGardenWin32]::GetForegroundWindow()
$rect = New-Object DeskGardenWin32+RECT
[void][DeskGardenWin32]::GetWindowRect($hWnd, [ref]$rect)
$procId = [uint32]0
[void][DeskGardenWin32]::GetWindowThreadProcessId($hWnd, [ref]$procId)
$processName = ''
if ($procId -gt 0) {
  $p = Get-Process -Id $procId -ErrorAction SilentlyContinue
  if ($p) { $processName = $p.ProcessName }
}
"{0}|{1}|{2}|{3}|{4}" -f $processName, $rect.Left, $rect.Top, $rect.Right, $rect.Bottom
`;

function powershellPath() {
  const systemRoot = process.env.SystemRoot || 'C:\\Windows';
  return path.join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
}

function getForegroundInfo() {
  return new Promise((resolve) => {
    execFile(
      powershellPath(),
      ['-NoProfile', '-NonInteractive', '-Command', PS_SCRIPT],
      { timeout: 1800, windowsHide: true, maxBuffer: 64 * 1024 },
      (error, stdout) => {
        if (error || !stdout) {
          resolve(null);
          return;
        }
        const parts = String(stdout).trim().split('|');
        if (parts.length < 5) {
          resolve(null);
          return;
        }
        const [processName, left, top, right, bottom] = parts.map((part) => part.trim());
        const rect = {
          left: Number(left),
          top: Number(top),
          right: Number(right),
          bottom: Number(bottom),
        };
        if (Object.values(rect).some((value) => !Number.isFinite(value))) {
          resolve(null);
          return;
        }
        resolve({ processName: processName.toLowerCase(), rect });
      },
    );
  });
}

module.exports = { getForegroundInfo };
