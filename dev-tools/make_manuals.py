#!/usr/bin/env python3
"""Builds the manuals shipped with the desktop app (package/manuals): Word (.docx) and PDF for each.

    python3 dev-tools/make_manuals.py            # from the repository folder

Needs python-docx (pip install python-docx) and Google Chrome (makes the PDFs). The same script is in both
repositories (ANZGAC and MGSDAC); it picks the church from the repository it runs in.
The text below is the manual: edit it here, run the script, and commit the new files in package/manuals.
"""
import html, os, re, shutil, subprocess, sys, tempfile
from datetime import date

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHURCHES = {
    'ANZGAC': dict(
        app='ANZGAC Livestream', short='ANZGAC', church='ANZGAC', event='9th Annual Camp Meeting 2026 · Beyond Sight',
        gfx='Graphics', port=8096, prefix='ANZ-', accent='#12924A', accent2='#C9971C', logo='Graphics/logo/anzgac-logo.png',
        presets=['Camp Meeting 2026.vmix'], obs='ANZGAC Livestream (App)',
        bs_full=[('ANZ-BeyondSight', 'Beyond Sight'), ('ANZ-ScriptureForest', 'Scripture Forest'), ('ANZ-GoldenDawn', 'Golden Dawn'),
                 ('ANZ-PrayerNight', 'Prayer Night'), ('ANZ-LyricsDark', 'Lyrics Dark'), ('ANZ-CleanCharcoal', 'Clean Charcoal')],
        ld_out=[('ANZGAC Projection - Beyond Sight', 'Projector / TV: full screen, green and gold Beyond Sight background with logos, big centred lyrics, Twi in gold.'),
                ('ANZGAC Projection - Forest', 'Projector / TV: full screen, calm forest-green background with logos, big centred lyrics, Twi in gold.'),
                ('ANZGAC TV - Music Background', 'TV / overflow screen: music-staff background with logo, lyrics in the dark band at the bottom.'),
                ('ANZGAC NDI - Lower Third', 'Output 1 over NDI to vMix / OBS (input LYRICS - NDI Lower Third): lyrics in a dark band at the bottom, the rest see-through.'),
                ('ANZGAC NDI - Full Screen', 'Output 2 over NDI to vMix / OBS (input LYRICS - NDI Full Screen): full screen with the church background, big centred lyrics.')],
        ld_stage='ANZGAC Stage Display', bug='the ANZGAC bug or the Camp Meeting bug'),
    'MGSDAC': dict(
        app='MGSDAC Livestream', short='MGSDA', church='Melbourne-Ghana SDA', event='Melbourne-Ghana Seventh-day Adventist Fellowship',
        gfx='ChurchGraphics', port=8095, prefix='SDA-', accent='#E5761B', accent2='#14213D', logo='ChurchGraphics/logo/logo-full.png',
        presets=['Church Service.vmix', 'Church Service - Full.vmix'], obs='MGSDAC Livestream (App)',
        bs_full=[('SDA-WorshipWarm', 'Worship Warm'), ('SDA-ScriptureNavy', 'Scripture Navy'), ('SDA-SabbathDawn', 'Sabbath Dawn'),
                 ('SDA-PrayerNavy', 'Prayer Navy'), ('SDA-LyricsDark', 'Lyrics Dark'), ('SDA-CleanCharcoal', 'Clean Charcoal')],
        ld_out=[('MGSDA Projection - Warm', 'Projector / TV: full screen, warm background with logo, big centred lyrics, Twi in gold.'),
                ('MGSDA Projection - Navy', 'Projector / TV: full screen, navy background with logo, big centred lyrics, Twi in gold.'),
                ('MGSDA TV - Music Background', 'TV / overflow screen: music-staff background with logo, lyrics in the dark band at the bottom.'),
                ('MGSDA NDI - Lower Third', 'Output 1 over NDI to vMix / OBS (input LYRICS - NDI Lower Third): lyrics in a dark band at the bottom, the rest see-through.'),
                ('MGSDA NDI - Full Screen', 'Output 2 over NDI to vMix / OBS (input LYRICS - NDI Full Screen): full screen with the church background, big centred lyrics.')],
        ld_stage='MGSDA Stage Display', bug='the church logo bug'),
}
KEY = 'MGSDAC' if 'MGSDAC' in os.path.basename(REPO) else 'ANZGAC'
C = CHURCHES[KEY]
APP, GFX, PORT, PRE = C['app'], C['gfx'], C['port'], C['prefix']
PRESET = C['presets'][0]
PRESETS = ' and '.join(C['presets'])
APPV = '1.0.10'
VERSION = f'Desktop app {APPV} · ' + date.today().strftime('%B %Y')

# ---------------------------------------------------------------- the manuals
# blocks: ('h', text) chapter · ('h2', text) · ('p', text) · ('ul', [..]) · ('ol', [..]) · ('t', [head], [[row]..]) · ('tip', text)
# **bold** works in every text.

def common_start():
    return [
        ('h', 'Install and open the app'),
        ('p', f'**{APP}** is one desktop app for Windows and Mac. It holds the Control Panel, every graphic, the music, '
              'the hymns and the manuals. Nothing else needs to be installed for the panel itself: no scripts, no browser, no server window.'),
        ('t', ['Computer', 'Install'], [
            ['Windows', f'Run **{C["app"].replace(" ", ".")}_{APPV}_x64-setup.exe** and follow the steps. Start it from the Start menu.'],
            ['Mac', f'Open **{C["app"].replace(" ", ".")}_{APPV}_universal.dmg** and drag the app into **Applications**. The first time: right-click the app > **Open** > **Open** (the app is not signed by Apple).'],
        ]),
        ('p', 'Download the newest installer from the Releases page of the app on GitHub. To update, install the new version over the old one: '
              'your rundowns, guests, music, videos, pictures and recordings are kept.'),
        ('h2', 'The data folder'),
        ('p', f'The app keeps its files in one folder, the **data folder** (a folder called **{APP}**). The first time the app opens it asks where to make it. '
              'vMix and OBS load the graphics from there, and the panel saves everything you add there.'),
        ('ul', [
            f'**Windows:** Documents is fine (Cancel = Documents).',
            '**Mac:** choose your home folder, not Documents, Desktop or iCloud Drive. iCloud moves files from those folders to the cloud, '
            'so the app starts slowly and graphics can arrive late in OBS or vMix. The app warns you once if its folder is in iCloud.',
            '**Tools > Change data folder…** moves everything to another place later (a progress bar shows the copy, then the app restarts).',
            '**Tools > Open graphics folder** opens the data folder.',
        ]),
        ('t', ['In the data folder', 'What it holds'], [
            [f'{GFX}', 'The graphics, the Control Panel, backgrounds, logos, and what you add: music, videos, highlights, pictures, presentations, recordings, rundowns and guests.'],
            ['Hymns', 'The hymn library for LyricDisplay: English, Twi, and English + Twi.'],
            ['vmix', f'The vMix preset{"s" if len(C["presets"]) > 1 else ""}: {PRESETS}.'],
            ['obs', 'The OBS scene list used by Tools > Set up OBS scenes.'],
            ['bibleshow, lyricdisplay', 'The BibleShow themes and LyricDisplay templates the Tools menu installs.'],
            ['manuals', 'These manuals (Tools > Open manuals).'],
        ]),
        ('h2', 'The Tools menu'),
        ('t', ['Menu item', 'What it does'], [
            ['Control another computer…', 'Use this app as the remote for the app running on another computer (for example the Windows PC with vMix). Type the address shown on that computer’s iPad / phone page.'],
            ['Back to this computer', 'Returns to this computer’s own panel.'],
            ['Set up OBS scenes…', 'Puts the scenes, profile and WebSocket settings into OBS (close OBS first). See the OBS manual.'],
            ['Install BibleShow themes', f'Copies the {PRE} themes into BibleShow (Windows). See the BibleShow manual.'],
            ['Install LyricDisplay templates', 'Adds the projection, TV and stage templates to LyricDisplay (close LyricDisplay first). See the LyricDisplay manual.'],
            ['Open graphics folder', 'Opens the data folder.'],
            ['Change data folder…', 'Moves the data folder (with a progress bar).'],
            ['Open manuals', 'Opens this folder of manuals.'],
            ['Reload panel', 'Reloads the panel (Ctrl+R / Cmd+R).'],
        ]),
    ]

APP_MANUAL = lambda: common_start() + [
    ('h', 'The Control Panel'),
    ('p', 'The app opens on the Control Panel. The same panel runs **vMix** or **OBS Studio**: choose with the box at the top right.'),
    ('h2', 'The header'),
    ('t', ['Part', 'What it does'], [
        ['LIVE · IN-HOUSE · BOTH', 'Where the buttons send things: the livestream, the in-house screens (projector / TVs), or both.'],
        ['Stinger 1 / Stinger 2', 'Which stinger the Stinger buttons play: Stinger 1 (the sweep) or Stinger 2 (the logo Reveal).'],
        ['Connection dot', 'Green = connected to vMix / OBS. Red = not running, or not reachable.'],
        ['vMix | OBS', 'Which program the panel controls. Pages, rundowns and buttons are the same in both.'],
        ['Address box (vMix)', 'The vMix Web Controller address, normally 127.0.0.1:8088.'],
    ]),
    ('h2', 'Graphics: fill in, preview, send'),
    ('p', 'The left menu has the **Show running** pages at the top and the graphics below: lower thirds, full screens, hymns, logos, layouts and motion backgrounds. '
          'Click a graphic and fill in its boxes. An empty box shows the graphic’s own default text in grey: type to replace it, or leave it empty to keep the default. '
          'The **Live preview** on the right shows exactly how it will look; nothing goes on air until you press a button.'),
    ('t', ['Button', 'What it does'], [
        ['SHOW (Overlay n)', 'Lower thirds, logos, ticker: puts the graphic over whatever is on air.'],
        ['HIDE', 'Takes it off with its out-animation.'],
        ['Update text only', 'Changes the words of a graphic that is already on air.'],
        ['Update → PREVIEW · Fade / Stinger to PROGRAM', 'Full screens: load into Preview, then take to air.'],
        ['Save as preset (star)', 'Keeps the filled-in boxes as a button (for example each regular speaker).'],
        ['Reset to defaults', 'Empties the boxes so the default text is used again.'],
    ]),
    ('p', 'Every text on a graphic can be changed: headlines, footers (left and right), the top-left name and line, labels such as “Today’s Message” or the bank labels on Offering, '
          'and the “Hymn / Song” label. Type **-** in a box to hide that text. Every picture box has a **Choose…** button and every Background list has **+ Add background…**.'),
    ('h', 'Program Rundown'),
    ('p', 'Plan the service once, then during the service just press **NEXT**.'),
    ('ul', [
        'Pick a rundown in the list or press **+ New rundown** (for example “Sabbath Morning”).',
        'Choose an item type (speaker, hymn, full screen, layout, video, music step…) and press **+ Add item**; fill in its boxes on the right.',
        'Guests from **Guests & Speakers** can be added with **Add a guest…**.',
        'Reorder by dragging, with ▲ ▼, or by typing a number. ⧉ duplicates an item. Each item can have its own **Send to** (Live, In-house or Both).',
        'Rundowns save by themselves (a backup copy is kept). **Export file / Import file** move a rundown to another computer.',
    ]),
    ('t', ['During the service', 'What it does'], [
        ['NEXT ▸▸', 'Takes the next item to air (hides the previous lower third first).'],
        ['GO / GO with stinger', 'Takes the selected item to air.'],
        ['◀ Back', 'Goes back one item.'],
        ['HIDE', 'Hides what the rundown put on air.'],
        ['▶ / P on a row', 'Take that row to air now / send it to Preview only.'],
    ]),
    ('h', 'Graphics'),
    ('t', ['Group', 'Graphics'], [
        ['Lower thirds (Overlay 1)', 'Speaker, Program, Sermon Title, Bible Verse, Hymn, Announcement, Follow Us, Speaker Photo, Up Next and Custom (your own colour, square, position and size). One shows at a time.'],
        ['Ticker (Overlay 5)', 'A scrolling bar that stays up while lower thirds change. One message per line; continuous, once, rotate or static; speed; top or bottom.'],
        ['Full screens', 'Countdown, Welcome, Bible Verse, Sermon, Offering, Prayer, Announcement, Be Right Back, Thank You, After Stream, Image. Each has a Background choice.'],
        ['Logos', f'The corner logo bug (Overlay 4: {C["bug"]}) and the logo reveals. Put the bug on at the start and leave it.'],
        ['Hymns', 'LT - Hymn Lyrics and FS - Hymn Lyrics follow LyricDisplay by themselves (see the LyricDisplay manual).'],
        ['Motion backgrounds', 'Moving backgrounds for behind lyrics, BibleShow or holding screens.'],
    ]),
    ('h2', 'Countdown and music'),
    ('ul', [
        'Type **minutes from now** or a **clock time** (24 h, for example 10:55). At zero it shows the “done” text and the “top line at zero”.',
        'Footer left and right, the top line and the service line can all be changed.',
        '**Music:** choose **Whole playlist**, **Chosen songs** (tick the songs) or **One song**. The list shows your playlist songs first, then the rest of the music folder.',
        'The music starts when the countdown is on **PROGRAM** (from the panel, the rundown, or vMix / OBS itself), fades out at **zero**, and fades out and stops when the countdown **leaves PROGRAM**. Chosen songs and one song repeat until then.',
        'Welcome, Be Right Back, Thank You and After Stream have the same music choice (and “Fade out”, which fades the music when that screen goes on air).',
    ]),
    ('h', 'Cameras and Camera Multiview'),
    ('p', 'Every camera added in vMix or OBS (capture cards, webcams, NDI, SRT / streams, video calls) appears on the **Cameras** page by itself, with a tally light '
          '(red = on air, green = preview) and Preview / Cut / Fade / Stinger. The panel shows names only, no video, so it adds no load. '
          'Keys **1–9** cut camera 1–9 to air; **Shift + 1–9** send it to Preview.'),
    ('p', '**Camera Multiview** shows every camera in a grid on a screen of its own (a monitor, a TV or an NDI output), with names and tally (red on air, green preview, blue in-house). '
          'It never changes LIVE or IN-HOUSE. New cameras are added by themselves (or tick the ones you want). Choose the output, the monitor and the grid, then turn it on. '
          'In OBS it is a projector window or a full-screen projector on another monitor.'),
    ('h', 'PTZ cameras'),
    ('p', 'The **PTZ Cameras** page moves your PTZ (pan, tilt, zoom) cameras: pick a camera (**Cam 1, Cam 2, Cam 3 …**, as many as you have), '
          'then **hold** an arrow to move it and let go to stop. Zoom (Wide / Tele) and focus (Near / Far, Auto) work the same way, with a speed for each. '
          '**Presets 1–12** go to a saved position; press **Save a preset…** and then a number to store where the camera is now, and give it a name (Pulpit, Choir, Wide). '
          '**Name…** renames a preset, **Clear a preset…** removes one. It works on the iPad / phone too.'),
    ('p', '**Camera brand** (Setup) fills in the control for you: **FoMaKo** (VISCA UDP 1259), PTZOptics, Sony (VISCA over IP 52381, preset 1 = memory 0), '
          'Set up in vMix (vMix PTZ), or Other brand. You can still change the control, port and preset numbering by hand.'),
    ('t', ['Control', 'Use it for'], [
        ['vMix PTZ', 'vMix only: the camera is added in vMix as a PTZ camera. The panel uses vMix’s own PTZ commands; presets are vMix virtual inputs named “Cam - P1” … (save the vMix preset to keep them).'],
        ['VISCA UDP / VISCA TCP', 'vMix and OBS: the app talks to the camera over the network (PTZOptics, Avonic, Lumens, Marshall, BirdDog and most NDI / SDI PTZ cameras). Type the camera’s IP address; ports 1259 (UDP) and 5678 (TCP) are filled in.'],
        ['VISCA over IP', 'vMix and OBS: Sony cameras (UDP 52381). Set “Preset 1 =” to memory 0.'],
        ['HTTP-CGI', 'vMix and OBS: PTZOptics-style web commands (turn off the camera’s HTTP login, or use VISCA).'],
    ]),
    ('ul', [
        '**Setup** (bottom of the page): **+ Add every camera from vMix / OBS** adds one entry per camera input; or **+ Add a PTZ camera** one at a time. Choose how each is controlled and press **Test** (the camera turns right a little).',
        '**Linked input** connects the PTZ camera to its vMix input / OBS source: its button shows red (on air) or green (preview), **Preview** and **Cut to program** switch to it, and **Follow preview** picks the camera you put in preview, so you can frame the next shot before you take it.',
        'Keys on this page: **arrows** move (hold; two arrows = diagonal), **+ / −** zoom, **H** home, **1–9** presets, **[ ]** previous / next camera.',
        'The camera and the computer must be on the same network. OBS has no PTZ control of its own, so in OBS always use VISCA or HTTP.',
        '**With a hardware PTZ joystick** (e.g. a FoMaKo joystick): use **VISCA UDP** (or VISCA over IP) in the panel, not TCP: many cameras take only one TCP connection. Presets are stored in the camera, so a preset saved on the joystick works on the panel and the other way round (if a number goes to the wrong place, change “Preset 1 =”). Enter the cameras in the same order and with the same IP addresses as on the joystick, so CAM 1 is the same camera on both. Choosing a camera on one does not choose it on the other.',
        '**In the rundown:** **+ Add to rundown** (PTZ page) makes an item such as “Cam 2 → preset 3 (Pulpit), then Fade”. **P** moves the camera and puts it in PREVIEW, so you can check the shot; **▶** then takes it to air at once. ▶ alone moves the camera, waits for it to get there (2 s, can be changed), then takes it. If the camera is already on air it only moves.',
    ]),
    ('h', 'Audio and stream health'),
    ('p', 'The top bar always shows **● LIVE** with the time and **● REC** with the recording time (OFF AIR when not streaming), and the master level (vMix). '
          'Warnings appear just under it, on the right, while you are live or recording:'),
    ('ul', [
        'the **stream stopped** (it was live and is not any more; the X on it hides the warning)',
        'a **watched mic is muted**, or has had **no sound** for 30 s (the time can be changed)',
        'the **master audio is muted** (vMix)',
        '**OBS is reconnecting** the stream, or **dropping frames** (OBS only: vMix does not share these with other programs)',
    ]),
    ('p', 'The **Audio** page shows every input with sound, with a live meter, **Mute / Unmute** and **Watch**. Tick Watch on the microphones you want warnings for. '
          'vMix does not say how long it has been streaming, so the LIVE time counts from when the panel first saw the stream.'),
    ('h', 'Stingers'),
    ('p', 'There are 2 stingers, Stinger 1 (the sweep) and Stinger 2 (the logo Reveal), and the church vMix preset and **Set up OBS** already have both set up: nothing to do in vMix\'s Overlay window or OBS\'s transitions. '
          'Choose which one every **Stinger** button plays at the top of the panel, or with **Use** on the **Stingers** page.'),
    ('ul', [
        '**Both can be replaced:** press **Replace…**, choose a video with a see-through background (.mov or .webm), check the **cut point** (when it covers the whole screen) and the **length**, then **Use this video**. **Default** puts the original back',
        '**More stingers:** ready-made stingers with the church name are in the **stinger-pack** folder of the app\'s GitHub repo (they are not in the app, to keep it small). Download one, then **Replace…** with it. Their cut point is 600 ms and they last 1.2 s',
        'vMix: replacing saves the open preset, changes the stinger and opens the preset again (a few seconds, the output flickers): do it before the service. OBS changes straight away',
        '**Play** on the Stingers page plays that stinger from PREVIEW to PROGRAM',
    ]),
    ('h', 'Ready check'),
    ('p', 'Before the service press **Ready check** (top bar, or first in the menu). It checks what it can and lists what to fix: '
          'red = fix it, amber = look at it, green = fine, blue = check it yourself. The button in the top bar turns green, amber or red with the result. It changes nothing.'),
    ('ul', [
        'vMix / OBS connected, and the graphics inputs are in vMix',
        'the cameras, and each PTZ camera: IP address set and answering. VISCA UDP cameras cannot answer, so press **Test** and watch the camera move on the camera multiview',
        'the watched microphones: not muted, sound right now, sent to the master; the master not muted',
        'OBS: a stream destination and key are set, and the recording folder. vMix does not share its stream settings, so check them in vMix',
        'the open rundown: no broken items, its videos are on this computer, and the music playlist has songs when the rundown uses music',
        'Not checked: whether the stream key is the right one, and the free space on the recording drive (about 10–20 GB for 2 hours in 1080p)',
    ]),
    ('h', 'Backup & restore'),
    ('p', '**Backup & restore** saves the panel’s settings in one file: rundowns, guests, screens, camera multiview, PTZ cameras and preset names, the audio watch list, and the panel’s own settings (graphic texts, overlay numbers, input names, layouts, music, recording name). '
          '**Restore** on another computer, or after a reinstall, puts them back and reloads the panel. Passwords, the iPad PIN, and the videos, pictures and music themselves are not in the file.'),
    ('h', 'Layouts, videos, highlights, music, images and presentations'),
    ('t', ['Page', 'What it does'], [
        ['Layouts', 'Side by Side, Preacher + Presentation, Lyrics Band, Picture in Picture: pick what goes in each window, then Build → PREVIEW and Fade / Cut / Stinger. Can be a rundown item.'],
        ['Videos', '+ Add video (copied into the videos folder). Play / Pause, Restart, Loop, Preview / Cut / Fade / Stinger. A video plays while on air and pauses when it comes off.'],
        ['Highlights', 'An edited highlights video in a branded frame: Landscape 16:9 or Portrait 9:16, with title, description and date (title “-” hides the lower third).'],
        ['Music', 'Background music on its own audio input MUSIC: add songs, Play / Pause, Previous / Next, pick a song, Auto-play next, Loop, Shuffle, volume, Fade in, Fade out & stop.'],
        ['Images', 'Your own pictures, backgrounds and logos: full-screen pictures (FS - Image), backgrounds for every Background list, and a logo for every graphic.'],
        ['Presentations', '+ Add PowerPoint file, then Previous / Next / Go to slide and Preview / Cut / Fade / Stinger. Keys: Right, Page Down, Space = next; Left, Page Up = previous; Home = first. Clickers work. Needs Microsoft PowerPoint on the computer.'],
        ['Guests & Speakers', 'Type each guest once (name, title, topic, photo); show their lower third or add them to the rundown.'],
        ['Inputs (vMix / OBS)', 'Rename and reorder inputs. Panel buttons follow a renamed input by themselves.'],
    ]),
    ('h', 'Recording'),
    ('ol', [
        'vMix: set its recording folder once (the cog next to Record > Filename). OBS: the app sets it.',
        'On the **Recording** page press **Browse…** to pick that folder and the folder where finished recordings should go, then **Save folders**.',
        'Type a name (for example “Sabbath Service”) and press **⏺ Start recording**. The timer shows how long it has run.',
        '**⏹ Stop recording** stops it and moves the file to your folder as “<date time> - <name>”.',
    ]),
    ('p', 'The stream and the recording are **1080p (1920×1080)**: sharp on phones, tablets and TVs, light on the internet connection, and the size every graphic is made for. '
          'The recording is kept at a much higher quality than the stream, so it is good for uploading and highlights. Settings for each program: see “Streaming and recording” in the vMix and OBS manuals.'),
    ('h', 'In-house screens'),
    ('p', 'The **LIVE | IN-HOUSE | BOTH** switch sends graphics, hymns, Bible, cameras, presentations and layouts to the projector / TVs separately from the livestream. '
          'Add each screen on the **Screens** page (how it is connected and what it shows), then **Apply**; **Identify** shows its name on it for 5 seconds. '
          'vMix 4K / Pro / Max get a second mixer with its own fades and lower thirds; other vMix editions and OBS switch the screen directly. See the vMix and OBS manuals.'),
    ('h', 'iPad, phone and another computer'),
    ('ol', [
        'On the computer running vMix / OBS open the **iPad / phone** page and save a **PIN** (4–8 digits).',
        f'On the iPad or phone (same Wi-Fi) scan the QR code, or type the address shown (http://<computer address>:{PORT}). Enter the PIN.',
        '**Share > Add to Home Screen** makes it an app icon. On a phone the pages are under **Menu** (top left).',
        f'From another computer with the app: **Tools > Control another computer…** and type the address. **Tools > Back to this computer** returns.',
    ]),
    ('p', 'If Windows asks whether the app may use the network, allow it on private networks. Five wrong PINs mean a one-minute wait; saving a new PIN signs every device out.'),
    ('h', 'Troubleshooting'),
    ('t', ['Problem', 'What to do'], [
        ['The app takes long to open (Mac)', 'The data folder is in iCloud (Documents / Desktop). Move it with Tools > Change data folder… to your home folder.'],
        ['Red dot: vMix not reachable', 'Open vMix; turn on Settings > Web Controller (port 8088); the address box should say 127.0.0.1:8088.'],
        ['Red dot: OBS', 'Open OBS. If it was never set up: close OBS and use Tools > Set up OBS scenes….'],
        ['A graphic goes to the wrong input', 'The shared input names were changed: rename them back (see the vMix manual) or type the input name in the graphic’s input name box.'],
        ['Hymn lyrics don’t change', 'LyricDisplay must be open with a hymn loaded and a line selected.'],
        ['Bible input is black', 'BibleShow must be open with its NDI output on.'],
        ['iPad cannot connect', 'Same Wi-Fi? App open on the computer? PIN set? If the computer’s address changed, scan the new QR code.'],
        ['Something looks stuck', 'Tools > Reload panel. What is on air stays on air.'],
    ]),
]

VMIX_MANUAL = lambda: [
    ('h', 'What you need'),
    ('t', ['Item', 'Details'], [
        ['vMix', 'vMix 27 or newer on the Windows PC. 4K, Pro and Max (or the Trial) also give a separate in-house mixer; Basic and HD work with fewer in-house features.'],
        [APP, 'Installed on the same PC (see the App manual). It can also be used from a Mac, iPad or phone as a remote.'],
        ['Web Controller', 'vMix > Settings > Web Controller > tick **Enable** (port 8088). The panel talks to vMix through it.'],
        ['Microsoft PowerPoint', 'Only to show presentations from the panel.'],
        ['BibleShow, LyricDisplay', 'For Bible verses and hymn lyrics: see their manuals.'],
    ]),
    ('h', 'Every service'),
    ('ol', [
        f'Open vMix and load the preset: vMix > Open > **Documents\\vMixStorage\\{PRESET}**.',
        f'Open **{APP}**. At the top right choose **vMix**; the dot turns green (“vMix connected”).',
        f'Open BibleShow (theme starting with {PRE}) and LyricDisplay (today’s hymns).',
        'Open **Program Rundown** and choose today’s rundown.',
    ]),
    ('tip', f'The app keeps the vMix preset{"s" if len(C["presets"]) > 1 else ""} pointed at its data folder: every time it starts it fixes the paths in '
            f'{PRESETS} (in the data folder’s vmix folder and in Documents\\vMixStorage). Moving the data folder or using another PC needs nothing else.'),
    ('h', 'The vMix inputs'),
    ('p', 'The preset keeps memory low by sharing inputs: every lower third uses **LT - Lower Third**; full screens alternate between **FS - A** and **FS - B** '
          '(the panel loads the next graphic into the one that is not on air, so fades still work). Keep these names; the panel finds inputs by name.'),
    ('t', ['Input', 'Used for'], [
        ['LT - Lower Third', 'All lower thirds (Overlay 1)'],
        ['FS - A / FS - B', 'All full screens'],
        ['FRAME - Layout', 'Layout frames'],
        ['LOGO - Bug', 'Corner logo (Overlay 4)'],
        ['LT - Ticker', 'Ticker (Overlay 5)'],
        ['LT - Hymn Lyrics / FS - Hymn Lyrics', 'Hymns from LyricDisplay (Overlay 3 / full screen)'],
        ['BIBLESHOW - NDI', 'BibleShow’s output'],
        ['LYRICS - NDI Lower Third / Full Screen', 'LyricDisplay over NDI from another PC: Output 1 (lower third, Overlay 3) and Output 2 (full screen)'],
        ['LAYOUT, MUSIC, CAM MULTIVIEW', 'Made by the panel when first needed (layouts, background music, camera multiview). Save the preset to keep them.'],
    ]),
    ('p', 'The **vMix Inputs** page renames and reorders inputs (type a number, use the arrows or drag). Press **Save vMix preset** afterwards.'),
    ('h', 'In-house screens and outputs'),
    ('ul', [
        'vMix 4K / Pro / Max: a second mixer **IN-HOUSE** is made automatically, with its own fades, stingers and lower thirds (in-house overlay channels 6 lower third, 7 bug, 8 ticker).',
        'Other editions: the in-house screen is switched directly (cut only, no in-house lower thirds).',
        'In-house graphics use their own inputs (IH - FS A, IH - FS B, IH - LT), so live graphics never change because of in-house work.',
        '**Screens** page: + Add screen, choose how it is connected (Fullscreen 1/2 = HDMI display, Output 2/3/4 = NDI or a card, External 2) and what it shows (In-house, Same as live, vMix preview), then Apply. Pick the HDMI display in vMix Settings > Outputs; turn on NDI there for Output 2–4.',
        '**Camera Multiview** uses its own output too (Fullscreen 2, Output 2–4 or External 2), so it never touches LIVE or IN-HOUSE.',
    ]),
    ('h', 'Stingers'),
    ('p', 'Stinger 1 (the sweep) and Stinger 2 (the logo Reveal) are set up in the preset. Choose which one the Stinger buttons play in the panel header.'),
    ('h', 'Streaming and recording'),
    ('p', 'Stream and record in **1080p** (1920×1080). The graphics, layouts and multiview are made for it, viewers on phones and TVs see a sharp picture, '
          'and it needs far less internet than 4K (Facebook Live does not show 4K at all).'),
    ('t', ['Setting', 'Use'], [
        ['Video format', 'vMix > Settings > General: **1080p29.97** (or 1080p30 / 1080p25 to match your cameras).'],
        ['Streaming', 'The cog next to **Stream**: your platform and stream key; quality **1080p, about 6000 Kbps** (H.264). YouTube accepts up to about 9000 Kbps; Facebook works best at 4000–6000 Kbps. Keep it under half of your upload speed.'],
        ['Recording', 'The cog next to **Record**: **MP4**, 1920×1080, a high video bit rate of **15000–20000 Kbps**, and the recording folder. The Recording page then moves each finished file to your recordings folder.'],
        ['Both at once', 'Stream and record at the same time: the recording stays at its own higher quality.'],
    ]),
    ('tip', 'Test the stream with a private or unlisted event before the service, and check the upload speed of the church internet (speedtest.net). If the stream stutters, lower the stream bit rate, not the recording.'),
    ('h', 'Troubleshooting'),
    ('t', ['Problem', 'What to do'], [
        ['Red dot: “vMix not reachable”', 'Open vMix. Settings > Web Controller enabled on port 8088; address box 127.0.0.1:8088.'],
        ['Graphics are blank in vMix', 'Open the app once (it points the preset at its data folder), then reload the preset in vMix.'],
        ['A graphic shows on the wrong input', 'Rename the shared inputs back (table above) or type the input name in the graphic’s input name box.'],
        ['LAYOUT / MUSIC missing next time', 'Save the vMix preset after the panel has made them.'],
        ['Hymn lyrics don’t change', 'LyricDisplay must be open on the same PC with a hymn loaded.'],
        ['BIBLESHOW - NDI is black', 'BibleShow open with NDI on? Right-click the input > Input Settings and pick the BibleShowNDI source again.'],
    ]),
]

OBS_MANUAL = lambda: [
    ('h', 'What you need'),
    ('t', ['Item', 'Details'], [
        ['OBS Studio', 'OBS 28 or newer (obsproject.com) on Windows or Mac. OBS WebSocket is built in.'],
        [APP, 'Installed on the same computer.'],
        ['DistroAV + NDI', 'Only for BibleShow (NDI) in OBS: the DistroAV plugin and the NDI Runtime / NDI Tools.'],
    ]),
    ('h', 'Set up OBS (once per computer)'),
    ('ol', [
        'Install OBS and open it once, then **close OBS**.',
        f'In {APP}: **Tools > Set up OBS scenes…**. The app writes the scene collection **{C["obs"]}**, a 1920×1080 30 fps profile, '
        'turns on OBS WebSocket (port 4455, with a password it makes itself) and Studio Mode. Your other scene collections are kept.',
        'Open OBS. In the panel choose **OBS** at the top right: the dot turns green (“OBS connected”).',
    ]),
    ('tip', 'If OBS is installed and closed when the app starts for the first time (or after the data folder moved), the app sets OBS up by itself. '
            'If the panel connects and the scenes are missing, it offers to set them up.'),
    ('p', 'The panel switches OBS to this app’s scene collection by itself, so ANZGAC and MGSDA can share one OBS. '
          'It also picks the first real camera for CAM 1 (change it in OBS: double-click the camera source).'),
    ('h', 'How the vMix ideas map to OBS'),
    ('t', ['In the panel', 'In OBS'], [
        ['An input', 'A scene with the same name (its picture is the source “<name> [src]” inside it).'],
        ['Preview / Program', 'Studio Mode. Fade, Cut and Stinger.'],
        ['Overlays 1–8', 'The OVERLAYS scene, nested on top of every scene: lower thirds, bug, ticker, BibleShow, music.'],
        ['Layouts', 'The LAYOUT scene: cameras / slides / videos placed at the exact window sizes plus the frame.'],
        ['Music', 'A media source inside OVERLAYS (heard whatever is on screen); the playlist is kept by the panel.'],
        ['Presentations', 'PowerPoint exports the slides to pictures, shown one at a time (needs PowerPoint).'],
        ['Videos / Highlights', 'Media sources that play while on air and pause off air.'],
        ['Recording', 'OBS recording, into the folder chosen on the Recording page.'],
        ['In-house screens, Camera Multiview', 'OBS projectors: full screen on another monitor, or a window.'],
    ]),
    ('h', 'Good to know'),
    ('ul', [
        'Keep OBS and the app open during the service. vMix can stay closed.',
        'The hymn lyrics graphics load through the app (OBS only lets them reach LyricDisplay that way), so keep the app open while lyrics are used.',
        'A camera you add in OBS (a scene with a video capture device, NDI or similar) appears on the Cameras page and in the Camera Multiview by itself.',
        'Don’t rename the OVERLAYS scene or the “[src]” sources. Rename scenes from the panel’s Inputs page or in OBS.',
        'Running Tools > Set up OBS scenes… again resets this app’s scenes (OBS keeps a backup of the old ones).',
    ]),
    ('h', 'Streaming and recording'),
    ('p', 'Tools > Set up OBS scenes… sets OBS to **1080p (1920×1080), 30 fps**, made for the graphics, layouts and multiview.'),
    ('t', ['Setting', 'Set by the app'], [
        ['Streaming', '**6000 Kbps** video, 192 Kbps audio. Add your platform and stream key once in OBS: Settings > Stream (YouTube, Facebook or Custom). YouTube accepts up to about 9000 Kbps; Facebook works best at 4000–6000 Kbps.'],
        ['Recording', '**MP4** at **“Indistinguishable quality, large file size”** (about 15–30 Mbps at 1080p) into the graphics folder’s recordings folder. The Recording page moves each finished file to your recordings folder with its name.'],
        ['Encoder', 'Mac: Apple’s hardware encoder. Windows: x264 (the processor).'],
    ]),
    ('p', 'Computers set up with an earlier version of the app: close OBS and run **Tools > Set up OBS scenes…** again to get these settings (your stream key is kept).'),
    ('tip', 'If a Windows PC struggles while streaming and recording (the OBS status bar shows dropped or lagged frames), open OBS Settings > Output and either choose a hardware encoder '
            '(NVIDIA NVENC, Intel QuickSync or AMD) for recording, or set Recording Quality to “High quality, medium file size”. Lower the stream bit rate if the internet cannot keep up.'),
    ('h', 'Troubleshooting'),
    ('t', ['Problem', 'What to do'], [
        ['Red dot / “OBS refused the password”', 'Close OBS, run Tools > Set up OBS scenes…, open OBS. Or paste the password from OBS: Tools > WebSocket Server Settings > Show Connect Info.'],
        ['Graphics are blank in OBS', 'Run Tools > Set up OBS scenes… again (with OBS closed): it points the scenes at the data folder.'],
        ['Hymn lyrics empty in OBS', 'Is the app open? Tools > Reload panel refreshes the lyrics scenes.'],
        ['BibleShow scene black', 'BibleShow open with NDI on? DistroAV installed? Double-click BIBLESHOW - NDI [src] and pick the source.'],
        ['LYRICS - NDI scene black', 'LyricDisplay open with NDI on for that output? DistroAV installed? Double-click LYRICS - NDI Lower Third [src] (or Full Screen) and pick “PC name (LyricDisplay Output 1)” (or Output 2).'],
        ['Camera black in the multiview', 'Make sure the camera scene shows a working camera source on top; turn the multiview off and on.'],
    ]),
]

BS_MANUAL = lambda: [
    ('h', 'Overview'),
    ('p', f'BibleShow shows Bible verses. Its picture goes over the network as NDI to vMix or OBS, where the **BIBLESHOW - NDI** input shows it full screen or over the camera. '
          f'The app includes {C["church"]} themes whose names start with **{PRE}**.'),
    ('t', ['Item', 'Details'], [
        ['BibleShow 5', 'Installed in C:\\BibleShow5 on the Windows PC.'],
        ['NDI', 'NDI Tools or the NDI Runtime. For OBS also the DistroAV plugin.'],
        [APP, 'Installed on the same PC.'],
    ]),
    ('h', 'Install the themes'),
    ('ol', [
        f'In {APP} choose **Tools > Install BibleShow themes**.',
        f'The app copies the {PRE} themes into C:\\BibleShow5\\Themes and their pictures into C:\\BibleShow5\\Backgrounds\\Pictures, and says how many it installed.',
        'If BibleShow was open, close it and open it again: the themes are in its theme list.',
    ]),
    ('t', ['Theme', 'Use'], [[n, f'Full screen on the {b} background with the logo; verse in the middle, reference near the bottom.'] for n, b in C['bs_full']]
          + [[f'{PRE}LowerThird-Transparent', 'Over the camera: transparent background, verse at the bottom, reference on the last line.']]),
    ('p', 'After an app update, run Tools > Install BibleShow themes again to get any changed themes.'),
    ('h', 'During the service'),
    ('ol', [
        f'Open BibleShow and choose the theme: a full-screen theme for a verse on its own, or **{PRE}LowerThird-Transparent** for a verse over the camera.',
        'Make sure BibleShow’s NDI output is on (display / output settings). It appears on the network as “<PC name> (BibleShowNDI)”.',
        'Find the passage in BibleShow and show it.',
        'Put it on air from the panel (Program Rundown, or the BibleShow items in the left menu) or in vMix / OBS.',
    ]),
    ('t', ['Program', 'How'], [
        ['vMix', f'Full screen: take **BIBLESHOW - NDI** to air (Fade / Cut / Stinger). Over the camera: with the lower-third theme, put it on its overlay channel.'],
        ['OBS', 'The BIBLESHOW - NDI scene holds a DistroAV NDI source. Take the scene to air for full screen, or show it on its overlay channel (it lives in OVERLAYS) for the lower third.'],
    ]),
    ('p', 'Without BibleShow, use the panel’s own **Bible Verse** lower third or full screen: type the reference, version and verse, then SHOW. Long verses shrink to fit.'),
    ('h', 'Troubleshooting'),
    ('t', ['Problem', 'What to do'], [
        ['Input / scene is black', 'BibleShow open? NDI output on? Pick the BibleShowNDI source again in vMix / OBS.'],
        ['Verse covers the whole camera', f'A full-screen theme is chosen: switch to {PRE}LowerThird-Transparent.'],
        ['Themes missing in BibleShow', 'Tools > Install BibleShow themes, then restart BibleShow.'],
        ['“BibleShow 5 was not found”', 'BibleShow must be installed in C:\\BibleShow5 on this PC. The themes can only be installed on Windows.'],
        ['A changed theme looks old', 'Pick another theme in BibleShow and then yours again, or restart BibleShow.'],
    ]),
]

LD_MANUAL = lambda: [
    ('h', 'Overview'),
    ('p', 'LyricDisplay holds the hymns and decides which line is showing. Everything else follows it: its own projector, TV and stage outputs, and the panel’s hymn graphics in vMix or OBS.'),
    ('t', ['Output', 'Where it goes'], [
        ['Projection / TV templates', 'LyricDisplay’s own full-screen output for the projector or TVs.'],
        ['Stage display', 'A screen for musicians and the platform: current line big, next line underneath, clock.'],
        ['LT - Hymn Lyrics', 'Panel graphic: hymn lyrics as a lower third over the camera (Overlay 3).'],
        ['FS - Hymn Lyrics', 'Panel graphic: full-screen hymn card with number, title, verse, English and Twi.'],
        ['Lyrics Band layout', 'Camera with a lyrics band (Layouts page).'],
        ['LYRICS - NDI Lower Third / Full Screen', 'LyricDisplay on another PC, sent over NDI: Output 1 as a lower third, Output 2 full screen with its background.'],
    ]),
    ('h', 'Set up (once per computer)'),
    ('ol', [
        'Install LyricDisplay, open it once, then **close it**.',
        f'In {APP} choose **Tools > Install LyricDisplay templates**. The app copies the backgrounds into LyricDisplay’s picture library and adds the templates below. '
        'Your own templates are kept; templates with the same name are replaced.',
        'Open LyricDisplay and choose the templates in its output and stage settings.',
    ]),
    ('t', ['Template', 'Use'], [[n, d] for n, d in C['ld_out']] + [[C['ld_stage'], 'Musicians / platform screen: big current line, next line with an arrow, song title, clock.']]),
    ('h2', 'The hymn library'),
    ('p', 'The **Hymns** folder in the data folder (Tools > Open graphics folder) has text files LyricDisplay opens directly:'),
    ('t', ['Folder', 'Contents'], [
        ['English', 'SDA Hymnal in English (for example “001 - Praise to the Lord.txt”).'],
        ['Twi', 'The Twi hymns.'],
        ['English + Twi', 'Both languages: each English line with its Twi line underneath, shown together.'],
    ]),
    ('h', 'During the service'),
    ('ol', [
        'Open LyricDisplay; choose the output template (a Projection template for the hall) and the stage template for the platform screen.',
        'Load the hymn from the Hymns folder: English, Twi or English + Twi.',
        'Click a line in LyricDisplay: the projector, the stage screen and the panel’s hymn graphics all follow.',
        'On the livestream: in the panel show **LT - Hymn Lyrics** (over the camera) or take **FS - Hymn Lyrics** to air. They change by themselves as you move through the hymn.',
    ]),
    ('tip', 'The hymn graphics read the hymn number and title from the file name and show the verse number and the book. '
            'Type in the graphic’s **Book line** or **Hymn / Song label** box to change them.'),
    ('h', 'With vMix and with OBS'),
    ('ul', [
        '**vMix:** LT - Hymn Lyrics and FS - Hymn Lyrics connect to LyricDisplay on the same PC (127.0.0.1:4000). Nothing to set up.',
        '**OBS:** the lyrics graphics load through the app, so keep the app open while lyrics are used. If OBS was opened before the app, the panel refreshes the lyrics scenes when it connects.',
    ]),
    ('h', 'LyricDisplay on another PC (NDI)'),
    ('p', 'The normal hymn graphics need LyricDisplay on the same PC as vMix / OBS. If it runs on another PC, send its picture over NDI instead (the normal graphics stay as they are). '
          'The vMix preset and **Set up OBS** already have both NDI inputs: **LYRICS - NDI Lower Third** and **LYRICS - NDI Full Screen**.'),
    ('ol', [
        'On the lyrics PC: install LyricDisplay and its **NDI Companion** (LyricDisplay offers it in its NDI settings), then install the templates as above.',
        f'**Output 1** → template **{C["ld_out"][3][0]}**, and turn NDI on for Output 1. **Output 2** → template **{C["ld_out"][4][0]}**, and turn NDI on for Output 2.',
        'Both PCs on the same network. In vMix / OBS the inputs look for “JOSH-PC (LyricDisplay Output 1)” and “(LyricDisplay Output 2)”: if the lyrics PC has another name, pick the right source once (vMix: right-click the input > Input Settings; OBS: double-click the [src] source; OBS needs the DistroAV plugin) and save the preset.',
        'In the panel (Graphics, Hymns): **LYRICS - NDI Lower Third** → LOWER THIRD ON (Overlay 3) over the camera. **LYRICS - NDI Full Screen** → Full screen → PREVIEW, then Fade or Stinger to PROGRAM. Both can be rundown items.',
    ]),
    ('h', 'Troubleshooting'),
    ('t', ['Problem', 'What to do'], [
        ['NDI lyrics input black', 'LyricDisplay open with NDI on for that output, and the NDI Companion running? Same network? Pick the source again in vMix / OBS.'],
        ['Hymn graphics are empty', 'LyricDisplay open, a hymn loaded and a line selected? It must run on the same computer as vMix / OBS.'],
        ['Empty only in OBS', 'Is the app open? Tools > Reload panel.'],
        ['Twi line missing', 'Load the hymn from the English + Twi folder.'],
        ['Templates missing', 'Close LyricDisplay, then Tools > Install LyricDisplay templates again.'],
        ['“Close LyricDisplay first”', 'LyricDisplay saves its templates when it closes: close it, then install.'],
        ['Wrong hymn number or title', 'The graphics read them from the file name: keep names like “004 - Title.txt”.'],
    ]),
]

MANUALS = [
    ('App Manual', 'The desktop app and the Control Panel: install, data folder, every page, iPad and troubleshooting', APP_MANUAL),
    ('vMix Manual', 'Running the livestream in vMix with the app', VMIX_MANUAL),
    ('OBS Studio Manual', 'Running the livestream in OBS Studio with the app', OBS_MANUAL),
    ('BibleShow Manual', f'Bible verses on the livestream and screens with the {PRE} themes', BS_MANUAL),
    ('LyricDisplay Manual', 'Hymn lyrics in English and Twi for the livestream, projector and stage screen', LD_MANUAL),
]

# ---------------------------------------------------------------- output
def inline_html(t):
    t = html.escape(t)
    return re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', t)

def to_html(title, sub, blocks):
    chapters = [b[1] for b in blocks if b[0] == 'h']
    css = f"""
    @page {{ size: A4; margin: 18mm 17mm 20mm; }}
    body {{ font-family: -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif; font-size: 10.5pt; color: #1d1d1f; line-height: 1.45; }}
    .cover {{ height: 245mm; display: flex; flex-direction: column; justify-content: center; page-break-after: always; border-left: 10px solid {C['accent']}; padding-left: 14mm; }}
    .cover img {{ height: 34mm; object-fit: contain; align-self: flex-start; margin-bottom: 14mm; }}
    .cover .k {{ color: {C['accent']}; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; font-size: 10pt; }}
    .cover h1 {{ font-size: 32pt; margin: 4mm 0 3mm; line-height: 1.1; }}
    .cover .s {{ font-size: 13pt; color: #444; max-width: 140mm; }}
    .cover .m {{ margin-top: 16mm; color: #666; font-size: 10pt; }}
    .toc {{ page-break-after: always; }} .toc h2 {{ color: {C['accent']}; }}
    .toc ol {{ font-size: 12pt; line-height: 2; }}
    h2.ch {{ color: {C['accent']}; font-size: 17pt; border-bottom: 2px solid {C['accent']}; padding-bottom: 2mm; margin: 9mm 0 3mm; page-break-after: avoid; }}
    h3 {{ font-size: 12.5pt; margin: 6mm 0 2mm; page-break-after: avoid; }}
    table {{ border-collapse: collapse; width: 100%; margin: 2.5mm 0 4mm; page-break-inside: auto; }}
    tr {{ page-break-inside: avoid; }}
    th {{ background: {C['accent']}; color: #fff; text-align: left; padding: 2mm 3mm; font-size: 9.5pt; }}
    td {{ border-bottom: 1px solid #ddd; padding: 2mm 3mm; vertical-align: top; font-size: 9.8pt; }}
    td:first-child {{ font-weight: 600; width: 32%; }}
    .tip {{ background: #f4f6f5; border-left: 4px solid {C['accent2']}; padding: 3mm 4mm; margin: 3mm 0 4mm; }}
    li {{ margin: 1.2mm 0; }}
    """
    logo = os.path.join(REPO, 'package', C['logo'])
    out = [f'<!DOCTYPE html><html><head><meta charset="utf-8"><title>{html.escape(title)}</title><style>{css}</style></head><body>',
           f'<div class="cover"><img src="file://{logo}"><div class="k">{html.escape(C["church"])} · Livestream</div><h1>{html.escape(title)}</h1>'
           f'<div class="s">{html.escape(sub)}</div><div class="m">{html.escape(C["event"])}<br>{html.escape(VERSION)}</div></div>',
           '<div class="toc"><h2>Contents</h2><ol>' + ''.join(f'<li>{html.escape(c)}</li>' for c in chapters) + '</ol></div>']
    n = 0
    for b in blocks:
        k = b[0]
        if k == 'h': n += 1; out.append(f'<h2 class="ch">{n}. {inline_html(b[1])}</h2>')
        elif k == 'h2': out.append(f'<h3>{inline_html(b[1])}</h3>')
        elif k == 'p': out.append(f'<p>{inline_html(b[1])}</p>')
        elif k == 'tip': out.append(f'<div class="tip"><b>Tip</b> {inline_html(b[1])}</div>')
        elif k in ('ul', 'ol'): out.append(f'<{k}>' + ''.join(f'<li>{inline_html(x)}</li>' for x in b[1]) + f'</{k}>')
        elif k == 't':
            out.append('<table><tr>' + ''.join(f'<th>{inline_html(h)}</th>' for h in b[1]) + '</tr>'
                       + ''.join('<tr>' + ''.join(f'<td>{inline_html(c)}</td>' for c in r) + '</tr>' for r in b[2]) + '</table>')
    out.append('</body></html>')
    return '\n'.join(out)

def to_docx(title, sub, blocks, path):
    from docx import Document
    from docx.enum.text import WD_BREAK
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn
    from docx.shared import Mm, Pt, RGBColor
    acc = RGBColor.from_string(C['accent'].lstrip('#').upper())
    d = Document()
    for s in d.sections: s.page_width, s.page_height = Mm(210), Mm(297); s.left_margin = s.right_margin = Mm(20); s.top_margin = s.bottom_margin = Mm(20)
    st = d.styles['Normal']; st.font.name = 'Arial'; st.font.size = Pt(10.5)
    for name, size in (('Heading 1', 17), ('Heading 2', 13), ('Title', 30)):
        h = d.styles[name]; h.font.name = 'Arial'; h.font.size = Pt(size); h.font.bold = True
        h.font.color.rgb = acc if name != 'Title' else RGBColor(0x1D, 0x1D, 0x1F)
        h.paragraph_format.space_before = Pt(14 if name == 'Heading 1' else 10); h.paragraph_format.space_after = Pt(6); h.paragraph_format.keep_with_next = True
        rpr = h.element.get_or_add_rPr(); f = rpr.find(qn('w:rFonts'))
        if f is None: f = OxmlElement('w:rFonts'); rpr.append(f)
        for a in ('w:ascii', 'w:hAnsi', 'w:cs', 'w:eastAsia'): f.set(qn(a), 'Arial')

    def runs(par, text, size=None, color=None, bold=False):
        for i, part in enumerate(re.split(r'\*\*(.+?)\*\*', text)):
            if not part: continue
            r = par.add_run(part); r.bold = bold or i % 2 == 1
            if size: r.font.size = Pt(size)
            if color: r.font.color.rgb = color
        return par

    def shade(cell, hexcol):
        tcpr = cell._tc.get_or_add_tcPr(); s = OxmlElement('w:shd'); s.set(qn('w:val'), 'clear'); s.set(qn('w:color'), 'auto'); s.set(qn('w:fill'), hexcol); tcpr.append(s)

    # cover
    logo = os.path.join(REPO, 'package', C['logo'])
    for _ in range(4): d.add_paragraph()
    if os.path.exists(logo): d.add_picture(logo, height=Mm(30))
    runs(d.add_paragraph(), f'{C["church"]} · Livestream'.upper(), 10, acc, True)
    d.add_paragraph(title, style='Title')
    runs(d.add_paragraph(), sub, 13, RGBColor(0x44, 0x44, 0x44))
    d.add_paragraph()
    runs(d.add_paragraph(), C['event'], 10, RGBColor(0x66, 0x66, 0x66))
    runs(d.add_paragraph(), VERSION, 10, RGBColor(0x66, 0x66, 0x66))
    d.add_paragraph().add_run().add_break(WD_BREAK.PAGE)
    d.add_paragraph('Contents', style='Heading 1')
    for i, c in enumerate([b[1] for b in blocks if b[0] == 'h'], 1): d.add_paragraph(f'{i}. {c}')
    d.add_paragraph().add_run().add_break(WD_BREAK.PAGE)

    n = 0
    for b in blocks:
        k = b[0]
        if k == 'h': n += 1; d.add_paragraph(f'{n}. {b[1]}', style='Heading 1')
        elif k == 'h2': d.add_paragraph(b[1], style='Heading 2')
        elif k == 'p': runs(d.add_paragraph(), b[1])
        elif k == 'tip':
            p = d.add_paragraph(); runs(p, 'Tip  ', None, acc, True); runs(p, b[1])
            ppr = p._p.get_or_add_pPr(); s = OxmlElement('w:shd'); s.set(qn('w:val'), 'clear'); s.set(qn('w:color'), 'auto'); s.set(qn('w:fill'), 'F1F4F2'); ppr.append(s)
        elif k in ('ul', 'ol'):
            for x in b[1]: runs(d.add_paragraph(style='List Bullet' if k == 'ul' else 'List Number'), x)
        elif k == 't':
            t = d.add_table(rows=1, cols=len(b[1])); t.style = 'Table Grid'
            widths = [Mm(55), Mm(115)] if len(b[1]) == 2 else None
            for i, h in enumerate(b[1]):
                c = t.rows[0].cells[i]; c.text = ''; runs(c.paragraphs[0], h, 9.5, RGBColor(0xFF, 0xFF, 0xFF), True); shade(c, C['accent'].lstrip('#'))
            for r in b[2]:
                cells = t.add_row().cells
                for i, v in enumerate(r): cells[i].text = ''; runs(cells[i].paragraphs[0], v, 9.8, None, i == 0)
            if widths:
                for row in t.rows:
                    for i, w in enumerate(widths): row.cells[i].width = w
            d.add_paragraph()
    d.save(path)

def chrome():
    for p in ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', r'C:\Program Files\Google\Chrome\Application\chrome.exe',
              shutil.which('google-chrome') or '', shutil.which('chromium') or '']:
        if p and os.path.exists(p): return p
    sys.exit('Google Chrome is needed to make the PDFs')

def main():
    out_dir = os.path.join(REPO, 'package', 'manuals')
    for f in os.listdir(out_dir):
        if f.endswith(('.pdf', '.docx')): os.remove(os.path.join(out_dir, f))
    tmp = tempfile.mkdtemp()
    for name, sub, fn in MANUALS:
        title, blocks = name, fn()
        base = f'{APP} - {name}'
        hp = os.path.join(tmp, 'm.html'); open(hp, 'w', encoding='utf-8').write(to_html(title, sub, blocks))
        pdf = os.path.join(out_dir, base + '.pdf')
        subprocess.run([chrome(), '--headless=new', '--disable-gpu', '--no-pdf-header-footer', '--allow-file-access-from-files',
                        f'--print-to-pdf={pdf}', 'file://' + hp], check=True, capture_output=True)
        to_docx(title, sub, blocks, os.path.join(out_dir, base + '.docx'))
        print('made', base)
    shutil.rmtree(tmp, ignore_errors=True)

if __name__ == '__main__':
    main()
