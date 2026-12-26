# @misbahan/archmap

## 0.4.3

### Patch Changes

- 4dd8c93: System design counts a string only when it is passed to a call, finds a Vercel Go function and a React app in a subfolder, reads ClickHouse and MongoDB Atlas images as databases, and hides health-check services under dev tools.
- f165d6d: System design ignores connection strings that are only defaults in a table, and responses built from an email's content are not pages.

## 0.4.2

### Patch Changes

- 1c9e61a: System design reads the syntax tree, so names in regexes, strings and lists no longer count as a database, queue or API. Examples, docs, benchmarks and email templates are ignored. Next.js apps are found, and the browser arrow points at the line that returns the page.

## 0.4.1

### Patch Changes

- aae8586: System design: arrows between the same two boxes are drawn as one with a joined label, lines are routed to avoid crossings, and the embedded report always uses the light theme and reports its own height. requirements.txt is now read for dependencies.

## 0.4.0

### Minor Changes

- 30135e4: New first tab, System design. It draws clients, services, workers, databases, caches, queues and outside APIs from docker-compose, Dockerfile, render.yaml, vercel.json and the code, with the file and line behind every box and arrow. The old Architecture tab is now Modules.

### Patch Changes

- 2db0486: The README is rewritten for 0.3.0, group titles sit inside their boxes, and the API table says "not seen" instead of a dash.

## 0.3.0

### Minor Changes

- 4b57f77: Read `.csproj` and `Directory.Packages.props` dependencies. Package files archmap cannot read yet (Python, Rust, Ruby, Java, C++) are listed as "not read" instead of 0 dependencies. Schema labels now call relation fields "relation" and put FK on the plain `<name>Id` field. API routes without a handler name show the file. Entities no longer list a model twice.
- 7d9f702: The report's architecture and schema diagrams are laid out with ELK. Arrows route around the boxes they do not connect and each arrow has its own entry point. Names are 15px, the diagram fills the canvas width, the side panel opens only when a module is pinned, and phones get a top-to-bottom layout with a scroll hint.
- 83a8cc5: Rebuild the HTML report. Diagrams are laid out by the CLI and drawn as plain SVG, so a 56-file repo's report drops from 3.76 MB to 121 KB and nothing is scaled down. Modules are grouped by top folder, tests are hidden until you ask, hovering a module shows what it imports, and the data flow tab is now an import tree.

### Patch Changes

- 7890e15: The API header counts resource groups the same way the diagram draws them.
- b3004b5: Empty report tabs now list every supported ORM and framework.
- 05e623b: Empty report tabs show one sentence instead of a blank diagram, and an empty dependency list says so.
- 747fcef: The data flow tab is titled after its entry point (request, command, library) and opens on the HTTP server first.
- 139b44c: The data flow tree counts files it already showed instead of listing them again.
- 16c54b9: Go structs and interfaces are labelled "type" in the report, and the entity list no longer scrolls sideways.
- 5919551: The report header stays on one line and truncates long project names.
- baeabb5: Read dependencies from every `package.json` and `go.mod`, not only the root one.
- 16d27f0: In the report, groups with no imports go below the connected diagram, group titles sit on the border with even padding, and `?embed` hides the header and hints.
- f920628: The report embeds Schibsted Grotesk and Commit Mono, keeps file names whole in the Details lists, and renames the Data flow tab to Imports ("Files reached from ..."). The embedded graph JSON is minified.
- a3c0908: The AI summary in the report shows bold, code and lists instead of raw `**` and backticks.

## 0.2.1

### Patch Changes

- 375ac93: Read SQLModel tables and JPA `@MappedSuperclass` fields (inherited fields now show on each entity). Skip files listed in `.archmapignore`.

## 0.2.0

### Minor Changes

- 6d6e37c: Add `--ai` summaries and `archmap chat` with Claude, OpenAI or Ollama. Keys come from the environment or `archmap config set-key`.
