//! UP2 (0.5.1) : mises à jour au lancement, cœur Rust (rien de visible à cette étape).
//!
//! Décisions U1 à U5 d'EsyrisX et 1 à 13 de `docs/MISES-A-JOUR-ETUDE.md`, toutes
//! acceptées le 30/12/2026. Ce module n'agit que sur demande du front, après l'accord
//! de l'utilisateur (U1) : rien n'est envoyé tant que `update_check` n'a pas été
//! appelée, et le front ne l'appelle qu'avec le choix de l'utilisateur (étape 3).
//!
//! - **Une vérification par lancement** (U2) : la première réponse est gardée ; un
//!   second appel la redonne sans rien envoyer. Attente de 15 s au plus (décision 8),
//!   aucune nouvelle tentative ; une erreur (hors ligne, réponse invalide, signature
//!   fausse...) donne `Failed`, que le front n'affiche pas : journal seulement.
//! - **Prévenir seulement** (U3) : la version annoncée et la page de sa release, sans
//!   téléchargement.
//! - **Automatiquement** (U4) : téléchargement en fond, **signature vérifiée** par le
//!   module (minisign, clé publique de `tauri.conf.json`, signature liée à la version :
//!   `requireSignedVersion`), puis `Ready`. L'installation n'a lieu que sur
//!   `update_install`, que le front n'appelle qu'après un clic et après les questions
//!   de fermeture (décision 13, règle 5).
//! - **Format installé** (U5, décision 5) : seuls l'installateur NSIS (y compris par
//!   winget, qui lance le même `setup.exe`), l'AppImage et l'application macOS se
//!   mettent à jour eux-mêmes ; `.deb`, `.rpm` (y compris le paquet AUR `celvrite-bin`,
//!   fait à partir du `.deb`), paquet pacman, MSI et binaire non empaqueté se
//!   contentent de prévenir.
//!
//! Requêtes envoyées (chapitre 4 de l'étude, vérifié par les tests) : `GET` de
//! `latest.json`, puis, en mise à jour automatique seulement, `GET` de l'installateur ;
//! en-têtes `User-Agent: tauri-plugin-updater/…` et `Accept` seulement.
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::utils::config::BundleType;
use tauri::{AppHandle, Manager, Runtime};
use tauri_plugin_updater::{Update, UpdaterExt};

/// Attente maximale de la vérification (décision 8).
pub const CHECK_TIMEOUT: Duration = Duration::from_secs(15);

/// Attente maximale du téléchargement d'un installateur (environ 90 Mo pour
/// l'AppImage) : bien plus longue que la vérification.
pub const DOWNLOAD_TIMEOUT: Duration = Duration::from_secs(15 * 60);

/// Page d'une release, ouverte par le bandeau « Celvrite X.Y.Z est disponible » (U3).
const RELEASE_PAGE: &str = "https://github.com/EsyrisX/Celvrite/releases/tag/v";

/// Choix de l'utilisateur transmis par le front (« Ne jamais vérifier » : le front
/// n'appelle rien).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum UpdateMode {
    Auto,
    Notify,
}

/// Pourquoi ce format installé ne se met pas à jour lui-même (le front l'explique).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum NotifyReason {
    /// `.deb`, `.rpm`, paquet pacman (AUR) : le gestionnaire de paquets reste maître (U5).
    SystemPackage,
    /// MSI : droits d'administrateur et deux langues (décision 5).
    Msi,
    /// Binaire non empaqueté (compilé à la main, développement) : format inconnu.
    Unknown,
}

/// Ce que peut faire ce format installé.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum InstallKind {
    SelfUpdate,
    NotifyOnly(NotifyReason),
}

/// Format installé, lu dans le binaire (marqué par `tauri build` pour chaque paquet :
/// « Patching … with bundle type information »). Fonction pure : testée cas par cas.
pub fn install_kind(bundle: Option<BundleType>) -> InstallKind {
    match bundle {
        // winget installe le même setup.exe (NSIS) : mise à jour automatique possible.
        Some(BundleType::Nsis | BundleType::AppImage | BundleType::App | BundleType::Dmg) => {
            InstallKind::SelfUpdate
        }
        Some(BundleType::Msi) => InstallKind::NotifyOnly(NotifyReason::Msi),
        // AUR `celvrite-bin` reprend le binaire du `.deb`, donc marqué « deb ».
        Some(BundleType::Deb | BundleType::Rpm | BundleType::Pacman) => {
            InstallKind::NotifyOnly(NotifyReason::SystemPackage)
        }
        _ => InstallKind::NotifyOnly(NotifyReason::Unknown),
    }
}

/// UR1 (0.5.1, étape 4) : clé de `latest.json` lue pour un format qui prévient
/// seulement et n'a pas d'entrée à lui. Le module cherche `{os}-{arch}-msi` puis
/// `{os}-{arch}` pour un MSI (`{os}-{arch}` pour un binaire non empaqueté) ; aucune
/// n'existe (décision 5 : pas de MSI dans le manifeste), et la vérification échouait.
/// On lit alors l'entrée du format qui se met à jour sur ce système, pour la version
/// seulement : rien n'est téléchargé en « prévenir seulement ». Les paquets du système
/// gardent leur propre entrée (décision 6).
pub fn notify_target(kind: InstallKind) -> Option<String> {
    match kind {
        InstallKind::NotifyOnly(NotifyReason::Msi | NotifyReason::Unknown) => {
            let arch = std::env::consts::ARCH;
            Some(match std::env::consts::OS {
                "windows" => format!("windows-{arch}-nsis"),
                "macos" => format!("darwin-{arch}"),
                _ => format!("linux-{arch}-appimage"),
            })
        }
        InstallKind::NotifyOnly(NotifyReason::SystemPackage) | InstallKind::SelfUpdate => None,
    }
}

/// Format de ce Celvrite.
pub fn current_install_kind() -> InstallKind {
    install_kind(tauri::utils::platform::bundle_type())
}

/// Réponse de `update_check`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum UpdateStatus {
    /// Aucune version plus récente.
    UpToDate,
    /// Une version plus récente existe ; rien n'est téléchargé (« prévenir seulement »,
    /// ou format qui ne se met pas à jour lui-même : `notifyReason`).
    Available {
        version: String,
        page: String,
        notify_reason: Option<NotifyReason>,
    },
    /// Téléchargée, signature vérifiée : prête à installer sur un clic (U4).
    Ready { version: String, page: String },
    /// Vérification ou téléchargement impossible : rien à afficher (U2).
    Failed,
}

/// Réponse de `update_install` quand l'installation n'a pas eu lieu (si elle réussit,
/// Celvrite redémarre et ne répond pas).
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum UpdateInstallOutcome {
    /// Aucune mise à jour téléchargée et vérifiée à ce lancement.
    NotReady,
    /// Installation impossible (fichier non remplaçable, droits refusés...) : le
    /// front le dit et propose la page de la release (décision 11). Celvrite continue.
    Failed { detail: String },
}

/// Mise à jour téléchargée et vérifiée, en attente du clic.
struct Ready {
    update: Update,
    bytes: Vec<u8>,
}

#[derive(Default)]
struct Inner {
    /// Réponse de la vérification de ce lancement (U2 : une seule).
    status: Option<UpdateStatus>,
    ready: Option<Ready>,
}

/// État des mises à jour (géré par Tauri). Verrou asynchrone : un second appel pendant
/// la vérification attend sa fin, puis reçoit la même réponse.
#[derive(Default)]
pub struct UpdateState {
    inner: tauri::async_runtime::Mutex<Inner>,
}

/// Une vérification par lancement : la première réponse est gardée.
pub async fn check_once<R: Runtime>(
    app: &AppHandle<R>,
    state: &UpdateState,
    mode: UpdateMode,
    kind: InstallKind,
    timeout: Duration,
) -> UpdateStatus {
    let mut inner = state.inner.lock().await;
    if let Some(status) = &inner.status {
        log::info!("mise à jour : déjà vérifiée à ce lancement, rien n'est envoyé");
        return status.clone();
    }
    let (status, ready) = check(app, mode, kind, timeout).await;
    inner.status = Some(status.clone());
    inner.ready = ready;
    status
}

async fn check<R: Runtime>(
    app: &AppHandle<R>,
    mode: UpdateMode,
    kind: InstallKind,
    timeout: Duration,
) -> (UpdateStatus, Option<Ready>) {
    let handle = app.clone();
    let mut builder = app.updater_builder().timeout(timeout);
    if let Some(target) = notify_target(kind) {
        builder = builder.target(target);
    }
    let updater = match builder
        // Windows : le module arrête Celvrite (`exit(0)`) juste après avoir lancé
        // l'installateur ; la session de récupération est close comme à une fermeture
        // normale (les questions de fermeture ont déjà eu lieu, décision 13).
        .on_before_exit(move || end_recovery_session(&handle))
        .build()
    {
        Ok(updater) => updater,
        Err(error) => {
            log::warn!("mise à jour : module indisponible ({error})");
            return (UpdateStatus::Failed, None);
        }
    };
    log::info!("mise à jour : vérification ({mode:?}, {kind:?})");
    let mut update = match updater.check().await {
        Ok(None) => {
            log::info!("mise à jour : aucune version plus récente");
            return (UpdateStatus::UpToDate, None);
        }
        Ok(Some(update)) => update,
        Err(error) => {
            log::warn!("mise à jour : vérification impossible ({error})");
            return (UpdateStatus::Failed, None);
        }
    };
    // La version vient du manifeste, lu comme semver par le module : ses caractères
    // sont sûrs dans une adresse.
    let version = update.version.clone();
    let page = format!("{RELEASE_PAGE}{version}");
    let notify_reason = match kind {
        InstallKind::NotifyOnly(reason) => Some(reason),
        InstallKind::SelfUpdate => None,
    };
    if mode == UpdateMode::Notify || notify_reason.is_some() {
        log::info!("mise à jour : {version} disponible (prévenir seulement)");
        return (
            UpdateStatus::Available {
                version,
                page,
                notify_reason,
            },
            None,
        );
    }
    update.timeout = Some(DOWNLOAD_TIMEOUT);
    match update.download(|_, _| {}, || {}).await {
        Ok(bytes) => {
            log::info!(
                "mise à jour : {version} téléchargée, signature vérifiée ({} octets)",
                bytes.len()
            );
            (
                UpdateStatus::Ready { version, page },
                Some(Ready { update, bytes }),
            )
        }
        Err(error) => {
            log::warn!("mise à jour : téléchargement refusé ({error})");
            (UpdateStatus::Failed, None)
        }
    }
}

/// Installe la mise à jour prête, puis redémarre Celvrite. À n'appeler qu'après le clic
/// et les questions de fermeture (décision 13) : sous Windows, le module arrête
/// l'application sans rien demander.
pub async fn install<R: Runtime>(app: &AppHandle<R>, state: &UpdateState) -> UpdateInstallOutcome {
    let mut inner = state.inner.lock().await;
    let Some(ready) = inner.ready.take() else {
        log::warn!("mise à jour : installation demandée sans mise à jour prête");
        return UpdateInstallOutcome::NotReady;
    };
    log::info!("mise à jour : installation de {}", ready.update.version);
    match ready.update.install(&ready.bytes) {
        // Linux (AppImage) et macOS : fichiers remplacés, redémarrage par Celvrite.
        // Windows : l'installateur est lancé et l'application déjà arrêtée.
        Ok(()) => {
            end_recovery_session(app);
            app.restart()
        }
        Err(error) => {
            log::warn!("mise à jour : installation impossible ({error})");
            let detail = error.to_string();
            // Gardée : l'utilisateur peut réessayer, ou passer par la page de la release.
            inner.ready = Some(ready);
            UpdateInstallOutcome::Failed { detail }
        }
    }
}

/// UF1 (0.5.1) : page de la release annoncée à ce lancement (« disponible » ou
/// « prête ») ; `None` si rien n'a été annoncé. Le front n'envoie aucune adresse :
/// seule celle-ci peut être ouverte.
pub async fn announced_page(state: &UpdateState) -> Option<String> {
    let inner = state.inner.lock().await;
    match &inner.status {
        Some(UpdateStatus::Available { page, .. } | UpdateStatus::Ready { page, .. }) => {
            Some(page.clone())
        }
        _ => None,
    }
}

/// Adresse d'une page de release de Celvrite (`RELEASE_PAGE` suivi d'une version), et
/// rien d'autre : dernière garde avant de la passer à un programme du système.
pub fn is_release_page(url: &str) -> bool {
    url.strip_prefix(RELEASE_PAGE).is_some_and(|version| {
        !version.is_empty()
            && version.len() <= 64
            && version
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '+'))
    })
}

/// Variables posées par l'AppImage pour ses propres bibliothèques (GTK, GIO) : passées
/// au navigateur, elles peuvent l'empêcher de démarrer. Retirées pour lui seulement.
#[cfg(not(any(target_os = "windows", target_os = "macos")))]
const APPIMAGE_ENV: &[&str] = &[
    "LD_LIBRARY_PATH",
    "LD_PRELOAD",
    "GTK_PATH",
    "GTK_EXE_PREFIX",
    "GTK_DATA_PREFIX",
    "GTK_IM_MODULE_FILE",
    "GDK_PIXBUF_MODULE_FILE",
    "GIO_MODULE_DIR",
    "GIO_EXTRA_MODULES",
    "GSETTINGS_SCHEMA_DIR",
    "GI_TYPELIB_PATH",
];

/// Programme du système qui ouvre une adresse dans le navigateur par défaut. Chemins
/// absolus quand ils sont fixes : rien n'est cherché dans le dossier de Celvrite.
fn browser_command(url: &str, appimage: bool) -> std::process::Command {
    #[cfg(target_os = "windows")]
    let mut command = {
        let _ = appimage;
        let root = std::env::var_os("SystemRoot").unwrap_or_else(|| "C:\\Windows".into());
        std::process::Command::new(std::path::Path::new(&root).join("explorer.exe"))
    };
    #[cfg(target_os = "macos")]
    let mut command = {
        let _ = appimage;
        std::process::Command::new("/usr/bin/open")
    };
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    let mut command = {
        let mut command = std::process::Command::new("xdg-open");
        if appimage {
            for name in APPIMAGE_ENV {
                command.env_remove(name);
            }
        }
        command
    };
    command.arg(url);
    command
}

/// UF1 (0.5.1) : ouvre la page de la release dans le navigateur (décision 11, U3),
/// sur un clic. `false` si l'adresse est refusée ou si le programme ne démarre pas :
/// le front affiche alors l'adresse.
pub fn open_in_browser(url: &str) -> bool {
    if !is_release_page(url) {
        log::warn!("mise à jour : adresse refusée pour le navigateur");
        return false;
    }
    let appimage = std::env::var_os("APPIMAGE").is_some();
    let spawned = browser_command(url, appimage)
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .spawn();
    match spawned {
        Ok(mut child) => {
            // Attendu à part (pas de processus zombie) ; son code de sortie n'est pas
            // fiable (explorer.exe rend 1 même quand la page s'ouvre).
            std::thread::spawn(move || {
                let _ = child.wait();
            });
            log::info!("mise à jour : page de la release ouverte");
            true
        }
        Err(error) => {
            log::warn!("mise à jour : navigateur non lancé ({error})");
            false
        }
    }
}

/// Fin de session de récupération, comme `RunEvent::Exit` (`lib.rs`) : un arrêt par le
/// module de mise à jour ne passe pas par cet événement.
fn end_recovery_session<R: Runtime>(app: &AppHandle<R>) {
    if let Some(store) = app.try_state::<crate::recovery::RecoveryStore>() {
        store.end_session();
        log::info!("récupération : session terminée avant la mise à jour");
    }
}

#[cfg(test)]
mod tests {
    //! Le module contre un serveur HTTP local (127.0.0.1, port choisi par le système),
    //! avec une clé minisign créée pendant le test : jamais de réseau ni de vraie clé.
    use super::*;
    use base64::Engine;
    use std::collections::HashMap;
    use std::io::{BufRead, BufReader, Write};
    use std::net::TcpListener;
    use std::sync::{Arc, Mutex};
    use std::time::Instant;

    /// Réponse du serveur pour un chemin : corps et délai avant de répondre.
    #[derive(Clone)]
    struct Route {
        body: Vec<u8>,
        delay: Duration,
    }

    /// Serveur local : note chaque requête (ligne et en-têtes, en minuscules) et répond
    /// selon le chemin, une requête par connexion (`Connection: close`).
    struct Server {
        port: u16,
        requests: Arc<Mutex<Vec<Vec<String>>>>,
    }

    impl Server {
        fn start(routes: HashMap<String, Route>) -> Self {
            let listener = TcpListener::bind("127.0.0.1:0").unwrap();
            let port = listener.local_addr().unwrap().port();
            let requests = Arc::new(Mutex::new(Vec::new()));
            let log = Arc::clone(&requests);
            std::thread::spawn(move || {
                for connection in listener.incoming() {
                    let Ok(mut connection) = connection else {
                        continue;
                    };
                    let routes = routes.clone();
                    let log = Arc::clone(&log);
                    std::thread::spawn(move || {
                        let mut reader = BufReader::new(connection.try_clone().unwrap());
                        let mut lines = Vec::new();
                        loop {
                            let mut line = String::new();
                            if reader.read_line(&mut line).unwrap_or(0) == 0 {
                                break;
                            }
                            let line = line.trim_end().to_string();
                            if line.is_empty() {
                                break;
                            }
                            lines.push(if lines.is_empty() {
                                line
                            } else {
                                line.to_lowercase()
                            });
                        }
                        let path = lines
                            .first()
                            .and_then(|l| l.split(' ').nth(1))
                            .unwrap_or("")
                            .to_string();
                        log.lock().unwrap().push(lines);
                        let response = match routes.get(&path) {
                            Some(route) => {
                                std::thread::sleep(route.delay);
                                let mut head = format!(
                                    "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                                    route.body.len()
                                )
                                .into_bytes();
                                head.extend_from_slice(&route.body);
                                head
                            }
                            None => b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".to_vec(),
                        };
                        let _ = connection.write_all(&response);
                    });
                }
            });
            Self { port, requests }
        }

        fn url(&self, path: &str) -> String {
            format!("http://127.0.0.1:{}{path}", self.port)
        }

        fn requests(&self) -> Vec<Vec<String>> {
            self.requests.lock().unwrap().clone()
        }
    }

    /// Clé de test : (clé publique au format de `tauri.conf.json`, paire de clés).
    fn test_key() -> (String, minisign::KeyPair) {
        let pair = minisign::KeyPair::generate_unencrypted_keypair(minisign::KeyAlgorithm::Ed25519)
            .unwrap();
        let public = pair.pk.to_box().unwrap().into_string();
        (
            base64::engine::general_purpose::STANDARD.encode(public),
            pair,
        )
    }

    /// Signature au format de `tauri signer sign --app-version` (base64 du `.sig`).
    fn sign(pair: &minisign::KeyPair, data: &[u8], version: &str) -> String {
        let trusted = format!("timestamp:1798600000\tfile:Celvrite-essai\tversion:{version}");
        let signature = minisign::sign(Some(&pair.pk), &pair.sk, data, Some(&trusted), None)
            .unwrap()
            .into_string();
        base64::engine::general_purpose::STANDARD.encode(signature)
    }

    /// Clé de plateforme cherchée par le module pour un binaire non empaqueté.
    fn platform_key() -> String {
        let os = match std::env::consts::OS {
            "macos" => "darwin",
            other => other,
        };
        format!("{os}-{}", std::env::consts::ARCH)
    }

    fn manifest(server_port: u16, version: &str, file: &str, signature: &str) -> Vec<u8> {
        serde_json::json!({
            "version": version,
            "pub_date": "2026-12-30T08:00:00Z",
            "platforms": {
                platform_key(): {
                    "url": format!("http://127.0.0.1:{server_port}{file}"),
                    "signature": signature,
                }
            }
        })
        .to_string()
        .into_bytes()
    }

    /// Application simulée en 0.5.1, module configuré sur le serveur local.
    fn app(pubkey: &str, endpoint: &str) -> tauri::App<tauri::test::MockRuntime> {
        let mut context = tauri::test::mock_context(tauri::test::noop_assets());
        context.package_info_mut().version = "0.5.1".parse().unwrap();
        context.config_mut().plugins.0.insert(
            "updater".into(),
            serde_json::json!({
                "pubkey": pubkey,
                "endpoints": [endpoint],
                // Seulement pour le serveur local du test, en http.
                "dangerousInsecureTransportProtocol": true,
                "requireSignedVersion": true,
            }),
        );
        tauri::test::mock_builder()
            .plugin(tauri_plugin_updater::Builder::new().build())
            .build(context)
            .unwrap()
    }

    /// Une fausse mise à jour publiée sur deux serveurs locaux : le manifeste, et le
    /// fichier (le manifeste doit connaître le port du serveur de fichiers).
    struct Published {
        manifest: Server,
        files: Server,
        pubkey: String,
        payload: Vec<u8>,
    }

    impl Published {
        /// Requêtes reçues : (manifeste, fichiers).
        fn requests(&self) -> (Vec<Vec<String>>, Vec<Vec<String>>) {
            (self.manifest.requests(), self.files.requests())
        }
    }

    /// Publie un fichier signé pour `signed_for`, annoncé en `announced` ; `tamper`
    /// change un octet du fichier servi après signature ; `delay` retarde le manifeste.
    fn publish(announced: &str, signed_for: &str, tamper: bool, delay: Duration) -> Published {
        let (pubkey, pair) = test_key();
        let payload: Vec<u8> = (0..50_000u32).map(|i| (i % 251) as u8).collect();
        let signature = sign(&pair, &payload, signed_for);
        let mut served = payload.clone();
        if tamper {
            served[1000] ^= 0xff;
        }
        let files = Server::start(HashMap::from([(
            "/Celvrite-essai".to_string(),
            Route {
                body: served,
                delay: Duration::ZERO,
            },
        )]));
        let manifest = Server::start(HashMap::from([(
            "/latest.json".to_string(),
            Route {
                body: manifest(files.port, announced, "/Celvrite-essai", &signature),
                delay,
            },
        )]));
        Published {
            manifest,
            files,
            pubkey,
            payload,
        }
    }

    fn run(
        published: &Published,
        mode: UpdateMode,
        kind: InstallKind,
        timeout: Duration,
    ) -> (
        UpdateStatus,
        tauri::App<tauri::test::MockRuntime>,
        UpdateState,
    ) {
        let app = app(&published.pubkey, &published.manifest.url("/latest.json"));
        let state = UpdateState::default();
        let status =
            tauri::async_runtime::block_on(check_once(app.handle(), &state, mode, kind, timeout));
        (status, app, state)
    }

    const PAGE: &str = "https://github.com/EsyrisX/Celvrite/releases/tag/v0.5.2";

    #[test]
    fn format_installe_u5_decision_5_winget_et_aur() {
        use BundleType::*;
        let cases = [
            (Some(Nsis), InstallKind::SelfUpdate), // setup.exe, et winget
            (Some(AppImage), InstallKind::SelfUpdate),
            (Some(App), InstallKind::SelfUpdate),
            (Some(Dmg), InstallKind::SelfUpdate),
            (Some(Msi), InstallKind::NotifyOnly(NotifyReason::Msi)),
            // .deb, et AUR celvrite-bin (binaire du .deb, marqué « deb »)
            (
                Some(Deb),
                InstallKind::NotifyOnly(NotifyReason::SystemPackage),
            ),
            (
                Some(Rpm),
                InstallKind::NotifyOnly(NotifyReason::SystemPackage),
            ),
            (
                Some(Pacman),
                InstallKind::NotifyOnly(NotifyReason::SystemPackage),
            ),
            (None, InstallKind::NotifyOnly(NotifyReason::Unknown)),
        ];
        for (bundle, expected) in cases {
            assert_eq!(install_kind(bundle.clone()), expected, "{bundle:?}");
        }
        // Binaire des tests : non empaqueté (sauf macOS, où Tauri répond « App »).
        if !cfg!(target_os = "macos") {
            assert_eq!(
                current_install_kind(),
                InstallKind::NotifyOnly(NotifyReason::Unknown)
            );
        }
    }

    #[test]
    fn trouvee_telechargee_signature_verifiee_requetes_minimales() {
        let published = publish("0.5.2", "0.5.2", false, Duration::ZERO);
        let (status, _app, state) = run(
            &published,
            UpdateMode::Auto,
            InstallKind::SelfUpdate,
            CHECK_TIMEOUT,
        );
        assert_eq!(
            status,
            UpdateStatus::Ready {
                version: "0.5.2".into(),
                page: PAGE.into()
            }
        );
        let inner = tauri::async_runtime::block_on(state.inner.lock());
        assert_eq!(
            inner.ready.as_ref().map(|r| r.bytes.as_slice()),
            Some(published.payload.as_slice())
        );
        drop(inner);
        let (manifest, files) = published.requests();
        // Exactement deux requêtes, sans paramètre ni en-tête en plus (chapitre 4).
        assert_eq!(manifest.len(), 1);
        assert_eq!(manifest[0][0], "GET /latest.json HTTP/1.1");
        assert_eq!(files.len(), 1);
        assert_eq!(files[0][0], "GET /Celvrite-essai HTTP/1.1");
        for (request, accept) in [
            (&manifest[0], "accept: application/json"),
            (&files[0], "accept: application/octet-stream"),
        ] {
            let mut headers: Vec<&str> = request[1..]
                .iter()
                .map(|h| h.split(':').next().unwrap())
                .collect();
            headers.sort_unstable();
            assert_eq!(headers, ["accept", "host", "user-agent"], "{request:?}");
            assert!(request.contains(&accept.to_string()), "{request:?}");
            assert!(
                request.contains(&"user-agent: tauri-plugin-updater/2.14.1".to_string()),
                "{request:?}"
            );
        }
    }

    #[test]
    fn prevenir_seulement_aucun_telechargement() {
        let published = publish("0.5.2", "0.5.2", false, Duration::ZERO);
        let (status, ..) = run(
            &published,
            UpdateMode::Notify,
            InstallKind::SelfUpdate,
            CHECK_TIMEOUT,
        );
        assert_eq!(
            status,
            UpdateStatus::Available {
                version: "0.5.2".into(),
                page: PAGE.into(),
                notify_reason: None
            }
        );
        let (manifest, files) = published.requests();
        assert_eq!((manifest.len(), files.len()), (1, 0));
    }

    #[test]
    fn format_qui_previent_seulement_meme_en_automatique() {
        // UR1 (0.5.1, étape 4) : modifié. Ce manifeste n'a que la clé générique
        // `{os}-{arch}` (celle d'un binaire de test non empaqueté) ; le MSI et le format
        // inconnu lisent désormais l'entrée du format qui se met à jour (`notify_target`),
        // vérifiés sur un manifeste comme `latest.json` dans
        // `msi_et_inconnu_previennent_sans_entree_a_eux_dans_le_manifeste`.
        {
            let reason = NotifyReason::SystemPackage;
            let published = publish("0.5.2", "0.5.2", false, Duration::ZERO);
            let (status, ..) = run(
                &published,
                UpdateMode::Auto,
                InstallKind::NotifyOnly(reason),
                CHECK_TIMEOUT,
            );
            assert_eq!(
                status,
                UpdateStatus::Available {
                    version: "0.5.2".into(),
                    page: PAGE.into(),
                    notify_reason: Some(reason)
                }
            );
            assert_eq!(
                published.requests().1.len(),
                0,
                "{reason:?} : rien téléchargé"
            );
        }
    }

    /// UR1 (0.5.1, étape 4) : manifeste qui a les seules clés de `latest.json` (chapitre
    /// 3.2 de l'étude : NSIS, AppImage, .deb, .rpm, macOS ; pas de MSI, décision 5).
    fn release_shaped(port: u16, version: &str, file: &str, signature: &str) -> Vec<u8> {
        let entry = serde_json::json!({
            "url": format!("http://127.0.0.1:{port}{file}"),
            "signature": signature,
        });
        let platforms: serde_json::Map<_, _> = [
            "windows-x86_64-nsis",
            "linux-x86_64-appimage",
            "linux-x86_64-deb",
            "linux-x86_64-rpm",
            "darwin-x86_64",
            "darwin-aarch64",
        ]
        .into_iter()
        .map(|key| (key.to_string(), entry.clone()))
        .collect();
        serde_json::json!({ "version": version, "platforms": platforms })
            .to_string()
            .into_bytes()
    }

    #[test]
    fn msi_et_inconnu_previennent_sans_entree_a_eux_dans_le_manifeste() {
        // Bug relevé à l'étape 4 : le module cherche `windows-x86_64-msi` puis
        // `windows-x86_64` pour un MSI (`linux-x86_64` pour un binaire non empaqueté) ;
        // `latest.json` n'en a pas, la vérification échouait en silence et l'utilisateur
        // du MSI n'était jamais prévenu (décision 5 : prévenir seulement).
        for reason in [NotifyReason::Msi, NotifyReason::Unknown] {
            let (pubkey, pair) = test_key();
            let signature = sign(&pair, b"installateur", "0.5.2");
            let files = Server::start(HashMap::new());
            let manifest = Server::start(HashMap::from([(
                "/latest.json".to_string(),
                Route {
                    body: release_shaped(files.port, "0.5.2", "/x", &signature),
                    delay: Duration::ZERO,
                },
            )]));
            let app = app(&pubkey, &manifest.url("/latest.json"));
            let state = UpdateState::default();
            let status = tauri::async_runtime::block_on(check_once(
                app.handle(),
                &state,
                UpdateMode::Auto,
                InstallKind::NotifyOnly(reason),
                CHECK_TIMEOUT,
            ));
            assert_eq!(
                status,
                UpdateStatus::Available {
                    version: "0.5.2".into(),
                    page: PAGE.into(),
                    notify_reason: Some(reason)
                },
                "{reason:?}"
            );
            assert!(files.requests().is_empty(), "{reason:?} : rien téléchargé");
        }
    }

    #[test]
    fn cible_de_repli_seulement_pour_msi_et_inconnu() {
        let own = notify_target(InstallKind::NotifyOnly(NotifyReason::Msi));
        assert_eq!(
            own,
            notify_target(InstallKind::NotifyOnly(NotifyReason::Unknown))
        );
        let expected = match std::env::consts::OS {
            "windows" => format!("windows-{}-nsis", std::env::consts::ARCH),
            "macos" => format!("darwin-{}", std::env::consts::ARCH),
            _ => format!("linux-{}-appimage", std::env::consts::ARCH),
        };
        assert_eq!(own, Some(expected));
        // Paquets du système : leur propre entrée (décision 6) ; mise à jour : la leur.
        assert_eq!(
            notify_target(InstallKind::NotifyOnly(NotifyReason::SystemPackage)),
            None
        );
        assert_eq!(notify_target(InstallKind::SelfUpdate), None);
    }

    #[test]
    fn fichier_falsifie_refuse() {
        let published = publish("0.5.2", "0.5.2", true, Duration::ZERO);
        let (status, _app, state) = run(
            &published,
            UpdateMode::Auto,
            InstallKind::SelfUpdate,
            CHECK_TIMEOUT,
        );
        assert_eq!(status, UpdateStatus::Failed);
        assert!(tauri::async_runtime::block_on(state.inner.lock())
            .ready
            .is_none());
    }

    #[test]
    fn version_mentie_refusee() {
        // Le manifeste annonce 0.5.3 ; le fichier a été signé pour 0.5.2.
        let published = publish("0.5.3", "0.5.2", false, Duration::ZERO);
        let (status, ..) = run(
            &published,
            UpdateMode::Auto,
            InstallKind::SelfUpdate,
            CHECK_TIMEOUT,
        );
        assert_eq!(status, UpdateStatus::Failed);
    }

    #[test]
    fn meme_version_rien() {
        let published = publish("0.5.1", "0.5.1", false, Duration::ZERO);
        let (status, ..) = run(
            &published,
            UpdateMode::Auto,
            InstallKind::SelfUpdate,
            CHECK_TIMEOUT,
        );
        assert_eq!(status, UpdateStatus::UpToDate);
        assert_eq!(published.requests().1.len(), 0);
    }

    #[test]
    fn hors_ligne_echec_silencieux() {
        let (pubkey, _) = test_key();
        // Port libéré juste avant : personne n'écoute.
        let port = TcpListener::bind("127.0.0.1:0")
            .unwrap()
            .local_addr()
            .unwrap()
            .port();
        let app = app(&pubkey, &format!("http://127.0.0.1:{port}/latest.json"));
        let state = UpdateState::default();
        let status = tauri::async_runtime::block_on(check_once(
            app.handle(),
            &state,
            UpdateMode::Auto,
            InstallKind::SelfUpdate,
            CHECK_TIMEOUT,
        ));
        assert_eq!(status, UpdateStatus::Failed);
    }

    #[test]
    fn delai_depasse_echec_sans_nouvelle_tentative() {
        let published = publish("0.5.2", "0.5.2", false, Duration::from_secs(3));
        let start = Instant::now();
        let (status, ..) = run(
            &published,
            UpdateMode::Auto,
            InstallKind::SelfUpdate,
            Duration::from_millis(500),
        );
        assert_eq!(status, UpdateStatus::Failed);
        assert!(
            start.elapsed() < Duration::from_secs(2),
            "{:?}",
            start.elapsed()
        );
        assert_eq!(published.requests().0.len(), 1, "aucune nouvelle tentative");
    }

    #[test]
    fn une_seule_verification_par_lancement() {
        let published = publish("0.5.2", "0.5.2", false, Duration::ZERO);
        let (first, app, state) = run(
            &published,
            UpdateMode::Notify,
            InstallKind::SelfUpdate,
            CHECK_TIMEOUT,
        );
        let second = tauri::async_runtime::block_on(check_once(
            app.handle(),
            &state,
            UpdateMode::Auto,
            InstallKind::SelfUpdate,
            CHECK_TIMEOUT,
        ));
        assert_eq!(first, second);
        let (manifest, files) = published.requests();
        assert_eq!(
            (manifest.len(), files.len()),
            (1, 0),
            "rien envoyé au second appel"
        );
    }

    #[test]
    fn installation_sans_mise_a_jour_prete() {
        let (pubkey, _) = test_key();
        let app = app(&pubkey, "http://127.0.0.1:9/latest.json");
        let state = UpdateState::default();
        assert_eq!(
            tauri::async_runtime::block_on(install(app.handle(), &state)),
            UpdateInstallOutcome::NotReady
        );
    }

    #[test]
    fn configuration_du_depot_lue_par_le_module() {
        let conf: serde_json::Value =
            serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        let updater = conf["plugins"]["updater"].clone();
        let config: tauri_plugin_updater::Config = serde_json::from_value(updater).unwrap();
        assert!(config.require_signed_version);
        assert_eq!(config.endpoints.len(), 1);
        assert_eq!(
            config.endpoints[0].as_str(),
            "https://github.com/EsyrisX/Celvrite/releases/latest/download/latest.json"
        );
    }

    #[test]
    fn seule_une_page_de_release_peut_etre_ouverte() {
        assert!(is_release_page(PAGE));
        assert!(is_release_page(&format!("{RELEASE_PAGE}1.0.0-beta.1+abc")));
        for refused in [
            "https://example.com/",
            RELEASE_PAGE,
            "https://github.com/EsyrisX/Celvrite/releases/tag/v0.5.2/../../x",
            "https://github.com/EsyrisX/Celvrite/releases/tag/v0.5.2?x=1",
            "https://github.com/EsyrisX/Celvrite/releases/tag/v0.5.2 --flag",
            "https://github.com/EsyrisX/Celvrite/releases/tag/v0.5.2\"&calc",
        ] {
            assert!(!is_release_page(refused), "{refused}");
            assert!(!open_in_browser(refused), "{refused}");
        }
        let long = format!("{RELEASE_PAGE}{}", "1".repeat(65));
        assert!(!is_release_page(&long));
    }

    #[test]
    fn page_annoncee_seulement_apres_une_annonce() {
        let state = UpdateState::default();
        let page = |state: &UpdateState| tauri::async_runtime::block_on(announced_page(state));
        assert_eq!(page(&state), None);
        for (status, expected) in [
            (UpdateStatus::UpToDate, None),
            (UpdateStatus::Failed, None),
            (
                UpdateStatus::Available {
                    version: "0.5.2".into(),
                    page: PAGE.into(),
                    notify_reason: None,
                },
                Some(PAGE.to_string()),
            ),
            (
                UpdateStatus::Ready {
                    version: "0.5.2".into(),
                    page: PAGE.into(),
                },
                Some(PAGE.to_string()),
            ),
        ] {
            tauri::async_runtime::block_on(state.inner.lock()).status = Some(status);
            assert_eq!(page(&state), expected);
        }
    }

    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    #[test]
    fn navigateur_linux_sans_les_variables_de_l_appimage() {
        let command = browser_command(PAGE, true);
        assert_eq!(command.get_program(), "xdg-open");
        assert_eq!(command.get_args().collect::<Vec<_>>(), [PAGE]);
        let removed: Vec<_> = command
            .get_envs()
            .filter(|(_, value)| value.is_none())
            .map(|(name, _)| name.to_string_lossy().into_owned())
            .collect();
        assert!(removed.contains(&"LD_LIBRARY_PATH".to_string()));
        assert_eq!(removed.len(), APPIMAGE_ENV.len());
        assert_eq!(browser_command(PAGE, false).get_envs().count(), 0);
    }

    #[test]
    fn statuts_serialises_comme_le_contrat() {
        let contract: serde_json::Value =
            serde_json::from_str(include_str!("../ipc-contract.json")).unwrap();
        let results = &contract["results"];
        let cases = [
            (UpdateStatus::UpToDate, "UpdateUpToDate"),
            (
                UpdateStatus::Available {
                    version: "0.5.2".into(),
                    page: PAGE.into(),
                    notify_reason: Some(NotifyReason::SystemPackage),
                },
                "UpdateAvailable",
            ),
            (
                UpdateStatus::Ready {
                    version: "0.5.2".into(),
                    page: PAGE.into(),
                },
                "UpdateReady",
            ),
            (UpdateStatus::Failed, "UpdateFailed"),
        ];
        for (status, name) in cases {
            assert_eq!(
                serde_json::to_value(status).unwrap(),
                results[name],
                "{name}"
            );
        }
        for (outcome, name) in [
            (UpdateInstallOutcome::NotReady, "UpdateInstallNotReady"),
            (
                UpdateInstallOutcome::Failed {
                    detail: "permission denied".into(),
                },
                "UpdateInstallFailed",
            ),
        ] {
            assert_eq!(
                serde_json::to_value(outcome).unwrap(),
                results[name],
                "{name}"
            );
        }
    }
}
