# MGSDAC Livestream 1.0.20: LIVE / IN-HOUSE / BOTH checked with vMix and OBS

## Fixed
- **OBS: the hall screens show only what is meant for them.** With OBS, an in-house screen showed the whole OBS scene,
  and every scene carries the livestream's overlays on top, so a lower third sent to LIVE only also appeared in the
  hall. Now the in-house screen shows just the graphic or the camera itself.
- **OBS: a clear message** when a lower third, the ticker or the logo is sent to IN-HOUSE: OBS has one program, so
  these go on the livestream only (in-house screens show the full-screen graphics and cameras).

## Checked
- **vMix**: LIVE sends to the stream only; IN-HOUSE to the IN-HOUSE mixer only (the stream does not change); BOTH to
  the stream and, with its own copy, to the IN-HOUSE mixer. Lower thirds, full-screen graphics, cameras and the ticker.
- **OBS**: LIVE to the stream; IN-HOUSE full screens and cameras to the in-house projector (the stream does not
  change); BOTH to both.

## Install
- Windows: download the `.exe` below and run it. Install over the old version: your settings are kept.
- Mac: download the `.dmg`, drag the app to Applications. If the Mac says the app is damaged, open Terminal and run
  `xattr -cr "/Applications/MGSDAC Livestream.app"`, then open the app again.
