; 桌边小园 NSIS 安装脚本扩展。
; electron-builder 会在生成安装包时自动包含该文件。
; 默认安装为当前用户，无需管理员权限；卸载时保留用户数据（专注记录与小花园）。

!macro customInstall
  ; 无需额外安装步骤：应用为纯 Electron 程序，不依赖 WebView2 / .NET / Python。
!macroend

!macro customUnInstall
  ; 有意不删除 %APPDATA%\desk-edge-garden，避免用户丢失花园记录。
!macroend
