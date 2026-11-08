// Reads the output of `npm pack --dry-run --json` for scripts/full-check.sh and checks the
// content of the package. Prints the number of entries and exits 0 only when the report reads,
// describes this package and version, lists every file that must ship and nothing else: every
// entry is package.json or lies under an entry of package.json "files", and none is
// governance, run material, tests, sources or scripts. Otherwise it exits 1 with the reasons
// on stderr. Run it from the root of the checkout (it reads ./package.json).
//
// Forbidden directories: .agents, .claude, temp, node_modules and coverage as a component of
// any path, since they never belong in a package; test, references, scripts and src only at
// the root of the package, since an example may have a folder with one of those names.
import { readFileSync } from "node:fs";

function red(reason) {
  process.stderr.write(`package: ${reason}\n`);
  process.exit(1);
}

const args = process.argv.slice(2);
if (args.length !== 1) red("usage: node scripts/full-check-pack.mjs <npm-pack.json>");

let pkg;
let report;
try {
  pkg = JSON.parse(readFileSync("package.json", "utf8"));
  report = JSON.parse(readFileSync(args[0], "utf8"));
} catch (error) {
  red(`cannot read the inputs: ${error.message}`);
}

if (!Array.isArray(report) || report.length !== 1) red("expected one package in the npm pack report");
const [entry] = report;
if (entry.name !== pkg.name || entry.version !== pkg.version) {
  red(`the report describes ${entry.name}@${entry.version}, package.json ${pkg.name}@${pkg.version}`);
}
if (!Array.isArray(entry.files) || entry.files.length === 0) red("the report lists no files");
const paths = entry.files.map((file) => file.path);
if (paths.some((path) => typeof path !== "string") || paths.length !== entry.entryCount) {
  red(`unexpected file list: ${paths.length} paths, entryCount ${entry.entryCount}`);
}
if (!Array.isArray(pkg.files) || pkg.files.length === 0) red('package.json has no "files" list');

const allowed = ["package.json", ...pkg.files];
const forbiddenAnywhere = [".agents", ".claude", "temp", "node_modules", "coverage"];
const forbiddenAtRoot = ["test", "references", "scripts", "src"];
const forbiddenNames = /(^|\/)(AGENTS\.md|CLAUDE[^/]*\.md|\.env[^/]*)$/;
const required = ["package.json", "dist/index.js", "dist/index.d.ts", "README.md", "LICENSE", "LICENSE-CODE.md", "LICENSE-CONTENT.md", "LICENSING.md", "NOTICE.md"];

const problems = [];
for (const path of paths) {
  const parts = path.split("/");
  if (parts.some((part) => forbiddenAnywhere.includes(part)) || forbiddenAtRoot.includes(parts[0]) || forbiddenNames.test(path)) {
    problems.push(`forbidden: ${path}`);
  } else if (!allowed.some((item) => path === item || path.startsWith(`${item}/`))) {
    problems.push(`not under package.json "files": ${path}`);
  }
}
for (const path of required) if (!paths.includes(path)) problems.push(`missing: ${path}`);
if (problems.length > 0) red(problems.join("; "));

console.log(`${paths.length} entries, ${entry.filename}`);
