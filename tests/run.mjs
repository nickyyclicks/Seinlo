// Runs every Seinlo test: `npm test`.
// 1. Compiles the pure logic in src/ to tests/.build (nothing is installed or changed in the app).
// 2. Runs the logic tests (tests/logic) and the database tests (tests/db). The database tests
//    build a throwaway Postgres in memory (PGlite) from supabase/migrations, so they never touch
//    the real database.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const only = process.argv[2]; // optional: part of a test file name

fs.rmSync(path.join(here, ".build"), { recursive: true, force: true });
const tsc = spawnSync(process.execPath, [path.join(root, "node_modules/typescript/bin/tsc"), "-p", path.join(here, "tsconfig.json")], { encoding: "utf8" });
if (tsc.status !== 0) { console.log(tsc.stdout, tsc.stderr); console.log("Compiling the code for the tests failed."); process.exit(1); }

const files = [
  ...fs.readdirSync(path.join(here, "logic")).filter((f) => f.endsWith(".test.cjs")).map((f) => ["logic", f]),
  ...fs.readdirSync(path.join(here, "db")).filter((f) => f.endsWith(".test.mjs")).map((f) => ["db", f]),
].filter(([, f]) => !only || f.includes(only));

let pass = 0, fail = 0;
const failed = [];
for (const [kind, f] of files) {
  const args = ["--require", path.join(here, "alias.cjs"), path.join(here, kind, f)];
  if (kind === "db") args.push(path.join(root, "supabase/migrations"));
  const r = spawnSync(process.execPath, args, { encoding: "utf8", cwd: here, env: { ...process.env, NODE_PATH: path.join(root, "node_modules") } });
  const out = `${r.stdout ?? ""}${r.stderr ?? ""}`;
  const p = (out.match(/^PASS /gm) ?? []).length, x = (out.match(/^FAIL /gm) ?? []).length;
  pass += p; fail += x;
  const crashed = r.status !== 0 && x === 0;
  if (x || crashed) { failed.push(`${kind}/${f}`); console.log(out.split("\n").filter((l) => !l.startsWith("PASS ") && l.length < 300 && !/^\s+at /.test(l)).slice(-25).join("\n")); }
  console.log(`${x || crashed ? "✗" : "✓"} ${kind}/${f}: ${p} passed${x ? `, ${x} failed` : ""}${crashed ? ", stopped with an error" : ""}`);
}
console.log(`\n${pass} checks passed, ${fail} failed${failed.length ? ` (in ${failed.join(", ")})` : ""}.`);
process.exit(failed.length ? 1 : 0);
