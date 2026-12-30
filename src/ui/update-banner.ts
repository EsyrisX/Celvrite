/**
 * UF3 (0.5.1) : bandeau des mises à jour, au-dessus de la zone d'édition.
 *
 * - « disponible » (U3) : version, raison si ce format ne se met pas à jour lui-même
 *   (paquet du système, MSI, inconnu : U5, décision 5), « Voir la version »,
 *   « Ignorer cette version », fermer ;
 * - « prête » (U4) : « Mettre à jour et redémarrer », « Voir la version »,
 *   « Ignorer cette version », fermer ;
 * - « installation impossible » (décision 11) : « Voir la version », fermer.
 *
 * `role="status"` : annoncé par les lecteurs d'écran sans interrompre. Tous les textes
 * viennent du dictionnaire. Les actions sont celles du contrôleur (`state/updates.ts`).
 */
import { t } from "../i18n";
import type { UpdateNotice, UpdateView } from "../state/updates";

export interface UpdateBannerActions {
  install(): void;
  openPage(): void;
  ignore(): void;
  dismiss(): void;
}

export interface UpdateBanner {
  readonly element: HTMLElement;
  readonly view: UpdateView;
}

export function noticeText(notice: UpdateNotice): string {
  const u = t.updates;
  switch (notice.kind) {
    case "available":
      return notice.reason === null
        ? u.available(notice.version)
        : `${u.available(notice.version)} ${u.reasons[notice.reason]}`;
    case "ready":
      return u.ready(notice.version);
    case "installFailed":
      return u.failedShort(notice.version);
  }
}

export function createUpdateBanner(actions: UpdateBannerActions): UpdateBanner {
  const u = t.updates;
  const element = document.createElement("div");
  element.className = "ml-update-banner";
  element.setAttribute("role", "status");
  element.setAttribute("aria-label", u.bannerLabel);
  element.hidden = true;

  const text = document.createElement("span");
  text.className = "ml-update-banner__text";

  const button = (label: string, run: () => void, primary = false): HTMLButtonElement => {
    const el = document.createElement("button");
    el.type = "button";
    el.className = primary ? "ml-btn ml-btn--primary" : "ml-btn";
    el.textContent = label;
    el.addEventListener("click", run);
    return el;
  };
  const install = button(
    u.installRestart,
    () => {
      actions.install();
    },
    true,
  );
  const openPage = button(u.openPage, () => {
    actions.openPage();
  });
  const ignore = button(u.ignore, () => {
    actions.ignore();
  });
  const close = document.createElement("button");
  close.type = "button";
  close.className = "ml-update-banner__close";
  close.textContent = "×";
  close.setAttribute("aria-label", u.dismiss);
  close.title = u.dismiss;
  close.addEventListener("click", () => {
    actions.dismiss();
  });

  const buttons = document.createElement("span");
  buttons.className = "ml-update-banner__actions";
  buttons.append(install, openPage, ignore, close);
  element.append(text, buttons);

  const view: UpdateView = {
    show: (notice) => {
      text.textContent = noticeText(notice);
      install.hidden = notice.kind !== "ready";
      ignore.hidden = notice.kind === "installFailed";
      openPage.title = u.openPageTitle(notice.page);
      element.dataset.kind = notice.kind;
      element.hidden = false;
    },
    hide: () => {
      element.hidden = true;
    },
    setBusy: (busy) => {
      install.disabled = busy;
      install.textContent = busy ? u.installing : u.installRestart;
    },
  };
  return { element, view };
}
