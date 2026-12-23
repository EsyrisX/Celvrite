/**
 * 7.3 : identité de Celvrite dans l'interface.
 *
 * - Barre d'outils : le symbole (les deux formes du logo, sans le mot) et le mot
 *   « Celvrite » écrit avec la police de l'application. Décoratif (`aria-hidden` : le
 *   titre de la fenêtre dit déjà le nom), largeur fixe, identique dans les deux
 *   modes : ne décale aucun bouton (6.14).
 * - « À propos de Celvrite » (panneau des paramètres) : le même symbole et le nom
 *   écrit avec la police de l'application (N3, 0.2.0 : les logos `logo*.svg` du pack
 *   précédent dessinent encore l'ancien nom ; le nouveau pack arrive à l'étape 2),
 *   puis version, licence, adresse du dépôt en texte sélectionnable. Aucun lien
 *   cliquable : ouvrir une adresse demanderait une permission (refusé par la décision
 *   d'EsyrisX).
 *
 * Le SVG est servi comme fichier de l'application (`?url&no-inline` : jamais en
 * `data:`), donc couvert par `img-src 'self'` : la CSP ne change pas.
 */
import { version } from "../../package.json";
import symbolUrl from "../../assets/brand/icon.svg?url&no-inline";
import { t } from "../i18n";

/** Adresse du dépôt (ancien nom du dépôt renommé par EsyrisX juste avant la 0.2.0). */
export const REPOSITORY_URL = "https://github.com/EsyrisX/Celvrite";

/** Version de l'application (celle de `package.json`, testée égale à Cargo et Tauri). */
export const APP_VERSION: string = version;

/** Symbole et nom au début de la barre d'outils. */
export function createBrandMark(): HTMLElement {
  const mark = document.createElement("div");
  mark.className = "ml-brand";
  mark.setAttribute("aria-hidden", "true");
  const symbol = document.createElement("img");
  symbol.className = "ml-brand__symbol";
  symbol.src = symbolUrl;
  symbol.alt = "";
  symbol.draggable = false;
  const name = document.createElement("span");
  name.className = "ml-brand__name";
  name.textContent = t.appName;
  mark.append(symbol, name);
  return mark;
}

/** Section « À propos de Celvrite » du panneau des paramètres. */
export function createAboutSection(): HTMLElement {
  const section = document.createElement("section");
  section.className = "ml-about";
  const heading = document.createElement("h3");
  heading.className = "ml-about__title";
  heading.id = `ml-about-${Math.random().toString(36).slice(2, 8)}`;
  heading.textContent = t.brand.aboutTitle;
  section.setAttribute("aria-labelledby", heading.id);

  // N3 : symbole + nom en texte, lisibles dans les deux thèmes. Décoratif : le titre
  // de la section dit déjà le nom.
  const mark = document.createElement("div");
  mark.className = "ml-about__mark";
  mark.setAttribute("aria-hidden", "true");
  const symbol = document.createElement("img");
  symbol.className = "ml-about__symbol";
  symbol.src = symbolUrl;
  symbol.alt = "";
  symbol.draggable = false;
  const name = document.createElement("span");
  name.className = "ml-about__name";
  name.textContent = t.appName;
  mark.append(symbol, name);

  const facts = document.createElement("dl");
  facts.className = "ml-about__facts";
  const fact = (label: string, value: string, className?: string): void => {
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    dd.textContent = value;
    if (className) dd.className = className;
    facts.append(dt, dd);
  };
  fact(t.brand.version, APP_VERSION);
  fact(t.brand.license, t.brand.licenseName);
  fact(t.brand.repository, REPOSITORY_URL, "ml-about__url");

  // D4 : licences des composants tiers (texte seulement, comme l'adresse du dépôt).
  const notices = document.createElement("p");
  notices.className = "ml-about__notices";
  notices.textContent = t.brand.thirdParty;

  section.append(heading, mark, facts, notices);
  return section;
}
