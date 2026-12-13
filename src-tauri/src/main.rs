// MGSDAC Livestream: the Melbourne-Ghana SDA livestream Control Panel as a desktop app (Windows and Mac).
// On start: copies the bundled graphics into the data folder (Documents/MGSDAC Livestream unless the operator chose
// another place; vMix / OBS load them from there and the
// panel saves rundowns, uploads and recordings there), starts the panel's local server and opens the panel window.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod agent;
mod installers;
mod obs_setup;
mod ptz;
mod server;
mod sync;
mod vmix_fix;

use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use tauri::menu::{MenuBuilder, MenuItemBuilder, PredefinedMenuItem, SubmenuBuilder};
use tauri::tray::TrayIconBuilder;
use tauri::{Manager, RunEvent, WebviewUrl, WebviewWindowBuilder};

// per-church settings (the ANZGAC app is the same code with its own values here)
const APP_NAME: &str = "MGSDAC Livestream";
const PORT: u16 = 8095;

fn panel_url() -> String { format!("http://127.0.0.1:{}/control/Control%20Panel.html", PORT) }

/* ---------- where the graphics, rundowns, music and recordings are kept (the data folder) ----------
   First start of a new install: the app asks where (Cancel = Documents, or the home folder when iCloud syncs Documents on a Mac). Installs that already have
   Documents/<APP_NAME> keep using it. The choice is saved in the app's settings folder (data-folder.txt)
   and can be changed later with Tools > Change data folder. */
/// Mac: iCloud "Desktop & Documents" sync moves files in those folders to the cloud, so the app's files there have to be
/// downloaded again before use (slow starts, late graphics in OBS / vMix). True when `p` is in a folder iCloud syncs.
fn in_icloud(p: &Path) -> bool {
    if !cfg!(target_os = "macos") { return false; }
    let Some(home) = dirs::home_dir() else { return false };
    let cloud = home.join("Library").join("Mobile Documents");
    if p.starts_with(&cloud) { return true; }
    let synced = |name: &str| cloud.join("com~apple~CloudDocs").join(name).symlink_metadata().is_ok();
    (synced("Documents") && dirs::document_dir().map_or(false, |d| p.starts_with(d))) || (synced("Desktop") && dirs::desktop_dir().map_or(false, |d| p.starts_with(d)))
}
/// Documents/<APP_NAME>, or the home folder when iCloud syncs Documents (Mac)
fn docs_root() -> PathBuf { dirs::document_dir().or_else(dirs::home_dir).unwrap_or_default().join(APP_NAME) }
fn default_root() -> PathBuf {
    let d = docs_root();
    if in_icloud(&d) { if let Some(h) = dirs::home_dir() { return h.join(APP_NAME); } }
    d
}
fn loc_file(conf: &Path) -> PathBuf { conf.join("data-folder.txt") }
fn save_root(conf: &Path, root: &Path) { let _ = fs::create_dir_all(conf); let _ = fs::write(loc_file(conf), root.to_string_lossy().as_bytes()); }
/// a picked folder: the data folder itself if that is what was picked, otherwise a new "<APP_NAME>" folder inside it
fn data_in(picked: &str) -> PathBuf {
    let p = PathBuf::from(picked);
    if p.join(".app-version").exists() || p.file_name().map_or(false, |n| n.to_string_lossy() == APP_NAME) { p } else { p.join(APP_NAME) }
}
fn ask_folder(start: &Path, prompt: &str) -> Option<PathBuf> {
    server::pick_folder(&start.to_string_lossy(), prompt)["path"].as_str().map(data_in)
}
fn resolve_root(conf: &Path) -> PathBuf {
    if let Ok(s) = fs::read_to_string(loc_file(conf)) {
        let p = PathBuf::from(s.trim());
        if !s.trim().is_empty() {
            if p.exists() { return p; }
            // e.g. a USB / external drive that is not plugged in: never start over with an empty folder
            let msg = format!("{} cannot find its data folder {} - plug in that drive and choose the folder, or Cancel to close", APP_NAME, p.display());
            match ask_folder(p.parent().unwrap_or(p.as_path()), &msg) { Some(n) => { save_root(conf, &n); return n; } None => std::process::exit(0) }
        }
    }
    let def = default_root();
    let root = if docs_root().join(".app-version").exists() { docs_root() } else if def.join(".app-version").exists() { def.clone() } else {
        let place = if def == docs_root() { "Documents".to_string() } else { format!("your home folder ({})", def.parent().unwrap_or(def.as_path()).display()) };
        let msg = format!("Where should {} keep its graphics, rundowns, music and recordings? A folder called {} is made in the one you choose. Cancel = {}.{}", APP_NAME, APP_NAME, place,
            if cfg!(target_os = "macos") { " Do not choose Documents, Desktop or iCloud Drive: iCloud moves files from there to the cloud." } else { "" });
        ask_folder(def.parent().unwrap_or(def.as_path()), &msg).unwrap_or(def)
    };
    save_root(conf, &root);
    root
}
/// Tools > Change data folder: copy everything to the new place, remember it, restart
fn change_root(app: tauri::AppHandle, ctx: Arc<server::Ctx>) {
    std::thread::spawn(move || {
        let msg = format!("Choose where to keep {} from now on. Everything in {} is copied there (the old folder is kept until you delete it).", APP_NAME, ctx.root.display());
        let Some(new) = ask_folder(ctx.root.parent().unwrap_or(ctx.root.as_path()), &msg) else { return };
        if new == ctx.root { say(&app, "That is already the data folder."); return; }
        if new.starts_with(&ctx.root) { say(&app, "Choose a folder outside the current data folder."); return; }
        if in_icloud(&new) { say(&app, "That folder is synced by iCloud (Documents, Desktop or iCloud Drive), which moves files to the cloud. Choose your home folder or another folder outside iCloud."); return; }
        if !new.join(".app-version").exists() {
            let title = format!("Copying everything to {}", new.display());
            progress(&app, &title, 0, 0, 0, 0, "Counting files...");
            let (files, bytes) = sync::tally(&ctx.root);
            let mut last = std::time::Instant::now() - std::time::Duration::from_secs(1);
            let mut tick = |n: u64, b: u64, f: &Path| {
                if last.elapsed().as_millis() < 150 { return; }
                last = std::time::Instant::now();
                let name = f.strip_prefix(&ctx.root).unwrap_or(f).to_string_lossy().to_string();
                progress(&app, &title, n, files, b, bytes, &name);
            };
            if let Err(e) = sync::copy_all_progress(&ctx.root, &new, &mut (0, 0), &mut tick) {
                progress_close(&app);
                say(&app, &format!("Could not copy to {}: {}. Nothing was changed.", new.display(), e)); return;
            }
            progress(&app, &title, files, files, bytes, bytes, "Done");
            std::thread::sleep(std::time::Duration::from_millis(600));
            progress_close(&app);
        }
        save_root(&ctx.conf, &new);
        say(&app, &format!("{} now keeps everything in {}. Restarting... vMix presets and OBS scenes are pointed at the new folder (OBS: when it is closed).", APP_NAME, new.display()));
        std::thread::sleep(std::time::Duration::from_secs(6));
        app.restart();
    });
}

/// a progress window over the panel while the data folder is copied (files, MB, the file being copied)
fn progress(app: &tauri::AppHandle, title: &str, n: u64, total: u64, b: u64, bytes: u64, file: &str) {
    let Some(w) = app.get_webview_window("main") else { return };
    let mb = |x: u64| format!("{:.0} MB", x as f64 / 1048576.0);
    let pct = if bytes > 0 { (b as f64 / bytes as f64 * 100.0).min(100.0) } else if total > 0 { n as f64 / total as f64 * 100.0 } else { 0.0 };
    let line = if total > 0 { format!("{} of {} files · {} of {} · {:.0}%", n, total, mb(b), mb(bytes), pct) } else { String::new() };
    let j = |s: &str| serde_json::to_string(s).unwrap();
    let _ = w.eval(&format!(r#"(function(t,p,l,f){{let o=document.getElementById('__copy');
if(!o){{o=document.createElement('div');o.id='__copy';o.style.cssText='position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.62);display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,Segoe UI,sans-serif';
o.innerHTML='<div style="background:#1b1f27;color:#fff;padding:24px 28px;border-radius:12px;width:min(560px,90vw);box-shadow:0 12px 40px rgba(0,0,0,.5)"><b class="t" style="font-size:16px;overflow-wrap:anywhere"></b><div style="height:14px;background:#33373f;border-radius:7px;margin:16px 0 10px;overflow:hidden"><div class="bar" style="height:100%;width:0;background:#3ecf6e;transition:width .2s"></div></div><div class="l" style="font-size:13px;color:#cfd3da"></div><div class="f" style="font-size:12px;color:#8a909a;margin-top:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></div><div style="font-size:12px;color:#8a909a;margin-top:10px">Keep the app open. Files that iCloud moved to the cloud are downloaded first, so some take longer. The app restarts when it is done.</div></div>';
document.body.appendChild(o);}}
o.querySelector('.t').textContent=t;o.querySelector('.bar').style.width=p+'%';o.querySelector('.l').textContent=l;o.querySelector('.f').textContent=f;}})({},{:.1},{},{})"#, j(title), pct, j(&line), j(file)));
}
fn progress_close(app: &tauri::AppHandle) {
    if let Some(w) = app.get_webview_window("main") { let _ = w.eval("(function(){const o=document.getElementById('__copy');if(o)o.remove();})()"); }
}

fn say(app: &tauri::AppHandle, msg: &str) {
    if let Some(w) = app.get_webview_window("main") {
        let m = serde_json::to_string(msg).unwrap();
        let _ = w.eval(&format!("window.UI ? UI.alert({m}) : alert({m})"));
    }
}

/// the panel window (made when the app starts, or from the tray in agent mode)
fn open_panel(app: &tauri::AppHandle) -> tauri::Result<()> {
    if let Some(w) = app.get_webview_window("main") { let _ = w.unminimize(); let _ = w.show(); let _ = w.set_focus(); return Ok(()); }
    #[cfg(target_os = "macos")]
    let _ = app.set_activation_policy(tauri::ActivationPolicy::Regular);
    let win = WebviewWindowBuilder::new(app, "main", WebviewUrl::External(panel_url().parse().unwrap()))
        .title(&format!("{} Control", APP_NAME))
        .inner_size(1440.0, 900.0)
        .min_inner_size(380.0, 560.0)
        .build()?;
    let _ = win.maximize();
    Ok(())
}

/// agent mode: an icon in the tray (Windows) / menu bar (Mac) instead of a window
fn agent_tray(app: &tauri::AppHandle, ctx: &server::Ctx) -> tauri::Result<()> {
    #[cfg(target_os = "macos")]
    let _ = app.set_activation_policy(tauri::ActivationPolicy::Accessory);
    let pin = agent::ensure_pin(ctx);
    let ips = agent::lan_ips().iter().map(|a| a.to_string()).collect::<Vec<_>>().join(", ");
    let l1 = MenuItemBuilder::with_id("ag_info", format!("{} agent · {}", APP_NAME, agent::computer_name())).enabled(false).build(app)?;
    let l2 = MenuItemBuilder::with_id("ag_pin", format!("PIN {} · {}", pin, if ips.is_empty() { "no network".to_string() } else { ips })).enabled(false).build(app)?;
    let open = MenuItemBuilder::with_id("ag_open", "Open the panel on this computer").build(app)?;
    let data = MenuItemBuilder::with_id("open_data", "Open graphics folder").build(app)?;
    let off = MenuItemBuilder::with_id("ag_off", "Turn off agent mode (normal window)").build(app)?;
    let quit = MenuItemBuilder::with_id("ag_quit", "Quit").build(app)?;
    let menu = MenuBuilder::new(app).items(&[&l1, &l2]).separator().items(&[&open, &data]).separator().items(&[&off, &quit]).build()?;
    let mut b = TrayIconBuilder::with_id("agent").menu(&menu).tooltip(&format!("{} agent (PIN {})", APP_NAME, pin));
    if let Some(i) = app.default_window_icon() { b = b.icon(i.clone()); }
    b.build(app)?;
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let res = app.path().resource_dir()?.join("package");
            let conf = app.path().app_local_data_dir()?;
            let conf_w = conf.clone();
            let root = resolve_root(&conf);
            // version + the commit GitHub built it from: a rebuild of the same version still refreshes the data folder
            let build = format!("{}+{}", env!("CARGO_PKG_VERSION"), option_env!("GITHUB_SHA").map(|s| &s[..s.len().min(7)]).unwrap_or("local"));
            sync::sync(&res, &root, &build)?;
            let ctx = Arc::new(server::Ctx::new(root.clone(), PORT, conf));
            let started = server::start(ctx.clone());
            // vMix presets and OBS scenes point at this data folder, with every input named (LT - ..., FS - ..., NDI ...)
            vmix_fix::run(&ctx.root, &ctx.gfx);
            { let c = ctx.clone(); std::thread::spawn(move || obs_setup::auto(&c)); }
            app.manage(ctx);

            // if the port is taken (the app is already open) the window simply shows that running panel
            let _ = started;
            // other copies of the app on the network can find this one ("Control another computer")
            agent::start_responder(app.state::<Arc<server::Ctx>>().inner().clone(), APP_NAME);
            let agent_on = agent::is_on(&conf_w);
            if agent_on { agent_tray(app.handle(), app.state::<Arc<server::Ctx>>().inner())?; } else { open_panel(app.handle())?; }
            // lyrics (LyricDisplay) and Bible (BibleShow) keep reaching the GT titles in vMix with no panel window open:
            // a page in a hidden window does it (control/feeder.html), with the settings the panel left at /__feed
            let _ = WebviewWindowBuilder::new(app, "feeder", WebviewUrl::External(format!("http://127.0.0.1:{}/control/feeder.html", PORT).parse().unwrap()))
                .title("feeder").visible(false).skip_taskbar(true).build();
            // data folder in iCloud: say once (per folder) why that is a problem and how to move it
            if in_icloud(&root) {
                let mark = conf_w.join("icloud-warned.txt");
                let r = root.to_string_lossy().to_string();
                if fs::read_to_string(&mark).map_or(true, |s| s.trim() != r) {
                    let _ = fs::write(&mark, &r);
                    let h = app.handle().clone();
                    std::thread::spawn(move || {
                        std::thread::sleep(std::time::Duration::from_secs(4));
                        say(&h, &format!("{} keeps its files in {}, which iCloud syncs (Desktop & Documents). iCloud moves files from there to the cloud, so the app starts slowly and graphics can be late in OBS / vMix. Use Tools > Change data folder... and choose your home folder (not Documents, Desktop or iCloud Drive).", APP_NAME, r));
                    });
                }
            }

            let setup_obs = MenuItemBuilder::with_id("setup_obs", "Set up OBS scenes...").build(app)?;
            let inst_bs = MenuItemBuilder::with_id("inst_bs", "Install BibleShow themes").build(app)?;
            let inst_ld = MenuItemBuilder::with_id("inst_ld", "Install LyricDisplay templates").build(app)?;
            let open_data = MenuItemBuilder::with_id("open_data", "Open graphics folder").build(app)?;
            let move_data = MenuItemBuilder::with_id("move_data", "Change data folder...").build(app)?;
            let open_manuals = MenuItemBuilder::with_id("open_manuals", "Open manuals").build(app)?;
            let reload = MenuItemBuilder::with_id("reload", "Reload panel").accelerator("CmdOrCtrl+R").build(app)?;
            let remote = MenuItemBuilder::with_id("remote", "Control another computer...").build(app)?;
            let home = MenuItemBuilder::with_id("home", "Back to this computer").build(app)?;
            let agent_m = MenuItemBuilder::with_id(if agent_on { "ag_off" } else { "ag_on" }, if agent_on { "Turn off agent mode" } else { "Agent mode (run with no window, use the panel from another laptop)..." }).build(app)?;
            let tools = SubmenuBuilder::new(app, "Tools").items(&[&remote, &home, &agent_m]).separator().items(&[&setup_obs, &inst_bs, &inst_ld]).separator().items(&[&open_data, &move_data, &open_manuals, &reload]).build()?;
            let edit = SubmenuBuilder::new(app, "Edit").undo().redo().separator().cut().copy().paste().select_all().build()?;
            let mut menu = MenuBuilder::new(app);
            if cfg!(target_os = "macos") {
                let appm = SubmenuBuilder::new(app, APP_NAME).about(None).separator().hide().quit().build()?;
                menu = menu.item(&appm);
            } else {
                let filem = SubmenuBuilder::new(app, "File").item(&PredefinedMenuItem::quit(app, Some("Exit"))?).build()?;
                menu = menu.item(&filem);
            }
            let menu = menu.items(&[&edit, &tools]).build()?;
            app.set_menu(menu)?;
            app.on_menu_event(move |app, e| {
                let ctx = app.state::<Arc<server::Ctx>>().inner().clone();
                match e.id().as_ref() {
                    "setup_obs" => { let m = match obs_setup::run(&ctx) { Ok(m) => m, Err(e) => e }; say(app, &m); }
                    "inst_bs" => { let m = match installers::bibleshow(&ctx.root) { Ok(m) => m, Err(e) => e }; say(app, &m); }
                    "inst_ld" => { let m = match installers::lyricdisplay(&ctx.root) { Ok(m) => m, Err(e) => e }; say(app, &m); }
                    "open_data" => server::open_folder(&ctx.root),
                    "move_data" => change_root(app.clone(), ctx),
                    "open_manuals" => server::open_folder(&ctx.root.join("manuals")),
                    "reload" => { if let Some(w) = app.get_webview_window("main") { let _ = w.eval("location.reload()"); } }
                    // use this app as the remote for the app running on another computer (e.g. the Windows PC with vMix)
                    "remote" => { if let Some(w) = app.get_webview_window("main") { let _ = w.eval(&format!(
                        "(async()=>{{const ask=window.UI?((t,v)=>UI.prompt(t,v)):((t,v)=>prompt(t,v));\
                         const a=await ask('Address of the computer running {} (shown on its iPad / phone page), e.g. 192.168.0.23','');\
                         if(!a)return;const h=String(a).trim().replace(/^https?:\\/\\//,'').replace(/[:/].*$/,'');if(h)location.href='http://'+h+':{}/';}})()", APP_NAME, PORT)); } }
                    "ag_on" => {
                        if let Err(e) = agent::set(&ctx, APP_NAME, true) { say(app, &format!("Could not turn on agent mode: {}", e)); return; }
                        let ips = agent::lan_ips().iter().map(|a| a.to_string()).collect::<Vec<_>>().join(" or ");
                        say(app, &format!("Agent mode is on. In a few seconds this window closes and {} keeps running with only an icon in the {} (it also starts with this computer). On the other laptop: open {}, click \"This computer\" at the top and choose {}{}. PIN: {}. To get the window back: the icon > Turn off agent mode.",
                            APP_NAME, if cfg!(target_os = "macos") { "menu bar" } else { "taskbar tray (bottom right, maybe under ^)" }, APP_NAME, agent::computer_name(),
                            if ips.is_empty() { String::new() } else { format!(" ({})", ips) }, agent::ensure_pin(&ctx)));
                        let h = app.clone();
                        std::thread::spawn(move || { std::thread::sleep(std::time::Duration::from_secs(10)); h.restart(); });
                    }
                    "ag_off" => { let _ = agent::set(&ctx, APP_NAME, false); app.restart(); }
                    "ag_open" => { let _ = open_panel(app); }
                    "ag_quit" => app.exit(0),
                    "home" => { if let Some(w) = app.get_webview_window("main") { let _ = w.eval(&format!("location.href={}", serde_json::to_string(&panel_url()).unwrap())); } }
                    _ => {}
                }
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while running the app")
        .run(|app, e| {
            // the hidden feeder window would keep the app open: without agent mode, closing the panel quits the app as before
            if let RunEvent::WindowEvent { label, event: tauri::WindowEvent::Destroyed, .. } = &e {
                if label == "main" {
                    if let Some(ctx) = app.try_state::<Arc<server::Ctx>>() { if !agent::is_on(&ctx.conf) { app.exit(0); } }
                }
            }
            // agent mode: closing the panel window keeps the agent running (Quit is in the tray menu)
            if let RunEvent::ExitRequested { api, code: None, .. } = e {
                if let Some(ctx) = app.try_state::<Arc<server::Ctx>>() { if agent::is_on(&ctx.conf) { api.prevent_exit(); } }
            }
        });
}
