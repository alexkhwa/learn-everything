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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        // Opens source links in the user's normal web browser.
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![read_ratings, write_ratings, ratings_file_path]);

    // Remembers the window's size and position between launches (desktop only).
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_window_state::Builder::default().build());

    builder
        .run(tauri::generate_context!())
        .expect("error while running Learn Everything");
}
