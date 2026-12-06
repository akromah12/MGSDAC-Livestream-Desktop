//! Tools > Install BibleShow themes / Install LyricDisplay templates (Windows and Mac).
//! The old package did this with tools\make-bibleshow-themes.ps1 and tools\make-lyricdisplay-templates.ps1;
//! the themes and templates are already built and shipped in the data folder (bibleshow\, lyricdisplay\).

use crate::server::quiet;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};

fn running(win_exe: &str, mac_name: &str) -> bool {
    if cfg!(windows) {
        let filter = format!("IMAGENAME eq {}", win_exe);
        let o = quiet(std::process::Command::new("tasklist").args(["/FI", filter.as_str(), "/NH"])).output();
        o.map(|o| String::from_utf8_lossy(&o.stdout).to_lowercase().contains(&win_exe.to_lowercase())).unwrap_or(false)
    } else {
        std::process::Command::new("pgrep").args(["-x", mac_name]).output().map(|o| o.status.success()).unwrap_or(false)
    }
}

/// copies every file of a folder (not sub-folders) into another, replacing files of the same name
fn copy_files(from: &Path, to: &Path) -> Result<usize, String> {
    fs::create_dir_all(to).map_err(|e| format!("{}: {}", to.display(), e))?;
    let mut n = 0;
    for e in fs::read_dir(from).map_err(|e| format!("{}: {}", from.display(), e))?.flatten() {
        let p = e.path();
        if !p.is_file() { continue; }
        let dst = to.join(p.file_name().unwrap());
        let _ = fs::remove_file(&dst);
        fs::copy(&p, &dst).map_err(|e| format!("{}: {}", dst.display(), e))?;
        n += 1;
    }
    Ok(n)
}

/// BibleShow 5 (Windows): themes into C:\BibleShow5\Themes, their pictures into C:\BibleShow5\Backgrounds\Pictures
pub fn bibleshow(root: &Path) -> Result<String, String> {
    if !cfg!(windows) { return Err("BibleShow runs on Windows only. Use Tools > Install BibleShow themes in the app on the Windows PC.".into()); }
    let bs = PathBuf::from(r"C:\BibleShow5");
    if !bs.exists() { return Err("BibleShow 5 was not found in C:\\BibleShow5. Install BibleShow first, then try again.".into()); }
    let src = root.join("bibleshow");
    let pics = copy_files(&src.join("Pictures"), &bs.join("Backgrounds").join("Pictures"))?;
    copy_files(&src.join("Themes"), &bs.join("Themes"))?;
    let mut names: Vec<String> = fs::read_dir(src.join("Themes")).map(|l| l.flatten()
        .filter_map(|e| { let n = e.file_name().to_string_lossy().to_string(); n.strip_suffix("_01.thm").map(|s| s.to_string()) }).collect()).unwrap_or_default();
    names.sort();
    let again = if running("BibleShow.exe", "BibleShow") { " BibleShow is open: close it and open it again so it lists them." } else { "" };
    Ok(format!("Installed {} BibleShow themes ({}) and {} pictures.{}", names.len(), names.join(", "), pics, again))
}

/// LyricDisplay (Windows and Mac): pictures into its media library, templates merged by name into UserTemplates
pub fn lyricdisplay(root: &Path) -> Result<String, String> {
    let ld = dirs::config_dir().unwrap_or_default().join("LyricDisplay");
    if !ld.exists() { return Err("LyricDisplay was not found on this computer. Install it, open it once and close it, then try again.".into()); }
    if running("LyricDisplay.exe", "LyricDisplay") { return Err("Close LyricDisplay first (it saves its templates when it closes), then try again.".into()); }
    let src = root.join("lyricdisplay");
    let read = |p: &Path| -> Result<Value, String> {
        serde_json::from_str(&fs::read_to_string(p).map_err(|e| format!("{}: {}", p.display(), e))?).map_err(|e| format!("{}: {}", p.display(), e))
    };
    let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0);

    // 1. pictures: lyricdisplay/pictures.json maps "<name in LyricDisplay>.png" -> file in the data folder
    let img = ld.join("backend").join("uploads").join("user-media").join("images");
    fs::create_dir_all(&img).map_err(|e| format!("{}: {}", img.display(), e))?;
    let mut sizes: HashMap<String, u64> = HashMap::new();
    if let Some(map) = read(&src.join("pictures.json"))?.as_object() {
        for (name, rel) in map {
            let from = root.join(rel.as_str().unwrap_or_default());
            let to = img.join(name);
            let _ = fs::remove_file(&to);
            let n = fs::copy(&from, &to).map_err(|e| format!("{}: {}", from.display(), e))?;
            sizes.insert(name.clone(), n);
        }
    }

    // 2. templates: replace ours (same name), keep everything else the operator made
    let tdir = ld.join("UserTemplates");
    fs::create_dir_all(&tdir).map_err(|e| format!("{}: {}", tdir.display(), e))?;
    let mut added: Vec<String> = Vec::new();
    for file in ["output-templates.json", "stage-templates.json"] {
        let mut new: Vec<Value> = read(&src.join(file))?.as_array().cloned().unwrap_or_default();
        for t in new.iter_mut() {
            if let Some(m) = t.pointer_mut("/settings/fullScreenBackgroundMedia") {
                let n = m["name"].as_str().unwrap_or_default().to_string();
                if let Some(sz) = sizes.get(&n) { m["size"] = json!(sz); m["uploadedAt"] = json!(now); }
            }
            t["createdAt"] = json!(now); t["updatedAt"] = json!(now);
        }
        let names: Vec<String> = new.iter().filter_map(|t| t["name"].as_str().map(|s| s.to_string())).collect();
        let path = tdir.join(file);
        let mut list: Vec<Value> = fs::read_to_string(&path).ok().and_then(|s| serde_json::from_str::<Value>(&s).ok())
            .and_then(|v| v.as_array().cloned()).unwrap_or_default();
        list.retain(|t| !t["name"].as_str().map_or(false, |n| names.iter().any(|x| x == n)));
        list.extend(new);
        let text = serde_json::to_string_pretty(&Value::Array(list)).map_err(|e| e.to_string())?;
        fs::write(&path, text).map_err(|e| format!("{}: {}", path.display(), e))?;
        added.extend(names);
    }
    Ok(format!("Installed the LyricDisplay templates: {}. Open LyricDisplay and choose them in its output and stage settings.", added.join(", ")))
}
