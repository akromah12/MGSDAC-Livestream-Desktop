//! The Control Panel's local web server (Windows and Mac). A Rust port of ChurchGraphics\control\panel-server.ps1:
//! serves the graphics folder, saves rundowns / guests / uploads, lists and streams videos, relays vMix and OBS for
//! other devices (iPad / phone, PIN protected), and exports PowerPoint slides on Windows.
//! One thread per connection, "Connection: close" on every answer: simple and light for a single-operator panel.

use base64::Engine;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::fs;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{IpAddr, Shutdown, TcpListener, TcpStream};
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::thread;

/// camera multiview tally (see "/__mv")
static MV_STATE: Mutex<String> = Mutex::new(String::new());
/// when the hidden feeder page (control/feeder.html) last said it is running
static FEED_BEAT: Mutex<Option<std::time::Instant>> = Mutex::new(None);
use std::time::{Duration, Instant, SystemTime};

const VID_EXT: &[&str] = &["mp4", "mov", "m4v", "avi", "mkv", "wmv", "webm", "mpg", "mpeg", "ts", "mxf"];
const AUDIO_EXT: &[&str] = &["mp3", "wav", "m4a", "aac", "wma", "flac", "ogg"];
const PPT_EXT: &[&str] = &["pptx", "ppt", "pptm", "ppsx", "pps"];
const IMG_EXT: &[&str] = &["png", "jpg", "jpeg", "webp", "gif", "bmp"];

pub struct Ctx {
    /// the copied package (ChurchGraphics, Hymns, bibleshow, obs ...) in the user's Documents folder
    pub root: PathBuf,
    /// root/ChurchGraphics
    pub gfx: PathBuf,
    pub port: u16,
    /// app settings (PIN, OBS password): kept on this computer only
    pub conf: PathBuf,
    fails: Mutex<HashMap<String, (u32, Instant)>>,
}

impl Ctx {
    pub fn new(root: PathBuf, port: u16, conf: PathBuf) -> Self {
        // MGSDA packages keep the graphics in ChurchGraphics, ANZGAC in Graphics
        let gfx = if root.join("ChurchGraphics").exists() { root.join("ChurchGraphics") } else { root.join("Graphics") };
        Ctx { root, gfx, port, conf, fails: Mutex::new(HashMap::new()) }
    }
    fn rem_file(&self) -> PathBuf { self.conf.join(format!("remote-{}.json", self.port)) }
    fn obs_pw_file(&self) -> PathBuf { self.conf.join("obs-password.txt") }
    fn rec_cfg(&self) -> PathBuf { self.gfx.join("control").join("data").join("recording.json") }
    fn cookie_name(&self) -> String { format!("cgpin{}", self.port) }
}

/// the PIN other devices (another laptop, iPad, phone) must enter; "" when none is set
pub fn remote_pin(ctx: &Ctx) -> String { read_json(&ctx.rem_file()).and_then(|v| v["pin"].as_str().map(|s| s.to_string())).unwrap_or_default() }
/// set the PIN (a new token: devices signed in with the old PIN must enter the new one)
pub fn set_remote_pin(ctx: &Ctx, pin: &str) {
    let _ = fs::create_dir_all(&ctx.conf);
    let _ = fs::write(ctx.rem_file(), json!({ "pin": pin, "token": random_hex(32) }).to_string());
}

pub fn start(ctx: Arc<Ctx>) -> std::io::Result<()> {
    let l = TcpListener::bind(("0.0.0.0", ctx.port))?;
    thread::spawn(move || {
        for s in l.incoming().flatten() {
            let c = ctx.clone();
            thread::spawn(move || { let _ = handle(s, &c); });
        }
    });
    Ok(())
}

// ------------------------------------------------------------------ request / response
struct Req {
    method: String,
    path: String,
    query: String,
    headers: Vec<(String, String)>,
    remote: IpAddr,
    len: u64,
}
impl Req {
    fn header(&self, n: &str) -> Option<&str> { self.headers.iter().find(|(k, _)| k == n).map(|(_, v)| v.as_str()) }
    fn q(&self, name: &str) -> String {
        for part in self.query.split('&') {
            let mut it = part.splitn(2, '=');
            if it.next() == Some(name) { return decode(&it.next().unwrap_or("").replace('+', " ")); }
        }
        String::new()
    }
    fn cookie(&self, name: &str) -> Option<String> {
        self.header("cookie")?.split(';').find_map(|c| { let c = c.trim(); c.strip_prefix(&format!("{}=", name)).map(|v| v.to_string()) })
    }
    fn panel(&self) -> bool { self.header("x-panel") == Some("1") }
}

fn decode(s: &str) -> String { percent_encoding::percent_decode_str(s).decode_utf8_lossy().to_string() }

struct Out { s: TcpStream }
impl Out {
    fn send(&mut self, status: u16, ctype: &str, extra: &[(&str, String)], body: &[u8]) -> std::io::Result<()> {
        let mut h = format!("HTTP/1.1 {} {}\r\nContent-Type: {}\r\nContent-Length: {}\r\nConnection: close\r\n", status, reason(status), ctype, body.len());
        for (k, v) in extra { h.push_str(&format!("{}: {}\r\n", k, v)); }
        h.push_str("\r\n");
        self.s.write_all(h.as_bytes())?;
        self.s.write_all(body)?;
        self.s.flush()
    }
    fn json(&mut self, v: &Value) -> std::io::Result<()> {
        self.send(200, "application/json; charset=utf-8", &[("Cache-Control", "no-store".into())], v.to_string().as_bytes())
    }
    fn raw_json(&mut self, s: &str) -> std::io::Result<()> {
        self.send(200, "application/json; charset=utf-8", &[("Cache-Control", "no-store".into())], s.as_bytes())
    }
    fn status(&mut self, code: u16) -> std::io::Result<()> { self.send(code, "text/plain; charset=utf-8", &[], b"") }
    fn text(&mut self, code: u16, t: &str) -> std::io::Result<()> { self.send(code, "text/plain; charset=utf-8", &[("Cache-Control", "no-store".into())], t.as_bytes()) }
}

fn reason(c: u16) -> &'static str {
    match c { 101 => "Switching Protocols", 200 => "OK", 206 => "Partial Content", 302 => "Found", 400 => "Bad Request", 401 => "Unauthorized",
        403 => "Forbidden", 404 => "Not Found", 413 => "Payload Too Large", 500 => "Internal Server Error", 502 => "Bad Gateway", _ => "OK" }
}

fn read_req(r: &mut BufReader<TcpStream>, remote: IpAddr) -> Option<Req> {
    let mut line = String::new();
    if r.read_line(&mut line).ok()? == 0 { return None; }
    let mut p = line.split_whitespace();
    let method = p.next()?.to_string();
    let target = p.next()?.to_string();
    let mut headers = Vec::new();
    loop {
        let mut l = String::new();
        if r.read_line(&mut l).ok()? == 0 { break; }
        let l = l.trim_end();
        if l.is_empty() { break; }
        if let Some((k, v)) = l.split_once(':') { headers.push((k.trim().to_ascii_lowercase(), v.trim().to_string())); }
        if headers.len() > 100 { return None; }
    }
    let (raw_path, query) = match target.split_once('?') { Some((a, b)) => (a.to_string(), b.to_string()), None => (target.clone(), String::new()) };
    let len = headers.iter().find(|(k, _)| k == "content-length").and_then(|(_, v)| v.parse().ok()).unwrap_or(0);
    Some(Req { method, path: decode(&raw_path), query, headers, remote, len })
}

fn body_string(r: &mut BufReader<TcpStream>, req: &Req, max: u64) -> Option<String> {
    if req.len > max { return None; }
    let mut buf = vec![0u8; req.len as usize];
    r.read_exact(&mut buf).ok()?;
    Some(String::from_utf8_lossy(&buf).to_string())
}

fn body_to_file(r: &mut BufReader<TcpStream>, req: &Req, dest: &Path) -> std::io::Result<()> {
    let mut f = fs::File::create(dest)?;
    let mut left = req.len;
    let mut buf = vec![0u8; 262144];
    while left > 0 {
        let want = left.min(buf.len() as u64) as usize;
        let n = r.read(&mut buf[..want])?;
        if n == 0 { break; }
        f.write_all(&buf[..n])?;
        left -= n as u64;
    }
    Ok(())
}

// ------------------------------------------------------------------ helpers
fn ext_of(p: &Path) -> String { p.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default() }
fn has_ext(name: &str, list: &[&str]) -> bool { list.contains(&ext_of(Path::new(name)).as_str()) }
fn clean_name(f: &str, extra: &str) -> String {
    let base = Path::new(&f.replace('\\', "/")).file_name().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
    base.chars().filter(|c| c.is_alphanumeric() || *c == '_' || "._- ".contains(*c) || extra.contains(*c)).collect()
}
fn path_str(p: &Path) -> String { p.to_string_lossy().to_string() }
fn mb(n: u64) -> f64 { (n as f64 / 1048576.0 * 10.0).round() / 10.0 }
fn mtime(p: &Path) -> SystemTime { fs::metadata(p).and_then(|m| m.modified()).unwrap_or(SystemTime::UNIX_EPOCH) }
fn fmt_time(t: SystemTime) -> String { chrono::DateTime::<chrono::Local>::from(t).format("%Y-%m-%d %H:%M").to_string() }

fn file_url(p: &Path) -> String {
    let s = path_str(p).replace('\\', "/");
    let s = if s.starts_with('/') { s } else { format!("/{}", s) };
    const KEEP: &percent_encoding::AsciiSet = &percent_encoding::NON_ALPHANUMERIC.remove(b'/').remove(b':').remove(b'-').remove(b'.').remove(b'_').remove(b'~');
    format!("file://{}", percent_encoding::utf8_percent_encode(&s, KEEP))
}

fn read_json(p: &Path) -> Option<Value> { serde_json::from_str(fs::read_to_string(p).ok()?.trim_start_matches('\u{feff}')).ok() }

fn same_dir(a: &Path, b: &Path) -> bool {
    let n = |p: &Path| path_str(p).trim_end_matches(['\\', '/']).to_lowercase().replace('\\', "/");
    n(a) == n(b)
}
fn inside(child: &Path, dir: &Path) -> bool {
    let c = path_str(child).to_lowercase().replace('\\', "/");
    let d = format!("{}/", path_str(dir).trim_end_matches(['\\', '/']).to_lowercase().replace('\\', "/"));
    !c.contains("/../") && c.starts_with(&d)
}

fn allowed_dirs(ctx: &Ctx) -> Vec<PathBuf> {
    let mut d = vec![ctx.gfx.join("videos"), ctx.gfx.join("highlights"), ctx.gfx.join("recordings")];
    if let Some(rc) = read_json(&ctx.rec_cfg()) {
        for k in ["vmixFolder", "saveFolder"] { if let Some(s) = rc[k].as_str() { if !s.is_empty() { d.push(PathBuf::from(s)); } } }
    }
    d
}

fn list_files(dir: &Path, exts: &[&str], by_name: bool) -> Vec<(PathBuf, u64, SystemTime)> {
    let mut v: Vec<_> = fs::read_dir(dir).into_iter().flatten().flatten()
        .filter(|e| e.path().is_file() && has_ext(&e.file_name().to_string_lossy(), exts))
        .map(|e| { let p = e.path(); let m = e.metadata().ok(); (p, m.as_ref().map(|m| m.len()).unwrap_or(0), m.and_then(|m| m.modified().ok()).unwrap_or(SystemTime::UNIX_EPOCH)) })
        .collect();
    if by_name { v.sort_by(|a, b| a.0.file_name().cmp(&b.0.file_name())); } else { v.sort_by(|a, b| b.2.cmp(&a.2)); }
    v
}

pub fn is_local(ip: &IpAddr) -> bool {
    match ip { IpAddr::V4(a) => a.is_loopback(), IpAddr::V6(a) => a.is_loopback() || a.to_ipv4_mapped().map(|x| x.is_loopback()).unwrap_or(false) }
}

fn random_hex(n: usize) -> String {
    let mut b = vec![0u8; n];
    let _ = getrandom::getrandom(&mut b);
    b.iter().map(|x| format!("{:02x}", x)).collect()
}

fn b64sha(s: &str) -> String { base64::engine::general_purpose::STANDARD.encode(Sha256::digest(s.as_bytes())) }

pub fn os_name() -> &'static str { if cfg!(target_os = "macos") { "mac" } else if cfg!(windows) { "windows" } else { "linux" } }

pub fn obs_config_dir() -> PathBuf {
    // Windows: %APPDATA%\obs-studio ; Mac: ~/Library/Application Support/obs-studio
    dirs::config_dir().unwrap_or_default().join("obs-studio")
}

pub fn obs_installed() -> bool {
    if cfg!(target_os = "macos") { Path::new("/Applications/OBS.app").exists() }
    else { Path::new(r"C:\Program Files\obs-studio\bin\64bit\obs64.exe").exists() }
}

pub fn obs_running() -> bool {
    if cfg!(windows) {
        let o = quiet(std::process::Command::new("tasklist").args(["/FI", "IMAGENAME eq obs64.exe", "/NH"])).output();
        o.map(|o| String::from_utf8_lossy(&o.stdout).to_lowercase().contains("obs64.exe")).unwrap_or(false)
    } else {
        std::process::Command::new("pgrep").args(["-x", "OBS"]).output().map(|o| o.status.success()).unwrap_or(false)
    }
}

/// no console window flashing up on Windows when the app runs a helper program
pub fn quiet(c: &mut std::process::Command) -> &mut std::process::Command {
    #[cfg(windows)]
    { use std::os::windows::process::CommandExt; c.creation_flags(0x0800_0000); }
    c
}

/// the computer's own panel for wireless screens: Windows "Connect to a wireless display" (Miracast TVs and adapters),
/// macOS Displays settings (AirPlay: "Use as Separate Display"). It opens on the computer running the app.
fn open_cast_panel() -> bool {
    if cfg!(windows) {
        quiet(std::process::Command::new("explorer").arg("ms-settings-connectabledevices:devicediscovery")).spawn().is_ok()
    } else if cfg!(target_os = "macos") {
        std::process::Command::new("open").arg("x-apple.systempreferences:com.apple.Displays-Settings.extension").spawn().is_ok()
            || std::process::Command::new("open").arg("/System/Library/PreferencePanes/Displays.prefPane").spawn().is_ok()
    } else { false }
}

/// displays the computer has now: [{ name, w, h, main, kind }] (kind: hdmi, displayport, miracast, airplay, internal, ...).
/// Asked at most every 4 s (the helper programs take a moment).
fn displays() -> Value {
    static LAST: Mutex<Option<(Instant, Value)>> = Mutex::new(None);
    if let Ok(g) = LAST.lock() { if let Some((t, v)) = g.as_ref() { if t.elapsed().as_secs() < 4 { return v.clone(); } } }
    let v = read_displays();
    if let Ok(mut g) = LAST.lock() { *g = Some((Instant::now(), v.clone())); }
    v
}
fn read_displays() -> Value {
    let os = if cfg!(windows) { "windows" } else if cfg!(target_os = "macos") { "macos" } else { "other" };
    let mut list: Vec<Value> = Vec::new();
    if cfg!(windows) {
        // screens Windows draws on (an extended Miracast TV is one of them), and how each monitor is connected
        let ps = "Add-Type -AssemblyName System.Windows.Forms; \
            foreach ($s in [System.Windows.Forms.Screen]::AllScreens) { 'S|' + $s.DeviceName + '|' + $s.Bounds.Width + '|' + $s.Bounds.Height + '|' + $s.Primary }; \
            try { foreach ($c in Get-CimInstance -Namespace root\\wmi -ClassName WmiMonitorConnectionParams -ErrorAction Stop) { 'C|' + $c.VideoOutputTechnology + '|' + $c.Active } } catch {}";
        let wide: Vec<u8> = ps.encode_utf16().flat_map(|u| u.to_le_bytes()).collect();
        let enc = base64::engine::general_purpose::STANDARD.encode(wide);
        let out = quiet(std::process::Command::new("powershell").args(["-NoProfile", "-NonInteractive", "-EncodedCommand", &enc])).output();
        let text = out.map(|o| String::from_utf8_lossy(&o.stdout).to_string()).unwrap_or_default();
        let mut kinds: Vec<String> = Vec::new();
        for line in text.lines() {
            let f: Vec<&str> = line.trim().split('|').collect();
            if f.len() >= 5 && f[0] == "S" {
                list.push(json!({ "name": f[1].trim_start_matches("\\\\.\\"), "w": f[2].parse::<u32>().unwrap_or(0), "h": f[3].parse::<u32>().unwrap_or(0), "main": f[4].eq_ignore_ascii_case("true") }));
            } else if f.len() >= 3 && f[0] == "C" && !f[2].eq_ignore_ascii_case("false") {
                let k = match f[1].parse::<i64>().unwrap_or(-2) {
                    0 => "vga", 4 => "dvi", 5 => "hdmi", 10 | 11 => "displayport", 15 => "miracast", 16 => "indirect", 2147483648 | -2147483648 => "internal", _ => "other",
                };
                kinds.push(k.to_string());
            }
        }
        return json!({ "os": os, "displays": list, "connections": kinds });
    }
    if cfg!(target_os = "macos") {
        if let Ok(o) = std::process::Command::new("system_profiler").args(["SPDisplaysDataType", "-json"]).output() {
            if let Ok(v) = serde_json::from_slice::<Value>(&o.stdout) {
                for gpu in v["SPDisplaysDataType"].as_array().cloned().unwrap_or_default() {
                    for d in gpu["spdisplays_ndrvs"].as_array().cloned().unwrap_or_default() {
                        let all = d.to_string().to_lowercase();
                        let res = d["_spdisplays_resolution"].as_str().or(d["spdisplays_resolution"].as_str()).unwrap_or("");
                        let nums: Vec<u32> = res.split(|c: char| !c.is_ascii_digit()).filter_map(|x| x.parse().ok()).collect();
                        let kind = if all.contains("airplay") { "airplay" } else if all.contains("internal") { "internal" } else { "other" };
                        list.push(json!({ "name": d["_name"].as_str().unwrap_or("Display"), "w": nums.first().copied().unwrap_or(0), "h": nums.get(1).copied().unwrap_or(0),
                            "main": d["spdisplays_main"].as_str() == Some("spdisplays_yes"), "kind": kind }));
                    }
                }
            }
        }
    }
    json!({ "os": os, "displays": list, "connections": [] })
}

pub fn open_folder(p: &Path) {
    let mut c = if cfg!(windows) { std::process::Command::new("explorer") } else if cfg!(target_os = "macos") { std::process::Command::new("open") } else { std::process::Command::new("xdg-open") };
    let _ = c.arg(p).spawn();
}

const LOGIN_PAGE: &str = r#"<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="apple-mobile-web-app-capable" content="yes"><title>Control Panel - PIN</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#14110f;color:#f3e9dc;font:16px system-ui,-apple-system,Segoe UI,sans-serif}
.box{width:min(320px,calc(100vw - 32px));text-align:center}h1{font-size:20px;margin:0 0 6px}p{color:#b9ab98;font-size:14px;margin:0 0 18px}
input{width:100%;box-sizing:border-box;font-size:28px;letter-spacing:8px;text-align:center;padding:12px;border-radius:10px;border:1px solid #4a3f35;background:#221c17;color:#fff}
button{margin-top:12px;width:100%;padding:13px;font-size:17px;font-weight:700;border:0;border-radius:10px;background:#e0752d;color:#fff}#m{min-height:20px;margin-top:12px;color:#ff8a7a;font-size:14px}</style></head>
<body><form class="box" id="f"><h1>Livestream Control Panel</h1><p>__MSG__</p>
<input id="p" type="password" inputmode="numeric" autocomplete="off" maxlength="8" placeholder="PIN" autofocus __DIS__><button __DIS__>Open</button><div id="m"></div></form>
<script>document.getElementById('f').onsubmit=async e=>{e.preventDefault();const m=document.getElementById('m');m.textContent='';
try{const r=await fetch('/__login',{method:'POST',headers:{'X-Panel':'1'},body:document.getElementById('p').value});const t=await r.text();
if(r.ok)location.reload();else m.textContent=t||'Wrong PIN';}catch(x){m.textContent='The computer did not answer';}};</script></body></html>"#;

// ------------------------------------------------------------------ main handler
fn handle(s: TcpStream, ctx: &Ctx) -> std::io::Result<()> {
    s.set_read_timeout(Some(Duration::from_secs(30)))?;
    let remote = s.peer_addr()?.ip();
    let mut r = BufReader::new(s.try_clone()?);
    let mut o = Out { s };
    let req = match read_req(&mut r, remote) { Some(q) => q, None => return Ok(()) };
    let res = route(&req, &mut r, &mut o, ctx);
    if res.is_err() { let _ = o.status(500); }
    let _ = o.s.shutdown(Shutdown::Both);
    Ok(())
}

fn route(req: &Req, r: &mut BufReader<TcpStream>, o: &mut Out, ctx: &Ctx) -> std::io::Result<()> {
    let path = req.path.as_str();
    let local = is_local(&req.remote);
    let post = req.method == "POST";

    // ---------- other devices (iPad / phone): PIN ----------
    if !local {
        let rem = read_json(&ctx.rem_file());
        let pin = rem.as_ref().and_then(|v| v["pin"].as_str()).unwrap_or("").to_string();
        let token = rem.as_ref().and_then(|v| v["token"].as_str()).unwrap_or("").to_string();
        let ipk = req.remote.to_string();
        if path == "/__login" && post && req.panel() {
            let msg;
            {
                let mut fails = ctx.fails.lock().unwrap();
                let f = fails.get(&ipk).cloned();
                if pin.is_empty() { msg = "No PIN is set yet. Set one on the computer: Control Panel, iPad page."; }
                else if f.map(|(_, until)| until > Instant::now()).unwrap_or(false) { msg = "Too many wrong tries. Wait a minute."; }
                else {
                    let given = body_string(r, req, 64).unwrap_or_default();
                    if given.trim() == pin {
                        fails.remove(&ipk);
                        drop(fails);
                        let ck = format!("{}={}; Path=/; Max-Age=2592000; HttpOnly; SameSite=Strict", ctx.cookie_name(), token);
                        return o.send(200, "text/plain; charset=utf-8", &[("Set-Cookie", ck)], b"ok");
                    }
                    let (n, _) = f.unwrap_or((0, Instant::now()));
                    if n + 1 >= 5 { fails.insert(ipk.clone(), (0, Instant::now() + Duration::from_secs(60))); msg = "Too many wrong tries. Wait a minute."; }
                    else { fails.insert(ipk.clone(), (n + 1, Instant::now())); msg = "Wrong PIN"; }
                }
            }
            return o.text(403, msg);
        }
        let ok = !token.is_empty() && req.cookie(&ctx.cookie_name()).as_deref() == Some(token.as_str());
        if !ok {
            if req.method == "GET" && (path == "/" || path.ends_with(".html")) {
                let pg = if !pin.is_empty() { LOGIN_PAGE.replace("__MSG__", "Enter the PIN set on the computer.").replace("__DIS__", "") }
                         else { LOGIN_PAGE.replace("__MSG__", "No PIN is set yet. On the computer open the Control Panel, iPad page, and set one.").replace("__DIS__", "disabled") };
                return o.send(200, "text/html; charset=utf-8", &[("Cache-Control", "no-store".into())], pg.as_bytes());
            }
            return o.status(401);
        }
        if path == "/__remote" || path == "/__obssetup" { return o.status(403); }
    }

    match path {
        "/__remote" => return remote_page(req, r, o, ctx),
        "/__obsws" => return obs_ws(req, r, o),
        "/__vmix" => return vmix_relay(req, o),
        "/__vmixev" => return vmix_events(req, o),
        "/__base" => return o.send(200, "text/plain; charset=utf-8", &[("Cache-Control", "no-store".into())], file_url(&ctx.gfx.join("control").join("Control Panel.html")).as_bytes()),
        _ => {}
    }

    // writes need the X-Panel header, which other web sites cannot send to this address
    if post && !req.panel() { return o.status(403); }

    if let Some(name) = path.strip_prefix("/__data/") {
        if name.is_empty() || name.len() > 40 || !name.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-') { return o.status(400); }
        let df = ctx.gfx.join("control").join("data").join(format!("{}.json", name));
        if post {
            let body = match body_string(r, req, 5 * 1048576) { Some(b) => b, None => return o.status(413) };
            fs::create_dir_all(df.parent().unwrap())?;
            if df.exists() { let _ = fs::copy(&df, df.with_extension("json.bak")); }
            fs::write(&df, body)?;
            return o.raw_json("\"ok\"");
        }
        return match fs::read_to_string(&df) { Ok(t) => o.raw_json(&t), Err(_) => o.status(404) };
    }

    match path {
        // camera multiview: names + tally from the panel (POST), read by the "MULTIVIEW - Labels" page in vMix / OBS
        // (GET, from a file:// page, hence Access-Control-Allow-Origin). Kept in memory only: it changes every second.
        "/__mv" => {
            if post {
                let body = match body_string(r, req, 256 * 1024) { Some(b) => b, None => return o.status(413) };
                if serde_json::from_str::<Value>(&body).is_err() { return o.status(400); }
                *MV_STATE.lock().unwrap() = body;
                return o.raw_json("\"ok\"");
            }
            let s = MV_STATE.lock().unwrap().clone();
            let s = if s.is_empty() { "{}".to_string() } else { s };
            o.send(200, "application/json; charset=utf-8", &[("Cache-Control", "no-store".into()), ("Access-Control-Allow-Origin", "*".into())], s.as_bytes())
        }
        "/__videos" => videos(req, r, o, ctx),
        // your own stingers (Stinger 5-8): uploaded into stinger/custom
        "/__stingers" => media_folder(req, r, o, &ctx.gfx.join("stinger").join("custom"), VID_EXT, 1024 * 1048576, "()&',"),
        // put a stinger into a vMix preset slot (the panel saves the preset in vMix first and opens it again after)
        "/__stingerslot" if post => {
            let body = match body_string(r, req, 65536) { Some(b) => b, None => return o.status(413) };
            let v: Value = serde_json::from_str(&body).unwrap_or(json!({}));
            let g = |k: &str| v[k].as_str().unwrap_or("").to_string();
            let n = |k: &str, d: u64| v[k].as_u64().unwrap_or(d) as u32;
            let mut file = PathBuf::from(g("file"));
            if file.is_relative() { file = ctx.gfx.join(g("file").replace('\\', "/")); }
            match crate::vmix_fix::set_stinger_slot(Path::new(&g("preset")), n("slot", 0), &file, n("cut", 600), n("len", 1200), &g("title")) {
                Ok(()) => o.json(&json!({ "ok": true, "file": path_str(&file) })),
                Err(e) => o.json(&json!({ "error": e })),
            }
        }
        "/__file" => stream_file(req, o, ctx),
        "/__reccfg" => rec_cfg(req, r, o, ctx),
        "/__recmove" if post => rec_move(req, r, o, ctx),
        "/__open" if post => {
            let d = PathBuf::from(req.q("d"));
            let ok = allowed_dirs(ctx).iter().any(|a| same_dir(a, &d));
            if ok && d.exists() { open_folder(&d); }
            o.json(&json!({ "ok": ok }))
        }
        // wireless screens (Screens page): open the computer's "connect a wireless display" panel, list its displays
        // computers on the network running the app (this one included), for "Control another computer"
        "/__find" => { if !local { return o.status(403); } o.json(&crate::agent::find(ctx.port)) }
        // agent mode, this computer's name, addresses and PIN (shown on this computer only)
        "/__agent" => {
            if !local { return o.json(&json!({ "name": crate::agent::computer_name(), "agent": crate::agent::is_on(&ctx.conf) })); }
            o.json(&json!({ "name": crate::agent::computer_name(), "agent": crate::agent::is_on(&ctx.conf), "pin": remote_pin(ctx), "port": ctx.port,
                "ips": crate::agent::lan_ips().iter().map(|a| a.to_string()).collect::<Vec<_>>() }))
        }
        "/__cast" if post => o.json(&json!({ "ok": open_cast_panel() })),
        "/__displays" => o.json(&displays()),
        "/__pptimg" => ppt_images(req, o, ctx),
        "/__obs" | "/__obsauth" => obs_info(req, o, ctx, local),
        "/__obspw" if post => {
            let t = body_string(r, req, 400).unwrap_or_default();
            let t = t.trim();
            if t.len() > 200 { return o.status(400); }
            fs::create_dir_all(&ctx.conf)?;
            if t.is_empty() { let _ = fs::remove_file(ctx.obs_pw_file()); } else { fs::write(ctx.obs_pw_file(), t)?; }
            o.json(&json!({ "ok": true }))
        }
        "/__obssetup" if post => {
            let msg = crate::obs_setup::run(ctx);
            match msg { Ok(m) => o.json(&json!({ "ok": true, "message": m })), Err(e) => o.json(&json!({ "error": e })) }
        }
        // lyrics and Bible to vMix with no panel open: the panel leaves its settings here (vMix address, LyricDisplay computer,
        // BibleShow folder, the lyric graphics' settings); the app's hidden feeder page reads them and fills the GT titles.
        // POST ?beat=1 = the feeder is running (GET answers how long ago, in ms), so the panel leaves the feeding to it
        "/__feed" => {
            if !req.panel() { return o.status(403); }
            let f = ctx.conf.join("feed.json");
            if post && req.q("beat") == "1" {
                if !is_local(&req.remote) { return o.status(403); }
                *FEED_BEAT.lock().unwrap() = Some(Instant::now());
                return o.json(&json!({ "ok": true }));
            }
            if post {
                let b = match body_string(r, req, 256 * 1024) { Some(b) => b, None => return o.status(413) };
                let v: Value = match serde_json::from_str(&b) { Ok(v) => v, Err(_) => return o.status(400) };
                fs::write(&f, v.to_string())?;
                return o.json(&json!({ "ok": true }));
            }
            let cfg: Value = fs::read_to_string(&f).ok().and_then(|s| serde_json::from_str(&s).ok()).unwrap_or(json!({}));
            let beat = FEED_BEAT.lock().unwrap().map(|t| t.elapsed().as_millis() as u64);
            o.json(&json!({ "cfg": cfg, "beat": beat }))
        }
        // the verse BibleShow shows now: its "Data output" writes Output\data1.xml (data2-4: more BibleShow windows). gt.js
        // asks a few times a second. d = the Output folder when BibleShow is on another computer (a shared folder)
        "/__bibleshow" => {
            if !req.panel() { return o.status(403); }
            let d = req.q("d");
            // the In House app on the words laptop (its Share button): d = http://ADDRESS:PORT, a read-only words feed
            if d.trim().starts_with("http://") {
                let url = format!("{}/__words/bibleshow", d.trim().trim_end_matches('/'));
                let agent = ureq::AgentBuilder::new().timeout(std::time::Duration::from_millis(1500)).build();
                return match agent.get(&url).call().ok().and_then(|r| r.into_string().ok()) {
                    Some(x) => o.send(200, "text/xml; charset=utf-8", &[("Cache-Control", "no-store".into())], x.as_bytes()),
                    None => o.status(404),
                };
            }
            let dir = PathBuf::from(if d.trim().is_empty() { r"C:\BibleShow5\Output" } else { d.trim() });
            let newest = (1..=4).map(|n| dir.join(format!("data{}.xml", n)))
                .filter_map(|f| fs::metadata(&f).and_then(|m| m.modified()).ok().map(|t| (t, f))).max_by_key(|x| x.0);
            match newest.and_then(|(_, f)| fs::read_to_string(f).ok()) {
                Some(x) => o.send(200, "text/xml; charset=utf-8", &[("Cache-Control", "no-store".into())], x.trim_start_matches('\u{feff}').as_bytes()),
                None => o.status(404),
            }
        }
        // fonts for the GT titles (Setup > Graphics type)
        "/__fonts" if post => match crate::installers::fonts(&ctx.gfx) { Ok(m) => o.json(&json!({ "ok": true, "message": m })), Err(e) => o.json(&json!({ "error": e })) },
        // PTZ cameras: one command at a time, sent from this computer (see ptz.rs)
        "/__ptz" if post => {
            let b = match body_string(r, req, 2048) { Some(b) => b, None => return o.status(413) };
            match crate::ptz::send(&b) { Ok(()) => o.json(&json!({ "ok": true })), Err(e) => o.json(&json!({ "error": e })) }
        }
        "/__images" => images(req, r, o, ctx),
        "/__imgdel" if post => {
            let (dir, _, _) = match img_dir(ctx, &req.q("in")) { Some(x) => x, None => return o.status(400) };
            let f = clean_name(&req.q("f"), "()&',");
            if !has_ext(&f, IMG_EXT) { return o.status(400); }
            let _ = fs::remove_file(dir.join(&f));
            o.json(&json!({ "ok": true }))
        }
        "/__pick" if post => { if !local { return o.status(403); } o.json(&pick_folder(&req.q("start"), "Choose a folder")) }
        "/__music" => media_folder(req, r, o, &ctx.gfx.join("music"), AUDIO_EXT, 200 * 1048576, "()&',"),
        "/__pres" => media_folder(req, r, o, &ctx.gfx.join("presentations"), PPT_EXT, 300 * 1048576, "()&"),
        "/__upload" if post => {
            let f = clean_name(&req.q("f"), "");
            if !has_ext(&f, IMG_EXT) || req.len > 15 * 1048576 { return o.status(400); }
            let dir = ctx.gfx.join("images").join("speakers");
            fs::create_dir_all(&dir)?;
            body_to_file(r, req, &dir.join(&f))?;
            o.text(200, &format!("speakers/{}", f))
        }
        "/" => o.send(302, "text/plain", &[("Location", "/control/Control%20Panel.html".into())], b""),
        _ => static_file(req, o, ctx),
    }
}

// ------------------------------------------------------------------ pages
fn static_file(req: &Req, o: &mut Out, ctx: &Ctx) -> std::io::Result<()> {
    let mut p = ctx.gfx.clone();
    for seg in req.path.split('/').filter(|s| !s.is_empty()) {
        if seg == ".." || seg.contains('\\') || seg.contains(':') { return o.status(404); }
        p.push(seg);
    }
    if !p.is_file() { return o.status(404); }
    let ct = match ext_of(&p).as_str() {
        "html" | "htm" => "text/html; charset=utf-8", "js" => "application/javascript; charset=utf-8", "css" => "text/css; charset=utf-8",
        "png" => "image/png", "jpg" | "jpeg" => "image/jpeg", "svg" => "image/svg+xml", "webp" => "image/webp", "gif" => "image/gif",
        "ttf" => "font/ttf", "otf" => "font/otf", "woff" => "font/woff", "woff2" => "font/woff2", "json" => "application/json",
        "txt" => "text/plain; charset=utf-8", "mov" => "video/quicktime", "mp4" => "video/mp4", "webm" => "video/webm", "pdf" => "application/pdf",
        _ => "application/octet-stream",
    };
    let bytes = fs::read(&p)?;
    if req.method == "HEAD" {
        let h = format!("HTTP/1.1 200 OK\r\nContent-Type: {}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n", ct, bytes.len());
        return o.s.write_all(h.as_bytes());
    }
    o.send(200, ct, &[("Cache-Control", "no-cache".into())], &bytes)
}

fn remote_page(req: &Req, r: &mut BufReader<TcpStream>, o: &mut Out, ctx: &Ctx) -> std::io::Result<()> {
    if req.method == "POST" {
        if !req.panel() { return o.status(403); }
        let body: Value = serde_json::from_str(&body_string(r, req, 4096).unwrap_or_default()).unwrap_or(json!({}));
        let np = body["pin"].as_str().unwrap_or("").to_string();
        if !np.is_empty() && !(np.len() >= 4 && np.len() <= 8 && np.chars().all(|c| c.is_ascii_digit())) { return o.status(400); }
        fs::create_dir_all(&ctx.conf)?;
        if np.is_empty() { let _ = fs::remove_file(ctx.rem_file()); }
        else { fs::write(ctx.rem_file(), json!({ "pin": np, "token": random_hex(32) }).to_string())?; }
    }
    let pin = read_json(&ctx.rem_file()).and_then(|v| v["pin"].as_str().map(|s| s.to_string())).unwrap_or_default();
    let mut addrs = Vec::new();
    if let Ok(list) = local_ip_address::list_afinet_netifas() {
        for (name, ip) in list {
            if let IpAddr::V4(a) = ip {
                let lname = name.to_lowercase();
                if a.is_loopback() || a.is_link_local() || ["vethernet", "loopback", "virtualbox", "vmware", "wsl", "utun", "awdl", "bridge"].iter().any(|x| lname.contains(x)) { continue; }
                addrs.push(json!({ "ip": a.to_string(), "name": name }));
            }
        }
    }
    o.json(&json!({ "lan": true, "port": ctx.port, "pin": pin, "addrs": addrs }))
}

fn vmix_relay(req: &Req, o: &mut Out) -> std::io::Result<()> {
    let h = req.q("h");
    if h.is_empty() || !h.chars().all(|c| c.is_ascii_alphanumeric() || ".-_:".contains(c)) { return o.status(400); }
    let qs: Vec<&str> = req.query.split('&').filter(|p| !p.is_empty() && !p.starts_with("h=")).collect();
    let url = format!("http://{}/api/{}", h, if qs.is_empty() { String::new() } else { format!("?{}", qs.join("&")) });
    let agent = ureq::AgentBuilder::new().timeout(Duration::from_secs(4)).build();
    let resp = match agent.get(&url).call() { Ok(x) => x, Err(ureq::Error::Status(_, x)) => x, Err(_) => return o.status(502) };
    let code = resp.status();
    let ct = resp.content_type().to_string();
    let mut body = Vec::new();
    resp.into_reader().take(20 * 1048576).read_to_end(&mut body)?;
    o.send(code, &ct, &[("Cache-Control", "no-store".into())], &body)
}

/// vMix changes as they happen (Server-Sent Events): vMix's TCP API (port 8099) is asked for TALLY and ACTS
/// messages and each line is passed on, so the panel refreshes at once instead of on its next poll.
fn vmix_events(req: &Req, o: &mut Out) -> std::io::Result<()> {
    let h = req.q("h");
    if h.is_empty() || !h.chars().all(|c| c.is_ascii_alphanumeric() || ".-_:".contains(c)) { return o.status(400); }
    let host = h.rsplit_once(':').map(|(a, _)| a.to_string()).unwrap_or(h.clone());
    let addr = match std::net::ToSocketAddrs::to_socket_addrs(&(host.as_str(), 8099)).ok().and_then(|mut a| a.next()) { Some(a) => a, None => return o.status(502) };
    let mut v = match TcpStream::connect_timeout(&addr, Duration::from_secs(3)) { Ok(s) => s, Err(_) => return o.status(502) };
    v.write_all(b"SUBSCRIBE TALLY\r\nSUBSCRIBE ACTS\r\n")?;
    v.set_read_timeout(Some(Duration::from_secs(15)))?;
    o.s.write_all(b"HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nCache-Control: no-store\r\nConnection: close\r\n\r\nretry: 3000\n\n")?;
    o.s.set_write_timeout(Some(Duration::from_secs(5)))?;
    let mut lines = BufReader::new(v);
    let mut line = String::new();
    loop {
        line.clear();
        match lines.read_line(&mut line) {
            Ok(0) => return Ok(()),                                   // vMix closed: the page reconnects
            Ok(_) => {
                let t = line.trim();
                // "SUBSCRIBE OK ..." answers are not changes
                if t.is_empty() || t.starts_with("SUBSCRIBE") { continue; }
                o.s.write_all(format!("data: {}\n\n", t.replace('\n', " ")).as_bytes())?;
            }
            Err(e) if e.kind() == std::io::ErrorKind::WouldBlock || e.kind() == std::io::ErrorKind::TimedOut => { o.s.write_all(b": ping\n\n")?; }
            Err(_) => return Ok(()),
        }
    }
}

/// WebSocket relay for other devices: the HTTP upgrade is passed to OBS and then the bytes are copied both ways.
fn obs_ws(req: &Req, r: &mut BufReader<TcpStream>, o: &mut Out) -> std::io::Result<()> {
    let key = match req.header("sec-websocket-key") { Some(k) => k.to_string(), None => return o.status(400) };
    let port = read_json(&obs_config_dir().join("plugin_config").join("obs-websocket").join("config.json"))
        .and_then(|v| v["server_port"].as_u64()).unwrap_or(4455);
    let up = match TcpStream::connect_timeout(&format!("127.0.0.1:{}", port).parse().unwrap(), Duration::from_secs(3)) { Ok(s) => s, Err(_) => return o.status(502) };
    let mut hs = format!("GET / HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: {}\r\nSec-WebSocket-Version: 13\r\n", port, key);
    if let Some(p) = req.header("sec-websocket-protocol") { hs.push_str(&format!("Sec-WebSocket-Protocol: {}\r\n", p)); }
    hs.push_str("\r\n");
    let mut upw = up.try_clone()?;
    upw.write_all(hs.as_bytes())?;
    // read OBS's answer headers and hand them to the device
    let mut upr = BufReader::new(up.try_clone()?);
    let mut head = Vec::new();
    loop {
        let mut l = String::new();
        if upr.read_line(&mut l)? == 0 { return o.status(502); }
        head.extend_from_slice(l.as_bytes());
        if l == "\r\n" || l == "\n" { break; }
    }
    o.s.write_all(&head)?;
    let leftover_up = upr.buffer().to_vec();
    if !leftover_up.is_empty() { o.s.write_all(&leftover_up)?; }
    let leftover_dn = r.buffer().to_vec();
    if !leftover_dn.is_empty() { upw.write_all(&leftover_dn)?; }
    let _ = up.set_read_timeout(None);
    let _ = o.s.set_read_timeout(None);
    let mut dn_r = o.s.try_clone()?;
    let mut up_w2 = up.try_clone()?;
    let t = thread::spawn(move || { let _ = std::io::copy(&mut dn_r, &mut up_w2); let _ = up_w2.shutdown(Shutdown::Both); });
    let mut up_r = up.try_clone()?;
    let mut dn_w = o.s.try_clone()?;
    let _ = std::io::copy(&mut up_r, &mut dn_w);
    let _ = dn_w.shutdown(Shutdown::Both);
    let _ = t.join();
    Ok(())
}

fn obs_info(req: &Req, o: &mut Out, ctx: &Ctx, local: bool) -> std::io::Result<()> {
    let wf = obs_config_dir().join("plugin_config").join("obs-websocket").join("config.json");
    let mut port = 4455u64; let mut enabled = false; let mut file_pw = String::new();
    if let Some(w) = read_json(&wf) {
        port = w["server_port"].as_u64().unwrap_or(4455);
        enabled = w["server_enabled"].as_bool().unwrap_or(false);
        if w["auth_required"].as_bool().unwrap_or(false) { file_pw = w["server_password"].as_str().unwrap_or("").to_string(); }
    }
    let collection = read_json(&ctx.root.join("obs").join("obs-scenes.json")).and_then(|v| v["name"].as_str().map(|s| s.to_string())).unwrap_or_default();
    let mut pl: Vec<String> = Vec::new();
    if let Ok(t) = fs::read_to_string(ctx.obs_pw_file()) { let t = t.trim().to_string(); if !t.is_empty() { pl.push(t); } }
    if !file_pw.is_empty() && !pl.contains(&file_pw) { pl.push(file_pw); }
    if req.path == "/__obsauth" {
        let i: usize = req.q("i").parse().unwrap_or(0);
        let pw = if pl.is_empty() { String::new() } else { pl[i % pl.len()].clone() };
        let auth = b64sha(&(b64sha(&(pw + &req.q("s"))) + &req.q("c")));
        return o.json(&json!({ "auth": auth, "count": pl.len() }));
    }
    let (password, passwords) = if local { (pl.first().cloned().unwrap_or_default(), pl.clone()) } else { (String::new(), vec![]) };
    o.json(&json!({ "installed": obs_installed(), "port": port, "password": password, "enabled": enabled, "running": obs_running(),
        "collection": collection, "passwords": passwords, "passwordCount": pl.len(), "os": os_name(), "canSetup": true, "app": true }))
}

// ------------------------------------------------------------------ pictures, logos, backgrounds, folder picker
/// the three picture folders: (folder, value prefix used by the graphics, web path)
fn img_dir(ctx: &Ctx, k: &str) -> Option<(PathBuf, &'static str, &'static str)> {
    match k {
        "images" => Some((ctx.gfx.join("images"), "", "/images/")),
        "logos" => Some((ctx.gfx.join("images").join("logos"), "logos/", "/images/logos/")),
        "backgrounds" => Some((ctx.gfx.join("backgrounds").join("custom"), "custom/", "/backgrounds/custom/")),
        _ => None,
    }
}

fn images(req: &Req, r: &mut BufReader<TcpStream>, o: &mut Out, ctx: &Ctx) -> std::io::Result<()> {
    let post = req.method == "POST";
    let (dir, rel, web) = match img_dir(ctx, &req.q(if post { "to" } else { "in" })) { Some(x) => x, None => return o.status(400) };
    fs::create_dir_all(&dir)?;
    let enc = |n: &str| percent_encoding::utf8_percent_encode(n, percent_encoding::NON_ALPHANUMERIC).to_string();
    if post {
        let f = clean_name(&req.q("f"), "()&',");
        if !has_ext(&f, IMG_EXT) || req.len > 40 * 1048576 { return o.status(400); }
        body_to_file(r, req, &dir.join(&f))?;
        return o.json(&json!({ "rel": format!("{}{}", rel, f), "url": format!("{}{}", web, enc(&f)) }));
    }
    let list: Vec<Value> = list_files(&dir, IMG_EXT, true).into_iter().map(|(p, n, _)| {
        let name = p.file_name().unwrap().to_string_lossy().to_string();
        json!({ "name": name, "rel": format!("{}{}", rel, name), "url": format!("{}{}", web, enc(&name)), "mb": mb(n) })
    }).collect();
    o.json(&Value::Array(list))
}

/// the computer's own folder window (Windows: folder browser; Mac: Finder "choose folder")
pub fn pick_folder(start: &str, prompt: &str) -> Value {
    let out = if cfg!(target_os = "macos") {
        std::process::Command::new("osascript").args(["-e", &format!("POSIX path of (choose folder with prompt \"{}\")", prompt.replace(['"', '\\'], ""))]).output()
    } else {
        let mut ps = format!("Add-Type -AssemblyName System.Windows.Forms; $o = New-Object System.Windows.Forms.Form -Property @{{ TopMost = $true; ShowInTaskbar = $false }}; $d = New-Object System.Windows.Forms.FolderBrowserDialog; $d.Description = '{}'; $d.ShowNewFolderButton = $true; ", prompt.replace('\'', "''"));
        if !start.is_empty() && Path::new(start).is_dir() { ps.push_str(&format!("$d.SelectedPath = '{}'; ", start.replace('\'', "''"))); }
        ps.push_str("if ($d.ShowDialog($o) -eq 'OK') { [Console]::Out.Write($d.SelectedPath) }");
        let wide: Vec<u8> = ps.encode_utf16().flat_map(|u| u.to_le_bytes()).collect();
        let enc = base64::engine::general_purpose::STANDARD.encode(wide);
        quiet(std::process::Command::new("powershell").args(["-NoProfile", "-STA", "-EncodedCommand", &enc])).output()
    };
    match out {
        Ok(o) => { let p = String::from_utf8_lossy(&o.stdout).trim().trim_end_matches('/').to_string(); if p.is_empty() { json!({ "cancel": true }) } else { json!({ "path": p }) } }
        Err(e) => json!({ "error": e.to_string() }),
    }
}

// ------------------------------------------------------------------ media
fn media_folder(req: &Req, r: &mut BufReader<TcpStream>, o: &mut Out, dir: &Path, exts: &[&str], max: u64, extra: &str) -> std::io::Result<()> {
    fs::create_dir_all(dir)?;
    if req.method == "POST" {
        let f = clean_name(&req.q("f"), extra);
        if !has_ext(&f, exts) || req.len > max { return o.status(400); }
        let dest = dir.join(&f);
        body_to_file(r, req, &dest)?;
        return o.text(200, &path_str(&dest));   // the panel reads the plain path
    }
    let list: Vec<Value> = list_files(dir, exts, true).into_iter().map(|(p, n, _)| json!({ "name": p.file_name().unwrap().to_string_lossy(), "path": path_str(&p), "mb": mb(n) })).collect();
    o.json(&Value::Array(list))
}

fn videos(req: &Req, r: &mut BufReader<TcpStream>, o: &mut Out, ctx: &Ctx) -> std::io::Result<()> {
    let vdir = ctx.gfx.join("videos");
    for d in [&vdir, &ctx.gfx.join("highlights"), &ctx.gfx.join("recordings")] { fs::create_dir_all(d)?; }
    if req.method == "POST" {
        let f = clean_name(&req.q("f"), "()&',");
        if !has_ext(&f, VID_EXT) || req.len > 8 * 1024 * 1048576 { return o.status(400); }
        let dest = if req.q("to") == "highlights" { ctx.gfx.join("highlights").join(&f) } else { vdir.join(&f) };
        body_to_file(r, req, &dest)?;
        return o.json(&json!({ "path": path_str(&dest) }));
    }
    let cfg = read_json(&ctx.rec_cfg()).unwrap_or(json!({}));
    let s = |k: &str| cfg[k].as_str().unwrap_or("").to_string();
    let dir = match req.q("in").as_str() {
        "highlights" => ctx.gfx.join("highlights"),
        "recordings" => if s("saveFolder").is_empty() { ctx.gfx.join("recordings") } else { PathBuf::from(s("saveFolder")) },
        "vmix" => if s("vmixFolder").is_empty() { return o.json(&json!([])); } else { PathBuf::from(s("vmixFolder")) },
        _ => vdir,
    };
    let list: Vec<Value> = list_files(&dir, VID_EXT, false).into_iter()
        .map(|(p, n, t)| json!({ "name": p.file_name().unwrap().to_string_lossy(), "path": path_str(&p), "mb": mb(n), "date": fmt_time(t) })).collect();
    o.json(&Value::Array(list))
}

fn stream_file(req: &Req, o: &mut Out, ctx: &Ctx) -> std::io::Result<()> {
    let fp = PathBuf::from(req.q("p"));
    if !has_ext(&path_str(&fp), VID_EXT) || !fp.is_file() || !allowed_dirs(ctx).iter().any(|a| inside(&fp, a)) { return o.status(404); }
    let mut f = fs::File::open(&fp)?;
    let len = f.metadata()?.len();
    if len == 0 { return o.status(404); }
    let (mut start, mut end) = (0u64, len - 1);
    let mut partial = false;
    if let Some(rg) = req.header("range").and_then(|v| v.strip_prefix("bytes=")) {
        let (a, b) = rg.split_once('-').unwrap_or((rg, ""));
        if !a.is_empty() { start = a.parse().unwrap_or(0); if !b.is_empty() { end = b.parse().unwrap_or(len - 1); } }
        else if !b.is_empty() { start = len.saturating_sub(b.parse().unwrap_or(0)); }
        partial = true;
    }
    let chunk = 8 * 1048576;
    end = end.min(start + chunk - 1).min(len - 1);
    if !partial && end < len - 1 { partial = true; }
    if start > end { return o.status(416); }
    let ct = match ext_of(&fp).as_str() { "mp4" | "m4v" => "video/mp4", "mov" => "video/quicktime", "webm" => "video/webm", "mkv" => "video/x-matroska", _ => "application/octet-stream" };
    let count = end - start + 1;
    let mut h = format!("HTTP/1.1 {} {}\r\nContent-Type: {}\r\nContent-Length: {}\r\nAccept-Ranges: bytes\r\nConnection: close\r\n", if partial { 206 } else { 200 }, if partial { "Partial Content" } else { "OK" }, ct, count);
    if partial { h.push_str(&format!("Content-Range: bytes {}-{}/{}\r\n", start, end, len)); }
    h.push_str("\r\n");
    o.s.write_all(h.as_bytes())?;
    use std::io::Seek;
    f.seek(std::io::SeekFrom::Start(start))?;
    std::io::copy(&mut f.take(count), &mut o.s)?;
    Ok(())
}

fn rec_cfg(req: &Req, r: &mut BufReader<TcpStream>, o: &mut Out, ctx: &Ctx) -> std::io::Result<()> {
    let f = ctx.rec_cfg();
    fs::create_dir_all(f.parent().unwrap())?;
    if req.method == "POST" {
        let body = body_string(r, req, 65536).unwrap_or_default();
        let v: Value = match serde_json::from_str(&body) { Ok(v) => v, Err(_) => return o.status(400) };
        for k in ["vmixFolder", "saveFolder"] { if let Some(s) = v[k].as_str() { if !s.is_empty() { let _ = fs::create_dir_all(s); } } }
        fs::write(&f, body)?;
    }
    match fs::read_to_string(&f) {
        Ok(t) => o.raw_json(&t),
        Err(_) => o.json(&json!({ "vmixFolder": "", "saveFolder": path_str(&ctx.gfx.join("recordings")) })),
    }
}

fn rec_move(req: &Req, r: &mut BufReader<TcpStream>, o: &mut Out, ctx: &Ctx) -> std::io::Result<()> {
    let v: Value = serde_json::from_str(&body_string(r, req, 65536).unwrap_or_default()).unwrap_or(json!({}));
    let cfg = read_json(&ctx.rec_cfg()).unwrap_or(json!({}));
    let vm = PathBuf::from(cfg["vmixFolder"].as_str().unwrap_or(""));
    let save = PathBuf::from(cfg["saveFolder"].as_str().unwrap_or(""));
    let since = chrono::DateTime::parse_from_rfc3339(v["since"].as_str().unwrap_or("")).map(|d| SystemTime::from(d) - Duration::from_secs(30)).unwrap_or(SystemTime::UNIX_EPOCH);
    let src = list_files(&vm, VID_EXT, false).into_iter().find(|(_, _, t)| *t > since);
    let (src, _, _) = match src { Some(x) => x, None => return o.json(&json!({ "ok": false, "error": "No new recording found in the vMix recording folder." })) };
    let mut nm: String = v["name"].as_str().unwrap_or("").chars().filter(|c| !"\\/:*?\"<>|".contains(*c)).collect();
    nm = nm.trim().to_string(); if nm.is_empty() { nm = "Livestream".into(); }
    let dest = save.join(format!("{} - {}.{}", chrono::Local::now().format("%Y-%m-%d %H%M"), nm, ext_of(&src)));
    let (s2, d2) = (src.clone(), dest.clone());
    thread::spawn(move || {
        // vMix may still be closing the file: keep trying for up to 4 minutes
        for _ in 0..120 {
            if fs::rename(&s2, &d2).is_ok() { return; }
            if fs::copy(&s2, &d2).is_ok() && fs::remove_file(&s2).is_ok() { return; }
            thread::sleep(Duration::from_secs(2));
        }
    });
    o.json(&json!({ "ok": true, "from": path_str(&src), "to": path_str(&dest) }))
}

fn ppt_images(req: &Req, o: &mut Out, ctx: &Ctx) -> std::io::Result<()> {
    let fp = PathBuf::from(req.q("p"));
    let pdir = ctx.gfx.join("presentations");
    if !has_ext(&path_str(&fp), PPT_EXT) || !fp.is_file() || !inside(&fp, &pdir) {
        return o.json(&json!({ "error": "Presentation not found in the presentations folder" }));
    }
    let stem = fp.file_stem().unwrap().to_string_lossy().to_string();
    let out = pdir.join(format!(".slides - {}", stem));
    let count = |d: &Path| fs::read_dir(d).into_iter().flatten().flatten().filter(|e| { let n = e.file_name().to_string_lossy().to_lowercase(); n.starts_with("slide") && n.ends_with(".png") }).count();
    let mut have = count(&out);
    if have == 0 || mtime(&out) < mtime(&fp) {
        if !cfg!(windows) {
            return o.json(&json!({ "error": "Showing PowerPoint slides needs Windows with PowerPoint. On a Mac, export the slides as pictures and add them as images, or run the presentation in OBS as a window capture." }));
        }
        let script = ctx.gfx.join("control").join("ppt-slides.ps1");
        let child = quiet(std::process::Command::new("powershell").args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-File"]).arg(&script).arg("-File").arg(&fp).arg("-Out").arg(&out)).spawn();
        let mut child = match child { Ok(c) => c, Err(e) => return o.json(&json!({ "error": format!("Could not start PowerPoint export: {}", e) })) };
        let t0 = Instant::now();
        loop {
            if let Ok(Some(_)) = child.try_wait() { break; }
            if t0.elapsed() > Duration::from_secs(120) { let _ = child.kill(); return o.json(&json!({ "error": "PowerPoint took too long (close any PowerPoint message boxes and try again)" })); }
            thread::sleep(Duration::from_millis(300));
        }
        have = count(&out);
        if have == 0 { return o.json(&json!({ "error": "PowerPoint could not export the slides." })); }
    }
    o.json(&json!({ "dir": path_str(&out), "count": have }))
}
