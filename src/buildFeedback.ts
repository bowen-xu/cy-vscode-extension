import * as vscode from 'vscode';
import { isCyBuildFailedEvent } from './buildFeedbackCore.js';

/**
 * Reveals the Debug Console when a Cy debug build fails.
 *
 * The adapter prints every located compile error to the Debug Console, where VS Code renders
 * each one as a link to the source line, while the error popup only carries the first error.
 */
export class CyBuildFailureReporter implements vscode.Disposable {
  private readonly subscription: vscode.Disposable;

  public constructor() {
    this.subscription = vscode.debug.onDidReceiveDebugSessionCustomEvent((customEvent) => {
      if (customEvent.session.type !== 'cy' || !isCyBuildFailedEvent(customEvent)) {
        return;
      }
      revealDebugConsole();
    });
  }

  public dispose(): void {
    this.subscription.dispose();
  }
}

function revealDebugConsole(): void {
  // There is no public API for the Debug Console; this is the workbench command behind
  // "Debug: Focus on Debug Console View". If it is unavailable the popup still reports the
  // failure, so a rejected command is not worth surfacing.
  void vscode.commands.executeCommand('workbench.debug.action.focusRepl').then(
    undefined,
    () => undefined
  );
}
