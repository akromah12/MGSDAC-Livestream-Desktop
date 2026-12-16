# MGSDAC Livestream 1.0.19: An audio mixer with a Master, for vMix and OBS

## New
- **Audio is now a mixer**, like the Master in the In House app. At the top, **MASTER**: what goes live, with its fader
  (vMix), mute and meter. Under it, every input with sound: **M**, a **fader**, a live meter, mute and **Watch**.
- **M** puts an input on the master, so it goes live (vMix: the input's M bus; OBS: audio track 1, the one OBS streams).
  Bring the band in: the mixer's livestream feed (mics, piano, band, guitar, bass) as one input in vMix or OBS, with M on.
- **Faders** move vMix's / OBS's own volume for that input, live. Moving the fader in vMix or OBS moves it here too.
- **OBS**: OBS has no master fader, so MASTER shows the loudest input on the stream; its **Mute** mutes every input on
  the stream and gives each its own mute back after.

## Fixed
- vMix: an input taken off every bus no longer shows as "on master".

## Install
- Windows: download the `.exe` below and run it. Install over the old version: your settings are kept.
- Mac: download the `.dmg`, drag the app to Applications. If the Mac says the app is damaged, open Terminal and run
  `xattr -cr "/Applications/MGSDAC Livestream.app"`, then open the app again.
