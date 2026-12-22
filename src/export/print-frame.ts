/**
 * 6.13 : impression d'une page HTML sans jamais remplacer celle de l'application.
 *
 * La page est écrite dans un cadre caché (`iframe`) :
 * - `sandbox="allow-same-origin allow-modals"` : SANS `allow-scripts` (aucun script
 *   ne peut s'exécuter dans le cadre, quoi que contienne le document), sans
 *   `allow-top-navigation` (le cadre ne peut pas faire naviguer la page de
 *   l'application), sans formulaires ni fenêtres surgissantes. `allow-same-origin`
 *   permet seulement à l'application d'écrire la page dans le cadre et d'appeler
 *   son `print()` ; `allow-modals` est exigé par le moteur pour ouvrir le dialogue
 *   d'impression ;
 * - AUCUNE navigation : le cadre garde son document vide initial, dans lequel la
 *   page est écrite (`document.open / write / close`). Pas de `src` ni de `srcdoc` :
 *   la garde de navigation (5.6, `drop.rs`), qui sous WebKitGTK voit aussi les
 *   navigations des cadres, refuserait `about:srcdoc` (constaté dans l'application
 *   compilée) et reste inchangée ;
 * - la CSP de l'application s'applique au cadre (héritée par le document vide), plus
 *   celle de la page exportée : aucune ressource distante ;
 * - le cadre est retiré après l'impression (`afterprint`), ou au début de
 *   l'impression suivante ;
 * - impression réellement lancée ? Le moteur envoie `beforeprint` au cadre quand il
 *   prépare l'impression (WebView2, Chromium). Sous WebKitGTK (Linux) et WKWebView
 *   (macOS), `print()` ne fait rien dans la WebView (constaté dans l'application
 *   compilée, page principale comprise) : sans `beforeprint`, `PrintUnavailable` est
 *   levée et l'appelant propose l'export HTML, à imprimer depuis un navigateur.
 */

/** `print()` n'a lancé aucune impression (moteur sans impression depuis la page). */
export class PrintUnavailable extends Error {
  constructor() {
    super("impression indisponible dans cette WebView");
    this.name = "PrintUnavailable";
  }
}

/** Attente de `beforeprint` après `print()` (il arrive en général pendant l'appel). */
const START_TIMEOUT_MS = 1500;
let current: HTMLIFrameElement | null = null;

/** Le cadre est-il toujours celui de l'impression en cours (pas remplacé) ? */
const isCurrent = (frame: HTMLIFrameElement): boolean => current === frame;

function remove(frame: HTMLIFrameElement): void {
  frame.remove();
  if (current === frame) current = null;
}

/** Imprime `html` ; résout une fois le dialogue d'impression ouvert (ou fermé). */
export async function printHtml(html: string, doc: Document = document): Promise<void> {
  if (current) remove(current);
  const frame = doc.createElement("iframe");
  current = frame;
  // Avant l'insertion : le document du cadre naît déjà isolé.
  frame.setAttribute("sandbox", "allow-same-origin allow-modals");
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.className = "ml-print-frame";
  doc.body.append(frame);
  const win = frame.contentWindow;
  const page = frame.contentDocument;
  if (!win || !page) {
    remove(frame);
    throw new Error("cadre d'impression indisponible");
  }
  // `write` (déconseillé en général) est voulu ici : seul moyen, sans navigation,
  // de donner au document vide du cadre la page complète AVEC son `<!DOCTYPE html>`
  // (mode standard, exigé par KaTeX ; un arbre importé resterait en mode quirks).
  page.open();
  // eslint-disable-next-line @typescript-eslint/no-deprecated
  page.write(html);
  page.close();
  // Polices (formules) et images prêtes avant l'impression ; sans effet sinon.
  try {
    await page.fonts.ready;
  } catch {
    // `document.fonts` absent : on imprime quand même.
  }
  await Promise.all(
    [...page.images].map((image) =>
      image.decode().catch(() => {
        // Image illisible : imprimée telle quelle (cadre vide).
      }),
    ),
  );
  // Remplacé par une impression demandée entre-temps : rien à faire.
  if (!isCurrent(frame)) return;
  // Objet (et non variable) : modifié par l'écouteur, relu après des attentes.
  const print = { started: false };
  win.addEventListener(
    "beforeprint",
    () => {
      print.started = true;
    },
    { once: true },
  );
  win.addEventListener(
    "afterprint",
    () => {
      remove(frame);
    },
    { once: true },
  );
  try {
    win.focus();
    win.print();
  } catch (error) {
    remove(frame);
    throw error;
  }
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (!print.started && Date.now() < deadline && isCurrent(frame)) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  if (!print.started && isCurrent(frame)) {
    remove(frame);
    throw new PrintUnavailable();
  }
}
