import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CY_BUILD_FAILED_EVENT, isCyBuildFailedEvent } from '../out/buildFeedbackCore.js';
import {
  extractInlineValuesForViewport,
  findEnclosingFunctionStartLine,
  maskStringsAndComments
} from '../out/inlineValuesCore.js';
import {
  createInitialCyDebugConfigurations,
  quotePosixArg,
  resolveCyLaunchConfiguration
} from '../out/debugConfigCore.js';
import { selectToolchainPython } from '../out/toolchainCore.js';

test('package.json contributes breakpoints for language cy', () => {
  const pkgPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  assert.deepEqual(pkg.contributes?.breakpoints, [{ language: 'cy' }]);
});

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

test('resolveCyLaunchConfiguration supports zero-config F5, integratedTerminal, and internalConsoleOptions=neverOpen', () => {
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
    internalConsoleOptions: 'neverOpen',
    args: []
  });

  const internalConsole = resolveCyLaunchConfiguration(
    { program: '/workspace/demo/app.cy', console: 'internalConsole' },
    '/workspace/demo',
    undefined
  );
  assert.equal(internalConsole.config?.internalConsoleOptions, undefined);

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

test('isCyBuildFailedEvent accepts the adapter event and rejects other custom events', () => {
  const failed = {
    event: CY_BUILD_FAILED_EVENT,
    body: {
      message: 'Cy 调试构建失败: /workspace/demo/app.cy:2:5: error: boom',
      diagnostics: [{ path: '/workspace/demo/app.cy', line: 2, column: 5, message: 'boom' }]
    }
  };
  assert.equal(isCyBuildFailedEvent(failed), true);
  assert.equal(isCyBuildFailedEvent({ event: CY_BUILD_FAILED_EVENT, body: { message: '', diagnostics: [] } }), true);

  assert.equal(CY_BUILD_FAILED_EVENT, 'cyBuildFailed');
  assert.equal(isCyBuildFailedEvent({ event: 'otherEvent', body: failed.body }), false);
  assert.equal(isCyBuildFailedEvent({ event: CY_BUILD_FAILED_EVENT }), false);
  assert.equal(isCyBuildFailedEvent({ event: CY_BUILD_FAILED_EVENT, body: 'failed' }), false);
  assert.equal(isCyBuildFailedEvent({ event: CY_BUILD_FAILED_EVENT, body: { message: 7 } }), false);
  assert.equal(
    isCyBuildFailedEvent({ event: CY_BUILD_FAILED_EVENT, body: { message: 'boom', diagnostics: 'x' } }),
    false
  );
});

test('selectToolchainPython falls back from non-cylang conda env (e.g. NARS) to cylang', () => {
  const chosen = selectToolchainPython('/opt/homebrew/Caskroom/miniforge/base/envs/NARS/bin/python');
  assert.equal(chosen.pythonPath, '/opt/homebrew/Caskroom/miniforge/base/envs/cylang/bin/python');
  assert.ok(chosen.fallbackNote?.includes('automatically switched'));
});

test('quotePosixArg leaves clean paths unquoted and safely escapes spaces/quotes', () => {
  assert.equal(quotePosixArg('/workspace/cy-lang/examples/fib.cy'), '/workspace/cy-lang/examples/fib.cy');
  assert.equal(quotePosixArg('/tmp/my dir/a\'b.cy'), "'/tmp/my dir/a'\\''b.cy'");
});
