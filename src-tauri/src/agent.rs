//! Agent mode and finding the app on the network.
//!
//! Agent mode: on the vMix / OBS computer the app runs with no window (only a tray / menu bar icon), so that
//! computer only does what has to happen there (its files, screens, recordings, the vMix / OBS relay) and the panel
//! is used from another laptop, iPad or phone. Turned on with Tools > Agent mode, kept in <settings>/agent-mode.txt,
//! started with the computer while it is on. A PIN is made when there is none (other devices need it).
//!
//! Finding: every copy of the app answers a "CGFIND" UDP message on its own port (ANZGAC 8096, MGSDAC 8095), so
//! "Control another computer" lists the computers on the network instead of asking for an address.

use serde_json::{json, Value};
use std::fs;
use std::net::{IpAddr, Ipv4Addr, SocketAddr, UdpSocket};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::{Duration, Instant};

use crate::server::{self, Ctx};

const ASK: &[u8] = b"CGFIND1";

fn flag(conf: &Path) -> PathBuf { conf.join("agent-mode.txt") }
pub fn is_on(conf: &Path) -> bool { flag(conf).exists() }

/// the computer's name as people know it (Windows: COMPUTERNAME, Mac: the Sharing name)
pub fn computer_name() -> String {
    let n = if cfg!(windows) { std::env::var("COMPUTERNAME").unwrap_or_default() } else if cfg!(target_os = "macos") {
        std::process::Command::new("scutil").args(["--get", "ComputerName"]).output().map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string()).unwrap_or_default()
    } else { std::env::var("HOSTNAME").unwrap_or_default() };
    if n.trim().is_empty() { "Computer".into() } else { n.trim().to_string() }
}

/// the PIN other devices use; made (4 digits) when none is set yet
pub fn ensure_pin(ctx: &Ctx) -> String {
    let cur = server::remote_pin(ctx);
    if !cur.is_empty() { return cur; }
    let mut b = [0u8; 2]; let _ = getrandom::getrandom(&mut b);
    let pin = format!("{:04}", u16::from_le_bytes(b) % 10000);
    server::set_remote_pin(ctx, &pin);
    pin
}

/// this computer's network addresses (no loopback / virtual adapters)
pub fn lan_ips() -> Vec<Ipv4Addr> {
    let mut v = Vec::new();
    if let Ok(list) = local_ip_address::list_afinet_netifas() {
        for (name, ip) in list {
            if let IpAddr::V4(a) = ip {
                let l = name.to_lowercase();
                if a.is_loopback() || a.is_link_local() || ["vethernet", "loopback", "virtualbox", "vmware", "wsl", "utun", "awdl", "bridge"].iter().any(|x| l.contains(x)) { continue; }
                if !v.contains(&a) { v.push(a); }
            }
        }
    }
    v
}

/// turn agent mode on / off (also: start with the computer while it is on)
pub fn set(ctx: &Ctx, app_name: &str, on: bool) -> Result<(), String> {
    fs::create_dir_all(&ctx.conf).map_err(|e| e.to_string())?;
    if on { fs::write(flag(&ctx.conf), "on").map_err(|e| e.to_string())?; ensure_pin(ctx); } else { let _ = fs::remove_file(flag(&ctx.conf)); }
    autostart(app_name, on);
    Ok(())
}

/// start with the computer: Windows "Run" registry value, Mac a LaunchAgent. Failures are ignored (the app still works).
fn autostart(app_name: &str, on: bool) {
    let Ok(exe) = std::env::current_exe() else { return };
    if cfg!(windows) {
        let key = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";
        let mut c = std::process::Command::new("reg");
        if on { c.args(["add", key, "/v", app_name, "/t", "REG_SZ", "/d", &format!("\"{}\"", exe.display()), "/f"]); } else { c.args(["delete", key, "/v", app_name, "/f"]); }
        let _ = server::quiet(&mut c).output();
    } else if cfg!(target_os = "macos") {
        let Some(home) = dirs::home_dir() else { return };
        let id = format!("org.{}.agent", app_name.to_lowercase().replace(' ', "-"));
        let plist = home.join("Library").join("LaunchAgents").join(format!("{}.plist", id));
        if on {
            // the .app bundle (…/X.app/Contents/MacOS/x): open it so macOS starts it like a normal app
            let app = exe.ancestors().find(|p| p.extension().map_or(false, |e| e == "app")).map(|p| p.to_path_buf());
            let args = match app { Some(a) => format!("<string>/usr/bin/open</string><string>-a</string><string>{}</string>", xml(&a.to_string_lossy())), None => format!("<string>{}</string>", xml(&exe.to_string_lossy())) };
            let body = format!("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<!DOCTYPE plist PUBLIC \"-//Apple//DTD PLIST 1.0//EN\" \"http://www.apple.com/DTDs/PropertyList-1.0.dtd\">\n<plist version=\"1.0\"><dict><key>Label</key><string>{}</string><key>ProgramArguments</key><array>{}</array><key>RunAtLoad</key><true/></dict></plist>\n", id, args);
            let _ = fs::create_dir_all(plist.parent().unwrap());
            let _ = fs::write(&plist, body);
        } else { let _ = fs::remove_file(&plist); }
    }
}
fn xml(s: &str) -> String { s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;") }

/// is vMix's Web API answering on this computer? (quick: 300 ms)
fn vmix_here() -> bool {
    std::net::TcpStream::connect_timeout(&SocketAddr::from(([127, 0, 0, 1], 8088)), Duration::from_millis(300)).is_ok()
}

/// answer "CGFIND" messages on the app's port (UDP) with who this is
pub fn start_responder(ctx: Arc<Ctx>, app_name: &'static str) {
    std::thread::spawn(move || {
        let Ok(sock) = UdpSocket::bind(("0.0.0.0", ctx.port)) else { return };
        let mut buf = [0u8; 64];
        loop {
            let Ok((n, from)) = sock.recv_from(&mut buf) else { continue };
            if &buf[..n] != ASK { continue; }
            let me = json!({
                "app": app_name, "port": ctx.port, "name": computer_name(), "os": server::os_name(),
                "agent": is_on(&ctx.conf), "vmix": vmix_here(), "obs": server::obs_running(),
                "pin": !server::remote_pin(&ctx).is_empty(),
            });
            let _ = sock.send_to(me.to_string().as_bytes(), from);
        }
    });
}

/// ask the network who is running the app (about 0.8 s): [{ ip, name, os, agent, vmix, obs, self }]
pub fn find(port: u16) -> Value {
    let Ok(sock) = UdpSocket::bind(("0.0.0.0", 0)) else { return json!([]) };
    let _ = sock.set_broadcast(true);
    let mine = lan_ips();
    let mut targets: Vec<Ipv4Addr> = vec![Ipv4Addr::BROADCAST];
    // directed broadcast for each of this computer's networks (assumes the usual /24 home / church network)
    for a in &mine { let o = a.octets(); let b = Ipv4Addr::new(o[0], o[1], o[2], 255); if !targets.contains(&b) { targets.push(b); } }
    targets.push(Ipv4Addr::LOCALHOST);
    for t in &targets { let _ = sock.send_to(ASK, (*t, port)); }
    let end = Instant::now() + Duration::from_millis(800);
    let mut out: Vec<Value> = Vec::new();
    let mut buf = [0u8; 2048];
    while Instant::now() < end {
        let _ = sock.set_read_timeout(Some(end.saturating_duration_since(Instant::now()).max(Duration::from_millis(10))));
        let Ok((n, from)) = sock.recv_from(&mut buf) else { continue };
        let Ok(mut v) = serde_json::from_slice::<Value>(&buf[..n]) else { continue };
        let ip = match from.ip() { IpAddr::V4(a) => a, _ => continue };
        let me = ip.is_loopback() || mine.contains(&ip);
        // this computer answers on loopback and on its LAN address: keep one row, shown by its LAN address
        let shown = if ip.is_loopback() { mine.first().copied().unwrap_or(ip) } else { ip };
        if out.iter().any(|x| x["ip"] == shown.to_string()) { continue; }
        v["ip"] = json!(shown.to_string()); v["self"] = json!(me);
        out.push(v);
    }
    out.sort_by_key(|v| (v["self"].as_bool().unwrap_or(false), v["name"].as_str().unwrap_or("").to_lowercase()));
    json!(out)
}
