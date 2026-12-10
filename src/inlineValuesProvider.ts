import * as vscode from 'vscode';
import { extractInlineValuesForViewport } from './inlineValuesCore.js';

export class CyInlineValuesProvider implements vscode.InlineValuesProvider {
  public provideInlineValues(
    document: vscode.TextDocument,
    viewPort: vscode.Range,
    context: vscode.InlineValueContext,
    _token: vscode.CancellationToken
  ): vscode.ProviderResult<vscode.InlineValue[]> {
    const enabled = vscode.workspace
      .getConfiguration('cy', document.uri)
      .get<boolean>('debug.showInlineValues', true);
    if (!enabled) {
      return [];
    }

    const lines: string[] = [];
    for (let idx = 0; idx < document.lineCount; idx += 1) {
      lines.push(document.lineAt(idx).text);
    }

    const descriptors = extractInlineValuesForViewport(
      lines,
      viewPort.start.line,
      viewPort.end.line,
      context.stoppedLocation.end.line
    );

    return descriptors.map((item): vscode.InlineValue => {
      const range = new vscode.Range(
        new vscode.Position(item.line, item.startCharacter),
        new vscode.Position(item.line, item.endCharacter)
      );
      if (item.kind === 'evaluatable') {
        return new vscode.InlineValueEvaluatableExpression(range, item.expression);
      }
      return new vscode.InlineValueVariableLookup(range, item.expression, true);
    });
  }
}
