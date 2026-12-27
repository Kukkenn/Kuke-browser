fn main() {
    // Manifest sprawia, że każda komenda wymaga jawnego uprawnienia
    let manifest = tauri_build::AppManifest::new().commands(&[
        "navigate",
        "go_back",
        "go_forward",
        "reload",
        "set_menu_open",
        "new_tab",
        "open_page",
        "close_tab",
        "switch_tab",
        "minimize",
        "toggle_maximize",
        "close_window",
        "ui_ready",
        "zoom_step",
        "toggle_fullscreen",
        "print_page",
        "open_devtools",
        "clear_browsing_data",
        "find_in_page",
        "list_closed_tabs",
        "reopen_tab",
        "reader_mode",
        "shields_get",
        "shields_set",
    ]);
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(manifest))
        .expect("failed to run tauri-build");
}
