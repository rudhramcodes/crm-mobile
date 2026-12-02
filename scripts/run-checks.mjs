// Runs every src/utils/*.check.js self-check (plain node + assert). Exits non-zero if any fails.
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = new URL('../src/utils/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.check.js')).sort();
let failed = 0;
for (const f of files) {
  try {
    execFileSync(process.execPath, ['--no-warnings', fileURLToPath(new URL(f, dir))], { stdio: 'inherit' });
  } catch {
    failed += 1;
    console.error(`FAILED: ${f}`);
  }
}
console.log(`${files.length - failed}/${files.length} self-checks passed`);
process.exit(failed ? 1 : 0);
