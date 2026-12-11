import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const testDir = dirname(fileURLToPath(import.meta.url));
const extRoot = resolve(testDir, '..');

test('generated TextMate grammar aligns Cy scopes with VS Code Python palette', async () => {
  const raw = await readFile(resolve(extRoot, 'syntaxes/cy.tmLanguage.json'), 'utf8');
  const grammar = JSON.parse(raw);
  assert.equal(grammar.scopeName, 'source.cy');
  assert.equal(grammar.repository.types.patterns[0].name, 'support.type.cy');
  assert.match(grammar.repository.builtins.patterns[0].match, /\bprint\b/);
  assert.match(grammar.repository['builtin-classes'].patterns[0].match, /\bValueError\b/);
  assert.match(grammar.repository.keywords.patterns[0].match, /\bas\b/);
  assert.ok(grammar.repository['function-calls']);
  assert.ok(grammar.repository['member-access']);
  assert.equal(grammar.repository.identifiers.patterns[0].name, 'variable.other.readwrite.cy');
});
