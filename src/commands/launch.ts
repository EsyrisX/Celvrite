/**
 * Fichiers reçus du système (6.1, 6.2), côté front.
 *
 * Rust met en file les fichiers passés en arguments (double-clic, ligne de
 * commande), ceux d'un second lancement (instance unique) et ceux de l'événement
 * d'ouverture de macOS, puis envoie un signal sans contenu. Ce module TIRE la
 * file : au démarrage (des fichiers ont pu arriver avant qu'on écoute), puis à
 * chaque signal. Il ne voit ni ne renvoie aucun chemin : seulement des
 * identifiants, ouverts un par un par `Workspace.openLaunched` (même chemin que
 * « Ouvrir » : décision de mode G2, onglet réactivé, garde de taille, récents).
 *
 * Les lectures sont SÉRIALISÉES : deux signaux rapprochés ne font pas s'entrelacer
 * deux séries d'ouvertures (l'ordre des onglets est celui de réception).
 */
import type { LaunchApi } from "../ipc";
import { errorMessage } from "../ui/errors";

export interface LaunchDeps {
  readonly api: Pick<LaunchApi, "pending">;
  /** Ouvre un fichier reçu (en pratique `workspace.openLaunched`). */
  readonly open: (id: number) => Promise<unknown>;
  readonly notifyError: (message: string) => void;
}

/** Renvoie la fonction qui ouvre les fichiers en attente (à appeler à chaque signal). */
export function createLaunchHandler(deps: LaunchDeps): () => Promise<void> {
  let queue: Promise<void> = Promise.resolve();
  const drain = async (): Promise<void> => {
    try {
      const items = await deps.api.pending();
      for (const item of items) {
        // Chaque échec (fichier introuvable, non UTF-8...) est signalé par
        // `Workspace` et n'empêche pas d'ouvrir les suivants.
        await deps.open(item.id);
      }
    } catch (error) {
      deps.notifyError(errorMessage(error));
    }
  };
  return () => {
    queue = queue.then(drain);
    return queue;
  };
}
