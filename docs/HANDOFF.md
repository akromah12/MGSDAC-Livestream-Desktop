# Handoff: ANZGAC / MGSDAC Livestream desktop apps

Read this first when starting a new Claude Code session on this project (for example on the vMix PC).
Written 2026-12-13 at the end of a long session on the operator's Mac. The same file is in both repos.

## 1. The two apps

| | ANZGAC | MGSDAC |
|---|---|---|
| Repo | `akromah12/ANZGAC-Livestream-Desktop` | `akromah12/MGSDAC-Livestream-Desktop` |
| App name / port | "ANZGAC Livestream", **8096** | "MGSDAC Livestream", **8095** |
| Graphics folder in `package/` | `Graphics/` | `ChurchGraphics/` |
| Brand | green `#12924a` (`--orange` var name kept), deep green `#0b6b35`, gold `#ffc23d`, gold-soft `#f2c766`, cream `#f5f1e6`, ink `#04170e`, glass `rgba(4,23,14,.86)` | orange `#f5821f`, deep `#d96a0e`, gold `#fca311`, cream `#f4ede4`, charcoal `#3d3935`, ink `#1c1a18`, navy `#14213d`, glass `rgba(24,22,20,.86)` |

The code is the same in both repos except `APP_NAME` / `PORT` in `src-tauri/src/main.rs`, the Cargo package
name, and the panel content (rundown defaults, titles, graphics). **Make every change in both repos.**
Fonts: Montserrat (variable, 100-900) and Crimson Text, in `package/<gfx>/../fonts`. Brand variables:
`package/<gfx>/overlays/shared/brand.css`.

### How it is built
- Tauri 2 (Rust) in `src-tauri/`. `server.rs` is the panel's local web server (one thread per request) on `0.0.0.0:<PORT>`.
- The panel is plain HTML/JS in `package/<gfx>/control/` (`Control Panel.html` + `extras.js`, `media.js`, `stingers.js`,
  `multiview.js`, `ptz.js`, `obs-bridge.js`, `where.js`, `live.js`, `dialogs.js` (SweetAlert2 `UI.alert/confirm/prompt/toast/upload`) …).
- On start, `sync.rs` copies `package/` into the **data folder** (Documents/<App name>, or the folder the user chose)
  whenever the version+commit changes. vMix / OBS load graphics from the data folder.
- Graphics are HTML pages in `overlays/` loaded into vMix **Browser inputs** with `BrowserNavigate` (`urlFor(g)` puts the
  field values in the query string; `shared/brand.js` `BRAND.bind()` fills `data-f` elements). The graphic list is `const G = [...]`
  in `Control Panel.html` (id, kind `lt`/`fs`/`bug`/…, overlay channel `ch`, fields `f`).
- Memory-saver slot inputs in the lean vMix preset: `LT - Lower Third`, `FS - A` / `FS - B`, `FRAME - Layout`.
- LIVE / IN-HOUSE / BOTH switch: IN-HOUSE = vMix **Mix 2**, sent to Fullscreen 2 / Outputs 2-4 (Screens page).
- OBS mode: `obs-bridge.js` answers the panel's vMix API calls through OBS WebSocket (4455). OBS stays on HTML graphics.

### Releasing (important)
- PR per change, in both repos. **Merge only when the user says so.**
- A build runs only when `src-tauri/tauri.conf.json` changes on `main` (`.github/workflows/build.yml`).
  Bump the version in `tauri.conf.json`, `src-tauri/Cargo.toml` and the package entry in `src-tauri/Cargo.lock`.
- Actions minutes are limited: the user makes the repos **public** for a build and private again after.
  **Build only when the user asks.** Releases get notes, including the Mac fix:
  `xattr -cr "/Applications/<App name>.app"`.
- Current release: **v1.0.14** (both, built 2026-12-13): GT titles. Next: **1.0.15** = lyrics and Bible without the panel (section 6).

## 2. What 1.0.13 added (agent mode), all merged
- `src-tauri/src/agent.rs`: Tools > Agent mode runs the app with no window (tray icon with name / PIN / address; Open
  panel, Turn off agent mode, Quit), starts with the computer (Windows `HKCU\...\Run`, Mac LaunchAgent), makes a PIN.
- Network search: every copy answers UDP `CGFIND1` on its port; `/__find` lists them; `where.js` shows the picker.
- `/__agent` (name, agent on, PIN + addresses on this computer only).
- `/__vmixev`: vMix TCP API (port 8099) `SUBSCRIBE TALLY` + `SUBSCRIBE ACTS` passed on as Server-Sent Events;
  `live.js` fires `vmix-change` and `extras.js` refreshes the open page at once (1 s polls stay as backup).
- Not yet verified on Windows: the tray icon, start with Windows, firewall for the search, the TCP push. Please check.

## 3. The operator's setup
- **vMix PC (Windows laptop)**: vMix + the app in agent mode. Thunderbolt port, mbeat 15-in-1 USB-C dock
  (MB-UCD-X15) with 100 W PD charger and gigabit Ethernet.
- **Cameras**: 3 × FoMaKo K20UH PTZ, HDMI → Elgato Cam Link → the dock's 3 USB 3.0 ports → vMix Video Capture
  inputs (**no NDI** for video). Run 1080p25 (or 30), vMix project at the same rate. PTZ control over the network:
  FoMaKo joystick + the panel's PTZ page (brand FoMaKo, VISCA UDP 1259, fixed IPs, VISCA address 1/2/3).
- **Control laptop**: the operator's Mac (OBS is also on that Mac), running 1.0.13 and controlling the vMix PC's agent.
- LyricDisplay runs on the Mac; its lower-third PNGs (no logos) are in `~/LyricDisplay Backgrounds` on the Mac
  (designed for LyricDisplay X margin 4.5, Y margin 7, credits bottom-left 16 px).

## 4. Next task: GT titles (1.0.14), vMix only
Goal: replace the HTML graphics with **vMix GT titles** (much lighter: no hidden Chrome per input). Keep HTML as the
fallback and for OBS: add a panel setting **Graphics: GT (light) / HTML**.

Inventory (ANZGAC `package/Graphics/overlays/`, 44 files; MGSDAC 41):
- **LT** lower thirds (12): Speaker, Speaker Photo, Program, Sermon Title, Bible Verse, Hymn, Up Next, Announcement,
  Follow Us, Custom, Ticker, … → **GT titles** (Ticker → GT's built-in ticker).
- **FS** full screens (13): Welcome, Prayer, Offering, Thank You, Be Right Back, Sermon, Bible Verse, Hymn Lyrics (+Classic),
  Image, Countdown … → **GT titles** (Countdown → GT countdown).
- **LOGO** (6) and **MOTION** (6) animated loops → render once to video with alpha / loop video.
- **FRAME** (4) layouts → vMix input layers + PNG frame. **MULTIVIEW - Labels** → vMix's own multiview.

Suggested approach:
1. Look at vMix's own GT templates (`C:\Program Files (x86)\vMix\titles\GT\*.gtzip`, it is a zip) to learn the exact format.
2. Generate one `.gtzip` per lower third in the brand (same layout ideas as the HTML: accent bar, glass panel, gold sub line;
   no backdrop blur in GT), with **text field names matching the panel field keys** (`name`, `title`, `label`, `sermon`, …)
   and TransitionIn / TransitionOut animations. Put them in `package/<gfx>/titles/`.
3. Panel: when GT is chosen, instead of `BrowserNavigate`, use `SetText` (`Input`, `SelectedName=<field>.Text`, `Value`)
   / `SetImage`, then overlay in/out (the title's own animations play). Same rundown, guests, scripture, hymns pages.
4. Fonts must be installed on the vMix PC for GT (Montserrat, Crimson): the app could install them from `fonts/`.
5. Load each title in vMix, look at it, fix, repeat. Then do the full screens. Then PR both repos, wait for the user's OK.

### Progress on GT titles (2026-12-13, on the vMix PC, vMix 30 Trial)
In 1.0.14 (branch `gt-titles`):
- `dev-tools/make-gt-titles.ps1` (same file in both repos) makes `package/<gfx>/titles/*.gtzip` + `titles.json`: all lower thirds,
  Custom, Ticker, Hymn Lyrics, the full screens, Countdown, still logos, layout frames, and the BibleShow / LyricDisplay
  full screen and lower third. Its header lists what vMix's GT format needs.
- `control/gt.js`: Setup > **Graphics type** (HTML is the default). HTML is still used for OBS, IN-HOUSE / BOTH, a typed input
  name, web pictures, an Image without a picture and text too long for the title.
- **Live text**: lyrics are read from LyricDisplay (port 4000, its address is a setting). BibleShow verses are read from
  `Output\data1.xml` through `GET /__bibleshow`; the operator must turn on BibleShow's "Data" output. Without live text the
  NDI input is used.
- `POST /__fonts` installs Montserrat + Crimson Text for the Windows user. Install the fonts **before** adding a title to vMix.
- Animated logos (Reveal, Camp Reveal, Spin Loop) and BG - Branded Still are GT too. "Replay every N seconds" restarts the
  title's animation from the panel (`TitleBeginAnimation`) while it is on air.
- Motion backgrounds stay HTML: the operator wants them in GT only if they do not load the graphics card. Measured on this PC
  (Intel graphics, vMix idle about 12% 3D): GT motion background 50%, HTML 22%; Spin Loop GT 30%, HTML 14%; a GT reveal once
  it stands still about 16%. Any `Type="Continuous"` animation makes vMix redraw the whole title every frame.
  `New-Motion` in make-gt-titles.ps1 is kept but not called. Stingers are videos.
- Camera multiview labels: `MULTIVIEW - Labels (1x1 / 2x1 / 2x2 / 3x2 / 3x3).gtzip`, input "CAM MULTIVIEW - Labels (2x2)" etc. on
  layer 10 of CAM MULTIVIEW. multiview.js fills names, tally pictures and the clock on each tally tick (only what changed);
  HTML page when GT is off or vMix does not add the title. Tested with three titles as stand-in cameras (2x2 and 3x3).

Tested in vMix through the panel page (ANZGAC in full; MGSDAC the layouts and the look of the titles).
**Not tested:** the Rust code has not been compiled (no Rust on this PC); BibleShow / LyricDisplay on another computer; the
rundown and stingers with GT; the Highlights page with a real video.

### Live pack (LyricDisplay / BibleShow backgrounds without vMix or the app)
- `dev-tools/make-live-pack.ps1` (same file in both repos, needs Microsoft Edge) makes the pictures, the BibleShow themes
  `<ANZ|SDA>-Live-FullScreen / -LowerThird`, the LyricDisplay templates `<ANZGAC|MGSDA> Live - Full Screen / Lower Third`, and
  `live-pack/<Brand> Live Pack.zip` (with `Install.cmd`) to carry to any computer. The app's Tools menu installs the same files.
- Run it after `make-lyricdisplay-templates` or `make-bibleshow-themes`: it starts from their files.
- LyricDisplay keeps a picture background on while its output is on. The lower third leaves only when the output is switched off.
- Tested: installer against private copies, themes in BibleShow 5.4, templates in LyricDisplay 7.0.4's own output page.
  Not tested: `Install.cmd` on a second computer, and the fonts part of it.

## 5. Next project: In House Media Controller (new apps, new repo)
Asked for on 2026-12-13 on the operator's Mac; to be built **on the Windows PC**. Not started: no repo, no code yet.
The operator chose **one repo that builds both apps** (e.g. `akromah12/In-House-Media-Controller`), public for now.

**What it is:** a desktop app for the **hall** (projector / hall TV), separate from the livestream apps. It shows lyrics,
Bible verses, presentations, announcements, a ticker, Up Next, lower thirds, backgrounds, videos and logo animations
full screen on an extended display. It does not touch vMix, OBS, the stream or LyricDisplay's own outputs.

**Decisions already made by the operator:**
- **Two apps**, like the stream apps: "ANZGAC In House Media Controller" and "MGSDAC In House Media Controller", each in its
  own brand (colours, logos, backgrounds, fonts from section 1 / `package/<gfx>/`).
- **New repo** for it, named after "In House Media Controller" (e.g. `akromah12/In-House-Media-Controller`; ask whether one repo
  that builds both apps or two repos). Built as desktop apps (Windows + Mac) by **GitHub Actions**, same workflow style as
  `.github/workflows/build.yml` here. Same release rules: build only when asked, repos public only during a build.
- **No network.** No web server for other computers, no PIN, no remote control. The output reaches the screen by
  **HDMI or a wireless display** (Miracast / AirPlay, i.e. the operating system's extended display). Reading LyricDisplay /
  BibleShow on the **same laptop** (127.0.0.1) is fine: it runs on the "words laptop" that also runs LyricDisplay + BibleShow.

**Windows:**
- **Control**: everything the operator clicks, with a **Preview** pane (set it up, check, then **Take**).
- **Output**: borderless full screen on the display the operator picks (list the monitors, remember the choice, move/re-open
  if the display is reconnected). Only the Output is seen in the hall.

**Content (all in the brand look of the stream graphics; reuse `overlays/shared/brand.css`, `hymn-feed.js`, fonts, backgrounds):**
- **Lyrics** following LyricDisplay live (`hymn-feed.js`): hymn layout like `FS - Hymn Lyrics` (HYMN number, English title,
  Twi title, SDA Hymnal · English + Twi, VERSE badge, English line + Twi translation line) and a lower-third layout like
  `LT - Hymn`. Credit (artist / author) as its own field; check LyricDisplay sends it to a stage client.
- **Bible** following BibleShow live (its Data output `Output\data1.xml`, as in 1.0.14 `/__bibleshow`), or verses typed in the
  controller. Full screen and lower-third layouts like `FS/LT - Bible Verse`.
- **Presentations**: import PowerPoint / Keynote / PDF as slide pictures (Windows: PowerPoint's own export if installed;
  Mac: Keynote export; or a folder of exported pictures). Next/previous with arrows or a clicker. Videos inside a PowerPoint
  do not come across: add them as media items.
- **Announcements** (list of title / details / picture, full screen), **Ticker** (scrolling line over anything),
  **Up Next**, **Lower thirds** (speaker, program item, custom).
- **Backgrounds and media**: the brand backgrounds, motion loops, the operator's own pictures and videos (a "Hall Media"
  folder; videos loop silently or play once with sound). Shown whenever nothing else is on; words fade in over them.
- **Animations**: stingers (brand wipes built in, plus the operator's own WebM with alpha), logo openers / reveals,
  **camp reveal** (Camp Meeting 2026, theme "Beyond Sight", dates), rotate / spin logo loops. Keep them light: the
  1.0.14 measurements show continuous animations cost GPU, so idle loops should be simple or a video.

**Layers (bottom to top):** background/video → main content (lyrics, Bible, slide, announcement) → lower third → ticker → stinger.

**Keyboard shortcuts** (work in the Control window, also as buttons):

| Key | Does | Key | Does |
|---|---|---|---|
| `L` | Lyrics (follow LyricDisplay) | `O` | logo opener |
| `B` | Bible (follow BibleShow) | `C` | camp reveal |
| `P` | Presentation | `R` | rotate / spin logo loop |
| `A` | Auto: whichever was clicked last | `T` | ticker on/off |
| `1`-`9` | background / video 1-9 (with stinger) | `N` | Up Next |
| `0` | black | `S` | stinger on/off |
| `Space` | hide / show words (background stays) | `←` `→` | previous / next slide |
| `Enter` | Take (preview to output) | `F` | output full screen on/off |

**Suggested build order:** repo + Tauri shell with Control and Output windows and the display picker → backgrounds/media +
shortcuts → lyrics + Bible feeds → lower thirds, ticker, Up Next, announcements → presentations → stingers and logo
animations → GitHub build for both brands. Test each step on the real hall screen (HDMI and a wireless display).
Then a PR, and wait for the operator's OK before merging or building.

## 6. Lyrics and Bible on the stream (vMix GT + OBS): what the operator decided
From the chat on the Mac (2026-12-13). Much of this is already in 1.0.14 (section 4); the rest is still to do.

**The setup they want:** a **words laptop** (Windows) runs LyricDisplay + BibleShow and feeds the hall screen; the vMix PC
runs vMix + the app in agent mode; the Mac is the control laptop with OBS. Any laptop on the network may run LyricDisplay.

**How the words reach the stream:**
- Text, not video: the words come from LyricDisplay's server (port 4000, `hymn-feed.js`) and BibleShow's Data output
  (`Output\data1.xml`), **never read from NDI** (NDI is only pictures).
- vMix: GT titles `FS - Hymn Lyrics` / `LT - Hymn Lyrics` and the BibleShow full screen / lower third, filled with `SetText`.
  The panel's LYRICS - NDI and BIBLESHOW buttons pick **Lower third** or **Full screen**; **LyricDisplay / BibleShow NDI stays
  as the backup** (used by itself when the text cannot be reached). The operator keeps the NDI inputs in the preset until
  GT has run a few services without trouble; after that NDI can be turned off on the words laptop to save its CPU.
- Both lower third and full screen stay up to date on every slide, so switching mid-hymn shows the right line at once.
- Look: like the HTML hymn graphics (HYMN number, English title, Twi title, book line "SDA Hymnal · English + Twi",
  VERSE badge, English line + Twi line). Glow/blur become baked PNGs in GT.
- **Credit** (artist / author, e.g. "Cece Winans, Cody Johnson") as its own field on the lyric titles, placed freely, with
  LyricDisplay's Always / First / Last / First & last choice copied. For songs without a hymn number: title + credit.
  **To check first:** that LyricDisplay sends the credit to a stage client (hymn-feed). Fallback: the credit in the file name.
- OBS (on the Mac): keeps the HTML hymn / Bible graphics. They need `?ld=<words laptop IP>:4000` when LyricDisplay is on
  another computer. **To check:** how OBS gets BibleShow's verse when BibleShow is on the words laptop (the HTML Bible
  graphics are filled by the panel today, not by BibleShow).

**How the hymn files must be named / written** (the graphics take everything from them):
- File name `214 - We Have This Hope · Yɛwɔ 'Nidaso Yi Wɔ Yɛn.txt`: number → HYMN 214, after ` · ` → Twi title.
  Numbers above 695 show "Extra Songs".
- `[Verse 1]`, `[Chorus]` on their own line above each section → VERSE badge. Twi lines as LyricDisplay translation lines.

**Done in 1.0.15 (branch `lyrics-feeder`, 2026-12-13):**
1. **Lyrics and Bible without the panel open.** The app opens a hidden window, `control/feeder.html` (+ `feeder.js`), at
   start, also in agent mode. It follows LyricDisplay (hymn-feed.js) and BibleShow (`/__bibleshow`) and fills the GT titles,
   and shows/hides the following hymn lower third. The panel leaves its settings at `/__feed` (vMix address, LyricDisplay
   computer, BibleShow folder, the lyric graphics' settings, which overlay the lower third follows; saved in the app's
   settings folder as `feed.json`). The feeder beats every 2 s (`POST /__feed?beat=1`); while it does, the panel does not
   feed by itself (an old app, or the panel in a browser, still feeds as before). What each title shows is in
   `control/live-words.js`, shared by gt.js and feeder.js. Closing the panel window without agent mode still quits the app.
2. **Without agent mode**: the feeder reaches vMix through the app's `/__vmix` relay, so any computer running the app feeds
   the vMix it was pointed at (vMix Web Controller on). The settings belong to the app the panel was loaded from: the Mac
   controlling the agent sets the agent's feeder. Two apps both set up for GT send the same text twice (harmless).
3. **Credit**: LyricDisplay sends `songCredits` (title, artists, copyright, CCLI) to stage clients and `songCreditsUpdate`
   when it changes. Artists come from the song's details, e.g. `[ar:Cece Winans, Cody Johnson]` in an .lrc file.
   The credit sits on the FS card under the title (`credit 1`, or `credit 2` under a Twi title) and inside the LT bar at
   the top right (`credit`); the panel field "Credit" (First & last line, First line, Last line, Every line, Off; default
   First & last) chooses the lines. FS - Hymn Lyrics also has "Footer" Show / Hide (church name, theme and small logo).
   A song without a number shows "Song" and no book line.
4. **LyricDisplay on another computer**: on this PC LyricDisplay 7.0.4 listens on all addresses (`0.0.0.0:4000`) and the
   Windows firewall allows it (rules "LyricDisplay (TCP inbound)", any profile). A stage client needs no join code
   (`POST /api/auth/token` with clientType stage), so the feed works across laptops. Not tried from a second computer yet.

Tested on the vMix PC (vMix 30, LyricDisplay 7.0.4) with the feeder page alone (no panel): song line, title and credit in
GT FS / LT - Hymn Lyrics, credit "First & last line" (shown on the first line, not the middle), a new BibleShow verse into
GT - BibleShow. Lines were stepped with `HYMN.refresh()` (a test hook in hymn-feed.js): choosing lines in LyricDisplay
needs its controller join code. Not tested: the app's own hidden window (Rust not compiled here); a hidden window on the
Mac may be slowed down by macOS (App Nap) in agent mode; the HTML hymn graphics (OBS) do not show the credit yet.

**Done in 1.0.16 (branch `words-laptop`, 2026-12-13): Words laptop.** The In House Media Controller (0.1.2) has a **Share**
button: a read-only words feed on its port + 1 (ANZGAC 8198, MGSDAC 8200), `GET /__words` and `GET /__words/bibleshow`
(BibleShow's newest data1-4.xml on the words laptop). Graphics type page: new box **Words laptop** (`store.words`); it sets
LyricDisplay computer = that host (LyricDisplay answers other computers itself on 4000) and BibleShow Output folder =
`http://HOST:PORT`. `/__bibleshow?d=http://...` now fetches `/__words/bibleshow` with ureq (1.5 s timeout); folders work as
before. The feeder (agent mode) gets both through `/__feed` as before. Not tested: Rust not compiled here; the feed
between two real computers.

**Done for 1.0.22 (branch `hall-presentations`): the hall's slides.** `overlays/FS - Presentation.html` follows the In House app's
`/__words/slide` by itself (no feeder, also with GT chosen). Its own input (`auto:true`, never FS - A / B). Address: `store.words`,
box "From the hall" on Presentations. Tested with stand-in vMix / OBS, not yet with the real ones.

**Still to do / check:**
1. **Words laptop (1.0.16)**: test on the real laptops: In House 0.1.2 Share on the words laptop, "Words laptop" on the panel.
2. Credit on the HTML hymn graphics (OBS), and on FRAME - Lyrics Band.
3. Test the whole chain on the real three laptops before a service (LyricDisplay from the vMix PC at `http://<words laptop IP>:4000`).

**Hall screen**: not the stream's job. The projector / hall TV gets the same hymn and Bible look from the
**In House Media Controller** (section 5) on the words laptop, over HDMI / wireless display. The stage TV keeps
LyricDisplay's own Stage output (current + next line for the singers).

Ground rules from the operator: no logos on LyricDisplay backgrounds; never enter their PINs / passwords / join codes;
keep their personal details out of anything sent outside; ask before merging, building, or anything hard to undo.
