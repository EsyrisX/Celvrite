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
//! **Une seule fois par installation (B1).** L'ancien dossier n'est jamais vidé : sans
//! garde, une copie migrée puis effacée par Velin (« Ignorer », ou récupérée puis
//! enregistrée) serait recopiée à chaque démarrage, et une version ancienne pourrait
//! écraser un fichier plus récent. Après une migration terminée SANS erreur, le
//! marqueur `migration-marklite.done` est écrit dans le dossier de données de Velin
//! (écriture atomique) ; s'il existe, rien n'est fait. En cas d'erreur : pas de
//! marqueur, erreur journalisée, nouvel essai au lancement suivant (si une partie des
//! copies a déjà été copiée, le dossier n'est plus vide : le reste n'est pas copié ;
//! les originaux restent dans l'ancien dossier).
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

/// B1 : marqueur « migration faite », dans le dossier de données de Velin.
pub const MARKER: &str = "migration-marklite.done";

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
    // B1 : une seule migration par installation. Sans dossier de données, pas de
    // marqueur possible : on ne migre pas (sinon la migration serait rejouée).
    let Some(data) = data_dir else {
        return done;
    };
    let marker = data.join(MARKER);
    if marker.exists() {
        return done;
    }
    let mut errors = 0usize;

    if let Some(config) = config_dir {
        let target = config.join("recent.json");
        if let Some(old) = legacy_dir(config, identifier).map(|d| d.join("recent.json")) {
            if !target.exists() && old.is_file() {
                match copy_file(&old, &target) {
                    Ok(()) => done.recent = true,
                    Err(err) => {
                        errors += 1;
                        log::warn!("migration : recent.json non copié ({err})");
                    }
                }
            }
        }
    }

    let target = data.join("recovery");
    // Règle de 7.1 gardée : seulement si Velin n'a encore aucune copie. Elle protège
    // aussi une installation antérieure au marqueur dont les copies migrées ont déjà
    // été ignorées ou récupérées (leurs copies Velin éventuelles bloquent la recopie).
    if let Some(old) = legacy_dir(data, identifier)
        .map(|d| d.join("recovery"))
        .filter(|_| copies_in(&target).is_empty())
    {
        for file in copies_in(&old) {
            let Some(name) = file.file_name() else {
                continue;
            };
            let to = target.join(name);
            match copy_file(&file, &to) {
                Ok(()) => done.copies += 1,
                Err(err) => {
                    errors += 1;
                    log::warn!("migration : copie de récupération non copiée ({err})");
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
    if errors > 0 {
        // Pas de marqueur : nouvel essai au prochain lancement.
        log::warn!("migration : {errors} erreur(s), nouvel essai au prochain lancement");
        return done;
    }
    let written = fs::create_dir_all(data)
        .map_err(|e| e.to_string())
        .and_then(|()| {
            fs_ops::write_atomic(&marker, LEGACY_IDENTIFIER.as_bytes())
                .map_err(|e| format!("{e:?}"))
        });
    if let Err(err) = written {
        log::warn!("migration : marqueur non écrit ({err}), nouvel essai au prochain lancement");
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

    /// B1 : une copie migrée puis effacée par Velin (« Ignorer », ou récupérée puis
    /// enregistrée) ne doit jamais être recopiée au lancement suivant.
    #[test]
    fn a_migrated_copy_deleted_by_velin_is_not_copied_again() {
        let d = dirs();
        write(
            &d.old_data.join("recovery/copy-s1-1.json"),
            "ancienne copie",
        );
        assert_eq!(run(&d).copies, 1);
        fs::remove_file(d.data.join("recovery/copy-s1-1.json")).unwrap();
        assert_eq!(run(&d), Migrated::default());
        assert!(!d.data.join("recovery/copy-s1-1.json").exists());
        // L'ancien dossier reste intact.
        assert!(d.old_data.join("recovery/copy-s1-1.json").is_file());
    }

    /// B1 : même chose pour recent.json (effacé ou vidé côté Velin).
    #[test]
    fn a_migrated_recent_list_deleted_by_velin_is_not_copied_again() {
        let d = dirs();
        write(&d.old_config.join("recent.json"), "ancien");
        assert!(run(&d).recent);
        fs::remove_file(d.config.join("recent.json")).unwrap();
        assert_eq!(run(&d), Migrated::default());
        assert!(!d.config.join("recent.json").exists());
    }

    /// B1 : erreur pendant la migration → pas de marqueur, nouvel essai au lancement
    /// suivant (qui réussit une fois la cause levée).
    #[test]
    fn an_error_during_migration_writes_no_marker_and_is_retried() {
        let d = dirs();
        write(&d.old_data.join("recovery/copy-s1-1.json"), "copie");
        // `recovery` est un fichier : impossible d'y créer la copie.
        write(&d.data.join("recovery"), "pas un dossier");
        assert_eq!(run(&d).copies, 0);
        assert!(!d.data.join(MARKER).exists());
        // Cause levée : le lancement suivant migre, puis écrit le marqueur.
        fs::remove_file(d.data.join("recovery")).unwrap();
        assert_eq!(run(&d).copies, 1);
        assert!(d.data.join(MARKER).is_file());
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
