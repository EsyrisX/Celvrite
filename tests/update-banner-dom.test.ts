// @vitest-environment jsdom
// UF3 (0.5.1) : bandeau des mises à jour (U3, U4, U5, décision 11).
import { describe, expect, it } from "vitest";
import { createUpdateBanner, noticeText } from "../src/ui/update-banner";
import type { UpdateNotice } from "../src/state/updates";
import { t } from "../src/i18n";

const PAGE = "https://github.com/EsyrisX/Celvrite/releases/tag/v0.5.2";

function setup() {
  const clicked: string[] = [];
  const banner = createUpdateBanner({
    install: () => clicked.push("install"),
    openPage: () => clicked.push("openPage"),
    ignore: () => clicked.push("ignore"),
    dismiss: () => clicked.push("dismiss"),
  });
  document.body.replaceChildren(banner.element);
  const visible = () =>
    [...banner.element.querySelectorAll("button")]
      .filter((b) => !b.hidden)
      .map((b) => b.getAttribute("aria-label") ?? b.textContent);
  return { banner, clicked, visible };
}

const reasons = ["systemPackage", "msi", "unknown"] as const;

describe("UF3 : bandeau des mises à jour", () => {
  it("masqué au départ, annoncé sans interrompre", () => {
    const { banner } = setup();
    expect(banner.element.hidden).toBe(true);
    expect(banner.element.getAttribute("role")).toBe("status");
    expect(banner.element.getAttribute("aria-label")).toBe(t.updates.bannerLabel);
  });

  it("disponible (prévenir seulement) : page, ignorer, fermer ; pas d'installation", () => {
    const { banner, visible } = setup();
    banner.view.show({ kind: "available", version: "0.5.2", page: PAGE, reason: null });
    expect(banner.element.hidden).toBe(false);
    expect(banner.element.textContent).toContain(t.updates.available("0.5.2"));
    expect(visible()).toEqual([t.updates.openPage, t.updates.ignore, t.updates.dismiss]);
  });

  it.each(reasons)(
    "disponible, format qui prévient seulement (%s) : la raison est dite",
    (reason) => {
      const notice: UpdateNotice = { kind: "available", version: "0.5.2", page: PAGE, reason };
      expect(noticeText(notice)).toBe(
        `${t.updates.available("0.5.2")} ${t.updates.reasons[reason]}`,
      );
    },
  );

  it("prête : « Mettre à jour et redémarrer » en premier, et chaque bouton agit", () => {
    const { banner, clicked, visible } = setup();
    banner.view.show({ kind: "ready", version: "0.5.2", page: PAGE });
    expect(visible()).toEqual([
      t.updates.installRestart,
      t.updates.openPage,
      t.updates.ignore,
      t.updates.dismiss,
    ]);
    for (const b of banner.element.querySelectorAll("button")) b.click();
    expect(clicked).toEqual(["install", "openPage", "ignore", "dismiss"]);
  });

  it("installation en cours : bouton désactivé, puis rétabli", () => {
    const { banner } = setup();
    banner.view.show({ kind: "ready", version: "0.5.2", page: PAGE });
    const install = banner.element.querySelector("button");
    banner.view.setBusy(true);
    expect(install?.disabled).toBe(true);
    expect(install?.textContent).toBe(t.updates.installing);
    banner.view.setBusy(false);
    expect(install?.disabled).toBe(false);
    expect(install?.textContent).toBe(t.updates.installRestart);
  });

  it("installation impossible : la page de la release et fermer seulement", () => {
    const { banner, visible } = setup();
    banner.view.show({ kind: "installFailed", version: "0.5.2", page: PAGE });
    expect(banner.element.textContent).toContain(t.updates.failedShort("0.5.2"));
    expect(visible()).toEqual([t.updates.openPage, t.updates.dismiss]);
    const open = [...banner.element.querySelectorAll("button")].find(
      (b) => b.textContent === t.updates.openPage,
    );
    expect(open?.title).toBe(t.updates.openPageTitle(PAGE));
    banner.view.hide();
    expect(banner.element.hidden).toBe(true);
  });
});
