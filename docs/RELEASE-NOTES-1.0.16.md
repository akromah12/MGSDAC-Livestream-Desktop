# MGSDAC Livestream 1.0.16: Words laptop

## New
- **Words laptop**: LyricDisplay and BibleShow can run on another laptop (the words laptop that also drives the hall
  screen). On that laptop, in the **In House Media Controller** (0.1.2 or newer), press **Share**. It shows an address such as
  `192.168.1.20:8200`. In this app, Setup > Graphics type (GT), type it in the new **Words laptop** box and press **Test both**.
  Lyrics and Bible verses then come from the words laptop, also in agent mode. No shared folder and no Windows password needed.
- **Lyrics from** and **Bible from** (same page): choose **LyricDisplay** / **BibleShow** as before, or **In House app**. With
  In House app (0.2.0 or newer) the words come from that app: its own song library and KJV Bible, or whatever it passes on
  from LyricDisplay / BibleShow on the words laptop. Switch any time; the other stays as the backup.
- The BibleShow Output folder box also takes that address as `http://ADDRESS:PORT`. Shared folders work as before.

## Good to know
- All computers must be on the same network. The first time, Windows on the words laptop may ask whether the In House
  app may use the network: choose Private networks and Allow.
- Share is read only: nothing on the words laptop can be changed through it.
- Keep the LyricDisplay / BibleShow NDI inputs in vMix as the backup until this has run a few services.

## Install
- Windows: download the `.exe` below and run it.
- Mac: download the `.dmg`, drag the app to Applications. If the Mac says the app is damaged, open Terminal and run
  `xattr -cr "/Applications/MGSDAC Livestream.app"`, then open the app again.
