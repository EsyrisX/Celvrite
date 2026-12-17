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
  // Lettres (accentuées comprises), chiffres et quelques séparateurs : tel quel.
  // Espaces, guillemets et autres caractères : entre guillemets (H4).
  if (typeof value === "string") {
    return /^[\p{L}\p{N}_.:/\\-]*$/u.test(value) ? value : JSON.stringify(value);
  }
  return String(value);
}

/** « événement clé=valeur clé=valeur » : une ligne, lisible et facile à filtrer. */
export function formatLog(event: string, fields: LogFields = {}): string {
  const parts = Object.entries(fields).map(([key, value]) => `${key}=${formatValue(value)}`);
  return [event, ...parts].join(" ");
}

/** Journal désactivé (tests, environnement sans Tauri). */
export const noLog: Logger = () => undefined;

/**
 * Écritures en file (H4) : chaque ligne part par un appel IPC asynchrone, que
 * Tauri peut traiter dans le désordre (une ligne `.décision` apparaissait avant
 * la ligne qui l'annonce). La ligne suivante n'est envoyée qu'une fois la
 * précédente écrite (ou en échec). Un échec ne doit jamais gêner l'application.
 */
export function createSerialLogger(write: (line: string) => Promise<void>): Logger {
  let queue: Promise<void> = Promise.resolve();
  return (event, fields) => {
    const line = formatLog(event, fields);
    queue = queue.then(
      () => write(line).catch(() => undefined),
      () => undefined,
    );
  };
}

/** Journal réel. */
export const tauriLogger: Logger = createSerialLogger((line) => info(line));
