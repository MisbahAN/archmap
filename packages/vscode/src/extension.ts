import path from 'node:path'
import { buildGraph, renderHtml, renderMarkdown } from '@archmap/core'
import * as vscode from 'vscode'

// The version shown in the report header; kept in step with the extension's package.json.
const REPORT_VERSION = '0.1.0'

function workspaceRoot(): string {
  const folder = vscode.workspace.workspaceFolders?.[0]
  if (!folder) throw new Error('Open a folder first.')
  return folder.uri.fsPath
}

async function showReport(): Promise<void> {
  const root = workspaceRoot()
  const html = await vscode.window.withProgress(
    {
      location: vscode.ProgressLocation.Notification,
      title: `archmap: scanning ${path.basename(root)}`,
    },
    async () => renderHtml(await buildGraph(root), REPORT_VERSION),
  )
  const panel = vscode.window.createWebviewPanel(
    'archmap',
    `archmap: ${path.basename(root)}`,
    vscode.ViewColumn.Beside,
    {
      enableScripts: true,
      retainContextWhenHidden: true,
    },
  )
  panel.webview.html = html
}

/** Asks the user's own Copilot model for a short read of archmap.md. Nothing is sent without this command. */
async function summarize(): Promise<void> {
  const markdown = renderMarkdown(await buildGraph(workspaceRoot()), REPORT_VERSION)
  const [model] = await vscode.lm.selectChatModels({ vendor: 'copilot' })
  if (!model)
    throw new Error('No Copilot model available. Sign in to GitHub Copilot and try again.')

  const response = await model.sendRequest([
    vscode.LanguageModelChatMessage.User(
      `Summarize this codebase's architecture in under 200 words for a new developer. Use only the facts below.\n\n${markdown}`,
    ),
  ])
  let summary = ''
  for await (const chunk of response.text) summary += chunk
  const document = await vscode.workspace.openTextDocument({
    language: 'markdown',
    content: summary,
  })
  await vscode.window.showTextDocument(document, vscode.ViewColumn.Beside)
}

const guarded = (task: () => Promise<void>) => async () => {
  try {
    await task()
  } catch (error) {
    vscode.window.showErrorMessage(
      `archmap: ${error instanceof Error ? error.message : String(error)}`,
    )
  }
}

export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand('archmap.showReport', guarded(showReport)),
    vscode.commands.registerCommand('archmap.summarize', guarded(summarize)),
  )
}
