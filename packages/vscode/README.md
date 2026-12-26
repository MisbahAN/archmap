# archmap System Design for VS Code

See how your system fits together without leaving the editor. archmap reads your open folder and draws the **System design** tab: the browser, your services, queues, databases and outside APIs as boxes, with an arrow for every way they talk. Click any box or arrow to see the file and line that prove it.

![The System design tab for the example voting app, inside VS Code](images/screenshot.png)

## Use it

1. Open a folder.
2. Open the command palette and run **archmap: Show architecture report**.

The report opens beside your code and follows your VS Code theme, light or dark.

- **System design:** boxes by role, arrows named by how the two talk (HTTP, WebSocket, SQL, publish, consume). Solid arrows are found in code or config. Dashed arrows are likely, and say why.
- **Modules, Imports, Schema, API, Details:** the module map, who imports whom, models, routes and dependencies.
- **Export JSON** saves the graph through a save dialog. **Copy Mermaid** copies the module map.

Optional: **archmap: Summarize architecture with Copilot** sends the generated `archmap.md` (structure and file paths, no source code) to your own GitHub Copilot model and opens a short summary. It only runs when you choose it.

## What it reads

TypeScript, JavaScript, Python, Go, Java, C#, C++, Rust and Ruby. The system design comes from docker-compose, Dockerfiles, vercel.json, render.yaml and the code itself.

## Privacy

Everything runs on your machine and there is no telemetry. The Copilot command is the only thing that sends data, and it only runs when you choose it. The report page runs under a strict content security policy.

Source and issues: https://github.com/MisbahAN/archmap
