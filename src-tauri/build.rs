fn main() {
    // G1 (0.4.0) : sous Linux avec glibc, toute référence à `hypotf` (libm, version
    // GLIBC_2.35 depuis glibc 2.35) est renommée en `__wrap_hypotf`, défini en Rust pur
    // dans `src/glibc_compat.rs`. Les paquets restent compatibles avec glibc 2.34
    // (`scripts/check-glibc.sh`). Variables lues pour la cible, pas pour la machine
    // qui compile (compilation croisée).
    let os = std::env::var("CARGO_CFG_TARGET_OS").unwrap_or_default();
    let env = std::env::var("CARGO_CFG_TARGET_ENV").unwrap_or_default();
    if os == "linux" && env == "gnu" {
        println!("cargo:rustc-link-arg=-Wl,--wrap=hypotf");
    }
    tauri_build::build()
}
