# MGSDAC Livestream 1.0.14: GT titles

## New
- **Graphics type: GT or HTML** (Setup > Graphics type). GT uses vMix's own titles instead of a hidden browser for each
  graphic, so vMix runs lighter. HTML stays the default, and OBS always uses HTML.
- In GT: all lower thirds (also Custom, Ticker, Hymn Lyrics), the full screens, Countdown, Bible Verse, Offering, Image,
  the still and animated logos (Reveal, Spin Loop), the branded still background, the layout frames and the
  camera multiview names.
- **BibleShow and LyricDisplay live text in GT**: the BibleShow and LYRICS - NDI buttons show GT titles (full screen and
  lower third) with the verse or lyric line, without NDI video. In BibleShow tick Options > Configure > Data once.
- **Install the fonts** button (Graphics type page): Montserrat and Crimson Text for vMix. Install them before adding titles.
- **Live pack**: LyricDisplay templates and BibleShow themes in the same look, full screen and lower third, with their
  pictures, fonts and an installer, for a computer without vMix or this app (`live-pack` folder in the repo).

## Good to know
- Moving backgrounds stay HTML: in GT they load the graphics card about twice as much.
- The turning logo (Spin Loop) in GT costs more than its HTML version, because vMix redraws it every frame.
- The panel must stay open for lyrics and the camera multiview tally, as before.

## Install
- Windows: download the `.exe` below and run it.
- Mac: download the `.dmg`, drag the app to Applications. If the Mac says the app is damaged, open Terminal and run
  `xattr -cr "/Applications/MGSDAC Livestream.app"`, then open the app again.
