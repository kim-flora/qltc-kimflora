// Đóng gói src/ thành một file index.html duy nhất (CSS Tailwind biên dịch sẵn + JS nội tuyến).
// Chạy: npm install && npm run build
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = dirname(fileURLToPath(import.meta.url));
const read = (p) => readFileSync(join(root, p), "utf8");

const css = execFileSync(
  join(root, "node_modules", ".bin", "tailwindcss"),
  ["-c", "tailwind.config.cjs", "-i", "src/styles.css", "--minify"],
  { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
);

const js = readdirSync(join(root, "src/js")).filter((f) => f.endsWith(".js")).sort().map((f) => read(`src/js/${f}`)).join("\n");

const html = read("src/app.html")
  .replace("<!--@GUIDE@-->", () => read("src/guide.html"))
  .replace("<!--@CALCULATOR@-->", () => read("src/calculator.html"))
  .replace("/*@CSS@*/", () => css.trim())
  .replace("/*@JS@*/", () => `\n${js}\n  `);

// Content-Security-Policy: chỉ cho chạy đúng script nội tuyến này (theo mã băm) + thư viện Excel.
const inlineScripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
if (inlineScripts.length !== 1) throw new Error(`Cần đúng 1 script nội tuyến, đang có ${inlineScripts.length}`);
const scriptHash = createHash("sha256").update(inlineScripts[0], "utf8").digest("base64");
const csp = [
  "default-src 'self'",
  `script-src 'sha256-${scriptHash}' https://cdn.jsdelivr.net/npm/xlsx@0.18.5/ https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/ https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1/ 'wasm-unsafe-eval'`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com",
  "font-src 'self' data: https://fonts.gstatic.com https://cdnjs.cloudflare.com",
  "img-src 'self' data: https://img.vietqr.io",
  "connect-src https://pabilmbxevennxwxpmpy.supabase.co https://script.google.com https://script.googleusercontent.com https://cdn.jsdelivr.net/npm/@tesseract.js-data/vie@1.0.0/",
  "worker-src blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");
const output = html.replace("<!--@CSP@-->", () => `<meta http-equiv="Content-Security-Policy" content="${csp}">`);

writeFileSync(join(root, "index.html"), output);
console.log(`index.html: ${(Buffer.byteLength(output) / 1024).toFixed(1)} KB (CSS ${(Buffer.byteLength(css) / 1024).toFixed(1)} KB)`);
