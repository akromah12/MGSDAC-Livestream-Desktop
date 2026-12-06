//! Keeps Documents/MGSDAC Livestream in step with the graphics bundled in the app.
//! First start: copies everything. After an app update: replaces the app's own files (overlays, panel, backgrounds ...)
//! but never touches what the operator made: rundowns, guests, settings, photos, music, videos, recordings.

use std::fs;
use std::io;
use std::path::Path;

/// folders (relative, forward slashes) that belong to the operator once created
const USER_DIRS: &[&str] = &["control/data", "images/speakers", "music", "videos", "highlights", "recordings", "presentations"];
/// graphics folder names: MGSDA (ChurchGraphics) and ANZGAC (Graphics)
const GFX_DIRS: &[&str] = &["ChurchGraphics", "Graphics"];

pub fn sync(src: &Path, dst: &Path, version: &str) -> io::Result<()> {
    fs::create_dir_all(dst)?;
    let stamp = dst.join(".app-version");
    let same = fs::read_to_string(&stamp).map(|v| v.trim() == version).unwrap_or(false);
    if same && GFX_DIRS.iter().any(|g| dst.join(g).join("control").join("Control Panel.html").exists()) { return Ok(()); }
    copy_dir(src, dst, src)?;
    prune(src, dst);
    fs::write(stamp, version)
}

/// folders that only hold the app's own files: files the app no longer ships are removed (old manuals, old scripts)
const APP_DIRS: &[&str] = &["manuals", "tools"];
fn prune(src: &Path, dst: &Path) {
    for d in APP_DIRS {
        let (s, t) = (src.join(d), dst.join(d));
        if !t.is_dir() { continue; }
        if !s.is_dir() { let _ = fs::remove_dir_all(&t); continue; }
        if let Ok(list) = fs::read_dir(&t) {
            for e in list.flatten() {
                let p = e.path();
                if !s.join(e.file_name()).exists() { if p.is_dir() { let _ = fs::remove_dir_all(&p); } else { let _ = fs::remove_file(&p); } }
            }
        }
    }
}

/// how many files and bytes are in a folder (for the progress bar when the data folder moves)
pub fn tally(dir: &Path) -> (u64, u64) {
    let (mut n, mut b) = (0, 0);
    if let Ok(list) = fs::read_dir(dir) {
        for e in list.flatten() {
            let p = e.path();
            if p.is_dir() { let (n2, b2) = tally(&p); n += n2; b += b2; }
            else { n += 1; b += e.metadata().map(|m| m.len()).unwrap_or(0); }
        }
    }
    (n, b)
}

/// copy_all, reporting each file as it starts (files done, bytes done, file) so the app can show a progress bar
pub fn copy_all_progress(src: &Path, dst: &Path, done: &mut (u64, u64), tick: &mut dyn FnMut(u64, u64, &Path)) -> io::Result<()> {
    fs::create_dir_all(dst)?;
    for e in fs::read_dir(src)? {
        let p = e?.path();
        let to = dst.join(p.file_name().unwrap());
        if p.is_dir() { copy_all_progress(&p, &to, done, tick)?; continue; }
        tick(done.0, done.1, &p);
        let n = fs::copy(&p, &to)?;
        done.0 += 1; done.1 += n;
    }
    Ok(())
}

fn copy_dir(dir: &Path, dst_root: &Path, src_root: &Path) -> io::Result<()> {
    if !dir.exists() { return Ok(()); }
    for e in fs::read_dir(dir)? {
        let e = e?;
        let p = e.path();
        let rel = p.strip_prefix(src_root).unwrap();
        let rel_s = rel.to_string_lossy().replace('\\', "/");
        let to = dst_root.join(rel);
        if p.is_dir() {
            fs::create_dir_all(&to)?;
            copy_dir(&p, dst_root, src_root)?;
        } else {
            let user = GFX_DIRS.iter().any(|g| USER_DIRS.iter().any(|d| rel_s.starts_with(&format!("{}/{}/", g, d))));
            if user && to.exists() { continue; }
            // delete the old copy first: writing over a file that iCloud (Desktop & Documents sync) has moved to the
            // cloud makes macOS download it before it can be replaced, which made app updates take minutes
            if to.symlink_metadata().is_ok() { let _ = fs::remove_file(&to); }
            fs::copy(&p, &to)?;
        }
    }
    Ok(())
}
