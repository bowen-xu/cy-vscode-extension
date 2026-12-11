import * as path from 'node:path';

export interface RawCyDebugConfig {
  type?: string;
  name?: string;
  request?: string;
  program?: string;
  args?: string[];
  cwd?: string;
  env?: Record<string, string>;
  console?: 'integratedTerminal' | 'internalConsole';
  internalConsoleOptions?: 'neverOpen' | 'openOnSessionStart' | 'openOnFirstSessionStart';
  stopOnEntry?: boolean;
  [key: string]: unknown;
}

export interface ActiveCyEditorContext {
  readonly languageId: string;
  readonly fsPath: string;
}

export function createInitialCyDebugConfigurations(): RawCyDebugConfig[] {
  return [
    {
      name: 'Cy Debugger: Current File',
      type: 'cy',
      request: 'launch',
      program: '${file}',
      console: 'integratedTerminal'
    }
  ];
}

export function resolveCyLaunchConfiguration(
  inputConfig: RawCyDebugConfig,
  workspaceFolderPath: string | undefined,
  activeEditor: ActiveCyEditorContext | undefined
): { config?: RawCyDebugConfig; errorMessage?: string } {
  const resolved: RawCyDebugConfig = { ...inputConfig };

  if (!resolved.type && !resolved.request && !resolved.name) {
    if (activeEditor && activeEditor.languageId === 'cy') {
      resolved.type = 'cy';
      resolved.name = 'Cy Debugger: Current File';
      resolved.request = 'launch';
      resolved.program = activeEditor.fsPath;
      resolved.console = 'integratedTerminal';
    }
  }

  if (!resolved.program || resolved.program === '${file}') {
    if (activeEditor && activeEditor.languageId === 'cy') {
      resolved.program = activeEditor.fsPath;
    } else if (!resolved.program) {
      return {
        errorMessage: 'Cannot launch Cy Debugger: open a .cy file first or set "program" in launch.json.'
      };
    }
  }

  if (!resolved.type) {
    resolved.type = 'cy';
  }
  if (!resolved.request) {
    resolved.request = 'launch';
  }
  if (!resolved.name) {
    resolved.name = 'Cy Debugger: Current File';
  }
  if (!resolved.cwd) {
    resolved.cwd = workspaceFolderPath ?? path.dirname(String(resolved.program));
  }
  if (!resolved.console) {
    resolved.console = 'integratedTerminal';
  }
  if (resolved.console !== 'internalConsole' && !resolved.internalConsoleOptions) {
    resolved.internalConsoleOptions = 'neverOpen';
  }
  if (!Array.isArray(resolved.args)) {
    resolved.args = [];
  }
  return { config: resolved };
}

export function quotePosixArg(arg: string): string {
  if (arg.length > 0 && /^[A-Za-z0-9_./:@=-]+$/.test(arg)) {
    return arg;
  }
  return `'${arg.replace(/'/g, "'\\''")}'`;
}
