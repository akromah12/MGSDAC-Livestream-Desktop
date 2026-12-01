OBS STUDIO SETUP - Melbourne-Ghana SDA
==========================================================================================

The Control Panel can run the livestream in vMix or in OBS Studio. Switch any time with the vMix | OBS box at
the top right of the panel: the same pages, rundowns, layouts, videos, music, highlights and recording work in both.

FILES
  Set up OBS.cmd        One click (with OBS closed): puts this package's scenes into OBS, a 1920x1080 30 fps profile
                        (recordings saved as MP4 in ChurchGraphics\recordings), turns on OBS WebSocket (port 4455, password
                        made automatically) and turns on Studio Mode. Run it again any time to reset the OBS scenes
                        (the old ones are kept as a .bak file). Works after moving the package or on another PC.
  Set up OBS.ps1        The script behind it.
  obs-scenes.json       The scene list (same inputs as the vMix preset). Edit it to add scenes, then run setup again.
  Melbourne-Ghana SDA.json           The generated OBS scene collection, for OBS > Scene Collection > Import (paths are for
                        this PC; Set up OBS.cmd makes the right paths automatically).

FIRST TIME
  1. Install OBS Studio (obsproject.com, or: winget install OBSProject.OBSStudio) and, for BibleShow over NDI,
     the DistroAV plugin (winget install DistroAV.DistroAV) with the NDI Runtime / NDI Tools.
  2. Close OBS, double-click Set up OBS.cmd. OBS opens with the scenes.
  3. Open the panel with Start Control Panel, choose OBS at the top right. The dot turns green ("OBS connected").
     The panel switches OBS to this package's scenes by itself (ANZGAC and MGSDA can share one OBS), and picks the
     first real camera for CAM 1 (change it in OBS: double-click CAM 1 [src]).

HOW THE VMIX IDEAS MAP TO OBS
  vMix input            = an OBS scene with the same name (its picture is the source "<name> [src]" inside it)
  Preview / Program     = OBS Studio Mode. Fade, Cut and Stinger (the package stinger, cut point 600 ms)
  Overlays 1-8          = the OVERLAYS scene, nested on top of every scene: lower thirds, bug, ticker, BibleShow
  Layouts               = the LAYOUT scene: cameras / slides / videos placed at the exact window sizes + the frame
  Music                 = the MUSIC source inside OVERLAYS (heard whatever is on screen); playlist kept by the panel
  Presentations         = PowerPoint exports the slides to pictures (needs PowerPoint on this PC), one shown at a time
  Videos / Highlights   = media sources: play while on air, pause off air (like vMix Auto Play / Auto Pause)
  Recording             = OBS recording, into the folder on the Recording page
  In-house screens      = OBS has one program output: screens use OBS full-screen projectors on other monitors
                          (no separate in-house lower thirds, as with vMix Basic/HD)

GOOD TO KNOW
  - Keep OBS open while the panel is in OBS mode. vMix can stay closed.
  - The graphics load straight from the package files (http://absolute/...). The hymn lyrics graphics load through the
    panel server instead (OBS only lets them reach LyricDisplay that way): keep Start Control Panel open for lyrics.
  - Full guide: manuals\ (OBS Studio Manual, PDF and Word).
  - Don't rename the OVERLAYS scene or the "[src]" sources; rename scenes from the panel's Inputs page or in OBS.