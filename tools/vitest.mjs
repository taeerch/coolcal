// Runs Vitest from a working directory whose drive letter is upper case (DL-53).
// On Windows, a folder opened as "c:\dev\coolcal" (as VS Code may do) makes Vitest load a second copy of
// itself, and every test file fails at its first `describe` with "reading 'config'".
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const upperDrive = (path) => path.replace(/^[a-z]:/, (drive) => drive.toUpperCase());
const cwd = upperDrive(process.cwd());
const cli = upperDrive(fileURLToPath(new URL('../node_modules/vitest/vitest.mjs', import.meta.url)));
const result = spawnSync(process.execPath, [cli, ...process.argv.slice(2)], { cwd, stdio: 'inherit' });
process.exit(result.status ?? 1);
