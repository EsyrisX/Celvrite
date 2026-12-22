//! 7.1 : migration au premier lancement de Velin (ancien nom : MarkLite).
//!
//! L'identifiant de l'application est passé de `io.github.marklite` à
//! `io.github.esyrisx.velin` : les dossiers de configuration et de données changent
//! de nom. Au démarrage, AVANT de lire les fichiers récents et les copies de
//! récupération, on COPIE (sans jamais les effacer ni les modifier) depuis les
//! dossiers de l'ancien identifiant :
//! - `recent.json`, si le nouveau dossier de configuration n'en a pas ;
//! - les copies de récupération (`copy-*.json`), si le nouveau dossier `recovery`
//!   n'en contient aucune. Les verrous de session (`session-*.lock`) ne sont jamais
//!   copiés : une copie sans verrou vivant est proposée au démarrage (comme après un
//!   plantage), ce qui est voulu ici.
//!
//! Écriture : atomique (`fs_ops::write_atomic`). Une erreur n'empêche jamais le
//! démarrage : elle est journalisée, l'ancien dossier reste intact.
//!
//! Pas migrés (décision d'EsyrisX) : les réglages (`localStorage`, liés au dossier de
//! la WebView, qui change aussi) ; ils repartent des valeurs par défaut, une fois.
//! Le journal repart dans le dossier du nouvel identifiant (`velin.log`).

use crate::fs_ops;
use std::fs;
use std::path::{Path, PathBuf};

/// Identifiant de l'application avant le changement de nom.
pub const LEGACY_IDENTIFIER: &str = "io.github.marklite";

/// Ce qui a été copié (journal, tests).
#[derive(Debug, Default, PartialEq, Eq)]
pub struct Migrated {
    pub recent: bool,
    pub copies: usize,
}

/// Dossier équivalent pour l'ancien identifiant : même parent, dernier élément
/// remplacé. `None` si `dir` ne se termine pas par `identifier` (emplacement
/// inattendu : on ne devine rien).
pub fn legacy_dir(dir: &Path, identifier: &str) -> Option<PathBuf> {
    (dir.file_name()? == identifier).then(|| dir.with_file_name(LEGACY_IDENTIFIER))
}

/// Une copie de récupération (pas un verrou, pas un fichier temporaire).
fn is_copy(name: &str) -> bool {
    name.starts_with("copy-") && name.ends_with(".json")
}

/// Copies de récupération présentes dans `dir` (dossier absent : aucune).
fn copies_in(dir: &Path) -> Vec<PathBuf> {
    let Ok(entries) = fs::read_dir(dir) else {
        return Vec::new();
    };
    entries
        .flatten()
        .filter(|e| e.file_type().is_ok_and(|t| t.is_file()))
        .filter(|e| is_copy(&e.file_name().to_string_lossy()))
        .map(|e| e.path())
        .collect()
}

/// Copie un fichier (lecture, puis écriture atomique dans le nouveau dossier).
fn copy_file(from: &Path, to: &Path) -> Result<(), String> {
    let bytes = fs::read(from).map_err(|e| e.to_string())?;
    if let Some(parent) = to.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    fs_ops::write_atomic(to, &bytes).map_err(|e| format!("{e:?}"))
}

/// Migre depuis l'ancien identifiant. `config_dir` et `data_dir` : dossiers du
/// NOUVEL identifiant (ceux de Tauri), `None` si inconnus.
pub fn migrate(config_dir: Option<&Path>, data_dir: Option<&Path>, identifier: &str) -> Migrated {
    let mut done = Migrated::default();

    if let Some(config) = config_dir {
        let target = config.join("recent.json");
        if let Some(old) = legacy_dir(config, identifier).map(|d| d.join("recent.json")) {
            if !target.exists() && old.is_file() {
                match copy_file(&old, &target) {
                    Ok(()) => done.recent = true,
                    Err(err) => log::warn!("migration : recent.json non copié ({err})"),
                }
            }
        }
    }

    if let Some(data) = data_dir {
        let target = data.join("recovery");
        if let Some(old) = legacy_dir(data, identifier).map(|d| d.join("recovery")) {
            if copies_in(&target).is_empty() {
                for file in copies_in(&old) {
                    let Some(name) = file.file_name() else {
                        continue;
                    };
                    match copy_file(&file, &target.join(name)) {
                        Ok(()) => done.copies += 1,
                        Err(err) => {
                            log::warn!("migration : copie de récupération non copiée ({err})")
                        }
                    }
                }
            }
        }
    }

    if done.recent || done.copies > 0 {
        log::info!(
            "migration depuis {LEGACY_IDENTIFIER} : recent.json {}, {} copie(s) de récupération",
            if done.recent { "copié" } else { "non" },
            done.copies
        );
    }
    done
}

#[cfg(test)]
mod tests {
    use super::*;

    const NEW: &str = "io.github.esyrisx.velin";

    /// Arborescence d'essai : `racine/config/<id>` et `racine/data/<id>`.
    struct Dirs {
        _root: tempfile::TempDir,
        config: PathBuf,
        data: PathBuf,
        old_config: PathBuf,
        old_data: PathBuf,
    }

    fn dirs() -> Dirs {
        let root = tempfile::tempdir().unwrap();
        let config = root.path().join("config").join(NEW);
        let data = root.path().join("data").join(NEW);
        let old_config = root.path().join("config").join(LEGACY_IDENTIFIER);
        let old_data = root.path().join("data").join(LEGACY_IDENTIFIER);
        Dirs {
            _root: root,
            config,
            data,
            old_config,
            old_data,
        }
    }

    fn write(path: &Path, content: &str) {
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, content).unwrap();
    }

    fn run(d: &Dirs) -> Migrated {
        migrate(Some(&d.config), Some(&d.data), NEW)
    }

    #[test]
    fn the_legacy_dir_replaces_only_the_last_component_that_is_the_identifier() {
        assert_eq!(
            legacy_dir(Path::new("/home/x/.config/io.github.esyrisx.velin"), NEW),
            Some(PathBuf::from("/home/x/.config/io.github.marklite"))
        );
        assert_eq!(legacy_dir(Path::new("/home/x/.config/autre"), NEW), None);
        assert_eq!(legacy_dir(Path::new("/"), NEW), None);
    }

    #[test]
    fn first_launch_copies_recent_files_and_recovery_copies_without_touching_the_old_ones() {
        let d = dirs();
        write(
            &d.old_config.join("recent.json"),
            r#"{"version":1,"files":["/a.md"]}"#,
        );
        write(&d.old_data.join("recovery/copy-s1-1.json"), "{\"texte\":1}");
        write(&d.old_data.join("recovery/copy-s1-2.json"), "{\"texte\":2}");
        write(&d.old_data.join("recovery/session-s1.lock"), "");
        write(
            &d.old_data.join("recovery/.copy-s1-3.json.velin-tmp"),
            "temporaire",
        );

        assert_eq!(
            run(&d),
            Migrated {
                recent: true,
                copies: 2
            }
        );
        assert_eq!(
            fs::read_to_string(d.config.join("recent.json")).unwrap(),
            r#"{"version":1,"files":["/a.md"]}"#
        );
        let mut copied: Vec<String> = fs::read_dir(d.data.join("recovery"))
            .unwrap()
            .map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
            .collect();
        copied.sort();
        // Ni le verrou de session, ni un fichier temporaire.
        assert_eq!(copied, ["copy-s1-1.json", "copy-s1-2.json"]);
        // L'ancien dossier est intact.
        assert!(d.old_config.join("recent.json").is_file());
        assert_eq!(
            fs::read_dir(d.old_data.join("recovery")).unwrap().count(),
            4
        );
    }

    #[test]
    fn nothing_is_copied_over_existing_files_and_a_second_launch_changes_nothing() {
        let d = dirs();
        write(&d.old_config.join("recent.json"), "ancien");
        write(
            &d.old_data.join("recovery/copy-s1-1.json"),
            "ancienne copie",
        );
        write(&d.config.join("recent.json"), "nouveau");
        write(&d.data.join("recovery/copy-s2-1.json"), "nouvelle copie");
        assert_eq!(run(&d), Migrated::default());
        assert_eq!(
            fs::read_to_string(d.config.join("recent.json")).unwrap(),
            "nouveau"
        );
        assert_eq!(fs::read_dir(d.data.join("recovery")).unwrap().count(), 1);

        // Premier lancement, puis second : la seconde fois, plus rien à copier.
        let d = dirs();
        write(&d.old_config.join("recent.json"), "ancien");
        write(&d.old_data.join("recovery/copy-s1-1.json"), "copie");
        assert_eq!(
            run(&d),
            Migrated {
                recent: true,
                copies: 1
            }
        );
        assert_eq!(run(&d), Migrated::default());
    }

    #[test]
    fn no_old_folder_or_unknown_folders_mean_nothing_to_do() {
        let d = dirs();
        assert_eq!(run(&d), Migrated::default());
        assert!(!d.config.exists());
        assert_eq!(migrate(None, None, NEW), Migrated::default());
        // Dossiers qui ne se terminent pas par l'identifiant : on ne devine rien.
        write(&d.old_config.join("recent.json"), "ancien");
        let elsewhere = d.config.with_file_name("autre");
        assert_eq!(migrate(Some(&elsewhere), None, NEW), Migrated::default());
    }

    #[test]
    fn same_folder_for_configuration_and_data_works_too() {
        // Windows et macOS : un seul dossier (Roaming / Application Support).
        let root = tempfile::tempdir().unwrap();
        let new = root.path().join(NEW);
        let old = root.path().join(LEGACY_IDENTIFIER);
        write(&old.join("recent.json"), "r");
        write(&old.join("recovery/copy-s1-1.json"), "c");
        assert_eq!(
            migrate(Some(&new), Some(&new), NEW),
            Migrated {
                recent: true,
                copies: 1
            }
        );
        assert!(new.join("recent.json").is_file());
        assert!(new.join("recovery/copy-s1-1.json").is_file());
    }
}
