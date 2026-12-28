//! Accès au disque.

#[cfg(test)]
use crate::document::LineEnding;
use crate::document::{self, DecodedText, Fingerprint, FingerprintBuilder};
use crate::error::{AppError, AppResult};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

/// Lit et décode un fichier texte UTF-8 (tests ; l'application utilise
/// [`read_document_known`], qui donne aussi l'empreinte).
#[cfg(test)]
pub fn read_document(path: &Path) -> AppResult<DecodedText> {
    let bytes = fs::read(path).map_err(|e| AppError::from_io(path, &e))?;
    document::decode(&bytes).map_err(|_| AppError::InvalidEncoding {
        path: path.display().to_string(),
    })
}

/// Lit et décode un fichier texte UTF-8, avec l'empreinte des octets lus (6.7).
/// L'empreinte vient des MÊMES octets que le texte : pas de seconde lecture qui
/// pourrait voir une autre version du fichier.
pub fn read_document_known(path: &Path) -> AppResult<(DecodedText, Fingerprint)> {
    let bytes = fs::read(path).map_err(|e| AppError::from_io(path, &e))?;
    let known = Fingerprint::of(&bytes);
    let text = document::decode(&bytes).map_err(|_| AppError::InvalidEncoding {
        path: path.display().to_string(),
    })?;
    Ok((text, known))
}

/// 0.4.0 : octets d'un fichier, tels quels (PMD : aucune conversion, `pmd_file.rs`
/// décide), et leur empreinte (6.7).
pub fn read_bytes_known(path: &Path) -> AppResult<(Vec<u8>, Fingerprint)> {
    let bytes = fs::read(path).map_err(|e| AppError::from_io(path, &e))?;
    let known = Fingerprint::of(&bytes);
    Ok((bytes, known))
}

/// Empreinte actuelle d'un fichier (6.7), lue par morceaux. `Ok(None)` : le
/// fichier n'existe pas (ou plus), ou ce n'est plus un fichier (dossier).
pub fn fingerprint_file(path: &Path) -> std::io::Result<Option<Fingerprint>> {
    use std::io::{ErrorKind, Read};
    // « Plus de fichier à ce chemin » : absent, ou un élément du chemin n'est plus un
    // dossier (Linux : `NotADirectory` ; Windows le signale déjà par `NotFound`).
    let gone =
        |e: &std::io::Error| matches!(e.kind(), ErrorKind::NotFound | ErrorKind::NotADirectory);
    // K3 : vérifier le type AVANT d'ouvrir. Sous Windows, `File::open` sur un dossier
    // échoue avec « Accès refusé » (il faudrait `FILE_FLAG_BACKUP_SEMANTICS`) : le
    // dossier passerait pour un fichier illisible au lieu d'un document disparu. Sous
    // Unix, ouvrir un tube nommé (FIFO) bloquerait le fil de surveillance.
    match fs::metadata(path) {
        Ok(meta) if meta.is_file() => {}
        Ok(_) => return Ok(None),
        Err(e) if gone(&e) => return Ok(None),
        Err(e) => return Err(e),
    }
    let mut file = match fs::File::open(path) {
        Ok(file) => file,
        Err(e) if gone(&e) => return Ok(None),
        Err(e) => return Err(e),
    };
    // Le chemin a pu changer entre les deux appels (remplacé par un dossier sous
    // Unix, où l'ouverture réussit) : on revérifie ce qui a été ouvert.
    if !file.metadata()?.is_file() {
        return Ok(None);
    }
    let mut builder = FingerprintBuilder::default();
    let mut buffer = vec![0u8; 64 * 1024];
    loop {
        let read = file.read(&mut buffer)?;
        if read == 0 {
            break;
        }
        builder.update(&buffer[..read]);
    }
    Ok(Some(builder.finish()))
}

/// Encode puis écrit un document de façon atomique (tests ; l'application encode
/// elle-même pour connaître l'empreinte avant d'écrire, voir `commands::save_entry`).
#[cfg(test)]
pub fn write_document(
    path: &Path,
    content: &str,
    line_ending: LineEnding,
    has_bom: bool,
) -> AppResult<()> {
    let bytes = document::encode(content, line_ending, has_bom);
    write_atomic(path, &bytes)
}

/// Écriture atomique : on écrit dans un fichier temporaire du même dossier,
/// on force l'écriture physique (`sync_all`), puis on renomme par-dessus la cible.
///
/// Pourquoi : un `fs::write` direct tronque d'abord le fichier ; une coupure de
/// courant ou un plantage pendant l'écriture laisserait un fichier vide ou à moitié
/// écrit. Un renommage dans le même système de fichiers est, lui, atomique : le
/// fichier contient soit l'ancienne version, soit la nouvelle.
///
/// Le temporaire est créé par `tempfile` avec un nom aléatoire et de façon
/// **exclusive** (`O_CREAT | O_EXCL` sous Unix, `CREATE_NEW` sous Windows) : il ne
/// peut ni écraser un fichier existant, ni suivre un lien symbolique placé à
/// l'avance, et deux écritures simultanées ne se marchent pas dessus. S'il reste
/// non renommé (erreur à n'importe quelle étape), `NamedTempFile` le supprime
/// automatiquement à sa destruction.
pub fn write_atomic(path: &Path, bytes: &[u8]) -> AppResult<()> {
    write_atomic_with_hook(path, bytes, |_| Ok(()))
}

/// Variante interne : `before_persist` est appelé juste avant le renommage. En
/// production c'est une fonction vide ; les tests s'en servent pour simuler une
/// panne au pire moment (temporaire écrit, cible pas encore remplacée).
fn write_atomic_with_hook(
    path: &Path,
    bytes: &[u8],
    before_persist: impl FnOnce(&Path) -> std::io::Result<()>,
) -> AppResult<()> {
    // Si la cible est un lien symbolique, on écrit dans le fichier réel pour ne pas
    // remplacer le lien par un fichier ordinaire.
    let target = resolve_target(path);
    let io_err = |e: std::io::Error| AppError::from_io(&target, &e);
    let dir = parent_dir(&target);

    // Un renommage ne tient pas compte des droits du fichier remplacé (sous Unix,
    // seuls comptent ceux du dossier) : sans cette vérification, un fichier en
    // lecture seule serait écrasé. On ouvre donc la cible existante en écriture,
    // SANS la tronquer, puis on la referme : cela respecte la lecture seule, le
    // propriétaire du fichier et l'attribut « lecture seule » de Windows. En cas de
    // refus, aucun temporaire n'est créé.
    if fs::symlink_metadata(&target).is_ok() {
        fs::OpenOptions::new()
            .write(true)
            .open(&target)
            .map_err(io_err)?;
    }
    let original_permissions = fs::metadata(&target).ok().map(|m| m.permissions());

    let mut builder = tempfile::Builder::new();
    builder.prefix(".").suffix(".celvrite-tmp");
    // Unix : `tempfile` crée par défaut en 0600. On demande plutôt les droits du
    // fichier d'origine (ou 0666 pour un nouveau fichier) : le système applique
    // alors le umask, comme pour un fichier créé normalement par un éditeur.
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        builder.permissions(
            original_permissions
                .clone()
                .unwrap_or_else(|| fs::Permissions::from_mode(0o666)),
        );
    }

    let mut tmp = builder.tempfile_in(dir).map_err(io_err)?;
    tmp.as_file_mut().write_all(bytes).map_err(io_err)?;
    tmp.as_file().sync_all().map_err(io_err)?;
    if let Some(perms) = original_permissions {
        // Remet exactement les droits d'origine (le umask a pu les restreindre).
        fs::set_permissions(tmp.path(), perms).map_err(io_err)?;
    }
    before_persist(tmp.path()).map_err(io_err)?;
    // `persist` = renommage atomique. En cas d'échec, l'erreur rend le
    // `NamedTempFile`, qui est détruit ici, donc le temporaire est supprimé.
    tmp.persist(&target).map_err(|e| io_err(e.error))?;
    sync_dir(dir);
    Ok(())
}

/// Dossier contenant la cible (`.` pour un chemin relatif sans dossier).
fn parent_dir(target: &Path) -> &Path {
    match target.parent() {
        Some(p) if !p.as_os_str().is_empty() => p,
        _ => Path::new("."),
    }
}

/// Sous Unix, le renommage n'est garanti sur disque qu'après synchronisation du
/// dossier. Best-effort : un échec ici ne remet pas en cause l'écriture déjà faite.
fn sync_dir(dir: &Path) {
    #[cfg(unix)]
    if let Ok(d) = fs::File::open(dir) {
        let _ = d.sync_all();
    }
    #[cfg(not(unix))]
    let _ = dir;
}

fn resolve_target(path: &Path) -> PathBuf {
    match fs::symlink_metadata(path) {
        Ok(meta) if meta.file_type().is_symlink() => {
            fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf())
        }
        _ => path.to_path_buf(),
    }
}

/// Ajoute `.md` si l'utilisateur a saisi un nom sans extension dans « Enregistrer sous ».
/// (Sous Linux, les dialogues GTK n'ajoutent pas l'extension automatiquement.)
/// X5 (0.4.0) : le dialogue d'enregistrement demande confirmation avant de
/// remplacer le fichier dont on a tapé le nom, pas celui dont le nom est complété
/// après coup (extension ajoutée). Si ce nom complété existe déjà, même sous forme
/// de lien, on refuse plutôt que de le remplacer sans question.
pub fn refuse_completed_name_if_taken(chosen: &Path, target: &Path) -> AppResult<()> {
    if chosen != target && fs::symlink_metadata(target).is_ok() {
        return Err(AppError::AppendedNameExists {
            path: target.display().to_string(),
        });
    }
    Ok(())
}

/// « Enregistrer sous » d'un document Markdown : `.md` ajouté s'il n'y a pas
/// d'extension, sans jamais remplacer sans question (X5).
pub fn markdown_save_as_target(chosen: PathBuf) -> AppResult<PathBuf> {
    let target = ensure_markdown_extension(chosen.clone());
    refuse_completed_name_if_taken(&chosen, &target)?;
    Ok(target)
}

pub fn ensure_markdown_extension(path: PathBuf) -> PathBuf {
    if path.extension().is_some() {
        path
    } else {
        path.with_extension("md")
    }
}

/// Image lue pour l'affichage en mode formaté (5.5).
#[derive(Debug, PartialEq, Eq)]
pub struct ImageData {
    pub bytes: Vec<u8>,
    /// Type détecté d'après la signature du contenu (jamais d'après l'extension).
    pub mime: &'static str,
}

/// Vérifie une image sans la lire en entier (5.6, image déposée) : mêmes
/// contrôles que `read_image` (extension, chemin réseau après résolution des
/// liens, fichier ordinaire, 20 Mo), signature lue sur les 4 premiers Kio.
pub fn check_image(path: &Path) -> AppResult<()> {
    use crate::image::{has_image_extension, sniff, MAX_IMAGE_BYTES};
    use std::io::Read;

    let shown = || path.display().to_string();
    if crate::paths::is_refused_path(path) {
        return Err(AppError::NetworkPathRefused { path: shown() });
    }
    if !has_image_extension(path) {
        return Err(AppError::NotAnImage { path: shown() });
    }
    let real = fs::canonicalize(path).map_err(|e| AppError::from_io(path, &e))?;
    if crate::paths::is_network_path(&real) {
        return Err(AppError::NetworkPathRefused { path: shown() });
    }
    let meta = fs::metadata(&real).map_err(|e| AppError::from_io(path, &e))?;
    if !meta.is_file() {
        return Err(AppError::NotAnImage { path: shown() });
    }
    if meta.len() > MAX_IMAGE_BYTES {
        return Err(AppError::ImageTooLarge {
            path: shown(),
            detail: meta.len().to_string(),
        });
    }
    let mut head = Vec::with_capacity(4096);
    fs::File::open(&real)
        .and_then(|file| file.take(4096).read_to_end(&mut head))
        .map_err(|e| AppError::from_io(path, &e))?;
    sniff(&head)
        .map(|_| ())
        .ok_or_else(|| AppError::NotAnImage { path: shown() })
}

/// Lit une image locale (5.5). Dans l'ordre, AVANT de lire le contenu :
/// extension d'image, chemin résolu (liens symboliques compris) qui n'est pas un
/// chemin réseau, fichier ordinaire, taille au plus 20 Mo. Puis lecture bornée (le
/// fichier peut grandir entre-temps) et vérification de la signature.
pub fn read_image(path: &Path) -> AppResult<ImageData> {
    use crate::image::{has_image_extension, sniff, MAX_IMAGE_BYTES};
    use std::io::Read;

    let shown = || path.display().to_string();
    // 6.5 : avant tout accès disque (comme `check_image`) ; la commande passe déjà
    // par `paths::resolve_image_target`, ce contrôle protège tout autre appelant.
    if crate::paths::is_refused_path(path) {
        return Err(AppError::NetworkPathRefused { path: shown() });
    }
    if !has_image_extension(path) {
        return Err(AppError::NotAnImage { path: shown() });
    }
    let real = fs::canonicalize(path).map_err(|e| AppError::from_io(path, &e))?;
    if crate::paths::is_network_path(&real) {
        return Err(AppError::NetworkPathRefused { path: shown() });
    }
    let meta = fs::metadata(&real).map_err(|e| AppError::from_io(path, &e))?;
    if !meta.is_file() {
        return Err(AppError::NotAnImage { path: shown() });
    }
    if meta.len() > MAX_IMAGE_BYTES {
        return Err(AppError::ImageTooLarge {
            path: shown(),
            detail: meta.len().to_string(),
        });
    }
    let file = fs::File::open(&real).map_err(|e| AppError::from_io(path, &e))?;
    let capacity = usize::try_from(meta.len()).unwrap_or(0);
    let mut bytes = Vec::with_capacity(capacity);
    file.take(MAX_IMAGE_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(|e| AppError::from_io(path, &e))?;
    if bytes.len() as u64 > MAX_IMAGE_BYTES {
        return Err(AppError::ImageTooLarge {
            path: shown(),
            detail: bytes.len().to_string(),
        });
    }
    let mime = sniff(&bytes).ok_or_else(|| AppError::NotAnImage { path: shown() })?;
    Ok(ImageData { bytes, mime })
}

#[cfg(test)]
mod tests {
    // X5 (0.4.0) : « notes » choisi, « notes.md » existe : le dialogue n'a rien
    // demandé pour « notes.md », donc refus ; tapé en entier, il a été confirmé.
    #[test]
    fn save_as_never_replaces_a_file_named_by_the_added_extension() {
        let dir = tempfile::tempdir().unwrap();
        let taken = dir.path().join("notes.md");
        fs::write(&taken, b"ancien").unwrap();
        let err = markdown_save_as_target(dir.path().join("notes")).unwrap_err();
        assert!(
            matches!(err, AppError::AppendedNameExists { ref path } if path.ends_with("notes.md"))
        );
        assert_eq!(fs::read(&taken).unwrap(), b"ancien");
        assert_eq!(markdown_save_as_target(taken.clone()).unwrap(), taken);
        assert_eq!(
            markdown_save_as_target(dir.path().join("libre")).unwrap(),
            dir.path().join("libre.md")
        );
    }

    #[test]
    fn fingerprint_file_matches_the_bytes_read_and_reports_missing_files() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("a.md");
        fs::write(&path, b"\xEF\xBB\xBF# A\r\n").unwrap();
        let (text, known) = read_document_known(&path).unwrap();
        assert!(text.has_bom);
        assert_eq!(fingerprint_file(&path).unwrap(), Some(known));
        assert_eq!(known, Fingerprint::of(b"\xEF\xBB\xBF# A\r\n"));
        // Écriture atomique de MarkLite : l'empreinte suit les octets écrits.
        write_document(&path, "# A\n", LineEnding::Lf, false).unwrap();
        assert_eq!(
            fingerprint_file(&path).unwrap(),
            Some(Fingerprint::of(b"# A\n"))
        );
        assert_eq!(
            fingerprint_file(&dir.path().join("absent.md")).unwrap(),
            None
        );
        assert_eq!(fingerprint_file(dir.path()).unwrap(), None, "un dossier");
        // Gros fichier lu par morceaux : même résultat qu'en une fois.
        let big = vec![b'x'; 200 * 1024 + 7];
        fs::write(&path, &big).unwrap();
        assert_eq!(
            fingerprint_file(&path).unwrap(),
            Some(Fingerprint::of(&big))
        );
        // K3 : un élément du chemin est devenu un fichier (`a.md/b.md`) : plus de
        // document à ce chemin, comme sous Windows (et non une erreur).
        assert_eq!(fingerprint_file(&path.join("b.md")).unwrap(), None);
    }

    /// K3 : un tube nommé (FIFO) à la place du document n'est jamais ouvert (son
    /// ouverture bloquerait le fil de surveillance jusqu'à ce qu'un programme y écrive).
    #[cfg(unix)]
    #[test]
    fn fingerprint_file_never_opens_a_named_pipe() {
        let dir = tempfile::tempdir().unwrap();
        let fifo = dir.path().join("tube.md");
        let made = std::process::Command::new("mkfifo").arg(&fifo).status();
        if !matches!(made, Ok(s) if s.success()) {
            eprintln!("mkfifo indisponible : test du tube nommé sauté");
            return;
        }
        let (tx, rx) = std::sync::mpsc::channel();
        let target = fifo.clone();
        std::thread::spawn(move || {
            let _ = tx.send(fingerprint_file(&target).map_err(|e| e.kind()));
        });
        let result = rx.recv_timeout(std::time::Duration::from_secs(5));
        if result.is_err() {
            // Débloque le fil resté dans `open` avant d'échouer.
            let _ = fs::OpenOptions::new().write(true).open(&fifo);
        }
        assert_eq!(
            result,
            Ok(Ok(None)),
            "tube nommé : traité comme absent, sans attendre"
        );
    }

    use super::*;

    #[test]
    fn write_then_read_preserves_crlf_and_bom() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("note.md");
        write_document(&path, "a\nb\n", LineEnding::Crlf, true).unwrap();
        assert_eq!(fs::read(&path).unwrap(), b"\xEF\xBB\xBFa\r\nb\r\n");

        let doc = read_document(&path).unwrap();
        assert_eq!(doc.content, "a\nb\n");
        assert_eq!(doc.line_ending, LineEnding::Crlf);
        assert!(doc.has_bom);
    }

    #[test]
    fn overwrite_leaves_no_temp_file() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("note.md");
        fs::write(&path, "ancien").unwrap();
        write_atomic(&path, b"nouveau").unwrap();
        assert_eq!(fs::read_to_string(&path).unwrap(), "nouveau");
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    #[test]
    fn missing_file_gives_not_found() {
        let dir = tempfile::tempdir().unwrap();
        let err = read_document(&dir.path().join("absent.md")).unwrap_err();
        assert!(matches!(err, AppError::NotFound { .. }));
    }

    #[test]
    fn non_utf8_file_is_rejected() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("latin1.md");
        fs::write(&path, b"caf\xE9").unwrap();
        assert!(matches!(
            read_document(&path).unwrap_err(),
            AppError::InvalidEncoding { .. }
        ));
    }

    #[cfg(unix)]
    #[test]
    fn writing_through_symlink_keeps_the_link() {
        let dir = tempfile::tempdir().unwrap();
        let real = dir.path().join("real.md");
        let link = dir.path().join("link.md");
        fs::write(&real, "v1").unwrap();
        std::os::unix::fs::symlink(&real, &link).unwrap();
        write_atomic(&link, b"v2").unwrap();
        assert!(fs::symlink_metadata(&link)
            .unwrap()
            .file_type()
            .is_symlink());
        assert_eq!(fs::read_to_string(&real).unwrap(), "v2");
    }

    #[test]
    fn adds_md_extension_only_when_missing() {
        assert_eq!(
            ensure_markdown_extension(PathBuf::from("/a/notes")),
            PathBuf::from("/a/notes.md")
        );
        assert_eq!(
            ensure_markdown_extension(PathBuf::from("/a/notes.markdown")),
            PathBuf::from("/a/notes.markdown")
        );
    }

    /// P2 : un fichier existant portant le nom du temporaire (ici un lien vers un
    /// fichier sans rapport) ne doit être ni suivi ni écrasé.
    #[cfg(unix)]
    #[test]
    fn existing_file_with_temp_name_is_not_clobbered() {
        let dir = tempfile::tempdir().unwrap();
        let victim = dir.path().join("victime.txt");
        fs::write(&victim, "ne pas toucher").unwrap();
        let trap = dir.path().join(".note.md.celvrite-tmp");
        std::os::unix::fs::symlink(&victim, &trap).unwrap();

        let target = dir.path().join("note.md");
        write_atomic(&target, b"contenu").unwrap();

        assert_eq!(fs::read_to_string(&victim).unwrap(), "ne pas toucher");
        assert!(fs::symlink_metadata(&trap)
            .unwrap()
            .file_type()
            .is_symlink());
        assert_eq!(fs::read_to_string(&target).unwrap(), "contenu");
    }

    /// C1 : fichier marqué en lecture seule. Sous Unix, un renommage remplace le
    /// fichier sans tenir compte de ses droits : sans vérification, l'écriture
    /// « réussissait ». Attendu sur les trois systèmes : refus, original intact,
    /// aucun fichier en plus. Sauté si les droits ne s'appliquent pas (root).
    #[test]
    fn read_only_file_is_refused() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("lecture-seule.md");
        fs::write(&path, "original").unwrap();
        let writable = fs::metadata(&path).unwrap().permissions();
        let mut read_only = writable.clone();
        read_only.set_readonly(true);
        fs::set_permissions(&path, read_only).unwrap();

        if fs::OpenOptions::new().write(true).open(&path).is_ok() {
            eprintln!("droits ignorés (root ?) : test du fichier en lecture seule sauté");
            fs::set_permissions(&path, writable).unwrap();
            return;
        }
        let result = write_atomic(&path, b"nouveau");

        let content = fs::read_to_string(&path).unwrap();
        let entries = fs::read_dir(dir.path()).unwrap().count();
        // Nettoyage : sous Windows, un fichier en lecture seule bloque la suppression du dossier.
        fs::set_permissions(&path, writable).unwrap();

        assert!(
            matches!(result, Err(AppError::PermissionDenied { .. })),
            "attendu PermissionDenied, obtenu {result:?}"
        );
        assert_eq!(content, "original");
        assert_eq!(entries, 1, "aucun fichier temporaire ne doit rester");
    }

    #[test]
    fn two_writes_use_different_temp_names() {
        // Le nom aléatoire évite la collision entre deux écritures qui se chevauchent :
        // on vérifie que deux temporaires coexistent pendant une écriture.
        let dir = tempfile::tempdir().unwrap();
        let a = dir.path().join("a.md");
        write_atomic_with_hook(&a, b"1", |tmp1| {
            write_atomic_with_hook(&a, b"2", |tmp2| {
                assert_ne!(tmp1, tmp2);
                Ok(())
            })
            .map_err(|e| std::io::Error::other(e.to_string()))
        })
        .unwrap();
        // La dernière écriture terminée (la première lancée) gagne ; aucun résidu.
        assert_eq!(fs::read_to_string(&a).unwrap(), "1");
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    /// P4 : panne juste avant le renommage : temporaire supprimé, original intact.
    #[test]
    fn failure_before_rename_keeps_original_and_cleans_temp() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("note.md");
        fs::write(&path, "original").unwrap();

        let mut seen_tmp = None;
        let err = write_atomic_with_hook(&path, b"nouveau", |tmp| {
            assert!(
                tmp.exists(),
                "le temporaire doit exister avant le renommage"
            );
            seen_tmp = Some(tmp.to_path_buf());
            Err(std::io::Error::other("panne simulée"))
        })
        .unwrap_err();

        assert!(matches!(err, AppError::Io { .. }));
        assert_eq!(fs::read_to_string(&path).unwrap(), "original");
        assert!(!seen_tmp.unwrap().exists());
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    /// P4 : dossier en lecture seule. Ignoré si les droits ne s'appliquent pas
    /// (exécution en root, comme dans certains conteneurs) ; la CI GitHub tourne
    /// avec un utilisateur normal et l'exécute réellement.
    #[cfg(unix)]
    #[test]
    fn read_only_directory_fails_cleanly() {
        use std::os::unix::fs::PermissionsExt;
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("note.md");
        fs::write(&path, "original").unwrap();
        fs::set_permissions(dir.path(), fs::Permissions::from_mode(0o555)).unwrap();

        if fs::File::create(dir.path().join("sonde")).is_ok() {
            eprintln!("droits ignorés (root ?) : test du dossier en lecture seule sauté");
            fs::set_permissions(dir.path(), fs::Permissions::from_mode(0o755)).unwrap();
            return;
        }
        let result = write_atomic(&path, b"nouveau");
        fs::set_permissions(dir.path(), fs::Permissions::from_mode(0o755)).unwrap();

        assert!(matches!(result, Err(AppError::PermissionDenied { .. })));
        assert_eq!(fs::read_to_string(&path).unwrap(), "original");
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    #[cfg(unix)]
    #[test]
    fn keeps_original_permissions_and_uses_umask_for_new_files() {
        use std::os::unix::fs::PermissionsExt;
        let dir = tempfile::tempdir().unwrap();
        let mode = |p: &Path| fs::metadata(p).unwrap().permissions().mode() & 0o777;

        // Fichier existant en 0640 : conservé.
        let existing = dir.path().join("prive.md");
        fs::write(&existing, "a").unwrap();
        fs::set_permissions(&existing, fs::Permissions::from_mode(0o640)).unwrap();
        write_atomic(&existing, b"b").unwrap();
        assert_eq!(mode(&existing), 0o640);

        // Nouveau fichier : mêmes droits qu'un fichier créé normalement (umask),
        // et non le 0600 par défaut de `tempfile`.
        let reference = dir.path().join("reference");
        fs::write(&reference, "").unwrap();
        let created = dir.path().join("nouveau.md");
        write_atomic(&created, b"c").unwrap();
        assert_eq!(mode(&created), mode(&reference));
    }

    #[test]
    fn relative_path_without_directory_is_supported() {
        assert_eq!(parent_dir(Path::new("note.md")), Path::new("."));
        assert_eq!(parent_dir(Path::new("/a/note.md")), Path::new("/a"));
    }

    // --- 5.5 : lecture d'une image ---------------------------------------------------

    const PNG: &[u8] = b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR";

    #[test]
    fn read_image_detects_type_from_content() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("photo.png");
        fs::write(&path, PNG).unwrap();
        let image = read_image(&path).unwrap();
        assert_eq!(image.mime, "image/png");
        assert_eq!(image.bytes, PNG);
        // Extension trompeuse mais contenu d'image : le type vient du contenu.
        let jpg = dir.path().join("vraiment-png.JPG");
        fs::write(&jpg, PNG).unwrap();
        assert_eq!(read_image(&jpg).unwrap().mime, "image/png");
    }

    #[test]
    fn read_image_refuses_non_images() {
        let dir = tempfile::tempdir().unwrap();
        let fake = dir.path().join("faux.png");
        fs::write(&fake, b"MZ\x90\0 pas une image").unwrap();
        assert!(matches!(
            read_image(&fake),
            Err(AppError::NotAnImage { .. })
        ));
        let text = dir.path().join("notes.md");
        fs::write(&text, PNG).unwrap();
        assert!(matches!(
            read_image(&text),
            Err(AppError::NotAnImage { .. })
        ));
        let folder = dir.path().join("dossier.png");
        fs::create_dir(&folder).unwrap();
        assert!(matches!(
            read_image(&folder),
            Err(AppError::NotAnImage { .. })
        ));
        let html_svg = dir.path().join("page.svg");
        fs::write(&html_svg, b"<html><svg></svg></html>").unwrap();
        assert!(matches!(
            read_image(&html_svg),
            Err(AppError::NotAnImage { .. })
        ));
    }

    #[test]
    fn read_image_missing_file() {
        let dir = tempfile::tempdir().unwrap();
        assert!(matches!(
            read_image(&dir.path().join("absente.png")),
            Err(AppError::NotFound { .. })
        ));
    }

    #[test]
    fn read_image_size_limit_checked_before_reading() {
        use crate::image::MAX_IMAGE_BYTES;
        let dir = tempfile::tempdir().unwrap();
        // Fichier creux : 20 Mo + 1 octet sans les écrire.
        let big = dir.path().join("grande.png");
        let file = fs::File::create(&big).unwrap();
        file.set_len(MAX_IMAGE_BYTES + 1).unwrap();
        match read_image(&big) {
            Err(AppError::ImageTooLarge { detail, .. }) => {
                assert_eq!(detail, (MAX_IMAGE_BYTES + 1).to_string());
            }
            other => panic!("attendu ImageTooLarge, obtenu {other:?}"),
        }
        // Exactement 20 Mo : accepté (s'il s'agit d'une image).
        let limit = dir.path().join("limite.png");
        let mut bytes = PNG.to_vec();
        bytes.resize(usize::try_from(MAX_IMAGE_BYTES).unwrap(), 0);
        fs::write(&limit, &bytes).unwrap();
        assert_eq!(
            read_image(&limit).unwrap().bytes.len() as u64,
            MAX_IMAGE_BYTES
        );
    }

    #[cfg(unix)]
    #[test]
    fn read_image_follows_local_symlinks() {
        let dir = tempfile::tempdir().unwrap();
        let real = dir.path().join("vraie.png");
        fs::write(&real, PNG).unwrap();
        let link = dir.path().join("lien.png");
        std::os::unix::fs::symlink(&real, &link).unwrap();
        assert_eq!(read_image(&link).unwrap().mime, "image/png");
    }

    #[cfg(unix)]
    #[test]
    fn read_image_permission_denied() {
        use std::os::unix::fs::PermissionsExt;
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("privee.png");
        fs::write(&path, PNG).unwrap();
        fs::set_permissions(&path, fs::Permissions::from_mode(0o000)).unwrap();
        if fs::File::open(&path).is_ok() {
            eprintln!("droits ignorés (root ?) : test de l'image illisible sauté");
            return;
        }
        assert!(matches!(
            read_image(&path),
            Err(AppError::PermissionDenied { .. })
        ));
    }

    #[test]
    fn check_image_without_reading_everything() {
        use crate::image::MAX_IMAGE_BYTES;
        let dir = tempfile::tempdir().unwrap();
        let ok = dir.path().join("ok.png");
        fs::write(&ok, PNG).unwrap();
        assert_eq!(check_image(&ok), Ok(()));
        let fake = dir.path().join("faux.png");
        fs::write(&fake, b"pas une image").unwrap();
        assert!(matches!(
            check_image(&fake),
            Err(AppError::NotAnImage { .. })
        ));
        let big = dir.path().join("grande.png");
        fs::File::create(&big)
            .unwrap()
            .set_len(MAX_IMAGE_BYTES + 1)
            .unwrap();
        assert!(matches!(
            check_image(&big),
            Err(AppError::ImageTooLarge { .. })
        ));
        assert!(matches!(
            check_image(&dir.path().join("absente.png")),
            Err(AppError::NotFound { .. })
        ));
    }

    // --- 6.5 : refus des chemins réseau AVANT tout accès disque -------------------------

    #[test]
    fn read_and_check_image_refuse_network_paths_before_any_disk_access() {
        // Ces chemins n'existent pas : sans contrôle d'entrée, `canonicalize` les
        // chercherait (et, sous Windows, contacterait le serveur) puis répondrait
        // « introuvable ». Le refus doit venir AVANT, avec le bon type d'erreur.
        let mut paths = vec![
            "//serveur/partage/a.png",
            r"\\serveur\partage\a.png",
            r"\??\C:\images\a.png",
            "/??/C:/images/a.png",
        ];
        if cfg!(windows) {
            paths.extend([r"\\?\UNC\serveur\partage\a.png", r"\\.\COM1\a.png"]);
        }
        for p in paths {
            let path = Path::new(p);
            assert!(
                matches!(read_image(path), Err(AppError::NetworkPathRefused { .. })),
                "read_image {p}"
            );
            assert!(
                matches!(check_image(path), Err(AppError::NetworkPathRefused { .. })),
                "check_image {p}"
            );
        }
    }
}
