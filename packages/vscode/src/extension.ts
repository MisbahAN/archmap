import { randomBytes } from 'node:crypto'
import path from 'node:path'
import { type AnalysisGraph, buildGraph, renderHtml, renderMarkdown } from '@archmap/core'
import * as vscode from 'vscode'

const OPEN_FOLDER = 'Open Folder'

function workspaceRoot(): string {
  const folder = vscode.workspace.workspaceFolders?.[0]
  if (!folder) throw new NoFolderError()
  return folder.uri.fsPath
}

class NoFolderError extends Error {
  constructor() {
    super('Open a folder first, then run this command again.')
  }
}

// Runs inside the report. A webview can neither download files nor use the clipboard, so Export JSON and Copy Mermaid go through the extension, and the report follows VS Code's theme.
const BRIDGE = `
const vscode = acquireVsCodeApi()
const body = document.body
const follow = () => {
  const dark = body.classList.contains('vscode-dark') || (body.classList.contains('vscode-high-contrast') && !body.classList.contains('vscode-high-contrast-light'))
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
}
new MutationObserver(follow).observe(body, { attributes: true, attributeFilter: ['class'] })
follow()
document.getElementById('export-json').addEventListener('click', (event) => {
  event.stopImmediatePropagation()
  vscode.postMessage({ type: 'export' })
}, true)
const mermaid = JSON.parse(document.getElementById('__report').textContent).mermaid
for (const [id, key] of [['copy-arch', 'arch'], ['copy-schema', 'schema']]) {
  document.getElementById(id).addEventListener('click', (event) => {
    event.stopImmediatePropagation()
    vscode.postMessage({ type: 'copy', text: mermaid[key] ?? '' })
    const button = event.currentTarget
    button.textContent = 'Copied'
    setTimeout(() => { button.textContent = 'Copy Mermaid' }, 1500)
  }, true)
}
`

/** The report page with a strict content security policy: only its own inline script and style run, and nothing is fetched. */
function lockedDown(html: string): string {
  const nonce = randomBytes(16).toString('base64')
  const policy = `default-src 'none'; img-src data:; font-src data:; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'`
  return html
    .replace('<head>', `<head>\n<meta http-equiv="Content-Security-Policy" content="${policy}">`)
    .replaceAll('<script', `<script nonce="${nonce}"`)
    .replaceAll('<style', `<style nonce="${nonce}"`)
    .replace(
      '</body>',
      `<style nonce="${nonce}">#theme { display: none; }</style><script nonce="${nonce}">${BRIDGE}</script></body>`,
    )
}

async function exportJson(graph: AnalysisGraph, root: string): Promise<void> {
  const target = await vscode.window.showSaveDialog({
    defaultUri: vscode.Uri.file(path.join(root, 'archmap-report.json')),
    filters: { JSON: ['json'] },
  })
  if (!target) return
  await vscode.workspace.fs.writeFile(
    target,
    new TextEncoder().encode(`${JSON.stringify(graph, null, 2)}\n`),
  )
  vscode.window.showInformationMessage(`archmap: saved ${path.basename(target.fsPath)}`)
}

async function showReport(context: vscode.ExtensionContext): Promise<void> {
  const root = workspaceRoot()
  const version: string = context.extension.packageJSON.version
  const graph = await vscode.window.withProgress(
    {
      location: vscode.ProgressLocation.Notification,
      title: `archmap: scanning ${path.basename(root)}`,
    },
    () => buildGraph(root),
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
  panel.webview.onDidReceiveMessage((message: { type?: string; text?: string }) => {
    if (message.type === 'export') void guarded(() => exportJson(graph, root))()
    if (message.type === 'copy') void vscode.env.clipboard.writeText(message.text ?? '')
  })
  panel.webview.html = lockedDown(await renderHtml(graph, version))
}

/** Asks the user's own Copilot model for a short read of archmap.md. Nothing is sent without this command. */
async function summarize(context: vscode.ExtensionContext): Promise<void> {
  const root = workspaceRoot()
  const markdown = renderMarkdown(await buildGraph(root), context.extension.packageJSON.version)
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
    const message = `archmap: ${error instanceof Error ? error.message : String(error)}`
    if (error instanceof NoFolderError) {
      const choice = await vscode.window.showWarningMessage(message, OPEN_FOLDER)
      if (choice === OPEN_FOLDER) await vscode.commands.executeCommand('vscode.openFolder')
    } else vscode.window.showErrorMessage(message)
  }
}

export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand(
      'archmap.showReport',
      guarded(() => showReport(context)),
    ),
    vscode.commands.registerCommand(
      'archmap.summarize',
      guarded(() => summarize(context)),
    ),
  )
}
