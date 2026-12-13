import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const srcRoot = path.resolve(process.cwd(), "src");

registerHooks({
  resolve(specifier, context, nextResolve) {
    let basePath = null;
    if (specifier.startsWith("@/")) {
      basePath = path.join(srcRoot, specifier.slice(2));
    } else if (
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      context.parentURL?.startsWith("file:")
    ) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      basePath = path.resolve(parentDir, specifier);
    }

    if (basePath) {
      for (const ext of ["", ".ts", ".tsx", "/index.ts", "/index.tsx"]) {
        try {
          return nextResolve(pathToFileURL(basePath + ext).href, context);
        } catch {
          // try next extension
        }
      }
    }
    return nextResolve(specifier, context);
  },
});
