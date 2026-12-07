//! "Set up OBS" inside the app (Windows and Mac). Port of obs\Set up OBS.ps1: reads obs\obs-scenes.json and writes
//! the OBS scene collection, a 1080p30 profile, OBS WebSocket settings and the selected collection / profile.
//! Windows: local pages load as http://absolute/<path> (lyrics through the app's server).
//! Mac: every page loads through the app's server (OBS for Mac cannot pass settings to local pages).

use crate::server::{obs_config_dir, obs_installed, obs_running, os_name, quiet, Ctx};
use serde_json::{json, Map, Value};
use std::fs;
use std::path::{Path, PathBuf};

fn uuid() -> String {
    let mut b = [0u8; 16];
    let _ = getrandom::getrandom(&mut b);
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    let h: Vec<String> = b.iter().map(|x| format!("{:02x}", x)).collect();
    format!("{}-{}-{}-{}-{}", h[0..4].concat(), h[4..6].concat(), h[6..8].concat(), h[8..10].concat(), h[10..16].concat())
}

fn enc(s: &str) -> String {
    const KEEP: &percent_encoding::AsciiSet = &percent_encoding::NON_ALPHANUMERIC.remove(b'/').remove(b':').remove(b'-').remove(b'.').remove(b'_').remove(b'~');
    percent_encoding::utf8_percent_encode(s, KEEP).to_string()
}

fn colour(hex: &str) -> u64 {
    // OBS colour = 0xAABBGGRR
    let h = hex.trim_start_matches('#');
    let p = |i: usize| u64::from_str_radix(h.get(i..i + 2).unwrap_or("00"), 16).unwrap_or(0);
    0xFF00_0000 + p(4) * 65536 + p(2) * 256 + p(0)
}

fn src(name: &str, id: &str, vid: &str, settings: Value, mixers: u32) -> Value {
    json!({ "prev_ver": 553648131u64, "name": name, "uuid": uuid(), "id": id, "versioned_id": vid, "settings": settings, "mixers": mixers,
        "sync": 0, "flags": 0, "volume": 1.0, "balance": 0.5, "enabled": true, "muted": false, "push-to-mute": false, "push-to-mute-delay": 0,
        "push-to-talk": false, "push-to-talk-delay": 0, "hotkeys": {}, "deinterlace_mode": 0, "deinterlace_field_order": 0, "monitoring_type": 0, "private_settings": {} })
}

fn item(s: &Value, id: u32, visible: bool, bounds: bool) -> Value {
    json!({ "name": s["name"], "source_uuid": s["uuid"], "visible": visible, "locked": false, "rot": 0.0, "scale_ref": { "x": 1920.0, "y": 1080.0 },
        "pos": { "x": 0.0, "y": 0.0 }, "scale": { "x": 1.0, "y": 1.0 }, "align": 5, "bounds_type": if bounds { 2 } else { 0 }, "bounds_align": 0,
        "bounds_crop": false, "bounds": { "x": 1920.0, "y": 1080.0 }, "crop_left": 0, "crop_top": 0, "crop_right": 0, "crop_bottom": 0, "id": id,
        "group_item_backup": false, "scale_filter": "disable", "blend_method": "default", "blend_type": "normal",
        "show_transition": { "duration": 0 }, "hide_transition": { "duration": 0 }, "private_settings": {} })
}

fn set_ini(path: &Path, section: &str, values: &[(&str, String)]) {
    let text = fs::read_to_string(path).unwrap_or_default();
    let mut out: Vec<String> = Vec::new();
    let mut in_sec = false; let mut found = false;
    let mut done = vec![false; values.len()];
    let flush = |out: &mut Vec<String>, done: &mut Vec<bool>| { for (i, (k, v)) in values.iter().enumerate() { if !done[i] { out.push(format!("{}={}", k, v)); done[i] = true; } } };
    for l in text.lines() {
        let t = l.trim_start_matches('\u{feff}');
        if t.starts_with('[') && t.ends_with(']') {
            if in_sec { flush(&mut out, &mut done); }
            in_sec = &t[1..t.len() - 1] == section; if in_sec { found = true; }
        } else if in_sec {
            if let Some((k, _)) = t.split_once('=') {
                if let Some(i) = values.iter().position(|(kk, _)| *kk == k) { out.push(format!("{}={}", k, values[i].1)); done[i] = true; continue; }
            }
        }
        out.push(l.to_string());
    }
    if !found { out.push(format!("[{}]", section)); in_sec = true; }
    if in_sec { flush(&mut out, &mut done); }
    let _ = fs::write(path, out.join("\n") + "\n");
}

pub fn run(ctx: &Ctx) -> Result<String, String> { run_opt(ctx, true) }

fn mark(ctx: &Ctx) -> PathBuf { ctx.conf.join("obs-root.txt") }

/// On start: set up the named OBS scenes without being asked when this is a fresh install (no scenes yet) or the
/// data folder has moved since the last setup. Only while OBS is closed; OBS is not opened.
pub fn auto(ctx: &Ctx) {
    if !obs_installed() || obs_running() { return; }
    let root = ctx.root.to_string_lossy().to_string();
    match fs::read_to_string(mark(ctx)) {
        Ok(s) if s.trim() == root => {}
        Ok(_) => { let _ = run_opt(ctx, false); }
        Err(_) => {
            // installs from before this check: keep scenes that are already there
            let name = fs::read_to_string(ctx.root.join("obs").join("obs-scenes.json")).ok()
                .and_then(|t| serde_json::from_str::<Value>(&t).ok()).and_then(|v| v["name"].as_str().map(|s| s.to_string())).unwrap_or_default();
            let file: String = name.chars().filter(|c| c.is_alphanumeric() || *c == '_' || *c == '-' || *c == ' ').collect::<String>().replace(' ', "_");
            if !file.is_empty() && obs_config_dir().join("basic").join("scenes").join(format!("{}.json", file)).exists() { let _ = fs::create_dir_all(&ctx.conf); let _ = fs::write(mark(ctx), &root); }
            else { let _ = run_opt(ctx, false); }
        }
    }
}

pub fn run_opt(ctx: &Ctx, launch: bool) -> Result<String, String> {
    if !obs_installed() { return Err("OBS Studio is not installed. Install it from obsproject.com, then try again.".into()); }
    if obs_running() { return Err("Close OBS first (OBS rewrites its settings when it closes), then press Set up OBS again.".into()); }
    let spec: Value = serde_json::from_str(&fs::read_to_string(ctx.root.join("obs").join("obs-scenes.json")).map_err(|e| format!("obs-scenes.json: {}", e))?)
        .map_err(|e| format!("obs-scenes.json: {}", e))?;
    let gfx = ctx.root.join(spec["graphics"].as_str().unwrap_or("ChurchGraphics"));
    let name = spec["name"].as_str().unwrap_or("Livestream").to_string();
    let file: String = name.chars().filter(|c| c.is_alphanumeric() || *c == '_' || *c == '-' || *c == ' ').collect::<String>().replace(' ', "_");
    let mac = os_name() == "mac";
    let abs = |rel: &str| -> String { let mut p = gfx.clone(); for s in rel.split(['\\', '/']) { p.push(s); } p.to_string_lossy().to_string() };
    let page_url = |page: &str| -> String {
        let lyrics = page.contains("Hymn Lyrics") || page.contains("Lyrics Band");
        if mac || lyrics { format!("http://127.0.0.1:{}/overlays/{}", ctx.port, enc(page)) }
        else { format!("http://absolute/{}", abs(&format!("overlays\\{}", page)).replace('\\', "/")) }
    };

    let mut sources: Vec<Value> = Vec::new();
    let mut main: Map<String, Value> = Map::new();
    let empty = vec![];
    let scenes = spec["scenes"].as_array().unwrap_or(&empty);
    for s in scenes {
        let sn = s["name"].as_str().unwrap_or("").to_string();
        let sname = format!("{} [src]", sn);
        let st = |k: &str| s[k].as_str().unwrap_or("").to_string();
        let v = match st("type").as_str() {
            "browser" => {
                let q = st("query");
                src(&sname, "browser_source", "browser_source", json!({ "url": page_url(&st("page")) + &(if q.is_empty() { String::new() } else { format!("?{}", q) }),
                    "is_local_file": false, "width": 1920, "height": 1080, "fps_custom": false, "reroute_audio": false, "restart_when_active": false, "shutdown": false,
                    "css": "body { background-color: rgba(0, 0, 0, 0); margin: 0px auto; overflow: hidden; }" }), 0)
            }
            "image" => src(&sname, "image_source", "image_source", json!({ "file": abs(&st("file")), "unload": false }), 0),
            "colour" => src(&sname, "color_source", "color_source_v3", json!({ "color": colour(&st("color")), "width": 1920, "height": 1080 }), 0),
            "camera" => if mac { src(&sname, "av_capture_input", "av_capture_input_v2", json!({ "device": "", "use_preset": true, "preset": "AVCaptureSessionPreset1920x1080" }), 255) }
                        else { src(&sname, "dshow_input", "dshow_input", json!({ "video_device_id": "", "res_type": 0, "deactivate_when_not_showing": false, "active": true }), 255) },
            "ndi" => src(&sname, "ndi_source", "ndi_source", json!({ "ndi_source_name": st("source"), "ndi_bw_mode": 0, "ndi_sync": 1, "ndi_recv_latency_mode": 1, "ndi_audio": false }), 0),
            "list" => src(&sname, "ffmpeg_source", "ffmpeg_source", json!({ "is_local_file": true, "local_file": "", "looping": false, "restart_on_activate": false, "close_when_inactive": false, "clear_on_media_end": false, "hw_decode": false }), 255),
            "video" => src(&sname, "ffmpeg_source", "ffmpeg_source", json!({ "is_local_file": true, "local_file": abs(&st("file")), "looping": false, "restart_on_activate": true, "close_when_inactive": true, "clear_on_media_end": false, "hw_decode": true }), 255),
            _ => continue,
        };
        main.insert(sn, v.clone());
        sources.push(v);
    }
    // OVERLAYS: nested on top of every scene (lower thirds, bug, ticker, BibleShow, music)
    let mut ov_items = Vec::new(); let mut n = 0u32;
    for o in spec["overlays"].as_array().unwrap_or(&empty) {
        if let Some(m) = main.get(o.as_str().unwrap_or("")) { n += 1; ov_items.push(item(m, n, false, true)); }
    }
    if let Some(m) = main.get("MUSIC") { n += 1; ov_items.push(item(m, n, true, false)); }
    let ov = src("OVERLAYS", "scene", "scene", json!({ "id_counter": n, "custom_size": false, "items": ov_items }), 0);
    sources.push(ov.clone());
    for s in scenes {
        let sn = s["name"].as_str().unwrap_or("");
        let Some(m) = main.get(sn) else { continue };
        let items = vec![item(m, 1, true, s["type"].as_str() != Some("browser")), item(&ov, 2, true, false)];
        sources.push(src(sn, "scene", "scene", json!({ "id_counter": 2, "custom_size": false, "items": items }), 0));
    }
    let mut order: Vec<Value> = scenes.iter().map(|s| json!({ "name": s["name"] })).collect();
    order.push(json!({ "name": "OVERLAYS" }));
    // Stinger 1-8 (the panel's Stinger buttons play "Stinger N"); older specs only have stinger / stinger2
    let mut trans = Vec::new();
    let mut list: Vec<(String, Value)> = Vec::new();
    if let Some(a) = spec["stingers"].as_array() {
        for st in a { if let Some(n) = st["slot"].as_u64() { list.push((format!("Stinger {}", n), st.clone())); } }
    } else {
        for (tname, key) in [("Stinger 1", "stinger"), ("Stinger 2", "stinger2")] { if spec[key].is_object() { list.push((tname.to_string(), spec[key].clone())); } }
    }
    for (tname, st) in list {
        trans.push(json!({ "name": tname, "id": "obs_stinger_transition", "versioned_id": "obs_stinger_transition", "uuid": uuid(),
            "settings": { "path": abs(st["file"].as_str().unwrap_or("")), "transition_point": st["point"].as_u64().unwrap_or(600), "tp_type": 0, "audio_monitoring": 0, "audio_fade_style": 0 } }));
    }
    let col = json!({ "current_scene": "BLACK", "current_program_scene": "BLACK", "scene_order": order, "name": name, "sources": sources, "groups": [],
        "quick_transitions": [], "transitions": trans, "saved_projectors": [], "current_transition": "Fade", "transition_duration": 1000, "preview_locked": false,
        "scaling_enabled": false, "scaling_level": 0, "scaling_off_x": 0.0, "scaling_off_y": 0.0, "virtual-camera": { "type2": 3 }, "modules": {} });

    let cfg = obs_config_dir();
    let sc_dir = cfg.join("basic").join("scenes");
    fs::create_dir_all(&sc_dir).map_err(|e| e.to_string())?;
    let sc_file = sc_dir.join(format!("{}.json", file));
    if sc_file.exists() { let _ = fs::copy(&sc_file, sc_file.with_extension("json.bak")); }
    fs::write(&sc_file, serde_json::to_string_pretty(&col).unwrap()).map_err(|e| e.to_string())?;

    // profile: 1080p30; stream 6000 kbps; recordings "Indistinguishable quality" MP4 (about 15-30 Mbps) into the graphics recordings folder
    let rec = gfx.join("recordings"); let _ = fs::create_dir_all(&rec);
    let pr_dir = cfg.join("basic").join("profiles").join(&file);
    fs::create_dir_all(&pr_dir).map_err(|e| e.to_string())?;
    let encoder = if mac { "apple_h264" } else { "x264" };
    fs::write(pr_dir.join("basic.ini"), format!("[General]\nName={name}\n\n[Video]\nBaseCX=1920\nBaseCY=1080\nOutputCX=1920\nOutputCY=1080\nFPSType=0\nFPSCommon=30\nScaleType=bicubic\n\n[Audio]\nSampleRate=48000\nChannelSetup=Stereo\n\n[Output]\nMode=Simple\nFilenameFormatting=%CCYY-%MM-%DD %hh-%mm-%ss\n\n[SimpleOutput]\nFilePath={}\nRecFormat2=mp4\nRecQuality=HQ\nRecEncoder={encoder}\nVBitrate=6000\nABitrate=192\n", rec.to_string_lossy()))
        .map_err(|e| e.to_string())?;

    // OBS WebSocket: on, port 4455, keep an existing password or make one
    let ws_dir = cfg.join("plugin_config").join("obs-websocket");
    fs::create_dir_all(&ws_dir).map_err(|e| e.to_string())?;
    let ws_file = ws_dir.join("config.json");
    let mut pw = fs::read_to_string(&ws_file).ok().and_then(|t| serde_json::from_str::<Value>(&t).ok()).and_then(|v| v["server_password"].as_str().map(|s| s.to_string())).unwrap_or_default();
    if pw.is_empty() {
        let chars = b"ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
        let mut b = [0u8; 20]; let _ = getrandom::getrandom(&mut b);
        pw = b.iter().map(|x| chars[*x as usize % chars.len()] as char).collect();
    }
    fs::write(&ws_file, serde_json::to_string_pretty(&json!({ "alerts_enabled": false, "auth_required": true, "first_load": false, "server_enabled": true, "server_password": pw, "server_port": 4455 })).unwrap())
        .map_err(|e| e.to_string())?;

    // select the collection and profile, studio mode on, no first-run wizard
    for ini in ["user.ini", "global.ini"] {
        let p: PathBuf = cfg.join(ini);
        set_ini(&p, "General", &[("FirstRun", "true".into()), ("LastVersion", "553648131".into())]);
        set_ini(&p, "Basic", &[("Profile", name.clone()), ("ProfileDir", file.clone()), ("SceneCollection", name.clone()), ("SceneCollectionFile", file.clone())]);
        set_ini(&p, "BasicWindow", &[("PreviewProgramMode", "true".into()), ("SceneDuplicationMode", "true".into()), ("SwapScenesMode", "true".into())]);
    }

    let _ = fs::create_dir_all(&ctx.conf); let _ = fs::write(mark(ctx), ctx.root.to_string_lossy().as_bytes());
    if !launch { return Ok(format!("OBS is set up with the \"{}\" scenes.", name)); }

    // open OBS again
    if mac { let _ = std::process::Command::new("open").args(["-a", "OBS", "--args", "--disable-shutdown-check"]).spawn(); }
    else {
        let exe = Path::new(r"C:\Program Files\obs-studio\bin\64bit\obs64.exe");
        let _ = quiet(std::process::Command::new(exe).current_dir(exe.parent().unwrap()).arg("--disable-shutdown-check")).spawn();
    }
    Ok(format!("OBS is set up with the \"{}\" scenes. OBS is opening; the panel connects when it is ready.", name))
}
