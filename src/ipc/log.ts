/**
 * Journal de diagnostic (G1), écrit par `tauri-plugin-log` dans le dossier des
 * journaux de l'application (Windows : `%LOCALAPPDATA%\io.github.marklite\logs\
 * marklite.log`), au niveau info, taille bornée avec rotation (voir `lib.rs`).
 *
 * RÈGLE : jamais de texte de document ni de contenu de fichier. Les champs sont
 * des valeurs simples (modes, tailles, nombres, booléens, noms de risques,
 * identifiants) ; les chemins sont permis (journal local).
 */
import { info } from "@tauri-apps/plugin-log";

export type LogValue = string | number | boolean | null;
export type LogFields = Readonly<Record<string, LogValue | readonly string[]>>;
export type Logger = (event: string, fields?: LogFields) => void;

function formatValue(value: LogValue | readonly string[]): string {
  if (Array.isArray(value)) return `[${value.join(",")}]`;
  if (typeof value === "string") return /^[\w.:/\\-]*$/.test(value) ? value : JSON.stringify(value);
  return String(value);
}

/** « événement clé=valeur clé=valeur » : une ligne, lisible et facile à filtrer. */
export function formatLog(event: string, fields: LogFields = {}): string {
  const parts = Object.entries(fields).map(([key, value]) => `${key}=${formatValue(value)}`);
  return [event, ...parts].join(" ");
}

/** Journal désactivé (tests, environnement sans Tauri). */
export const noLog: Logger = () => undefined;

/** Journal réel ; un échec d'écriture ne doit jamais gêner l'application. */
export const tauriLogger: Logger = (event, fields) => {
  info(formatLog(event, fields)).catch(() => undefined);
};
