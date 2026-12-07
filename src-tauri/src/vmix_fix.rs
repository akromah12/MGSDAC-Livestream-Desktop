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

// ------------------------------------------------------------------ stinger slots
fn attr_esc(s: &str) -> String { s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;") }
fn new_key() -> String {
    let mut b = [0u8; 16]; let _ = getrandom::getrandom(&mut b);
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    let h: String = b.iter().map(|x| format!("{:02x}", x)).collect();
    format!("{}-{}-{}-{}-{}", &h[0..8], &h[8..12], &h[12..16], &h[16..20], &h[20..32])
}
fn tag_val<'a>(t: &'a str, tag: &str) -> Option<(usize, usize)> {
    let (o, c) = (format!("<{}>", tag), format!("</{}>", tag));
    let i = t.find(&o)? + o.len(); let j = i + t[i..].find(&c)?; Some((i, j))
}
fn set_tag(t: &mut String, tag: &str, val: &str) {
    if let Some((i, j)) = tag_val(t, tag) { t.replace_range(i..j, val); }
}
/// the whole <Input ...>path</Input> element of the input with this key: (start, end)
fn input_el(t: &str, key: &str) -> Option<(usize, usize)> {
    let k = t.find(&format!("Key=\"{}\"", key))?;
    let s = t[..k].rfind("<Input ")?;
    let e = k + t[k..].find("</Input>")? + "</Input>".len();
    Some((s, e))
}
fn set_attr(el: &str, name: &str, val: &str) -> String {
    let pat = format!(" {}=\"", name);
    match el.find(&pat) {
        Some(i) => { let a = i + pat.len(); let b = a + el[a..].find('"').unwrap_or(0); format!("{}{}{}", &el[..a], attr_esc(val), &el[b..]) }
        None => el.to_string(),
    }
}
/// Stinger `slot` (1-8) of a vMix preset plays `file`, cutting at `cut` ms, `len` ms long. vMix stores the stingers as
/// overlay slots 4-7 (Stinger 1-4) and 12-15 (Stinger 5-8); each points at a Video input by its Key. The slot's input is
/// re-pointed at the new file (or a new input is made from the Stinger 1 input). A .bak copy is kept.
pub fn set_stinger_slot(preset: &Path, slot: u32, file: &Path, cut: u32, len: u32, title: &str) -> Result<(), String> {
    if !(1..=8).contains(&slot) { return Err("Stinger 1-8 only".into()); }
    if !file.is_file() { return Err(format!("the stinger video is not on this computer: {}", file.display())); }
    if !preset.is_file() { return Err(format!("the vMix preset is not on this computer: {} (is vMix on another computer?)", preset.display())); }
    let raw = fs::read(preset).map_err(|e| e.to_string())?;
    let bom = raw.starts_with(&[0xEF, 0xBB, 0xBF]);
    let mut t = String::from_utf8_lossy(if bom { &raw[3..] } else { &raw[..] }).to_string();
    let idx = if slot <= 4 { slot + 3 } else { slot + 7 };
    let key_now = tag_val(&t, &format!("Input{}", idx)).map(|(i, j)| t[i..j].to_string()).unwrap_or_default();
    if tag_val(&t, &format!("Input{}", idx)).is_none() { return Err("this preset has no stinger settings (save it once in vMix 26 or newer)".into()); }
    let fname = file.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    let title = if title.is_empty() { format!("Stinger {}", slot) } else { title.to_string() };
    let fill = |el: &str| -> String {
        let el = set_attr(el, "Title", &title);
        let el = set_attr(&el, "OriginalTitle", &fname);
        // the path is the element's text: <Input ...>C:\...\file.mov</Input>
        let open_end = el.find('>').map(|i| i + 1).unwrap_or(el.len());
        let close = el.rfind("</Input>").unwrap_or(el.len());
        format!("{}{}{}", &el[..open_end], xml(&file.to_string_lossy()), &el[close..])
    };
    let key = match input_el(&t, &key_now).filter(|_| !key_now.starts_with("00000000")) {
        // the slot already has its own input: point it at the new file (only if no other slot uses it)
        Some((s, e)) if (1..=8u32).filter(|n| *n != slot).all(|n| { let i = if n <= 4 { n + 3 } else { n + 7 }; tag_val(&t, &format!("Input{}", i)).map(|(a, b)| &t[a..b] != key_now).unwrap_or(true) }) => {
            let el = fill(&t[s..e]); t.replace_range(s..e, &el); key_now.clone()
        }
        _ => {
            // a new Video input, copied from any stinger input (or the first video input)
            let tpl = t.find("Title=\"Stinger").and_then(|i| t[..i].rfind("<Input ")).or_else(|| t.find("<Input Type=\"0\""))
                .ok_or("the preset has no video input to copy")?;
            let e = tpl + t[tpl..].find("</Input>").ok_or("broken preset")? + "</Input>".len();
            let k = new_key();
            let old = t[tpl..e].to_string();
            let old_key = old.find("Key=\"").map(|i| { let a = i + 5; old[a..a + old[a..].find('"').unwrap_or(0)].to_string() }).unwrap_or_default();
            let el = fill(&old.replacen(&format!("Key=\"{}\"", old_key), &format!("Key=\"{}\"", k), 1));
            // after the last input element (<Input Type=...>...</Input>; the file also has short <Input>0</Input> tags)
            let last = t.rfind("<Input Type=\"").unwrap_or(tpl);
            let at = t[last..].find("</Input>").map(|i| last + i + "</Input>".len()).unwrap_or(e);
            t.insert_str(at, &format!("\r\n  {}", el));
            k
        }
    };
    set_tag(&mut t, &format!("Input{}", idx), &key);
    set_tag(&mut t, &format!("Effect{}", idx), "100");
    set_tag(&mut t, &format!("CutPoint{}", idx), &cut.to_string());
    set_tag(&mut t, &format!("DisplayDuration{}", idx), &len.to_string());
    let _ = fs::copy(preset, preset.with_extension("vmix.bak"));
    let mut out = Vec::new(); if bom { out.extend_from_slice(&[0xEF, 0xBB, 0xBF]); } out.extend_from_slice(t.as_bytes());
    fs::write(preset, out).map_err(|e| e.to_string())
}
