import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/**
 * npm run licenses            stops when a dependency has a licence that is not on the list
 * npm run licenses -- --write also writes THIRD_PARTY_NOTICES.txt, which ships with the app
 */
const ALLOWED = new Set(["MIT", "MIT-0", "ISC", "0BSD", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "BlueOak-1.0.0", "Unlicense", "CC0-1.0", "Python-2.0", "OFL-1.1", "CC-BY-4.0"]);
/** Used while building or testing, or optional. Never part of what we ship; see outputFileTracingExcludes in next.config.ts. */
const NOT_SHIPPED = [/^sharp$/, /^@img\//, /^lightningcss/, /^axe-core$/, /^@axe-core\//];

const lock = JSON.parse(readFileSync("package-lock.json", "utf8")).packages;
const refused = [];
const shipped = [];
for (const [path, p] of Object.entries(lock)) {
  if (!path) continue;
  const name = path.replace(/.*node_modules\//, "");
  if (NOT_SHIPPED.some((r) => r.test(name))) continue;
  const license = p.license ?? (existsSync(join(path, "package.json")) ? JSON.parse(readFileSync(join(path, "package.json"), "utf8")).license : undefined);
  if (!ALLOWED.has(license)) refused.push(`${name}@${p.version}: ${license ?? "no licence found"}`);
  if (!p.dev && existsSync(path)) shipped.push({ name, version: p.version, license, path });
}
if (refused.length) {
  console.error(`Licences that are not on the list in scripts/licenses.mjs:\n${refused.join("\n")}`);
  process.exit(1);
}
console.log(`${Object.keys(lock).length - 1} packages checked, all licences allowed.`);

if (process.argv.includes("--write")) {
  // Next.js carries copies of other libraries, each with its own licence.
  const inside = "node_modules/next/dist/compiled";
  for (const dir of readdirSync(inside)) if (existsSync(join(inside, dir, "LICENSE"))) shipped.push({ name: `${dir} (part of next)`, version: "", license: "", path: join(inside, dir) });
  shipped.push({ name: "shadcn/ui (src/components/ui)", version: "", license: "MIT", path: "src/components/ui" });
  const texts = new Map();
  for (const p of shipped) {
    const files = readdirSync(p.path).filter((f) => /^(licen[sc]e|notice|copying)/i.test(f));
    const text = files.map((f) => readFileSync(join(p.path, f), "utf8").trim()).join("\n\n") || `Licence: ${p.license}`;
    texts.set(text, [...(texts.get(text) ?? []), `${p.name}${p.version && `@${p.version}`}`]);
  }
  writeFileSync("THIRD_PARTY_NOTICES.txt", `Open Property Manager uses the software below. Thank you to everyone who made it.\n\n${[...texts].map(([text, names]) => `${"-".repeat(72)}\n${[...new Set(names)].sort().join("\n")}\n\n${text}\n`).join("\n")}`);
  console.log(`THIRD_PARTY_NOTICES.txt written for ${shipped.length} packages.`);
}
