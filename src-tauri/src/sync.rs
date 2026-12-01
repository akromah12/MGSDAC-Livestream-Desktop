//! Keeps Documents/MGSDAC Livestream in step with the graphics bundled in the app.
//! First start: copies everything. After an app update: replaces the app's own files (overlays, panel, backgrounds ...)
//! but never touches what the operator made: rundowns, guests, settings, photos, music, videos, recordings.

use std::fs;
use std::io;
use std::path::Path;

/// folders (relative, forward slashes) that belong to the operator once created
const USER_DIRS: &[&str] = &["ChurchGraphics/control/data", "ChurchGraphics/images/speakers", "ChurchGraphics/music", "ChurchGraphics/videos",
    "ChurchGraphics/highlights", "ChurchGraphics/recordings", "ChurchGraphics/presentations"];

pub fn sync(src: &Path, dst: &Path, version: &str) -> io::Result<()> {
    fs::create_dir_all(dst)?;
    let stamp = dst.join(".app-version");
    let same = fs::read_to_string(&stamp).map(|v| v.trim() == version).unwrap_or(false);
    if same && dst.join("ChurchGraphics").join("control").join("Control Panel.html").exists() { return Ok(()); }
    copy_dir(src, dst, src)?;
    fs::write(stamp, version)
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
            let user = USER_DIRS.iter().any(|d| rel_s.starts_with(&format!("{}/", d)));
            if user && to.exists() { continue; }
            fs::copy(&p, &to)?;
        }
    }
    Ok(())
}
