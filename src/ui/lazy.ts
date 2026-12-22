/**
 * P2 : parties de l'interface chargées à la demande, par `import()`, au premier usage
 * (panneau de paramètres, dialogues d'insertion, recherche, export).
 *
 * - Un seul chargement à la fois ; une fois chargé, le module est gardé.
 * - Échec (fichier manquant, erreur) : `onError` reçoit l'erreur (message à
 *   l'utilisateur), `load()` renvoie `null` ; l'application reste utilisable et un
 *   nouvel appel réessaie. Aucun document n'est touché : ces parties ne font rien
 *   tant qu'elles ne sont pas chargées.
 */
export interface LazyModule<T> {
  /** Module chargé, ou `null` après un échec. */
  load(): Promise<T | null>;
  /** Module déjà chargé, sans attendre. */
  readonly current: T | null;
}

export function lazyModule<T>(
  loader: () => Promise<T>,
  onError: (error: unknown) => void,
): LazyModule<T> {
  let current: T | null = null;
  let pending: Promise<T | null> | null = null;
  return {
    get current() {
      return current;
    },
    load() {
      if (current !== null) return Promise.resolve(current);
      pending ??= loader().then(
        (module) => {
          current = module;
          pending = null;
          return module;
        },
        (error: unknown) => {
          pending = null;
          onError(error);
          return null;
        },
      );
      return pending;
    },
  };
}
