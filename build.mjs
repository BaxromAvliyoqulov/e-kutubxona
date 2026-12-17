import { mkdirSync, copyFileSync } from "node:fs";
mkdirSync("public", { recursive: true });
for (const f of ["index.html", "app.js", "style.css"])
  copyFileSync(f, "public/" + f);
for (const [target, source] of Object.entries({
  "icons.js": "lucide/dist/umd/lucide.min.js",
  "scan.js": "@zxing/browser/umd/zxing-browser.min.js",
  "csv.js": "papaparse/papaparse.min.js",
}))
  copyFileSync("node_modules/" + source, "public/" + target);
for (const w of [400, 600, 700, 800])
  copyFileSync(
    "node_modules/@fontsource/manrope/files/manrope-latin-" +
      w +
      "-normal.woff2",
    "public/" + w + ".woff2",
  );
