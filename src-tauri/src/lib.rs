#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        // Opens source links in the user's normal web browser.
        .plugin(tauri_plugin_opener::init());

    // Remembers the window's size and position between launches (desktop only).
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_window_state::Builder::default().build());

    builder
        .run(tauri::generate_context!())
        .expect("error while running Learn Everything");
}
