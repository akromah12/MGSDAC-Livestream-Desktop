# MGSDAC Livestream 1.0.18: Buttons never wait on vMix

## Fixed
- **Clicks go out at once, even when vMix is slow.** The panel asks vMix for its state about once a second (cameras,
  presentations, music, videos, recording). When vMix was slow or out of reach, those questions piled up, and the
  panel's commands (Cut, overlays on / off, music, recording) waited in a queue behind them: a click could go out
  seconds late. Now a question already on its way is not sent again, every vMix request gives up after a few seconds,
  and commands always go straight out.
- **Sample text in empty boxes is dim and slanted**, so it is never taken for something already typed.

## Install
- Windows: download the `.exe` below and run it. Install over the old version: your settings are kept.
- Mac: download the `.dmg`, drag the app to Applications. If the Mac says the app is damaged, open Terminal and run
  `xattr -cr "/Applications/MGSDAC Livestream.app"`, then open the app again.
