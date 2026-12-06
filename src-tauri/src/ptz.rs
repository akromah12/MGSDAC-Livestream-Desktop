//! PTZ camera control straight from this computer, for cameras that vMix does not drive itself and for OBS (which
//! has no PTZ control). The Control Panel builds each command (VISCA bytes or a PTZOptics-style HTTP-CGI path) and
//! posts it to "/__ptz"; this sends it to the camera on the local network:
//!   visca-udp  Sony VISCA over IP (UDP 52381, with the 8-byte VISCA-over-IP header)
//!   visca-raw  plain VISCA in UDP (PTZOptics / many others, UDP 1259)
//!   visca-tcp  plain VISCA over TCP (PTZOptics / many others, TCP 5678), one kept-open connection per camera
//!   http       http://<camera>/cgi-bin/... (PTZOptics HTTP-CGI and compatible)
//! Only cameras on the local network (private / link-local addresses) and only VISCA commands or /cgi-bin/ paths are
//! accepted, so this cannot be used to reach anything else.

use serde_json::Value;
use std::collections::HashMap;
use std::io::{Read, Write};
use std::net::{Ipv4Addr, SocketAddr, TcpStream, UdpSocket};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::Mutex;
use std::time::Duration;

static SEQ: AtomicU32 = AtomicU32::new(1);
static TCP: Mutex<Option<HashMap<String, TcpStream>>> = Mutex::new(None);

fn lan(ip: &Ipv4Addr) -> bool { ip.is_private() || ip.is_link_local() || ip.is_loopback() }

fn hex_bytes(h: &str) -> Option<Vec<u8>> {
    let h: String = h.chars().filter(|c| !c.is_whitespace()).collect();
    if h.len() < 6 || h.len() > 32 || h.len() % 2 != 0 { return None; }
    let b: Option<Vec<u8>> = (0..h.len()).step_by(2).map(|i| u8::from_str_radix(&h[i..i + 2], 16).ok()).collect();
    let b = b?;
    // a VISCA command: 8x ... FF (x = camera address 1-7)
    if b[0] & 0xF0 != 0x80 || b[0] == 0x80 || *b.last().unwrap() != 0xFF { return None; }
    Some(b)
}

fn tcp_send(addr: SocketAddr, data: &[u8]) -> std::io::Result<()> {
    let key = addr.to_string();
    let mut g = TCP.lock().unwrap();
    let map = g.get_or_insert_with(HashMap::new);
    for attempt in 0..2 {
        if !map.contains_key(&key) {
            let s = TcpStream::connect_timeout(&addr, Duration::from_millis(1500))?;
            s.set_write_timeout(Some(Duration::from_millis(1000)))?;
            s.set_read_timeout(Some(Duration::from_millis(30)))?;
            s.set_nodelay(true)?;
            map.insert(key.clone(), s);
        }
        let s = map.get_mut(&key).unwrap();
        // throw away the camera's acknowledgements so its buffer never fills
        let mut junk = [0u8; 256];
        while let Ok(n) = s.read(&mut junk) { if n == 0 { break; } }
        match s.write_all(data) {
            Ok(()) => return Ok(()),
            Err(e) => { map.remove(&key); if attempt == 1 { return Err(e); } }
        }
    }
    Ok(())
}

pub fn send(body: &str) -> Result<(), String> {
    let v: Value = serde_json::from_str(body).map_err(|_| "bad request".to_string())?;
    let proto = v["proto"].as_str().unwrap_or("");
    let ip: Ipv4Addr = v["ip"].as_str().unwrap_or("").trim().parse().map_err(|_| "Type the camera's IP address (e.g. 192.168.1.50).".to_string())?;
    if !lan(&ip) { return Err("Only cameras on the local network (192.168.x.x, 10.x.x.x, 172.16-31.x.x) can be controlled.".into()); }
    let port = v["port"].as_u64().unwrap_or(0);
    if port == 0 || port > 65535 { return Err("bad port".into()); }
    let addr = SocketAddr::new(ip.into(), port as u16);
    match proto {
        "visca-udp" | "visca-raw" | "visca-tcp" => {
            let b = hex_bytes(v["hex"].as_str().unwrap_or("")).ok_or("bad VISCA command")?;
            if proto == "visca-tcp" { return tcp_send(addr, &b).map_err(|e| format!("Camera not reachable over TCP: {}", e)); }
            let mut pkt = Vec::with_capacity(b.len() + 8);
            if proto == "visca-udp" {
                pkt.extend_from_slice(&[0x01, 0x00, 0x00, b.len() as u8]);
                pkt.extend_from_slice(&SEQ.fetch_add(1, Ordering::Relaxed).to_be_bytes());
            }
            pkt.extend_from_slice(&b);
            let s = UdpSocket::bind("0.0.0.0:0").map_err(|e| e.to_string())?;
            s.send_to(&pkt, addr).map_err(|e| format!("Could not send to the camera: {}", e))?;
            Ok(())
        }
        "http" => {
            let p = v["path"].as_str().unwrap_or("");
            if !p.starts_with("/cgi-bin/") || p.len() > 200 || !p.chars().all(|c| c.is_ascii_alphanumeric() || "/._-?&=".contains(c)) { return Err("bad path".into()); }
            let url = format!("http://{}{}", addr, p);
            let agent = ureq::AgentBuilder::new().timeout(Duration::from_millis(2500)).build();
            match agent.get(&url).call() {
                Ok(_) => Ok(()),
                Err(ureq::Error::Status(401, _)) => Err("The camera wants a login: turn off HTTP authentication in its web page, or use VISCA.".into()),
                Err(ureq::Error::Status(c, _)) => Err(format!("The camera answered {}", c)),
                Err(e) => Err(format!("Camera not reachable: {}", e)),
            }
        }
        _ => Err("unknown control type".into()),
    }
}
