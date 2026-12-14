// Empêche l'ouverture d'une console noire à côté de la fenêtre sous Windows (en release).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    marklite_lib::run();
}
