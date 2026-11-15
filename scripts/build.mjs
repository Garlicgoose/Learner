import { build } from "esbuild";
import { copyFile } from "node:fs/promises";

await build({
  entryPoints: ["src/main.ts"],
  bundle: true,
  external: ["obsidian", "@codemirror/view"],
  format: "cjs",
  target: "es2022",
  outfile: "dist/main.js",
  legalComments: "none",
});

await Promise.all(
  ["manifest.json", "styles.css"].map((file) => copyFile(file, `dist/${file}`)),
);
