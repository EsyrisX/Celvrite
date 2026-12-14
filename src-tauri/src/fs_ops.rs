//! Accès au disque.

use crate::document::{self, DecodedText, LineEnding};
use crate::error::{AppError, AppResult};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

/// Lit et décode un fichier texte UTF-8.
pub fn read_document(path: &Path) -> AppResult<DecodedText> {
    let bytes = fs::read(path).map_err(|e| AppError::from_io(path, &e))?;
    document::decode(&bytes).map_err(|_| AppError::InvalidEncoding {
        path: path.display().to_string(),
    })
}

/// Encode puis écrit un document de façon atomique.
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
pub fn write_atomic(path: &Path, bytes: &[u8]) -> AppResult<()> {
    // Si la cible est un lien symbolique, on écrit dans le fichier réel pour ne pas
    // remplacer le lien par un fichier ordinaire.
    let target = resolve_target(path);
    let tmp = temp_path_for(&target)?;

    let result = (|| -> std::io::Result<()> {
        let mut file = fs::File::create(&tmp)?;
        file.write_all(bytes)?;
        file.sync_all()?;
        drop(file);
        // Conserve les permissions du fichier existant (ex. fichier non exécutable,
        // droits de groupe) au lieu de prendre les droits par défaut.
        if let Ok(meta) = fs::metadata(&target) {
            fs::set_permissions(&tmp, meta.permissions())?;
        }
        fs::rename(&tmp, &target)
    })();

    if let Err(e) = result {
        // Nettoyage best-effort du fichier temporaire.
        let _ = fs::remove_file(&tmp);
        return Err(AppError::from_io(&target, &e));
    }
    Ok(())
}

fn resolve_target(path: &Path) -> PathBuf {
    match fs::symlink_metadata(path) {
        Ok(meta) if meta.file_type().is_symlink() => {
            fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf())
        }
        _ => path.to_path_buf(),
    }
}

/// `dossier/.nom.md.marklite-tmp` : fichier caché, dans le même dossier que la cible
/// (le renommage n'est atomique qu'au sein d'un même système de fichiers).
fn temp_path_for(target: &Path) -> AppResult<PathBuf> {
    let invalid = || AppError::InvalidPath {
        path: target.display().to_string(),
    };
    let file_name = target.file_name().ok_or_else(invalid)?;
    let mut tmp_name = std::ffi::OsString::from(".");
    tmp_name.push(file_name);
    tmp_name.push(".marklite-tmp");
    Ok(target.with_file_name(tmp_name))
}

/// Ajoute `.md` si l'utilisateur a saisi un nom sans extension dans « Enregistrer sous ».
/// (Sous Linux, les dialogues GTK n'ajoutent pas l'extension automatiquement.)
pub fn ensure_markdown_extension(path: PathBuf) -> PathBuf {
    if path.extension().is_some() {
        path
    } else {
        path.with_extension("md")
    }
}

#[cfg(test)]
mod tests {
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
}
