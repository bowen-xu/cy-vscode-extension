import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const testDir = dirname(fileURLToPath(import.meta.url));
const extRoot = resolve(testDir, '..');

test('generated TextMate grammar defines core Cy scopes', async () => {
  const raw = await readFile(resolve(extRoot, 'syntaxes/cy.tmLanguage.json'), 'utf8');
  const grammar = JSON.parse(raw);
  assert.equal(grammar.scopeName, 'source.cy');
  assert.ok(grammar.repository.keywords);
  assert.ok(grammar.repository.types);
  assert.ok(grammar.repository.strings);
});
