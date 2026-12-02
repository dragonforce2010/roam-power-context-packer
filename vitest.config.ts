import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { defineConfig, type Plugin } from "vitest/config";

const PREFIX = "\0css-source:";
const SUFFIX = ".source.js";

/** Mirrors webpack's `asset/source` rule: a `.css` import resolves to the file's text. */
function cssAsSource(): Plugin {
  return {
    name: "css-as-source",
    enforce: "pre",
    resolveId(source, importer) {
      if (!source.endsWith(".css") || !importer) return null;
      return PREFIX + resolve(dirname(importer), source) + SUFFIX;
    },
    load(id) {
      if (!id.startsWith(PREFIX)) return null;
      return `export default ${JSON.stringify(readFileSync(id.slice(PREFIX.length, -SUFFIX.length), "utf8"))};`;
    },
  };
}

export default defineConfig({
  plugins: [cssAsSource()],
  resolve: { alias: { "@blueprintjs/core": resolve(import.meta.dirname, "test/stubs/blueprint.tsx") } },
  esbuild: { jsx: "transform", jsxFactory: "React.createElement", jsxFragment: "React.Fragment" },
  test: {
    environment: "jsdom",
    include: ["test/**/*.test.ts", "test/**/*.test.tsx"],
    restoreMocks: true,
  },
});
