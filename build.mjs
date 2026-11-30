// Đóng gói src/ thành một file index.html duy nhất (CSS Tailwind biên dịch sẵn + JS nội tuyến).
// Chạy: npm install && npm run build
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(join(root, p), "utf8");

const css = execFileSync(
  join(root, "node_modules", ".bin", "tailwindcss"),
  ["-c", "tailwind.config.cjs", "-i", "src/styles.css", "--minify"],
  { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
);

const js = read("src/app.js").replace("/*@DEFAULTS@*/", () => read("src/defaults.js"));

const html = read("src/app.html")
  .replace("<!--@GUIDE@-->", () => read("src/guide.html"))
  .replace("<!--@CALCULATOR@-->", () => read("src/calculator.html"))
  .replace("/*@CSS@*/", () => css.trim())
  .replace("/*@JS@*/", () => `\n${js}\n  `);

writeFileSync(join(root, "index.html"), html);
console.log(`index.html: ${(Buffer.byteLength(html) / 1024).toFixed(1)} KB (CSS ${(Buffer.byteLength(css) / 1024).toFixed(1)} KB)`);
