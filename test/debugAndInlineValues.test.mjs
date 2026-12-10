import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractInlineValuesForViewport,
  findEnclosingFunctionStartLine,
  maskStringsAndComments
} from '../out/inlineValuesCore.js';
import {
  createInitialCyDebugConfigurations,
  resolveCyLaunchConfiguration
} from '../out/debugConfigCore.js';

test('maskStringsAndComments preserves column indices while masking literals and comments', () => {
  const line = '    greeting: str = "hello # world" # x = 99';
  const masked = maskStringsAndComments(line);
  assert.equal(masked.length, line.length);
  assert.equal(masked.indexOf('greeting'), line.indexOf('greeting'));
  assert.ok(!masked.includes('world'));
  assert.ok(!masked.includes('99'));
});

test('extractInlineValuesForViewport restricts to enclosing function and extracts variables and self.attr', () => {
  const source = [
    'def earlier(unrelated: int64) -> int64:',
    '    return unrelated',
    '',
    'class Point:',
    '    x: int64',
    '    def shifted(self, dx: int64) -> int64:',
    '        nx: int64 = self.x + dx # ignore_comment_var',
    '        label: str = "dx inside string"',
    '        return nx'
  ];

  assert.equal(findEnclosingFunctionStartLine(source, 8), 5);

  const items = extractInlineValuesForViewport(source, 0, 8, 8);
  const byLineAndExpr = items.map((i) => `${i.kind}:${i.line}:${i.expression}`);
  assert.deepEqual(byLineAndExpr, [
    'variable:5:dx',
    'evaluatable:6:self.x',
    'variable:6:nx',
    'variable:6:dx',
    'variable:7:label',
    'variable:8:nx'
  ]);
});

test('resolveCyLaunchConfiguration supports zero-config F5 and workspace defaults', () => {
  const zeroConfig = resolveCyLaunchConfiguration({}, '/workspace/demo', {
    languageId: 'cy',
    fsPath: '/workspace/demo/app.cy'
  });
  assert.equal(zeroConfig.errorMessage, undefined);
  assert.deepEqual(zeroConfig.config, {
    type: 'cy',
    name: 'Cy Debugger: Current File',
    request: 'launch',
    program: '/workspace/demo/app.cy',
    cwd: '/workspace/demo',
    console: 'integratedTerminal',
    args: []
  });

  const missing = resolveCyLaunchConfiguration({}, undefined, {
    languageId: 'markdown',
    fsPath: '/workspace/README.md'
  });
  assert.ok(missing.errorMessage?.includes('open a .cy file'));

  const initial = createInitialCyDebugConfigurations();
  assert.equal(initial.length, 1);
  assert.equal(initial[0]?.type, 'cy');
  assert.equal(initial[0]?.console, 'integratedTerminal');
});
