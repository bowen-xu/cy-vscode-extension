import * as vscode from 'vscode';
import {
  CyDebugAdapterDescriptorFactory,
  CyDebugConfigurationProvider
} from './debugProvider.js';
import { CyLspClientManager, resolveToolchainPaths } from './lspClient.js';

let lspManager: CyLspClientManager | undefined;
let runTerminal: vscode.Terminal | undefined;

async function resolveTargetCyUri(uri?: vscode.Uri): Promise<vscode.Uri | undefined> {
  if (uri && uri.fsPath.endsWith('.cy')) {
    return uri;
  }
  const active = vscode.window.activeTextEditor?.document;
  if (active && active.languageId === 'cy') {
    if (active.isDirty) {
      await active.save();
    }
    return active.uri;
  }
  void vscode.window.showErrorMessage('Please open a .cy file first.');
  return undefined;
}

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  lspManager = new CyLspClientManager(context);
  context.subscriptions.push(lspManager);

  context.subscriptions.push(
    vscode.debug.registerDebugConfigurationProvider('cy', new CyDebugConfigurationProvider()),
    vscode.debug.registerDebugAdapterDescriptorFactory(
      'cy',
      new CyDebugAdapterDescriptorFactory(context.extensionPath)
    )
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('cy.runFile', async (uri?: vscode.Uri) => {
      const target = await resolveTargetCyUri(uri);
      if (!target) {
        return;
      }
      const toolchain = resolveToolchainPaths(context.extensionPath);
      if (!runTerminal || runTerminal.exitStatus !== undefined) {
        runTerminal = vscode.window.createTerminal({
          name: 'Cy',
          cwd: toolchain.compilerRoot
        });
      }
      runTerminal.show(true);
      const quotedPy = JSON.stringify(toolchain.pythonPath);
      const quotedFile = JSON.stringify(target.fsPath);
      runTerminal.sendText(`PYTHONPATH=. ${quotedPy} -m cyc.main run ${quotedFile}`);
    }),
    vscode.commands.registerCommand('cy.debugFile', async (uri?: vscode.Uri) => {
      const target = await resolveTargetCyUri(uri);
      if (!target) {
        return;
      }
      const folder = vscode.workspace.getWorkspaceFolder(target);
      await vscode.debug.startDebugging(folder, {
        name: 'Cy Debugger: Current File',
        type: 'cy',
        request: 'launch',
        program: target.fsPath,
        console: 'integratedTerminal'
      });
    }),
    vscode.commands.registerCommand('cy.restartLanguageServer', async () => {
      if (lspManager) {
        await lspManager.restart();
        void vscode.window.showInformationMessage('Cy Language Server restarted.');
      }
    })
  );

  await lspManager.start();
}

export async function deactivate(): Promise<void> {
  if (lspManager) {
    await lspManager.stop();
  }
}
