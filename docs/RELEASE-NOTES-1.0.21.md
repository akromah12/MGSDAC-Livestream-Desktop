# MGSDAC Livestream 1.0.21: GT titles on IN-HOUSE and BOTH

## Fixed
- **BOTH and IN-HOUSE now follow your Graphics type.** With **GT titles** chosen, the hall screens get GT titles too
  (before, they always used the HTML graphics). With **HTML** chosen, nothing changes.
  - In **BOTH**, the hall gets its own copy of each GT title ("IH GT - Speaker", "IH GT FS - Countdown" ...) with the
    same text, so a later LIVE-only change never alters the hall picture.
  - Lower thirds go to the hall's own lower-third channel, and HIDE takes both off.
  - The countdown runs on both, each with its own clock, and the countdown music plays as before.
- Before, in BOTH with GT chosen and only the GT titles in vMix, the livestream did not change at all (it looked for an
  HTML graphic that was not there) while the hall did.

## Checked with vMix
- BOTH, GT: Speaker lower third on the stream ("GT - Speaker") and in the hall ("IH GT - Speaker"), HIDE takes both
  off; Countdown on the stream and in the hall with the music playing.

## Install
- Windows: download the `.exe` below and run it. Install over the old version: your settings are kept.
- Mac: download the `.dmg`, drag the app to Applications. If the Mac says the app is damaged, open Terminal and run
  `xattr -cr "/Applications/MGSDAC Livestream.app"`, then open the app again.
