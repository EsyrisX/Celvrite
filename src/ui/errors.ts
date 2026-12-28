import { t } from "../i18n";
import { isAppError } from "../ipc";

/** Transforme n'importe quelle erreur reçue en message lisible, en français. */
export function errorMessage(err: unknown): string {
  if (isAppError(err)) {
    switch (err.kind) {
      case "notFound":
        return t.errors.notFound(err.path);
      case "permissionDenied":
        return t.errors.permissionDenied(err.path);
      case "invalidEncoding":
        return t.errors.invalidEncoding(err.path);
      case "invalidPath":
        return t.errors.invalidPath(err.path);
      case "unknownDocument":
        return t.errors.unknownDocument;
      case "documentNotSaved":
        return t.errors.documentNotSaved;
      case "recentMissing":
        return t.errors.recentMissing(err.path);
      case "openInAnotherTab":
        return t.errors.openInAnotherTab(err.path);
      case "appendedNameExists":
        return t.errors.appendedNameExists(err.path);
      case "imageTooLarge":
        return t.errors.imageTooLarge(err.path);
      case "notAnImage":
        return t.errors.notAnImage(err.path);
      case "networkPathRefused":
        return t.errors.networkPathRefused(err.path);
      case "imageNotLocal":
        return t.errors.imageNotLocal(err.path);
      case "invalidExportContent":
        return t.errors.invalidExportContent(err.detail);
      case "unknownDrop":
        return t.errors.unknownDrop;
      case "unknownPendingOpen":
        return t.errors.unknownPendingOpen;
      case "pmdNotPmd":
        return t.errors.pmdNotPmd(err.path);
      case "pmdUnsupportedVersion":
        return t.errors.pmdUnsupportedVersion(err.path, err.detail);
      case "pmdUnreadable":
        return t.errors.pmdUnreadable(err.path, err.detail);
      case "pmdNotSavable":
        return t.errors.pmdNotSavable(err.path);
      case "pmdPageMissing":
        return t.errors.pmdPageMissing;
      case "io":
        return t.errors.io(err.path, err.detail);
    }
  }
  if (err instanceof Error) return t.errors.unknown(err.message);
  return t.errors.unknown(String(err));
}
