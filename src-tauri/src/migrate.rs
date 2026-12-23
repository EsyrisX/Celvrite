//! Migration au premier lancement depuis les anciens noms de l'application.
//!
//! L'identifiant a changé deux fois : `io.github.marklite` (MarkLite, développement)
//! puis `io.github.esyrisx.velin` (Velin, versions 0.1.0 et 0.1.1), et enfin
//! `io.github.esyrisx.celvrite` (Celvrite, N2 de la 0.2.0). Les dossiers de
//! configuration et de données portent l'identifiant : ils changent de nom. Au
//! démarrage, AVANT de lire les fichiers récents et les copies de récupération, on
//! COPIE (sans jamais les effacer ni les modifier) depuis les dossiers de l'ancien
//! identifiant **le plus récent qui existe** (liste [`LEGACY`], du plus récent au plus
//! ancien) :
//! - `recent.json`, si le nouveau dossier de configuration n'en a pas ;
//! - les copies de récupération (`copy-*.json`), si le nouveau dossier `recovery`
//!   n'en contient aucune. Les verrous de session (`session-*.lock`) ne sont jamais
//!   copiés : une copie sans verrou vivant est proposée au démarrage (comme après un
//!   plantage), ce qui est voulu ici.
//!
//! Velin installé : on reprend Velin, jamais MarkLite (Velin a déjà repris MarkLite à
//! son premier lancement ; ses données sont les plus récentes). MarkLite seul : on
//! reprend MarkLite, comme avant.
//!
//! **Une seule fois par installation (B1).** Les anciens dossiers ne sont jamais
//! vidés : sans garde, une copie migrée puis effacée (« Ignorer », ou récupérée puis
//! enregistrée) serait recopiée à chaque démarrage, et une version ancienne pourrait
//! écraser un fichier plus récent. Après une migration terminée SANS erreur, un
//! marqueur propre à l'ancien identifiant repris (`migration-velin.done`,
//! `migration-marklite.done`) est écrit dans le dossier de données (écriture
//! atomique) ; s'il existe, rien n'est fait. En cas d'erreur : pas de marqueur, erreur
//! journalisée, nouvel essai au lancement suivant (si une partie des copies a déjà été
//! copiée, le dossier n'est plus vide : le reste n'est pas copié ; les originaux
//! restent dans l'ancien dossier). Aucun ancien dossier : rien à faire, pas de
//! marqueur.
//!
//! Écriture : atomique (`fs_ops::write_atomic`). Une erreur n'empêche jamais le
//! démarrage : elle est journalisée, l'ancien dossier reste intact.
//!
//! Pas migrés (décision d'EsyrisX, comme au passage à Velin) : les réglages
//! (`localStorage`, liés au dossier de la WebView, qui change aussi) ; ils repartent
//! des valeurs par défaut, une fois. Le journal repart dans le dossier du nouvel
//! identifiant (`celvrite.log`).

use crate::fs_ops;
use std::fs;
use std::path::{Path, PathBuf};

/// Un ancien identifiant de l'application, et le nom de son marqueur de migration.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Legacy {
    pub identifier: &'static str,
    pub name: &'static str,
}

impl Legacy {
    /// B1 : marqueur « migration depuis cet identifiant faite », dans le dossier de
    /// données de l'application.
    pub fn marker(&self) -> String {
        format!("migration-{}.done", self.name)
    }
}

/// Anciens identifiants, **du plus récent au plus ancien** : on reprend le premier
/// qui existe.
pub const LEGACY: &[Legacy] = &[
    Legacy {
        identifier: "io.github.esyrisx.velin",
        name: "velin",
    },
    Legacy {
        identifier: "io.github.marklite",
        name: "marklite",
    },
];

/// Ce qui a été copié (journal, tests).
#[derive(Debug, Default, PartialEq, Eq)]
pub struct Migrated {
    /// Ancien identifiant repris (`None` : aucun, ou migration déjà faite).
    pub from: Option<&'static str>,
    pub recent: bool,
    pub copies: usize,
}

/// Dossier équivalent pour un ancien identifiant : même parent, dernier élément
/// remplacé. `None` si `dir` ne se termine pas par `identifier` (emplacement
/// inattendu : on ne devine rien).
pub fn legacy_dir(dir: &Path, identifier: &str, legacy: &str) -> Option<PathBuf> {
    (dir.file_name()? == identifier).then(|| dir.with_file_name(legacy))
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

/// Migre depuis l'ancien identifiant le plus récent qui existe ([`LEGACY`]).
/// `config_dir` et `data_dir` : dossiers du NOUVEL identifiant (ceux de Tauri),
/// `None` si inconnus.
pub fn migrate(config_dir: Option<&Path>, data_dir: Option<&Path>, identifier: &str) -> Migrated {
    migrate_from(config_dir, data_dir, identifier, LEGACY)
}

/// [`migrate`] avec une liste d'anciens identifiants donnée (tests).
pub fn migrate_from(
    config_dir: Option<&Path>,
    data_dir: Option<&Path>,
    identifier: &str,
    legacies: &[Legacy],
) -> Migrated {
    let mut done = Migrated::default();
    // B1 : une seule migration par installation. Sans dossier de données, pas de
    // marqueur possible : on ne migre pas (sinon la migration serait rejouée).
    let Some(data) = data_dir else {
        return done;
    };
    let old_config = |l: &Legacy| config_dir.and_then(|c| legacy_dir(c, identifier, l.identifier));
    let old_data = |l: &Legacy| legacy_dir(data, identifier, l.identifier);
    // Le plus récent qui existe ; les plus anciens sont ignorés.
    let Some(legacy) = legacies.iter().find(|l| {
        old_config(l).is_some_and(|d| d.is_dir()) || old_data(l).is_some_and(|d| d.is_dir())
    }) else {
        return done;
    };
    let marker = data.join(legacy.marker());
    if marker.exists() {
        return done;
    }
    done.from = Some(legacy.identifier);
    let mut errors = 0usize;

    if let (Some(config), Some(old)) = (config_dir, old_config(legacy)) {
        let target = config.join("recent.json");
        let old = old.join("recent.json");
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

    let target = data.join("recovery");
    // Règle de 7.1 gardée : seulement si l'application n'a encore aucune copie. Elle
    // protège aussi une installation antérieure au marqueur dont les copies migrées
    // ont déjà été ignorées ou récupérées.
    if let Some(old) = old_data(legacy)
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

    log::info!(
        "migration depuis {} : recent.json {}, {} copie(s) de récupération",
        legacy.identifier,
        if done.recent { "copié" } else { "non" },
        done.copies
    );
    if errors > 0 {
        // Pas de marqueur : nouvel essai au prochain lancement.
        log::warn!("migration : {errors} erreur(s), nouvel essai au prochain lancement");
        return done;
    }
    let written = fs::create_dir_all(data)
        .map_err(|e| e.to_string())
        .and_then(|()| {
            fs_ops::write_atomic(&marker, legacy.identifier.as_bytes())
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

    const NEW: &str = "io.github.esyrisx.celvrite";
    const VELIN: &str = "io.github.esyrisx.velin";
    const MARKLITE: &str = "io.github.marklite";

    /// Arborescence d'essai : `racine/config/<id>` et `racine/data/<id>`.
    struct Dirs {
        _root: tempfile::TempDir,
        config: PathBuf,
        data: PathBuf,
        root: PathBuf,
    }

    impl Dirs {
        fn old_config(&self, id: &str) -> PathBuf {
            self.root.join("config").join(id)
        }
        fn old_data(&self, id: &str) -> PathBuf {
            self.root.join("data").join(id)
        }
    }

    fn dirs() -> Dirs {
        let root = tempfile::tempdir().unwrap();
        let path = root.path().to_path_buf();
        Dirs {
            config: path.join("config").join(NEW),
            data: path.join("data").join(NEW),
            root: path,
            _root: root,
        }
    }

    fn write(path: &Path, content: &str) {
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, content).unwrap();
    }

    fn run(d: &Dirs) -> Migrated {
        migrate(Some(&d.config), Some(&d.data), NEW)
    }

    fn names_in(dir: &Path) -> Vec<String> {
        let mut names: Vec<String> = fs::read_dir(dir)
            .unwrap()
            .map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
            .collect();
        names.sort();
        names
    }

    #[test]
    fn the_legacy_list_goes_from_the_most_recent_to_the_oldest() {
        let ids: Vec<&str> = LEGACY.iter().map(|l| l.identifier).collect();
        assert_eq!(ids, [VELIN, MARKLITE]);
        assert_eq!(LEGACY[0].marker(), "migration-velin.done");
        assert_eq!(LEGACY[1].marker(), "migration-marklite.done");
    }

    #[test]
    fn the_legacy_dir_replaces_only_the_last_component_that_is_the_identifier() {
        assert_eq!(
            legacy_dir(
                Path::new("/home/x/.config/io.github.esyrisx.celvrite"),
                NEW,
                VELIN
            ),
            Some(PathBuf::from("/home/x/.config/io.github.esyrisx.velin"))
        );
        assert_eq!(
            legacy_dir(Path::new("/home/x/.config/autre"), NEW, VELIN),
            None
        );
        assert_eq!(legacy_dir(Path::new("/"), NEW, VELIN), None);
    }

    /// N2 : Velin seul. Fichiers récents et copies repris, jamais les verrous ni les
    /// temporaires ; l'ancien dossier reste intact ; marqueur de Velin écrit.
    #[test]
    fn velin_alone_is_migrated_without_touching_its_folders() {
        let d = dirs();
        write(
            &d.old_config(VELIN).join("recent.json"),
            r#"{"version":1,"files":["/a.md"]}"#,
        );
        let old = d.old_data(VELIN).join("recovery");
        write(&old.join("copy-s1-1.json"), "{\"texte\":1}");
        write(&old.join("copy-s1-2.json"), "{\"texte\":2}");
        write(&old.join("session-s1.lock"), "");
        write(&old.join(".copy-s1-3.json.velin-tmp"), "temporaire");

        assert_eq!(
            run(&d),
            Migrated {
                from: Some(VELIN),
                recent: true,
                copies: 2
            }
        );
        assert_eq!(
            fs::read_to_string(d.config.join("recent.json")).unwrap(),
            r#"{"version":1,"files":["/a.md"]}"#
        );
        assert_eq!(
            names_in(&d.data.join("recovery")),
            ["copy-s1-1.json", "copy-s1-2.json"]
        );
        assert!(d.data.join("migration-velin.done").is_file());
        assert!(!d.data.join("migration-marklite.done").exists());
        // Ancien dossier intact.
        assert!(d.old_config(VELIN).join("recent.json").is_file());
        assert_eq!(fs::read_dir(&old).unwrap().count(), 4);
    }

    /// N2 : MarkLite seul (jamais installé Velin) : repris comme avant.
    #[test]
    fn marklite_alone_is_still_migrated() {
        let d = dirs();
        write(&d.old_config(MARKLITE).join("recent.json"), "marklite");
        write(
            &d.old_data(MARKLITE).join("recovery/copy-m-1.json"),
            "copie marklite",
        );
        assert_eq!(
            run(&d),
            Migrated {
                from: Some(MARKLITE),
                recent: true,
                copies: 1
            }
        );
        assert_eq!(
            fs::read_to_string(d.config.join("recent.json")).unwrap(),
            "marklite"
        );
        assert!(d.data.join("migration-marklite.done").is_file());
        assert!(d
            .old_data(MARKLITE)
            .join("recovery/copy-m-1.json")
            .is_file());
    }

    /// N2 : les deux : Velin (le plus récent) est repris, MarkLite est ignoré, même
    /// au lancement suivant.
    #[test]
    fn with_both_velin_wins_and_marklite_is_ignored() {
        let d = dirs();
        write(&d.old_config(VELIN).join("recent.json"), "velin");
        write(
            &d.old_data(VELIN).join("recovery/copy-v-1.json"),
            "copie velin",
        );
        write(&d.old_config(MARKLITE).join("recent.json"), "marklite");
        write(
            &d.old_data(MARKLITE).join("recovery/copy-m-1.json"),
            "copie marklite",
        );
        assert_eq!(
            run(&d),
            Migrated {
                from: Some(VELIN),
                recent: true,
                copies: 1
            }
        );
        assert_eq!(
            fs::read_to_string(d.config.join("recent.json")).unwrap(),
            "velin"
        );
        assert_eq!(names_in(&d.data.join("recovery")), ["copy-v-1.json"]);
        assert_eq!(run(&d), Migrated::default());
        assert!(!d.data.join("recovery/copy-m-1.json").exists());
        assert!(!d.data.join("migration-marklite.done").exists());
    }

    /// Velin installé mais sans dossier de données (jamais lancé, ou nettoyé) : son
    /// dossier de configuration suffit pour le préférer à MarkLite.
    #[test]
    fn a_velin_config_folder_alone_is_enough_to_prefer_velin() {
        let d = dirs();
        write(&d.old_config(VELIN).join("recent.json"), "velin");
        write(
            &d.old_data(MARKLITE).join("recovery/copy-m-1.json"),
            "copie marklite",
        );
        let done = run(&d);
        assert_eq!(done.from, Some(VELIN));
        assert_eq!(done.copies, 0);
        assert!(!d.data.join("recovery").exists());
    }

    #[test]
    fn nothing_is_copied_over_existing_files_and_a_second_launch_changes_nothing() {
        let d = dirs();
        write(&d.old_config(VELIN).join("recent.json"), "ancien");
        write(
            &d.old_data(VELIN).join("recovery/copy-s1-1.json"),
            "ancienne copie",
        );
        write(&d.config.join("recent.json"), "nouveau");
        write(&d.data.join("recovery/copy-s2-1.json"), "nouvelle copie");
        let done = run(&d);
        assert_eq!((done.recent, done.copies), (false, 0));
        assert_eq!(
            fs::read_to_string(d.config.join("recent.json")).unwrap(),
            "nouveau"
        );
        assert_eq!(fs::read_dir(d.data.join("recovery")).unwrap().count(), 1);
        assert_eq!(run(&d), Migrated::default());
    }

    /// B1 et N2 : une copie migrée puis effacée (« Ignorer », ou récupérée puis
    /// enregistrée) n'est jamais recopiée au redémarrage.
    #[test]
    fn a_migrated_copy_deleted_then_restart_is_not_copied_again() {
        let d = dirs();
        write(
            &d.old_data(VELIN).join("recovery/copy-s1-1.json"),
            "ancienne copie",
        );
        assert_eq!(run(&d).copies, 1);
        fs::remove_file(d.data.join("recovery/copy-s1-1.json")).unwrap();
        assert_eq!(run(&d), Migrated::default());
        assert!(!d.data.join("recovery/copy-s1-1.json").exists());
        assert!(d.old_data(VELIN).join("recovery/copy-s1-1.json").is_file());
    }

    /// B1 : même chose pour recent.json.
    #[test]
    fn a_migrated_recent_list_deleted_is_not_copied_again() {
        let d = dirs();
        write(&d.old_config(VELIN).join("recent.json"), "ancien");
        assert!(run(&d).recent);
        fs::remove_file(d.config.join("recent.json")).unwrap();
        assert_eq!(run(&d), Migrated::default());
        assert!(!d.config.join("recent.json").exists());
    }

    /// B1 et N2 : erreur pendant la migration → pas de marqueur, nouvel essai au
    /// lancement suivant (qui réussit une fois la cause levée).
    #[test]
    fn an_error_during_migration_writes_no_marker_and_is_retried() {
        let d = dirs();
        write(&d.old_data(VELIN).join("recovery/copy-s1-1.json"), "copie");
        // `recovery` est un fichier : impossible d'y créer la copie.
        write(&d.data.join("recovery"), "pas un dossier");
        assert_eq!(run(&d).copies, 0);
        assert!(!d.data.join("migration-velin.done").exists());
        fs::remove_file(d.data.join("recovery")).unwrap();
        assert_eq!(run(&d).copies, 1);
        assert!(d.data.join("migration-velin.done").is_file());
    }

    #[test]
    fn no_old_folder_or_unknown_folders_mean_nothing_to_do() {
        let d = dirs();
        assert_eq!(run(&d), Migrated::default());
        assert!(!d.config.exists());
        // Aucun ancien dossier : pas de marqueur (rien à protéger).
        assert!(!d.data.exists());
        assert_eq!(migrate(None, None, NEW), Migrated::default());
        // Dossiers qui ne se terminent pas par l'identifiant : on ne devine rien.
        write(&d.old_config(VELIN).join("recent.json"), "ancien");
        let elsewhere = d.data.with_file_name("autre");
        assert_eq!(migrate(None, Some(&elsewhere), NEW), Migrated::default());
    }

    #[test]
    fn same_folder_for_configuration_and_data_works_too() {
        // Windows et macOS : un seul dossier (Roaming / Application Support).
        let root = tempfile::tempdir().unwrap();
        let new = root.path().join(NEW);
        let old = root.path().join(VELIN);
        write(&old.join("recent.json"), "r");
        write(&old.join("recovery/copy-s1-1.json"), "c");
        assert_eq!(
            migrate(Some(&new), Some(&new), NEW),
            Migrated {
                from: Some(VELIN),
                recent: true,
                copies: 1
            }
        );
        assert!(new.join("recent.json").is_file());
        assert!(new.join("recovery/copy-s1-1.json").is_file());
        // Le marqueur de l'ancien Velin (`migration-marklite.done`, écrit par Velin
        // dans SON dossier) n'est jamais lu ici : seul compte le dossier de Celvrite.
        assert!(new.join("migration-velin.done").is_file());
    }

    /// Une liste d'identifiants donnée (fonction générale).
    #[test]
    fn migrate_from_uses_the_given_list_in_order() {
        let d = dirs();
        write(&d.old_config(MARKLITE).join("recent.json"), "m");
        let only_velin = [LEGACY[0]];
        assert_eq!(
            migrate_from(Some(&d.config), Some(&d.data), NEW, &only_velin),
            Migrated::default()
        );
        assert_eq!(
            migrate_from(Some(&d.config), Some(&d.data), NEW, LEGACY).from,
            Some(MARKLITE)
        );
    }
}
