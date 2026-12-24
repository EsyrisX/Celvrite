//! G1 (0.4.0) : compatibilité des paquets Linux avec glibc 2.34.
//!
//! La mise en page PMD (`read-fonts`, dépendance de `pmd-layout`) appelle `f32::hypot`,
//! que la bibliothèque standard de Rust confie à `hypotf` de la libm. Depuis glibc 2.35,
//! la version par défaut de ce symbole est `hypotf@GLIBC_2.35` : un binaire construit
//! sur Ubuntu 22.04 (glibc 2.35) l'exige, et les `.deb` et `.rpm` dépassaient la limite
//! de 2.34 (`scripts/check-glibc.sh`). `hypot` (en `f64`) a le même problème
//! (`hypot@GLIBC_2.35`) : on ne peut pas simplement l'appeler à la place.
//!
//! Solution : sous Linux avec glibc seulement, l'édition de liens renomme toute
//! référence à `hypotf` en `__wrap_hypotf` (`-Wl,--wrap=hypotf`, posé par `build.rs`),
//! défini ici en Rust pur, sans la libm. Celvrite ne définit pas de symbole `hypotf` :
//! il ne peut donc pas remplacer celui que d'autres bibliothèques du système
//! (WebKitGTK...) obtiennent de la libm. Choix et risques : `ARCHITECTURE.md`,
//! « Compatibilité glibc 2.34 (G1) ».
//!
//! Module compilé seulement pour Linux avec glibc (`lib.rs`).
//!
//! Le calcul est celui de glibc 2.35 et suivantes (`sysdeps/ieee754/flt-32/e_hypotf.c`) :
//! carrés et somme en `f64`, racine en `f64`, arrondi en `f32`. Les carrés d'un `f32`
//! sont exacts en `f64` et ne peuvent ni déborder ni tomber dans les sous-normaux : le
//! résultat est bit pour bit celui de glibc (test sur un jeu de valeurs et des valeurs
//! aléatoires). Seule différence : `errno` n'est pas mis à `ERANGE` quand le résultat
//! déborde, ce que Rust ne lit jamais.

/// `hypotf` de glibc 2.35, en Rust pur. Infini si l'un des deux est infini (même avec
/// un NaN silencieux en face), NaN si l'un des deux est NaN (ou si un NaN signalant
/// accompagne un infini), sinon `sqrt(x² + y²)` calculé en `f64`.
pub fn hypotf(x: f32, y: f32) -> f32 {
    if !x.is_finite() || !y.is_finite() {
        if (x.is_infinite() || y.is_infinite()) && !is_signaling(x) && !is_signaling(y) {
            return f32::INFINITY;
        }
        return x + y;
    }
    let (x, y) = (f64::from(x), f64::from(y));
    // `sqrt` est une instruction du processeur (aucun appel à la libm).
    (x * x + y * y).sqrt() as f32
}

/// NaN signalant : bit « silencieux » (le plus fort de la mantisse) à zéro.
fn is_signaling(value: f32) -> bool {
    value.is_nan() && value.to_bits() & 0x0040_0000 == 0
}

/// Cible de `-Wl,--wrap=hypotf` (Linux, glibc). `#[no_mangle]` : l'éditeur de liens la
/// cherche sous ce nom exact ; `KEEP` l'empêche d'être retirée par l'optimisation à
/// l'édition de liens (LTO), qui ne voit aucun appel avant le renommage.
#[no_mangle]
pub extern "C" fn __wrap_hypotf(x: f32, y: f32) -> f32 {
    hypotf(x, y)
}

#[used]
static KEEP: extern "C" fn(f32, f32) -> f32 = __wrap_hypotf;

#[cfg(test)]
mod tests {
    use super::*;

    /// Même résultat bit pour bit (deux NaN comptent comme égaux).
    fn same(a: f32, b: f32) -> bool {
        a.to_bits() == b.to_bits() || (a.is_nan() && b.is_nan())
    }

    fn reference(x: f32, y: f32) -> f32 {
        // `f32::hypot` passe lui-même par `__wrap_hypotf` dans ce binaire de test : la comparaison se fait contre la libm, appelée directement
        // par son ancienne version, toujours fournie.
        #[cfg(target_arch = "x86_64")]
        {
            libm_hypotf(x, y)
        }
        #[cfg(not(target_arch = "x86_64"))]
        {
            x.hypot(y)
        }
    }

    #[cfg(target_arch = "x86_64")]
    fn libm_hypotf(x: f32, y: f32) -> f32 {
        // `__hypotf_finite` n'existe plus ; `hypotf@GLIBC_2.2.5` est le même calcul
        // (`__ieee754_hypotf`), seule la gestion d'`errno` diffère. Lu par `dlsym` /
        // `dlvsym` pour ne pas être renommé par `--wrap`.
        use std::ffi::{c_char, c_void, CStr};
        extern "C" {
            fn dlopen(name: *const c_char, flags: i32) -> *mut c_void;
            fn dlvsym(
                handle: *mut c_void,
                name: *const c_char,
                version: *const c_char,
            ) -> *mut c_void;
        }
        const RTLD_NOW: i32 = 2;
        let lib = c"libm.so.6";
        let name: &CStr = c"hypotf";
        let version: &CStr = c"GLIBC_2.35";
        // SAFETY : bibliothèque du système, symbole de signature connue
        // (`float hypotf(float, float)`), jamais déchargée.
        unsafe {
            let handle = dlopen(lib.as_ptr(), RTLD_NOW);
            assert!(!handle.is_null(), "libm introuvable");
            let mut symbol = dlvsym(handle, name.as_ptr(), version.as_ptr());
            if symbol.is_null() {
                // glibc plus ancienne que 2.35 : la seule version est la première.
                symbol = dlvsym(handle, name.as_ptr(), c"GLIBC_2.2.5".as_ptr());
            }
            assert!(!symbol.is_null(), "hypotf introuvable dans la libm");
            let function: extern "C" fn(f32, f32) -> f32 = std::mem::transmute(symbol);
            function(x, y)
        }
    }

    #[test]
    fn hypotf_identique_a_la_libm_sur_les_cas_limites() {
        let snan = f32::from_bits(0x7f80_0001);
        let special = [
            0.0,
            -0.0,
            1.0,
            -1.0,
            3.0,
            4.0,
            0.5,
            f32::MIN_POSITIVE,
            f32::MIN_POSITIVE / 2.0, // sous-normal
            f32::from_bits(1),       // plus petit sous-normal
            -f32::from_bits(1),
            f32::EPSILON,
            1e-20,
            1e20,
            1.0e38,
            f32::MAX,
            -f32::MAX,
            f32::INFINITY,
            f32::NEG_INFINITY,
            f32::NAN,
            -f32::NAN,
            snan,
            std::f32::consts::PI,
            16_777_217.0,
        ];
        for &x in &special {
            for &y in &special {
                let (ours, libm) = (hypotf(x, y), reference(x, y));
                assert!(
                    same(ours, libm),
                    "hypotf({x:e}, {y:e}) : {ours:e} ({:#x}) contre {libm:e} ({:#x})",
                    ours.to_bits(),
                    libm.to_bits()
                );
            }
        }
        // Valeurs connues, indépendantes de la libm.
        assert_eq!(hypotf(3.0, 4.0), 5.0);
        assert_eq!(hypotf(f32::INFINITY, f32::NAN), f32::INFINITY);
        assert!(hypotf(f32::NAN, 1.0).is_nan());
        assert_eq!(hypotf(f32::MAX, f32::MAX), f32::INFINITY);
        assert_eq!(hypotf(f32::from_bits(1), 0.0), f32::from_bits(1));
    }

    #[test]
    fn hypotf_identique_a_la_libm_sur_des_valeurs_aleatoires() {
        // Générateur reproductible (xorshift) : bits quelconques, donc toutes les
        // exposants, signes, sous-normaux et NaN.
        let mut state: u64 = 0x9E37_79B9_7F4A_7C15;
        let mut next = || {
            state ^= state << 13;
            state ^= state >> 7;
            state ^= state << 17;
            state
        };
        for _ in 0..200_000 {
            let bits = next();
            let (x, y) = (
                f32::from_bits(bits as u32),
                f32::from_bits((bits >> 32) as u32),
            );
            let (ours, libm) = (hypotf(x, y), reference(x, y));
            assert!(
                same(ours, libm),
                "hypotf({x:e}, {y:e}) : {ours:e} contre {libm:e}"
            );
        }
    }

    /// Le renommage est effectif dans ce binaire de test : `f32::hypot` arrive dans
    /// `__wrap_hypotf`. Preuve par `errno` : la libm le met à `ERANGE` quand le résultat
    /// déborde, la version de Celvrite n'y touche pas.
    #[cfg(target_arch = "x86_64")]
    #[test]
    fn f32_hypot_passe_par_la_version_de_celvrite() {
        extern "C" {
            fn __errno_location() -> *mut i32;
        }
        const ERANGE: i32 = 34;
        let big = std::hint::black_box(f32::MAX);
        // SAFETY : `errno` du fil courant, toujours valide.
        unsafe {
            *__errno_location() = 0;
            assert_eq!(libm_hypotf(big, big), f32::INFINITY);
            assert_eq!(
                *__errno_location(),
                ERANGE,
                "la libm signale le débordement"
            );
            *__errno_location() = 0;
            assert_eq!(big.hypot(big), f32::INFINITY);
            assert_eq!(
                *__errno_location(),
                0,
                "f32::hypot n'est pas passé par __wrap_hypotf"
            );
        }
    }
}
