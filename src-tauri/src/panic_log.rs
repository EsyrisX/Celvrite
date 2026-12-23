//! P3 : message de plantage dans le journal (`celvrite.log`).
//!
//! Sans ce crochet, un plantage (`panic!`) n'écrit son message que sur la sortie
//! d'erreur : sous Windows, l'application compilée n'a pas de console
//! (`windows_subsystem = "windows"`), le message est donc perdu. Le crochet l'écrit
//! dans le journal (niveau erreur), puis appelle le comportement par défaut (sortie
//! d'erreur, déroulement de la pile : `panic` reste `unwind` dans le profil release).
//!
//! Règle du journal : jamais de texte de document. Certains messages de la
//! bibliothèque standard citent une chaîne entre accents graves (par exemple une
//! découpe de texte hors d'une limite de caractère) : ces passages sont masqués.

use std::panic::PanicHookInfo;

/// Remplace chaque passage entre accents graves par « `…` ».
fn mask_quoted(message: &str) -> String {
    let mut out = String::with_capacity(message.len());
    let mut inside = false;
    for part in message.split('`') {
        if inside {
            out.push_str("`…`");
        } else {
            out.push_str(part);
        }
        inside = !inside;
    }
    // Nombre impair d'accents graves : la fin non fermée est aussi masquée.
    out
}

/// Texte d'un plantage pour le journal : fil, message (passages cités masqués),
/// emplacement dans le code.
pub fn describe(info: &PanicHookInfo<'_>) -> String {
    let payload = info.payload();
    let message = payload
        .downcast_ref::<&str>()
        .map(|s| (*s).to_owned())
        .or_else(|| payload.downcast_ref::<String>().cloned())
        .unwrap_or_else(|| "(message non textuel)".to_owned());
    let location = info
        .location()
        .map(|l| format!("{}:{}:{}", l.file(), l.line(), l.column()))
        .unwrap_or_else(|| "emplacement inconnu".to_owned());
    let thread = std::thread::current();
    let thread = thread.name().unwrap_or("sans nom");
    format!(
        "plantage (fil {thread}) : {} ({location})",
        mask_quoted(&message)
    )
}

/// Installe le crochet : journal d'abord, puis comportement par défaut.
pub fn install() {
    let default = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        log::error!("{}", describe(info));
        log::logger().flush();
        default(info);
    }));
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::{Mutex, OnceLock};

    /// Journal de test : garde les messages d'erreur.
    struct Capture(Mutex<Vec<String>>);

    impl log::Log for Capture {
        fn enabled(&self, metadata: &log::Metadata<'_>) -> bool {
            metadata.level() <= log::Level::Error
        }
        fn log(&self, record: &log::Record<'_>) {
            if self.enabled(record.metadata()) {
                self.0
                    .lock()
                    .unwrap_or_else(|e| e.into_inner())
                    .push(record.args().to_string());
            }
        }
        fn flush(&self) {}
    }

    /// Le crochet est global : les tests qui l'installent passent l'un après l'autre.
    static SERIAL: Mutex<()> = Mutex::new(());

    fn capture() -> &'static Capture {
        static CAPTURE: OnceLock<&'static Capture> = OnceLock::new();
        CAPTURE.get_or_init(|| {
            let capture: &'static Capture = Box::leak(Box::new(Capture(Mutex::new(Vec::new()))));
            // Aucun autre test n'installe de journal ; si c'était le cas, ce test échoue.
            log::set_logger(capture).expect("journal de test");
            log::set_max_level(log::LevelFilter::Error);
            capture
        })
    }

    #[test]
    fn passages_between_backticks_are_masked() {
        assert_eq!(mask_quoted("sans citation"), "sans citation");
        assert_eq!(
            mask_quoted("byte index 3 is not a char boundary; it is inside 'é' of `texte secret`"),
            "byte index 3 is not a char boundary; it is inside 'é' of `…`"
        );
        assert_eq!(mask_quoted("a `b` c `d"), "a `…` c `…`");
    }

    #[test]
    fn a_panic_writes_its_message_and_location_to_the_log() {
        let _serial = SERIAL.lock().unwrap_or_else(|e| e.into_inner());
        let capture = capture();
        install();
        let line = line!() + 2;
        let result = std::panic::catch_unwind(|| {
            panic!("plantage de test {}", 42);
        });
        // Retour au crochet par défaut (les autres tests ne sont pas concernés).
        let _ = std::panic::take_hook();
        assert!(result.is_err());
        let logged = capture.0.lock().unwrap_or_else(|e| e.into_inner()).clone();
        let entry = logged
            .iter()
            .find(|l| l.contains("plantage de test 42"))
            .expect("message de plantage dans le journal");
        assert!(entry.starts_with("plantage (fil "), "{entry}");
        assert!(
            entry.contains(&format!("panic_log.rs:{line}:")),
            "emplacement attendu ligne {line} : {entry}"
        );
    }

    #[test]
    fn document_text_quoted_by_the_standard_library_is_not_logged() {
        let _serial = SERIAL.lock().unwrap_or_else(|e| e.into_inner());
        let capture = capture();
        install();
        let text = String::from("é secret");
        let result = std::panic::catch_unwind(|| {
            // Découpe au milieu d'un caractère : message de la bibliothèque standard
            // qui cite la chaîne entre accents graves.
            let _ = &text[0..1];
        });
        let _ = std::panic::take_hook();
        assert!(result.is_err());
        let logged = capture.0.lock().unwrap_or_else(|e| e.into_inner()).clone();
        let entry = logged
            .iter()
            .find(|l| l.contains("char boundary"))
            .expect("message de découpe dans le journal");
        assert!(!entry.contains("secret"), "{entry}");
    }
}
