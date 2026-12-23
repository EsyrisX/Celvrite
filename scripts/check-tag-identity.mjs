#!/usr/bin/env node
/**
 * P3 (0.3.0, étape 1) : l'étiquette de publication est annotée et posée par EsyrisX.
 *
 *   node scripts/check-tag-identity.mjs <type> <nom> <adresse> [<étiquette>]
 *
 * <type> : type de l'objet visé par refs/tags/<étiquette> (`git cat-file -t`) :
 * « tag » pour une étiquette annotée, « commit » pour une étiquette simple.
 * <nom>, <adresse> : signataire de l'étiquette (`git for-each-ref`,
 * `%(taggername)` et `%(taggeremail)`), vides pour une étiquette simple.
 *
 * Les journaux de la CI sont publics : un message d'erreur ne contient JAMAIS le nom ni
 * l'adresse trouvés, seulement le constat et la commande pour recréer l'étiquette.
 * Raison : des étiquettes avaient été posées avec une autre identité (revue de la
 * 0.2.0) ; afficher cette identité la publierait.
 */
import { pathToFileURL } from "node:url";

export const TAGGER_NAME = "EsyrisX";
export const TAGGER_EMAIL = "168106942+EsyrisX@users.noreply.github.com";

/** Commande qui recrée l'étiquette sur le même commit, avec le même message. */
export function recreateCommand(tag) {
  const t = tag === undefined || tag === "" ? "<étiquette>" : tag;
  return [
    `git config user.name "${TAGGER_NAME}"`,
    `git config user.email "${TAGGER_EMAIL}"`,
    `git tag -f -a ${t} "${t}^{commit}" -m "$(git tag -l --format='%(contents)' ${t})"`,
    `git push --force origin refs/tags/${t}`,
  ].join(" && ");
}

/**
 * Message d'erreur, ou `null` si l'étiquette est annotée et posée par EsyrisX.
 * `email` peut être donné avec ou sans chevrons (`%(taggeremail)` les ajoute).
 */
export function checkTagIdentity({ type, name, email }, tag) {
  const fix = `Recréer l'étiquette avec l'identité EsyrisX, dans le clone : ${recreateCommand(tag)}`;
  if (type !== "tag") {
    return `l'étiquette doit être annotée (étiquette simple refusée). ${fix}`;
  }
  const address = (email ?? "").trim().replace(/^<(.*)>$/u, "$1");
  if ((name ?? "").trim() !== TAGGER_NAME || address !== TAGGER_EMAIL) {
    return `signataire différent d'EsyrisX. ${fix}`;
  }
  return null;
}

// Lancé en ligne de commande ? Comparaison portable (F1 de la 0.2.0) : sous Windows,
// argv[1] vaut « D:\…\x.mjs » et import.meta.url « file:///D:/…/x.mjs ».
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [type, name, email, tag] = process.argv.slice(2);
  const error = checkTagIdentity({ type, name, email }, tag);
  if (error !== null) {
    // Commande de workflow GitHub : « % » s'écrit %25 (sinon pris pour un échappement).
    console.error(`::error::${error.replaceAll("%", "%25")}`);
    process.exit(1);
  }
  console.log("Étiquette annotée, signataire EsyrisX.");
}
