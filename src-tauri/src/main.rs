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
            let root = dirs::document_dir().or_else(dirs::home_dir).unwrap_or_default().join("MGSDAC Livestream");
            sync::sync(&res, &root, env!("CARGO_PKG_VERSION"))?;
            let conf = app.path().app_local_data_dir()?;
            let ctx = Arc::new(server::Ctx::new(root.clone(), PORT, conf));
            let started = server::start(ctx.clone());
            app.manage(ctx);

            let url = if started.is_ok() { panel_url() } else {
                // the port is taken (the app is already open): show the running panel instead
                panel_url()
            };
            let win = WebviewWindowBuilder::new(app, "main", WebviewUrl::External(url.parse()?))
                .title("MGSDAC Livestream Control")
                .inner_size(1440.0, 900.0)
                .min_inner_size(380.0, 560.0)
                .build()?;
            let _ = win.maximize();

            let setup_obs = MenuItemBuilder::with_id("setup_obs", "Set up OBS scenes...").build(app)?;
            let open_data = MenuItemBuilder::with_id("open_data", "Open graphics folder").build(app)?;
            let open_manuals = MenuItemBuilder::with_id("open_manuals", "Open manuals").build(app)?;
            let reload = MenuItemBuilder::with_id("reload", "Reload panel").accelerator("CmdOrCtrl+R").build(app)?;
            let tools = SubmenuBuilder::new(app, "Tools").items(&[&setup_obs, &open_data, &open_manuals, &reload]).build()?;
            let edit = SubmenuBuilder::new(app, "Edit").undo().redo().separator().cut().copy().paste().select_all().build()?;
            let mut menu = MenuBuilder::new(app);
            if cfg!(target_os = "macos") {
                let appm = SubmenuBuilder::new(app, "MGSDAC Livestream").about(None).separator().hide().quit().build()?;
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
                    _ => {}
                }
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running the app");
}
