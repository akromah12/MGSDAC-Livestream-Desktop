# MGSDAC Livestream 1.0.15: lyrics and Bible without the panel

## New
- **Lyrics and Bible keep going with no panel open.** With Graphics type GT, the app itself now follows LyricDisplay and
  BibleShow and fills the GT lyric and Bible titles in vMix, also in agent mode (only the tray icon) and when the panel is
  minimised or used from another computer. Show the graphic once from the panel; after that the app keeps it up to date.
- **Works without agent mode too**: any computer running the app can feed the vMix it points at over the network
  (vMix Web Controller on, port 8088).
- **Song credit**: the artists from LyricDisplay's song details (for example `[ar:Cece Winans, Cody Johnson]` in an .lrc
  file): on the full-screen hymn it sits on the card under the title, on the
  lower third inside the bar at the top right. Choose the lines (First & last line, First line, Last line, Every line,
  Off) on the graphic's page.
- **Hide the footer** of the full-screen hymn (church name, theme and small logo): "Footer" Show / Hide on FS - Hymn
  Lyrics, or type `-` in Footer left / right to hide one side.
- A song without a hymn number shows "Song" and no "SDA Hymnal" line.

## Good to know
- Closing the panel window still quits the app, unless agent mode is on.
- The camera multiview tally still needs the panel open.

## Install
- Windows: download the `.exe` below and run it.
- Mac: download the `.dmg`, drag the app to Applications. If the Mac says the app is damaged, open Terminal and run
  `xattr -cr "/Applications/MGSDAC Livestream.app"`, then open the app again.
