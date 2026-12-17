/**
 * Pure logic behind the build feedback shown while a Cy debug session compiles its program.
 *
 * The debug adapter reports a failed `-g` build to the front-end in two steps: it emits a
 * custom `cyBuildFailed` event and then fails the `launch` response with a short summary. The
 * popup shows only that summary; the complete, located error list goes to the Debug Console.
 */

export const CY_BUILD_FAILED_EVENT = 'cyBuildFailed';

export interface CyBuildFailedDiagnostic {
  readonly path?: string;
  readonly line?: number | null;
  readonly column?: number | null;
  readonly message?: string;
}

export interface CyBuildFailedBody {
  readonly message: string;
  readonly diagnostics: CyBuildFailedDiagnostic[];
}

/** The subset of `vscode.DebugSessionCustomEvent` the guard needs, without importing `vscode`. */
export interface CustomDebugEvent {
  readonly event: string;
  readonly body?: unknown;
}

export function isCyBuildFailedEvent(
  customEvent: CustomDebugEvent
): customEvent is CustomDebugEvent & { readonly body: CyBuildFailedBody } {
  if (customEvent.event !== CY_BUILD_FAILED_EVENT) {
    return false;
  }
  if (typeof customEvent.body !== 'object' || customEvent.body === null) {
    return false;
  }
  const { message, diagnostics } = customEvent.body as Partial<CyBuildFailedBody>;
  return typeof message === 'string' && Array.isArray(diagnostics);
}
