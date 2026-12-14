import { describe, expect, it, vi } from "vitest";
import { DocumentStore } from "../src/state/document";

describe("DocumentStore", () => {
  it("notifie les abonnés avec l'état précédent", () => {
    const store = new DocumentStore();
    const listener = vi.fn();
    store.subscribe(listener);
    store.update({ modified: true });
    expect(listener).toHaveBeenCalledOnce();
    const [next, prev] = listener.mock.calls[0] as [{ modified: boolean }, { modified: boolean }];
    expect(next.modified).toBe(true);
    expect(prev.modified).toBe(false);
  });

  it("ne notifie pas si rien ne change", () => {
    const store = new DocumentStore();
    const listener = vi.fn();
    store.subscribe(listener);
    store.update({ modified: false, path: null });
    expect(listener).not.toHaveBeenCalled();
  });

  it("permet de se désabonner", () => {
    const store = new DocumentStore();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    unsubscribe();
    store.update({ modified: true });
    expect(listener).not.toHaveBeenCalled();
  });
});
