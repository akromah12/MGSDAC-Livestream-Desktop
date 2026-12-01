// MGSDAC Livestream: the Melbourne-Ghana SDA livestream Control Panel as a desktop app (Windows and Mac).
// On start: copies the bundled graphics into Documents/MGSDAC Livestream (vMix / OBS load them from there and the
// panel saves rundowns, uploads and recordings there), starts the panel's local server and opens the panel window.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod obs_setup;
mod server;
mod sync;

use std::sync::Arc;
use tauri::menu::{MenuBuilder, MenuItemBuilder, PredefinedMenuItem, SubmenuBuilder};
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

// per-church settings (the ANZGAC app is the same code with its own values here)
const APP_NAME: &str = "MGSDAC Livestream";
const PORT: u16 = 8095;

fn panel_url() -> String { format!("http://127.0.0.1:{}/control/Control%20Panel.html", PORT) }

fn say(app: &tauri::AppHandle, msg: &str) {
    if let Some(w) = app.get_webview_window("main") {
        let m = serde_json::to_string(msg).unwrap();
        let _ = w.eval(&format!("window.UI ? UI.alert({m}) : alert({m})"));
    }
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let res = app.path().resource_dir()?.join("package");
            let root = dirs::document_dir().or_else(dirs::home_dir).unwrap_or_default().join(APP_NAME);
            sync::sync(&res, &root, env!("CARGO_PKG_VERSION"))?;
            let conf = app.path().app_local_data_dir()?;
            let ctx = Arc::new(server::Ctx::new(root.clone(), PORT, conf));
            let started = server::start(ctx.clone());
            app.manage(ctx);

            // if the port is taken (the app is already open) the window simply shows that running panel
            let _ = started;
            let url = panel_url();
            let win = WebviewWindowBuilder::new(app, "main", WebviewUrl::External(url.parse()?))
                .title(&format!("{} Control", APP_NAME))
                .inner_size(1440.0, 900.0)
                .min_inner_size(380.0, 560.0)
                .build()?;
            let _ = win.maximize();

            let setup_obs = MenuItemBuilder::with_id("setup_obs", "Set up OBS scenes...").build(app)?;
            let open_data = MenuItemBuilder::with_id("open_data", "Open graphics folder").build(app)?;
            let open_manuals = MenuItemBuilder::with_id("open_manuals", "Open manuals").build(app)?;
            let reload = MenuItemBuilder::with_id("reload", "Reload panel").accelerator("CmdOrCtrl+R").build(app)?;
            let remote = MenuItemBuilder::with_id("remote", "Control another computer...").build(app)?;
            let home = MenuItemBuilder::with_id("home", "Back to this computer").build(app)?;
            let tools = SubmenuBuilder::new(app, "Tools").items(&[&remote, &home]).separator().items(&[&setup_obs, &open_data, &open_manuals, &reload]).build()?;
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
                    "open_data" => server::open_folder(&ctx.root),
                    "open_manuals" => server::open_folder(&ctx.root.join("manuals")),
                    "reload" => { if let Some(w) = app.get_webview_window("main") { let _ = w.eval("location.reload()"); } }
                    // use this app as the remote for the app running on another computer (e.g. the Windows PC with vMix)
                    "remote" => { if let Some(w) = app.get_webview_window("main") { let _ = w.eval(&format!(
                        "(async()=>{{const ask=window.UI?((t,v)=>UI.prompt(t,v)):((t,v)=>prompt(t,v));\
                         const a=await ask('Address of the computer running {} (shown on its iPad / phone page), e.g. 192.168.0.23','');\
                         if(!a)return;const h=String(a).trim().replace(/^https?:\\/\\//,'').replace(/[:/].*$/,'');if(h)location.href='http://'+h+':{}/';}})()", APP_NAME, PORT)); } }
                    "home" => { if let Some(w) = app.get_webview_window("main") { let _ = w.eval(&format!("location.href={}", serde_json::to_string(&panel_url()).unwrap())); } }
                    _ => {}
                }
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running the app");
}
