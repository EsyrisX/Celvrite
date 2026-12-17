/**
 * Point d'entrée de lowlight SANS ses grammaires groupées (`all`, `common`) :
 * importé seulement par `import()` depuis `rich-code.ts`. L'import nommé permet
 * à Vite d'écarter les grammaires inutilisées (vérifié par `check-bundle`).
 */
export { createLowlight } from "lowlight";
