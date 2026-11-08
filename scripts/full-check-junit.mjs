// Reads the JUnit report that vitest writes for scripts/full-check.sh and judges it.
// Prints "tests=<n> executed=<n> failures=<n> errors=<n> skipped=<n>" and exits 0 only when
// the report reads, is consistent, counts at least one executed test and has no failures and
// no errors. Otherwise it exits 1 with the reason on stderr: a missing, unreadable, truncated
// or inconsistent report is red, never green.
//
// Format of vitest 4.1.x: one <testsuites> root with tests/failures/errors, one <testsuite>
// per test file with tests/failures/errors/skipped, one <testcase> per test (a file that
// fails to load, or a suite hook that fails, is reported as one more failed <testcase>), one
// or more <failure> elements in a failed <testcase>, <skipped/> for skip and todo. Errors
// outside tests do not reach the report: the caller also requires vitest to exit 0.
import { readFileSync } from "node:fs";

function red(reason) {
  process.stderr.write(`junit: ${reason}\n`);
  process.exit(1);
}

const args = process.argv.slice(2);
if (args.length !== 1) red("usage: node scripts/full-check-junit.mjs <junit.xml>");
const [file] = args;

let xml;
try {
  xml = readFileSync(file, "utf8");
} catch (error) {
  red(`cannot read ${file}: ${error.message}`);
}

const attributes = (tag) => {
  const found = {};
  for (const match of tag.matchAll(/\s([A-Za-z_][-A-Za-z0-9_.]*)="([^"]*)"/g)) found[match[1]] = match[2];
  return found;
};
const count = (value, what) => {
  if (value === undefined || !/^[0-9]+$/.test(value)) red(`${what} is not a count: ${JSON.stringify(value)}`);
  return Number(value);
};
const occurrences = (pattern) => (body.match(pattern) ?? []).length;

const declaration = /^\uFEFF?<\?xml [^>]*\?>\s*/;
if (!declaration.test(xml)) red("no XML declaration: not a JUnit report");
const body = xml.replace(declaration, "");
if (!body.startsWith("<testsuites")) red("the root element is not <testsuites>");
const roots = body.match(/<testsuites[\s>][^>]*>/g) ?? [];
if (roots.length !== 1) red(`expected one <testsuites> element, found ${roots.length}`);
if (!/<\/testsuites>\s*$/.test(body)) red("no closing </testsuites>: truncated report");

const root = attributes(roots[0]);
const total = {
  tests: count(root.tests, "testsuites tests"),
  failures: count(root.failures, "testsuites failures"),
  errors: count(root.errors, "testsuites errors"),
};
const suites = { tests: 0, failures: 0, errors: 0, skipped: 0 };
for (const tag of body.match(/<testsuite[\s>][^>]*>/g) ?? []) {
  const suite = attributes(tag);
  for (const key of Object.keys(suites)) suites[key] += count(suite[key], `testsuite ${key}`);
}
const testcases = occurrences(/<testcase[\s>]/g);
const failureElements = occurrences(/<failure[\s>/]/g);
const errorElements = occurrences(/<error[\s>/]/g);
const skippedElements = occurrences(/<skipped[\s>/]/g);

if (suites.tests !== total.tests || testcases !== total.tests) {
  red(`inconsistent test counts: testsuites ${total.tests}, sum of testsuite ${suites.tests}, testcase elements ${testcases}`);
}
if (suites.failures !== total.failures || suites.errors !== total.errors) {
  red(`inconsistent failure or error counts: testsuites ${total.failures}/${total.errors}, sum of testsuite ${suites.failures}/${suites.errors}`);
}
if (skippedElements !== suites.skipped) {
  red(`inconsistent skipped counts: sum of testsuite ${suites.skipped}, skipped elements ${skippedElements}`);
}

const executed = total.tests - suites.skipped;
const summary = `tests=${total.tests} executed=${executed} failures=${total.failures} errors=${total.errors} skipped=${suites.skipped}`;
console.log(summary);
if (executed <= 0) red("no executed test");
if (total.failures > 0 || failureElements > 0) red(`${total.failures} failed tests, ${failureElements} failure elements`);
if (total.errors > 0 || errorElements > 0) red(`${total.errors} errors, ${errorElements} error elements`);
