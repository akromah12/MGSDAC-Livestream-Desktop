# MGSDAC Livestream (desktop app)

The Melbourne-Ghana SDA livestream **Control Panel** as a desktop app for **Windows and Mac**, built with
[Tauri 2](https://tauri.app). It is a copy of the MGSDA livestream package (graphics, Control Panel, hymns,
BibleShow themes, LyricDisplay templates, OBS scene list and manuals) with its own built-in server, so there is no
PowerShell window to keep open and it also runs on a Mac.

## What the app does

- **Opens the Control Panel in its own window.** All pages work as in the package: Program Rundown, graphics,
  cameras, layouts, videos, highlights, music, presentations, recording, screens, iPad / phone.
- **First start:** asks where to keep everything (Cancel = `Documents/MGSDAC Livestream`; computers that already have that folder keep using it), then copies the graphics there. **Tools > Change data folder** moves it later (copies everything, then restarts; run *Set up OBS scenes* again after). If the folder's drive is not plugged in, the app asks for it instead of starting empty. vMix and OBS load the graphics from there,
  and rundowns, guests, photos, music, videos and recordings are saved there. App updates replace the app's own files
  but never the operator's.
- **Camera Multiview** (Camera Multiview page): every camera in vMix / OBS (capture cards, webcams, NDI, SRT) in a grid
  of up to 9 on a screen of its own (vMix: Fullscreen 2, Output 2-4 / NDI or External 2; OBS: a projector, full screen or
  in a window), with names and red (on air) / green (preview) / blue (in-house) borders. It is its own vMix / OBS input
  ("CAM MULTIVIEW"), never on program or the in-house mixer, so it does not change LIVE or IN-HOUSE and they do not change it.
  Cameras added or removed in vMix / OBS are picked up automatically. The panel shows only names and tally (no video).
- **Built-in server** on port **8095** (the PowerShell panels use 8090 / 8091, so they can run side by side).
- **iPad / phone:** same as the package: set a PIN on the panel's iPad / phone page and scan the QR code.
  Windows asks once to allow the app on the network: choose **Private networks**.
- **Tools menu:** *Set up OBS scenes* (replaces `obs\Set up OBS.cmd`), *Open graphics folder*, *Open manuals*,
  *Reload panel*.

## Windows and Mac

| | Windows | Mac |
|---|---|---|
| vMix | yes (on this PC, or another PC by address) | controls vMix on a Windows PC over the network |
| OBS Studio | yes | yes (OBS for Mac) |
| BibleShow | yes (NDI) | receive BibleShow from a Windows PC over NDI (DistroAV plugin in OBS) |
| LyricDisplay | yes | if LyricDisplay runs on the Mac |
| PowerPoint slides in OBS | yes (needs PowerPoint) | export slides as pictures instead |
| Cameras in OBS | DirectShow | macOS cameras (picked automatically) |

On a Mac every graphic loads into OBS through the app's server (`http://127.0.0.1:8095/...`), so keep the app open
while OBS shows graphics.

## Building

**Windows** (this repo was built on Windows 11):

```powershell
powershell -ExecutionPolicy Bypass -File scripts\build-windows.ps1
```

Installer: `src-tauri\target\release\bundle\nsis\MGSDAC Livestream_<version>_x64-setup.exe`
(no MSI: the MSI format can't hold the Twi letters in some hymn file names).

**Mac** (on the Mac, from Terminal in this folder):

```bash
bash scripts/build-mac.sh
```

Installer: `src-tauri/target/universal-apple-darwin/release/bundle/dmg/` (one app for Apple Silicon and Intel).
The app isn't signed with an Apple Developer ID, so the first time: right-click the app > **Open** > **Open**.

## Layout

- `package/` the MGSDA livestream package copy bundled into the app (graphics, panel, hymns, themes, manuals)
- `src-tauri/src/server.rs` the panel server (port of `panel-server.ps1`)
- `src-tauri/src/obs_setup.rs` OBS scene setup (port of `Set up OBS.ps1`)
- `src-tauri/src/sync.rs` copies the graphics to Documents on first start / after updates
- `src-tauri/src/main.rs` window, menu, start-up
