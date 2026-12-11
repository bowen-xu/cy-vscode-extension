import * as cp from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

const validatedPythonCache = new Map<string, boolean>();

export function findCompilerRootFrom(startDir: string | undefined): string | undefined {
  if (!startDir) {
    return undefined;
  }
  let current = path.resolve(startDir);
  for (let depth = 0; depth < 5; depth += 1) {
    if (
      fs.existsSync(path.join(current, 'cyc')) &&
      fs.existsSync(path.join(current, 'cyc', 'main.py'))
    ) {
      return current;
    }
    const parent = path.dirname(current);
    if (parent === current) {
      break;
    }
    current = parent;
  }
  return undefined;
}

export function isValidCyToolchainPython(candidate: string): boolean {
  const trimmed = candidate.trim();
  if (!trimmed) {
    return false;
  }
  const cached = validatedPythonCache.get(trimmed);
  if (cached !== undefined) {
    return cached;
  }
  if (path.isAbsolute(trimmed) && !fs.existsSync(trimmed)) {
    validatedPythonCache.set(trimmed, false);
    return false;
  }
  const probe = cp.spawnSync(
    trimmed,
    [
      '-c',
      'import sys, antlr4, pygls, lsprotocol; raise SystemExit(0 if sys.version_info >= (3, 14) else 1)'
    ],
    { timeout: 3000 }
  );
  const ok = probe.status === 0;
  validatedPythonCache.set(trimmed, ok);
  return ok;
}

export function selectToolchainPython(configuredPython: string): {
  pythonPath: string;
  fallbackNote?: string;
} {
  const trimmed = configuredPython.trim();
  const isGenericName = !trimmed || trimmed === 'python' || trimmed === 'python3';

  if (!isGenericName && isValidCyToolchainPython(trimmed)) {
    return { pythonPath: trimmed };
  }

  const candidates: string[] = [];
  if (!isGenericName) {
    const siblingEnvMatch = trimmed.match(/^(.*\/envs)\/[^/]+(\/bin\/python[0-9.]*)$/);
    if (siblingEnvMatch) {
      candidates.push(`${siblingEnvMatch[1]}/cylang/bin/python`);
    }
    const baseCondaMatch = trimmed.match(/^(.*)\/bin\/python[0-9.]*$/);
    if (baseCondaMatch) {
      candidates.push(`${baseCondaMatch[1]}/envs/cylang/bin/python`);
    }
  }

  candidates.push(
    '/opt/homebrew/Caskroom/miniforge/base/envs/cylang/bin/python',
    path.join(os.homedir(), 'miniforge3', 'envs', 'cylang', 'bin', 'python'),
    path.join(os.homedir(), 'mambaforge', 'envs', 'cylang', 'bin', 'python'),
    path.join(os.homedir(), 'miniconda3', 'envs', 'cylang', 'bin', 'python'),
    path.join(os.homedir(), 'anaconda3', 'envs', 'cylang', 'bin', 'python'),
    '/opt/anaconda3/envs/cylang/bin/python'
  );

  for (const candidate of candidates) {
    if (isValidCyToolchainPython(candidate)) {
      const fallbackNote = !isGenericName
        ? `Configured cy.pythonPath (${trimmed}) lacks Python >=3.14 / pygls / lsprotocol; automatically switched to ${candidate}`
        : undefined;
      return { pythonPath: candidate, fallbackNote };
    }
  }

  return { pythonPath: trimmed || 'python3' };
}
