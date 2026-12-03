//! Keeps the vMix presets working wherever the data folder is.
//! A vMix preset (.vmix) stores the full path of every graphic. The presets bundled with the app were saved on the
//! church PC (graphics on E:\...), so on start the app points them at its own data folder:
//!   <data folder>\vmix\*.vmix          always pointed at the data folder (the app's own copies)
//!   Documents\vMixStorage\<same names>  (Windows) copied there if missing, so vMix's Open finds them; an existing
//!                                       one is only repaired when the folder it points at no longer exists
//!                                       (a .bak copy is kept first).

use percent_encoding::{percent_decode_str, utf8_percent_encode, AsciiSet, CONTROLS};
use std::fs;
use std::path::{Path, PathBuf};

const URL_SET: &AsciiSet = &CONTROLS.add(b' ').add(b'"').add(b'#').add(b'%').add(b'<').add(b'>').add(b'?').add(b'`').add(b'{').add(b'}');

fn xml(s: &str) -> String { s.replace('&', "&amp;") }
fn unxml(s: &str) -> String { s.replace("&amp;", "&") }
fn url_form(p: &Path) -> String { utf8_percent_encode(&p.to_string_lossy().replace('\\', "/"), URL_SET).to_string() }

/// the folders that hold the graphics folder, as written in the preset: (text, is_url)
fn old_roots(text: &str, gfx: &str) -> Vec<(String, bool)> {
    let mut out: Vec<(String, bool)> = Vec::new();
    for (needle, url) in [(format!("\\{}\\", gfx), false), (format!("/{}/", gfx), true)] {
        let mut from = 0;
        while let Some(i) = text[from..].find(&needle) {
            let idx = from + i;
            let start = text[..idx].rfind(['"', '>', '\n', '\'']).map(|j| j + 1).unwrap_or(0);
            let mut r = &text[start..idx];
            if url { if let Some(k) = r.find(":///") { r = &r[k + 4..]; } else if let Some(k) = r.find("://") { r = &r[k + 3..]; } }
            if !r.is_empty() && !out.iter().any(|(x, u)| x == r && *u == url) { out.push((r.to_string(), url)); }
            from = idx + needle.len();
        }
    }
    out
}

fn exists(r: &str, url: bool) -> bool {
    let s = unxml(r);
    let p = if url { percent_decode_str(&s).decode_utf8_lossy().to_string() } else { s };
    Path::new(&p).is_dir()
}

/// the preset with its graphics pointed at `root`, or None when nothing changes.
/// force = false: only paths whose folder no longer exists are changed
fn fix(text: &str, root: &Path, gfx: &str, force: bool) -> Option<String> {
    let (nb, nu) = (xml(&root.to_string_lossy()), xml(&url_form(root)));
    let mut out = text.to_string();
    let mut changed = false;
    for (r, url) in old_roots(text, gfx) {
        let (target, sep) = if url { (&nu, '/') } else { (&nb, '\\') };
        if &r == target || (!force && exists(&r, url)) { continue; }
        let tail = format!("{sep}{gfx}{sep}");
        out = out.replace(&format!("{}{}", r, tail), &format!("{}{}", target, tail));
        changed = true;
    }
    if changed { Some(out) } else { None }
}

pub fn run(root: &Path, gfx_dir: &Path) {
    let gfx = gfx_dir.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_else(|| "ChurchGraphics".into());
    let Ok(list) = fs::read_dir(root.join("vmix")) else { return };
    let store: Option<PathBuf> = if cfg!(windows) { dirs::document_dir().map(|d| d.join("vMixStorage")) } else { None };
    for e in list.flatten() {
        let p = e.path();
        if p.extension().map_or(true, |x| !x.eq_ignore_ascii_case("vmix")) { continue; }
        let Ok(text) = fs::read_to_string(&p) else { continue };
        let mine = match fix(&text, root, &gfx, true) { Some(t) => { let _ = fs::write(&p, &t); t } None => text };
        let Some(store) = &store else { continue };
        let target = store.join(p.file_name().unwrap());
        if !target.exists() { let _ = fs::create_dir_all(store); let _ = fs::write(&target, &mine); continue; }
        let Ok(theirs) = fs::read_to_string(&target) else { continue };
        if let Some(t) = fix(&theirs, root, &gfx, false) {
            let bak = target.with_extension("vmix.bak");
            if !bak.exists() { let _ = fs::copy(&target, &bak); }
            let _ = fs::write(&target, t);
        }
    }
}
