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
    fs::write(stamp, version)
}

/// copies a whole folder (everything in it) to a new place: used when the operator moves the data folder
pub fn copy_all(src: &Path, dst: &Path) -> io::Result<()> {
    fs::create_dir_all(dst)?;
    for e in fs::read_dir(src)? {
        let p = e?.path();
        let to = dst.join(p.file_name().unwrap());
        if p.is_dir() { copy_all(&p, &to)?; } else { fs::copy(&p, &to)?; }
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
