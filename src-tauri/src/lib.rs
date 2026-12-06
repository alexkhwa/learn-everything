use std::fs;
use std::path::PathBuf;
use tauri::Manager;

/// Lesson ratings are kept in ratings.json in the app's data folder
/// (on Windows: %APPDATA%\app.learneverything.desktop), so they survive
/// app updates and can be opened or copied by the user.
fn ratings_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("ratings.json"))
}

#[tauri::command]
fn read_ratings(app: tauri::AppHandle) -> Result<Option<String>, String> {
    match fs::read_to_string(ratings_path(&app)?) {
        Ok(text) => Ok(Some(text)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
fn write_ratings(app: tauri::AppHandle, contents: String) -> Result<(), String> {
    if contents.len() > 5 * 1024 * 1024 {
        return Err("ratings file too large".into());
    }
    serde_json::from_str::<serde_json::Value>(&contents).map_err(|e| format!("not valid JSON: {e}"))?;
    let path = ratings_path(&app)?;
    // If the existing file is damaged (not valid JSON), set it aside instead
    // of overwriting it, so earlier ratings can still be recovered by hand.
    if let Ok(existing) = fs::read_to_string(&path) {
        if serde_json::from_str::<serde_json::Value>(&existing).is_err() {
            let stamp = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|d| d.as_secs())
                .unwrap_or(0);
            let _ = fs::rename(&path, path.with_file_name(format!("ratings.damaged-{stamp}.json")));
        }
    }
    // Write to a temporary file first, then swap it in, so a crash mid-write
    // can't leave a half-written ratings file.
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, contents).map_err(|e| e.to_string())?;
    fs::rename(&tmp, &path).map_err(|e| e.to_string())
}

#[tauri::command]
fn ratings_file_path(app: tauri::AppHandle) -> Result<String, String> {
    Ok(ratings_path(&app)?.display().to_string())
}

/// Downloaded content (manifest, day files, topic catalogue) is kept in a
/// "cache" folder in the app's data folder for offline reading. Keys are
/// plain file names, checked so they can't point outside that folder.
fn store_path(app: &tauri::AppHandle, key: &str) -> Result<PathBuf, String> {
    let valid = !key.is_empty()
        && key.len() <= 100
        && !key.starts_with('.')
        && key.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || matches!(c, '-' | '_' | '.'));
    if !valid {
        return Err(format!("invalid store key: {key}"));
    }
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?.join("cache");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join(key))
}

#[tauri::command]
fn read_store(app: tauri::AppHandle, key: String) -> Result<Option<String>, String> {
    match fs::read_to_string(store_path(&app, &key)?) {
        Ok(text) => Ok(Some(text)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
fn write_store(app: tauri::AppHandle, key: String, contents: String) -> Result<(), String> {
    if contents.len() > 10 * 1024 * 1024 {
        return Err("too large to store".into());
    }
    let path = store_path(&app, &key)?;
    let tmp = path.with_extension("tmp");
    fs::write(&tmp, contents).map_err(|e| e.to_string())?;
    fs::rename(&tmp, &path).map_err(|e| e.to_string())
}

#[tauri::command]
fn remove_store(app: tauri::AppHandle, key: String) -> Result<(), String> {
    match fs::remove_file(store_path(&app, &key)?) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

/// The window's own background (what shows before the page has drawn) should
/// match the app's colours: white, or near-black in dark mode. The page tells
/// us which one it is using; it is remembered in the cache folder and applied
/// on the next launch as soon as the window exists.
const LIGHT_BG: tauri::window::Color = tauri::window::Color(255, 255, 255, 255);
const DARK_BG: tauri::window::Color = tauri::window::Color(17, 19, 24, 255);

fn background(dark: bool) -> tauri::window::Color {
    if dark { DARK_BG } else { LIGHT_BG }
}

#[tauri::command]
fn remember_window_color(app: tauri::AppHandle, window: tauri::WebviewWindow, dark: bool) -> Result<(), String> {
    window
        .set_background_color(Some(background(dark)))
        .map_err(|e| e.to_string())?;
    let path = store_path(&app, "window-color")?;
    fs::write(path, if dark { "dark" } else { "light" }).map_err(|e| e.to_string())
}

fn apply_remembered_window_color(app: &tauri::App) {
    let dark = store_path(&app.handle(), "window-color")
        .ok()
        .and_then(|p| fs::read_to_string(p).ok())
        .map(|t| t.trim() == "dark")
        .unwrap_or(false);
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.set_background_color(Some(background(dark)));
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        // Opens source links in the user's normal web browser.
        .plugin(tauri_plugin_opener::init())
        // Fetches the World Today news feeds. Only the hosts listed in
        // capabilities/default.json (the same as web/news-sources.js) are allowed.
        .plugin(tauri_plugin_http::init())
        .invoke_handler(tauri::generate_handler![
            read_ratings,
            write_ratings,
            ratings_file_path,
            read_store,
            write_store,
            remove_store,
            remember_window_color
        ])
        .setup(|app| {
            apply_remembered_window_color(app);
            Ok(())
        });

    // Remembers the window's size and position between launches (desktop only).
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_window_state::Builder::default().build());

    builder
        .run(tauri::generate_context!())
        .expect("error while running Learn Everything");
}
