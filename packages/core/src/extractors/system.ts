import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { globby } from 'globby'
import { isMap, isScalar, isSeq, LineCounter, parseDocument, type YAMLMap } from 'yaml'
import type {
  AnalysisGraph,
  SystemDesign,
  SystemEvidence,
  SystemKind,
  SystemLink,
  SystemPart,
  Warning,
} from '../graph/types.js'
import { parseSource } from '../parsers/index.js'
import { IGNORED } from '../walker.js'
import { type Use, usesOf } from './uses.js'

// Every note below is our own wording. Source text, env values and connection strings are never copied.

interface Tech {
  id: string
  name: string
  /** A library the code loads. */
  modules?: RegExp
  /** A call, like `UseSqlServer()` or `boto3.client('s3')`, that creates a client. */
  calls?: RegExp
  /** A connection string or web address handed to code. */
  urls?: RegExp
}

interface StoreTech extends Tech {
  kind: SystemKind
  label: string
  image?: RegExp
  /** Redis list and pub/sub commands, matched only in files that already use the store. */
  publish?: RegExp
  consume?: RegExp
}

const QUEUE_PUBLISH = /\b(basic_?publish|publish|produce[rd]?|send_?message)\b/i
const QUEUE_CONSUME = /\b(basic_?consume|consume[rd]?|consumer|subscribe|receive_?message)\b/i

// Each store is proven by the library its code loads, a call that makes a client, or a connection string it uses.
// Importing only a helper package, like mongo-driver's bson, is not using the store.
const STORES: StoreTech[] = [
  {
    id: 'postgres',
    name: 'PostgreSQL',
    kind: 'database',
    label: 'SQL',
    image: /(^|\/)(postgres|postgis\/postgis|bitnami\/postgresql)(:|$)/,
    modules:
      /^(pg|pg-promise|psycopg2?|asyncpg|Npgsql(\..*)?|github\.com\/jackc\/pgx(\/v\d+)?(\/(pgxpool|stdlib))?|github\.com\/lib\/pq|gorm\.io\/driver\/postgres|org\.postgresql(\..*)?)$/,
    calls: /\b(UseNpgsql|AddNpgsql\w*)\(/,
    urls: /postgres(ql)?:\/\//i,
  },
  {
    id: 'mysql',
    name: 'MySQL',
    kind: 'database',
    label: 'SQL',
    image: /(^|\/)(mysql|mariadb)(:|$)/,
    modules:
      /^(mysql2?(\/promise)?|pymysql|MySQLdb|MySql\.Data(\..*)?|MySqlConnector|Pomelo\.EntityFrameworkCore\.MySql|github\.com\/go-sql-driver\/mysql|gorm\.io\/driver\/mysql|com\.mysql\..*)$/,
    calls: /\bUseMySql\(/,
    urls: /mysql:\/\//i,
  },
  {
    id: 'sqlserver',
    name: 'SQL Server',
    kind: 'database',
    label: 'SQL',
    image: /mssql|azure-sql-edge|sql-server/,
    modules:
      /^(mssql|tedious|pyodbc|pymssql|Microsoft\.Data\.SqlClient|System\.Data\.SqlClient|Microsoft\.EntityFrameworkCore\.SqlServer|github\.com\/(denisenkom|microsoft)\/go-mssqldb|gorm\.io\/driver\/sqlserver|com\.microsoft\.sqlserver\..*)$/,
    calls: /\bUseSqlServer\(/,
    urls: /sqlserver:\/\//i,
  },
  {
    id: 'mongodb',
    name: 'MongoDB',
    kind: 'database',
    label: 'MongoDB',
    image: /(^|\/)mongo(db\/mongodb-[\w-]+)?(:|$)/,
    modules:
      /^(pymongo|motor(\..*)?|mongoose|mongodb|MongoDB\.Driver(\..*)?|go\.mongodb\.org\/mongo-driver(\/v\d+)?\/mongo(\/.*)?|com\.mongodb\..*|org\.springframework\.data\.mongodb\..*)$/,
    urls: /mongodb(\+srv)?:\/\//i,
  },
  {
    id: 'clickhouse',
    name: 'ClickHouse',
    kind: 'database',
    label: 'SQL',
    image: /clickhouse/,
    modules:
      /^(clickhouse[-_]connect|clickhouse[-_]driver|@clickhouse\/client(-web)?|github\.com\/ClickHouse\/clickhouse-go(\/.*)?|ClickHouse\.Client(\..*)?)$/,
    urls: /clickhouse:\/\//i,
  },
  {
    id: 'redis',
    name: 'Redis',
    kind: 'cache',
    label: 'Redis',
    image: /(^|\/)(redis|valkey)(:|$)/,
    modules:
      /^(redis(\.\w+)*|aioredis|ioredis|@redis\/\w+|@upstash\/redis|StackExchange\.Redis(\..*)?|github\.com\/(redis\/go-redis|go-redis\/redis)(\/v\d+)?|redis\.clients\..*|io\.lettuce\..*)$/,
    urls: /rediss?:\/\//i,
    publish: /\b(rpush|lpush|publish|xadd)\b|ListRightPush|ListLeftPush/i,
    consume: /\b(blpop|brpop|lpop|rpop|subscribe|xreadgroup)\b|ListLeftPop|ListRightPop/i,
  },
  {
    id: 'memcached',
    name: 'Memcached',
    kind: 'cache',
    label: 'Memcached',
    image: /(^|\/)memcached(:|$)/,
    modules: /^(memcached|pymemcache(\..*)?|EnyimMemcached\w*|Enyim\.Caching(\..*)?)$/,
  },
  {
    id: 'kafka',
    name: 'Kafka',
    kind: 'queue',
    label: 'Kafka',
    image: /kafka|redpanda/,
    modules:
      /^(kafkajs|node-rdkafka|confluent[-_.]kafka|Confluent\.Kafka|github\.com\/segmentio\/kafka-go|github\.com\/(Shopify|IBM)\/sarama|org\.apache\.kafka\..*|org\.springframework\.kafka\..*|kafka|aiokafka)$/,
    publish: QUEUE_PUBLISH,
    consume: QUEUE_CONSUME,
  },
  {
    id: 'rabbitmq',
    name: 'RabbitMQ',
    kind: 'queue',
    label: 'AMQP',
    image: /rabbitmq/,
    modules:
      /^(amqplib|amqp-connection-manager|pika|RabbitMQ\.Client(\..*)?|github\.com\/rabbitmq\/amqp091-go|github\.com\/streadway\/amqp|org\.springframework\.amqp\..*|com\.rabbitmq\..*)$/,
    urls: /amqps?:\/\//i,
    publish: QUEUE_PUBLISH,
    consume: QUEUE_CONSUME,
  },
  {
    id: 'sqs',
    name: 'SQS',
    kind: 'queue',
    label: 'SQS',
    modules:
      /^(@aws-sdk\/client-sqs|AWSSDK\.SQS|Amazon\.SQS(\..*)?|github\.com\/aws\/aws-sdk-go(-v2)?\/service\/sqs(\/.*)?|software\.amazon\.awssdk\.services\.sqs(\..*)?)$/,
    calls: /\b(client|resource)\(['"]sqs['"]\)|\b(SqsClient|AmazonSQSClient)\b/,
    publish: QUEUE_PUBLISH,
    consume: QUEUE_CONSUME,
  },
  {
    id: 's3',
    name: 'S3',
    kind: 'storage',
    label: 'S3',
    image: /minio/,
    modules:
      /^(@aws-sdk\/client-s3|AWSSDK\.S3|Amazon\.S3(\..*)?|github\.com\/aws\/aws-sdk-go(-v2)?\/service\/s3(\/.*)?|software\.amazon\.awssdk\.services\.s3(\..*)?|com\.amazonaws\.services\.s3(\..*)?)$/,
    calls: /\b(client|resource)\(['"]s3['"]\)|\b(S3Client|AmazonS3Client)\b/,
  },
]

interface ExternalApi extends Tech {
  tech: string
}

// An outside service counts when the code loads its library or sends a request to its address.
const EXTERNALS: ExternalApi[] = [
  {
    id: 'wikidata',
    name: 'Wikidata',
    tech: 'SPARQL API',
    urls: /query\.wikidata\.org|wikidata\.org\/w\/api\.php/i,
  },
  {
    id: 'commons',
    name: 'Wikimedia Commons',
    tech: 'MediaWiki API',
    urls: /commons\.wikimedia\.org/i,
  },
  {
    id: 'stripe',
    name: 'Stripe',
    tech: 'Stripe API',
    modules:
      /^(stripe|@stripe\/.*|Stripe(\.net)?|github\.com\/stripe\/stripe-go(\/.*)?|com\.stripe\..*)$/,
    urls: /api\.stripe\.com/i,
  },
  {
    id: 'openai',
    name: 'OpenAI',
    tech: 'OpenAI API',
    modules: /^(openai|@ai-sdk\/openai|com\.openai\..*)$/,
    urls: /api\.openai\.com/i,
  },
  {
    id: 'anthropic',
    name: 'Anthropic',
    tech: 'Claude API',
    modules:
      /^(@anthropic-ai\/sdk|anthropic|@ai-sdk\/anthropic|github\.com\/anthropics\/anthropic-sdk-go(\/.*)?)$/,
    urls: /api\.anthropic\.com/i,
  },
  {
    id: 'sendgrid',
    name: 'SendGrid',
    tech: 'SendGrid API',
    modules:
      /^(@sendgrid\/(mail|client)|sendgrid|SendGrid(\..*)?|github\.com\/sendgrid\/sendgrid-go(\/.*)?|com\.sendgrid(\..*)?)$/,
    urls: /api\.sendgrid\.com/i,
  },
  {
    id: 'twilio',
    name: 'Twilio',
    tech: 'Twilio API',
    modules: /^(twilio|Twilio(\..*)?|github\.com\/twilio\/twilio-go(\/.*)?|com\.twilio\..*)$/,
    urls: /api\.twilio\.com/i,
  },
  {
    id: 'slack',
    name: 'Slack',
    tech: 'Slack API',
    modules:
      /^(@slack\/(web-api|bolt)|slack_sdk(\..*)?|slack_bolt(\..*)?|github\.com\/slack-go\/slack(\/.*)?|com\.slack\.api\..*)$/,
    urls: /slack\.com\/api/i,
  },
  {
    id: 'github',
    name: 'GitHub',
    tech: 'GitHub API',
    modules: /^(@octokit\/.*|octokit|github\.com\/google\/go-github(\/.*)?)$/,
    urls: /api\.github\.com/i,
  },
]

const KINDS: SystemKind[] = [
  'client',
  'web',
  'service',
  'worker',
  'database',
  'cache',
  'queue',
  'storage',
  'external',
]

// Names of helpers that only wait for another service or check on it.
const DEV_NAME =
  /(^|[-_ ])(seed|bench(mark)?|load-?test|e2e|mocks?|fixtures?|is[-_]ready|wait[-_]for|healthcheck)($|[-_ ])/i
// A WebSocket server is a library that serves sockets being loaded, or its server being started.
const WEBSOCKET_MODULE =
  /^(socket\.io|ws|@nestjs\/websockets|flask_socketio|websockets|channels|Microsoft\.AspNetCore\.SignalR(\..*)?|github\.com\/gorilla\/websocket|github\.com\/coder\/websocket)$/
const WEBSOCKET_CALL =
  /WebSocketServer|ws\.Server|websockets\.serve|UseWebSockets|MapHub\b|upgrade_websocket/
const DATA_FILE = /['"`]([\w./-]*[\w-]+\.(?:jsonl|ndjson|sqlite3?|db|parquet|csv)(?:\.gz)?)['"`]/
const FILE_WRITE =
  /\b(?:Write|WriteFile|WriteAll|Create|writeFile|writeFileSync|createWriteStream|to_csv|to_parquet|dump)\w*\s*\(/
const FILE_READ =
  /\b(?:Read|ReadFile|ReadAll|Open|readFile|readFileSync|createReadStream|read_csv|read_parquet|load)\w*\s*\(/
const CLIENT_CALL =
  /\bfetch\(|axios|WebSocket|XMLHttpRequest|Http(Get|Post|Put|Delete)\b|GetFromJsonAsync|PostAsJsonAsync/
const CODE_EXTENSIONS = /\.(tsx?|jsx?|mjs|cjs|py|go|java|cs|rb|rs|cpp|cc|hpp|sh|csproj)$/
const TEST_PATH =
  /(^|\/)(tests?|__tests__|spec|e2e|fixtures|testdata)\/|\.(test|spec)\.[jt]sx?$|_test\.go$|Tests?\.cs$/
// Examples, samples, demos, docs and benchmarks show how to use a thing. They are not the app itself.
const SIDE_PATH =
  /(^|\/)(examples?|samples?|demos?|docs?|documentation|benchmarks?|bench|playgrounds?|tutorials?)\//i
const EMAIL_PATH = /(^|\/)(emails?|email-templates?|mail|mailers?|mjml)\//i
// A bare `template.render()` builds text, like an email, so only calls that answer a request count.
const RENDERS_PAGE =
  /(^|\.)(render_template(_string)?|send_file|send_from_directory|sendFile|TemplateResponse|HTMLResponse|FileResponse|ExecuteTemplate|HTML|View)\(|^(res|response|reply|ctx)\.render\(/
// These templates only exist to be served. A plain .html or a jinja file needs a render call to prove it is a page.
const SERVED_TEMPLATE = /\.(cshtml|razor|ejs|hbs|pug)$|(^|\/)index\.html$/
const NEXT_PAGE = /^(src\/)?(app\/page|pages\/index)\.(tsx?|jsx?)$/
const COMMENT = /^\s*(\/\/|#|\*|\/\*|--)/
const TEMPLATE_FILES = '**/*.{html,cshtml,razor,ejs,hbs,pug,jinja,j2,njk}'

const LANGUAGE_TO_TECH: Record<string, string> = {
  typescript: 'Node.js',
  javascript: 'Node.js',
  python: 'Python',
  go: 'Go',
  java: 'Java',
  csharp: '.NET',
  cpp: 'C++',
  rust: 'Rust',
  ruby: 'Ruby',
}

const FRAMEWORK_TO_TECH: Record<string, string> = {
  express: 'Express',
  fastify: 'Fastify',
  koa: 'Koa',
  'next-app': 'Next.js',
  'next-pages': 'Next.js',
  fastapi: 'FastAPI',
  flask: 'Flask',
  gin: 'Gin',
  spring: 'Spring',
  aspnet: 'ASP.NET',
}

const FRONTEND_DEPENDENCIES: Array<[string, string]> = [
  ['react', 'React'],
  ['vue', 'Vue'],
  ['svelte', 'Svelte'],
  ['solid-js', 'Solid'],
  ['preact', 'Preact'],
]

/** A deployable piece of the repo. Its code lives under `dir`; `optional` ones are drawn only when they connect to something. */
interface Unit {
  name: string
  kind: SystemKind
  tech?: string
  evidence: SystemEvidence
  dir?: string
  dockerfile?: string
  ports?: boolean
  optional?: boolean
  store?: StoreTech
  composeName?: string
  composeFile?: string
  host?: string
  dev?: boolean
  /** `depends_on` entries: the service name and the line that names it. */
  dependsOn: Array<{ name: string; line: number }>
}

interface Found {
  first: SystemEvidence
  /** The call in this unit that reaches the file `first` is in, when it is in a shared project. */
  via?: SystemEvidence
  publish?: SystemEvidence
  consume?: SystemEvidence
}

interface Scan {
  stores: Map<string, Found>
  externals: Map<string, SystemEvidence>
  hosts: Map<string, SystemEvidence>
}

type LinkDraft = Omit<SystemLink, 'from' | 'to'> & { from: Unit; to: Unit }
type LinesOf = (file: string) => Promise<string[]>
type UsesOf = (file: string) => Promise<Use[]>

interface SystemConfig {
  rename: Map<string, string>
  hide: Set<string>
  adds: Array<{ name: string; kind: SystemKind; tech?: string; line: number }>
  links: Array<{ from: string; to: string; label: string; line: number }>
}

const CONFIG_FILE = '.archmap.yml'

const underDir = (file: string, dir: string) => dir === '.' || file.startsWith(`${dir}/`)
const evidence = (file: string, line: number, note: string): SystemEvidence => ({
  file,
  line,
  note,
})
/** Code that counts as proof for the program in `dir`. Side folders only count when `dir` is itself inside one. */
const counts = (file: string, dir = '.') =>
  CODE_EXTENSIONS.test(file) && !TEST_PATH.test(file) && !SIDE_PATH.test(below(file, dir))
const below = (file: string, dir: string) =>
  dir !== '.' && file.startsWith(`${dir}/`) ? file.slice(dir.length + 1) : file
/** Pages a browser gets: not the email, example or test templates that happen to be HTML. */
const isPage = (file: string, dir: string) =>
  !TEST_PATH.test(file) && !SIDE_PATH.test(below(file, dir)) && !EMAIL_PATH.test(file)
const asString = (value: unknown): string | undefined =>
  typeof value === 'string' ? value : undefined

/**
 * Finds the parts of the system and how they talk, from deploy config and from the code.
 * shortcut: the stores and APIs in STORES and EXTERNALS only, add a table row to support more.
 */
export async function extractSystem(
  root: string,
  graph: AnalysisGraph,
): Promise<{ system: SystemDesign; warnings: Warning[] }> {
  const warnings: Warning[] = []
  const fileToLines = new Map<string, string[]>()
  const linesOf: LinesOf = async (file) => {
    const known = fileToLines.get(file)
    if (known) return known
    let lines: string[] = []
    try {
      lines = (await readFile(path.join(root, file), 'utf8')).split('\n')
    } catch {
      // an unreadable file proves nothing
    }
    fileToLines.set(file, lines)
    return lines
  }
  const pathToLanguage = new Map(graph.files.map((file) => [file.path, file.language]))
  const fileToUses = new Map<string, Use[]>()
  const usesOfFile: UsesOf = async (file) => {
    const known = fileToUses.get(file)
    if (known) return known
    let uses: Use[] = []
    const language = pathToLanguage.get(file)
    if (language)
      try {
        const tree = await parseSource(language, file, (await linesOf(file)).join('\n'))
        uses = usesOf(tree)
        tree.delete()
      } catch {
        // a file that cannot be parsed proves nothing
      }
    fileToUses.set(file, uses)
    return uses
  }
  // Deploy files in example, doc and test folders describe something else.
  const glob = (pattern: string) =>
    globby(pattern, {
      cwd: root,
      gitignore: true,
      ignoreFiles: ['.archmapignore'],
      ignore: IGNORED,
    }).then((files) =>
      files.filter((file) => !TEST_PATH.test(file) && !SIDE_PATH.test(file)).sort(),
    )
  const [
    composeFiles,
    renderFiles,
    vercelFiles,
    dockerfiles,
    templates,
    shellScripts,
    csprojs,
    packageFiles,
  ] = await Promise.all([
    glob('**/{docker-compose,compose}.{yml,yaml}'),
    glob('**/render.yaml'),
    glob('**/vercel.json'),
    glob('**/Dockerfile'),
    glob(TEMPLATE_FILES),
    glob('**/*.sh'),
    glob('**/*.csproj'),
    glob('**/package.json'),
  ])

  const units: Unit[] = []
  const claimedDockerfiles = new Set<string>()
  for (const file of composeFiles)
    units.push(...(await composeUnits(file, linesOf, claimedDockerfiles, warnings)))
  for (const file of renderFiles)
    units.push(...(await renderUnits(file, linesOf, claimedDockerfiles, warnings)))
  for (const file of vercelFiles) {
    units.push(...(await vercelUnits(file, graph, linesOf, root)))
  }
  const nextDirs = new Set<string>()
  for (const file of packageFiles) {
    const dir = path.posix.dirname(file)
    if (TEST_PATH.test(file) || SIDE_PATH.test(file) || !(await usesNext(file, linesOf))) continue
    nextDirs.add(dir)
    if (units.some((unit) => unit.dir === dir)) continue
    units.push({
      name: dir === '.' ? graph.project.name : path.posix.basename(dir),
      kind: 'web',
      tech: 'Next.js',
      dir,
      optional: true,
      evidence: evidence(file, lineOfText(await linesOf(file), '"next"'), 'Next.js app'),
      dependsOn: [],
    })
  }
  // A single-page app with no deploy config of its own still runs in the visitor's browser.
  for (const file of packageFiles) {
    if (units.some((unit) => unit.kind === 'client')) break
    const dir = path.posix.dirname(file)
    if (TEST_PATH.test(file) || SIDE_PATH.test(file) || nextDirs.has(dir)) continue
    const dependencies = await dependenciesOf(root, dir)
    const framework = FRONTEND_DEPENDENCIES.find(([name]) => name in dependencies)
    if (!framework || (await linesOf(path.posix.join(dir, 'index.html'))).length === 0) continue
    units.push({
      name: 'Browser',
      kind: 'client',
      tech: framework[1],
      dir,
      optional: true,
      evidence: evidence(
        file,
        lineOfText(await linesOf(file), `"${framework[0]}"`),
        `${framework[1]} app`,
      ),
      dependsOn: [],
    })
  }
  for (const file of dockerfiles) {
    if (claimedDockerfiles.has(file) || TEST_PATH.test(file)) continue
    const dir = path.posix.dirname(file)
    units.push({
      name: unitName(dir, graph.project.name),
      kind: 'worker',
      dir,
      dockerfile: file,
      evidence: evidence(file, 1, 'Dockerfile'),
      dependsOn: [],
    })
  }
  const claimedDirs = new Set<string>()
  for (const unit of units) {
    if (unit.dir === undefined || unit.kind === 'client') continue
    unit.dir = await goMainDir(unit, graph, linesOf)
    claimedDirs.add(unit.dir)
  }
  // Programs under cmd/ only fill the picture in when nothing else says what runs.
  const runsOnVercel = units.some((unit) => unit.host === 'Vercel' && unit.kind === 'service')
  for (const dir of runsOnVercel ? [] : goCommandDirs(graph)) {
    if (claimedDirs.has(dir)) continue
    units.push({
      name: path.posix.basename(dir),
      kind: 'worker',
      tech: 'Go',
      dir,
      optional: true,
      evidence: evidence(`${dir}/main.go`, 1, 'Go program'),
      dependsOn: [],
    })
  }
  if (!units.some((unit) => unit.dir !== undefined && unit.kind !== 'client')) {
    // No deploy config: the repo's own code is the one thing that can talk to a store.
    units.push({
      name: graph.project.name,
      kind: 'worker',
      dir: '.',
      optional: true,
      evidence: evidence('', 0, 'code in this repo'),
      dependsOn: [],
    })
  }

  const webProjects = new Set<string>()
  for (const file of csprojs)
    if ((await linesOf(file)).some((line) => line.includes('Microsoft.NET.Sdk.Web')))
      webProjects.add(path.posix.dirname(file))
  for (const file of csprojs)
    if ((await linesOf(file)).some((line) => line.includes('Microsoft.NET.Sdk.BlazorWebAssembly')))
      units.push({
        name: 'Browser',
        kind: 'client',
        tech: 'Blazor',
        dir: path.posix.dirname(file),
        evidence: evidence(file, 1, 'Blazor WebAssembly app'),
        dependsOn: [],
      })
  for (const unit of units)
    if (unit.kind !== 'client' && unit.dir !== undefined)
      unit.dev ||= DEV_NAME.test(unit.name) || DEV_NAME.test(path.posix.basename(unit.dir))
  // A program that owns a folder does not own the programs inside it.
  const nestedDirs = (dir: string) =>
    units.flatMap((unit) =>
      unit.dir !== undefined &&
      unit.dir !== dir &&
      unit.kind !== 'client' &&
      underDir(unit.dir, dir)
        ? [unit.dir]
        : [],
    )
  for (const unit of units) {
    if (unit.dir === undefined || unit.kind === 'client') continue
    const dir = unit.dir
    unit.tech ??= techOf(dir, graph, webProjects, nestedDirs(dir))
    const servesPages =
      dir !== '.' &&
      (templates.some(
        (file) => underDir(file, dir) && isPage(file, dir) && SERVED_TEMPLATE.test(file),
      ) ||
        (await renderProof(dir, graph, usesOfFile, linesOf)) !== undefined)
    const exposes =
      unit.ports ||
      (unit.dockerfile &&
        (await linesOf(unit.dockerfile)).some((line) => /^\s*EXPOSE\s+\d/.test(line)))
    if (servesPages || nextDirs.has(dir)) unit.kind = 'web'
    else if (graph.routes.some((route) => underDir(route.fileId, dir)) || exposes)
      unit.kind = 'service'
  }

  const imports = new Map<string, string[]>()
  for (const edge of graph.imports)
    imports.set(edge.from, [...(imports.get(edge.from) ?? []), edge.to])
  const closure = (dir: string): string[] => {
    const nested = nestedDirs(dir)
    const seen = new Set(
      graph.files
        .filter((f) => underDir(f.path, dir) && !nested.some((inner) => underDir(f.path, inner)))
        .map((f) => f.path),
    )
    const queue = [...seen]
    for (const file of queue)
      for (const next of imports.get(file) ?? [])
        if (!seen.has(next)) {
          seen.add(next)
          queue.push(next)
        }
    return [...seen].sort()
  }

  const stores = units.filter((unit) => unit.store)
  const codeUnits = units.filter((unit) => unit.dir !== undefined && unit.kind !== 'client')
  const composeNameToUnit = new Map(
    codeUnits.flatMap((unit) => (unit.composeName ? [[unit.composeName, unit] as const] : [])),
  )
  const derived: Unit[] = []
  const links: SystemLink[] = []
  const queued = new Set<Unit>()
  const addLink = (link: LinkDraft) => {
    const [from, to] = [link.from.name, link.to.name]
    if (from === to) return
    if (links.some((known) => known.from === from && known.to === to && known.label === link.label))
      return
    links.push({ ...link, from, to, ...((link.from.dev || link.to.dev) && { dev: true }) })
  }
  const derivedStore = (key: string, make: () => Unit): Unit => {
    const known = derived.find((unit) => unit.composeName === key)
    if (known) return known
    const unit = make()
    unit.composeName = key
    derived.push(unit)
    return unit
  }

  const hostPattern = hostRegex([...composeNameToUnit.keys()])
  const classToFile = await classFiles(graph, linesOf)
  const dataFiles = new Map<string, DataFile>()
  for (const unit of codeUnits) {
    const dir = unit.dir ?? '.'
    const via = await sharedCalls(dir, graph, classToFile, linesOf)
    const scan = await scanCode(
      [...closure(dir), ...via.keys()],
      linesOf,
      usesOfFile,
      dir,
      hostPattern,
      via,
    )
    // Build files only count when the code itself found nothing, so a call chain is the better proof.
    const loose = await scanBuildFiles(
      [...shellScripts, ...csprojs].filter((f) => underDir(f, dir) && isPage(f, dir)),
      linesOf,
      hostPattern,
    )
    for (const [id, found] of loose.stores) if (!scan.stores.has(id)) scan.stores.set(id, found)
    for (const [id, found] of loose.externals)
      if (!scan.externals.has(id)) scan.externals.set(id, found)
    for (const [host, found] of loose.hosts) if (!scan.hosts.has(host)) scan.hosts.set(host, found)
    for (const [name, use] of await dataFilesOf(dir, graph, linesOf))
      dataFiles.set(`${name}\0${unit.name}`, { ...use, unit })
    for (const [techId, found] of scan.stores) {
      const tech = STORES.find((candidate) => candidate.id === techId)
      if (!tech) continue
      let targets = stores.filter((store) => store.store?.id === techId)
      let certainty: SystemLink['certainty'] = 'found'
      let reason: string | undefined
      if (targets.length === 0) {
        targets = [
          derivedStore(`store:${techId}`, () => ({
            name: tech.name,
            kind: tech.kind,
            tech: tech.name,
            store: tech,
            evidence: { ...found.first, note: `code that uses ${tech.name}` },
            dependsOn: [],
          })),
        ]
      } else if (targets.length > 1) {
        certainty = 'likely'
        reason = `docker-compose has ${targets.length} ${tech.name} services, so which one this uses is a guess`
      }
      const ops = [
        ['publish', found.publish],
        ['consume', found.consume],
      ].filter((op): op is [string, SystemEvidence] => op[1] !== undefined)
      const call = found.via ? [found.via] : []
      const proofs: Array<[string, SystemEvidence[]]> =
        ops.length > 0
          ? ops.map(([label, proof]) => [
              label,
              [
                ...call,
                { ...proof, note: `${label} on ${tech.name}` },
                { ...found.first, note: `uses ${tech.name}` },
              ],
            ])
          : [[tech.label, [...call, { ...found.first, note: `uses ${tech.name}` }]]]
      for (const target of targets) {
        if (ops.length > 0) queued.add(target)
        // Arrows follow the data: a consumer's arrow starts at the queue.
        for (const [label, proof] of proofs)
          addLink({
            from: label === 'consume' ? target : unit,
            to: label === 'consume' ? unit : target,
            label,
            certainty,
            reason,
            evidence: proof,
          })
      }
    }
    for (const [apiId, proof] of scan.externals) {
      const api = EXTERNALS.find((candidate) => candidate.id === apiId)
      if (!api) continue
      const target = derivedStore(`api:${apiId}`, () => ({
        name: api.name,
        kind: 'external',
        tech: api.tech,
        evidence: { ...proof, note: `calls the ${api.name} API` },
        dependsOn: [],
      }))
      addLink({
        from: unit,
        to: target,
        label: 'HTTP',
        certainty: 'found',
        evidence: [{ ...proof, note: `calls the ${api.name} API` }],
      })
    }
    for (const [host, proof] of scan.hosts) {
      const target = composeNameToUnit.get(host)
      if (target)
        addLink({
          from: unit,
          to: target,
          label: 'HTTP',
          certainty: 'found',
          evidence: [{ ...proof, note: `sends requests to ${host}` }],
        })
    }
  }
  const webUnits = codeUnits.filter((unit) => unit.kind === 'web' && !unit.dev)
  let browser = units.find((unit) => unit.kind === 'client')
  if (!browser && webUnits.length > 0) {
    browser = {
      name: 'Browser',
      kind: 'client',
      optional: true,
      evidence: evidence('', 0, 'pages served to a browser'),
      dependsOn: [],
    }
    units.push(browser)
  }
  for (const unit of units.filter((candidate) => candidate.kind === 'client' && candidate.dir))
    for (const link of await frontendLinks(
      unit,
      codeUnits,
      graph,
      linesOf,
      (api) => new Set(closure(api.dir ?? '.')),
    ))
      addLink(link)
  if (browser)
    for (const web of webUnits) {
      const page = await pageProof(web, graph, templates, linesOf, usesOfFile)
      if (page)
        addLink({ from: browser, to: web, label: 'HTTP', certainty: 'found', evidence: [page] })
      const socket = await firstSocketServer(web.dir ?? '.', graph, usesOfFile)
      if (socket)
        addLink({
          from: browser,
          to: web,
          label: 'WebSocket',
          certainty: 'found',
          evidence: [{ ...socket, note: 'accepts WebSocket connections' }],
        })
    }
  for (const client of units.filter((candidate) => candidate.kind === 'client' && candidate.dir)) {
    const scan = await scanCode(
      graph.files.map((file) => file.path).filter((file) => underDir(file, client.dir ?? '.')),
      linesOf,
      usesOfFile,
      client.dir ?? '.',
    )
    for (const [apiId, proof] of scan.externals) {
      const api = EXTERNALS.find((candidate) => candidate.id === apiId)
      if (!api) continue
      const target = derivedStore(`api:${apiId}`, () => ({
        name: api.name,
        kind: 'external',
        tech: api.tech,
        evidence: { ...proof, note: `calls the ${api.name} API` },
        dependsOn: [],
      }))
      addLink({
        from: client,
        to: target,
        label: 'HTTP',
        certainty: 'found',
        evidence: [{ ...proof, note: `calls the ${api.name} API` }],
      })
    }
  }
  // A file one program writes and another reads is a part of the system.
  const nameToFileUses = new Map<string, DataFile[]>()
  for (const [key, use] of dataFiles) {
    const name = key.split('\0')[0] ?? key
    nameToFileUses.set(name, [...(nameToFileUses.get(name) ?? []), use])
  }
  for (const [name, uses] of nameToFileUses) {
    const writers = uses.filter((use) => use.write)
    const readers = uses.filter((use) => !use.write && use.read)
    if (writers.length === 0 || readers.length === 0) continue
    const file = derivedStore(`file:${name}`, () => ({
      name: path.posix.basename(name),
      kind: 'storage',
      evidence: {
        ...(writers[0]?.literal ?? evidence('', 0, '')),
        note: 'a file the code writes and reads',
      },
      dependsOn: [],
    }))
    for (const use of writers)
      if (use.write)
        addLink({
          from: use.unit,
          to: file,
          label: 'writes',
          certainty: 'found',
          evidence: [{ ...use.write, note: 'writes the file' }, use.literal],
        })
    for (const use of readers)
      if (use.read)
        addLink({
          from: file,
          to: use.unit,
          label: 'reads',
          certainty: 'found',
          evidence: [{ ...use.read, note: 'reads the file' }, use.literal],
        })
  }

  // A cache that something pushes to and pops from is really a queue.
  for (const store of [...stores, ...derived])
    if (store.store?.id === 'redis' && queued.has(store)) store.kind = 'queue'

  // depends_on only proves start order, so it never makes a solid arrow.
  for (const unit of units)
    for (const dependency of unit.dependsOn) {
      const target = units.find((candidate) => candidate.composeName === dependency.name)
      if (!target || target === unit) continue
      if (
        links.some(
          (link) =>
            (link.from === unit.name && link.to === target.name) ||
            (link.from === target.name && link.to === unit.name),
        )
      )
        continue
      addLink({
        from: unit,
        to: target,
        label: 'starts after',
        certainty: 'likely',
        reason: 'docker-compose depends_on only shows start order',
        evidence: [evidence(unit.composeFile ?? '', dependency.line, 'listed in depends_on')],
      })
    }

  const connected = new Set(links.flatMap((link) => [link.from, link.to]))
  const first = links[0]?.evidence[0]
  const drawn = [...units, ...derived]
    .filter((unit) => !unit.optional || connected.has(unit.name))
    .filter((unit, index, all) => all.findIndex((other) => other.name === unit.name) === index)
  for (const unit of drawn) {
    // A part with no file of its own is proven by the first arrow it is on.
    const own = links.find((link) => link.from === unit.name || link.to === unit.name)?.evidence[0]
    if (!unit.evidence.file && (own ?? first))
      unit.evidence = { ...(own ?? first), note: unit.evidence.note } as SystemEvidence
    if (unit.host) unit.tech = [unit.tech, `on ${unit.host}`].filter(Boolean).join(', ')
  }
  const config = await readConfig(root, warnings)
  return { system: applyConfig(drawn, links, config, warnings), warnings }
}

async function parse(file: string, linesOf: LinesOf, warnings: Warning[]) {
  const lineCounter = new LineCounter()
  const doc = parseDocument((await linesOf(file)).join('\n'), { lineCounter })
  if (doc.errors.length > 0) {
    warnings.push({ file, kind: 'parse-error', message: 'invalid YAML' })
    return undefined
  }
  const lineOf = (node: { range?: [number, number, number] | null }) =>
    lineCounter.linePos(node.range?.[0] ?? 0).line
  return { doc, lineOf }
}

function namesWithLines(
  node: unknown,
  lineOf: (node: { range?: [number, number, number] | null }) => number,
): Array<{ name: string; line: number }> {
  if (isSeq(node))
    return node.items.flatMap((item) =>
      isScalar(item) ? [{ name: String(item.value), line: lineOf(item) }] : [],
    )
  if (isMap(node))
    return node.items.flatMap((pair) =>
      isScalar(pair.key) ? [{ name: String(pair.key.value), line: lineOf(pair.key) }] : [],
    )
  return []
}

async function composeUnits(
  file: string,
  linesOf: LinesOf,
  claimedDockerfiles: Set<string>,
  warnings: Warning[],
): Promise<Unit[]> {
  const parsed = await parse(file, linesOf, warnings)
  const services = parsed?.doc.get('services', true)
  if (!parsed || !isMap(services)) return []
  const composeDir = path.posix.dirname(file)
  const units: Unit[] = []
  for (const pair of services.items) {
    if (!isScalar(pair.key) || !isMap(pair.value)) continue
    const service = pair.value
    const name = String(pair.key.value)
    const base = {
      name,
      composeName: name,
      composeFile: file,
      dependsOn: namesWithLines(service.get('depends_on', true), parsed.lineOf),
      // a compose profile means the service only runs when asked for, which is how dev tools are kept out
      dev: isSeq(service.get('profiles', true)) || DEV_NAME.test(name) || undefined,
      evidence: evidence(file, parsed.lineOf(pair.key), 'docker-compose service'),
    }
    const build = service.get('build', true)
    const image = asString(service.get('image'))
    const buildMap = isMap(build) ? build : undefined
    // A build that only wraps a store's image, like ClickHouse with extra config, is still that store.
    const buildArgs = buildMap?.get('args', true)
    const baseImage = isMap(buildArgs)
      ? buildArgs.items
          .map((item) => (isScalar(item.value) ? asString(item.value.value) : undefined))
          .find((value) => value && STORES.some((candidate) => candidate.image?.test(value)))
      : undefined
    if (build !== undefined && build !== null && !baseImage) {
      const context = asString(isScalar(build) ? build.value : buildMap?.get('context')) ?? '.'
      const dockerfileName = asString(buildMap?.get('dockerfile'))
      const contextDir = path.posix.join(composeDir, context)
      const dockerfile = path.posix.join(contextDir, dockerfileName ?? 'Dockerfile')
      claimedDockerfiles.add(dockerfile)
      units.push({
        ...base,
        kind: 'worker',
        dir: contextDir === '.' && dockerfileName ? path.posix.dirname(dockerfile) : contextDir,
        dockerfile,
        ports: isSeq(service.get('ports', true)),
      })
    } else if (image ?? baseImage) {
      if (baseImage)
        claimedDockerfiles.add(
          path.posix.join(
            composeDir,
            asString(buildMap?.get('context')) ?? '.',
            asString(buildMap?.get('dockerfile')) ?? 'Dockerfile',
          ),
        )
      const store = STORES.find((candidate) => candidate.image?.test(baseImage ?? image ?? ''))
      units.push(
        store
          ? { ...base, kind: store.kind, tech: store.name, store }
          : { ...base, kind: 'service', tech: (image ?? '').split('/').pop()?.split(':')[0] },
      )
    }
  }
  return units
}

async function renderUnits(
  file: string,
  linesOf: LinesOf,
  claimedDockerfiles: Set<string>,
  warnings: Warning[],
): Promise<Unit[]> {
  const parsed = await parse(file, linesOf, warnings)
  if (!parsed) return []
  const units: Unit[] = []
  const services = parsed.doc.get('services', true)
  for (const item of isSeq(services) ? services.items : []) {
    if (!isMap(item)) continue
    const name = asString(item.get('name'))
    if (!name) continue
    const [type, runtime] = [asString(item.get('type')), asString(item.get('runtime'))]
    const base = {
      name,
      dependsOn: [],
      evidence: evidence(file, parsed.lineOf(item), 'Render service'),
    }
    if (type === 'redis' || type === 'keyvalue') {
      const store = STORES.find((candidate) => candidate.id === 'redis')
      if (store) units.push({ ...base, kind: store.kind, tech: store.name, store })
      continue
    }
    const rootDir = asString(item.get('rootDir')) ?? '.'
    const dockerfile =
      runtime === 'docker'
        ? path.posix.join(rootDir, asString(item.get('dockerfilePath')) ?? 'Dockerfile')
        : undefined
    if (dockerfile) claimedDockerfiles.add(dockerfile)
    units.push({
      ...base,
      kind: type === 'worker' || type === 'cron' ? 'worker' : type === 'static' ? 'web' : 'service',
      host: 'Render',
      dir: dockerfile ? path.posix.dirname(dockerfile) : rootDir,
      dockerfile,
    })
  }
  const databases = parsed.doc.get('databases', true)
  const postgres = STORES.find((candidate) => candidate.id === 'postgres')
  for (const item of isSeq(databases) ? databases.items : []) {
    const name = isMap(item) ? asString(item.get('name')) : undefined
    if (name && postgres && isMap(item))
      units.push({
        name,
        kind: postgres.kind,
        tech: postgres.name,
        store: postgres,
        dependsOn: [],
        evidence: evidence(file, parsed.lineOf(item), 'Render database'),
      })
  }
  return units
}

/** A folder named for the program, or its parent when the folder is only `src`. */
const unitName = (dir: string, project: string) => {
  const name =
    path.posix.basename(dir) === 'src'
      ? path.posix.basename(path.posix.dirname(dir))
      : path.posix.basename(dir)
  return dir === '.' || name === '.' ? project : name
}

const lineOfText = (lines: string[], text: string) =>
  Math.max(1, lines.findIndex((line) => line.includes(text)) + 1)

async function usesNext(file: string, linesOf: LinesOf): Promise<boolean> {
  try {
    const manifest: unknown = JSON.parse((await linesOf(file)).join('\n') || '{}')
    const { dependencies, devDependencies } = manifest as Record<string, Record<string, unknown>>
    return 'next' in { ...dependencies, ...devDependencies }
  } catch {
    return false
  }
}

async function renderProof(
  dir: string,
  graph: AnalysisGraph,
  usesOfFile: UsesOf,
  linesOf: LinesOf,
): Promise<SystemEvidence | undefined> {
  for (const file of graph.files.map((f) => f.path).sort()) {
    if (!underDir(file, dir) || !counts(file, dir)) continue
    for (const use of await usesOfFile(file)) {
      if (use.kind !== 'call' || !RENDERS_PAGE.test(use.text)) continue
      // A response built from an email's content is the email, not a page.
      const nearby = (await linesOf(file)).slice(use.line - 1, use.line + 3)
      if (!nearby.some((text) => /e-?mail/i.test(text)))
        return evidence(file, use.line, 'returns a page to the browser')
    }
  }
  return undefined
}

/** The line that hands a page to the browser: a render call, else the page file itself. */
async function pageProof(
  web: Unit,
  graph: AnalysisGraph,
  templates: string[],
  linesOf: LinesOf,
  usesOfFile: UsesOf,
): Promise<SystemEvidence | undefined> {
  const dir = web.dir ?? '.'
  const files = graph.files.map((file) => file.path).sort()
  const render = await renderProof(dir, graph, usesOfFile, linesOf)
  if (render) return render
  const nextPage = files.find((file) => underDir(file, dir) && NEXT_PAGE.test(below(file, dir)))
  const template = pageOf(
    templates.filter(
      (file) => underDir(file, dir) && isPage(file, dir) && SERVED_TEMPLATE.test(file),
    ),
  )
  const page = nextPage ?? template
  if (!page) return undefined
  const lines = await linesOf(page)
  const marker = nextPage ? 'export default' : '<body'
  return evidence(page, lineOfText(lines, marker), 'a page this app sends to the browser')
}

async function dependenciesOf(root: string, dir: string): Promise<Record<string, unknown>> {
  try {
    const manifest: unknown = JSON.parse(
      (await readFile(path.join(root, dir, 'package.json'), 'utf8')) || '{}',
    )
    if (manifest !== null && typeof manifest === 'object') {
      const { dependencies: prod, devDependencies: dev } = manifest as Record<string, unknown>
      return { ...(prod as object), ...(dev as object) }
    }
  } catch {
    // an unreadable manifest names no framework
  }
  return {}
}

async function vercelUnits(
  file: string,
  graph: AnalysisGraph,
  linesOf: LinesOf,
  root: string,
): Promise<Unit[]> {
  const configDir = path.posix.dirname(file)
  let config: Record<string, unknown> = {}
  try {
    config = JSON.parse((await readFile(path.join(root, file), 'utf8')) || '{}') as Record<
      string,
      unknown
    >
  } catch {
    return []
  }
  // The app can live in a subfolder that the install or build command enters.
  const entered = [config.installCommand, config.buildCommand]
    .map((command) =>
      typeof command === 'string' ? /\bcd\s+([\w./-]+)/.exec(command)?.[1] : undefined,
    )
    .find((dir) => dir !== undefined)
  const dir = entered ? path.posix.join(configDir, entered) : configDir
  let dependencies: Record<string, unknown> = {}
  try {
    const manifest: unknown = JSON.parse(
      (await readFile(path.join(root, dir, 'package.json'), 'utf8')) || '{}',
    )
    if (manifest !== null && typeof manifest === 'object') {
      const { dependencies: prod, devDependencies: dev } = manifest as Record<string, unknown>
      dependencies = { ...(prod as object), ...(dev as object) }
    }
  } catch {
    return []
  }
  const evidenceOfConfig = evidence(file, 1, 'vercel.json')
  if ('next' in dependencies)
    return [
      {
        name: path.posix.basename(dir),
        kind: 'web',
        tech: 'Next.js',
        host: 'Vercel',
        dir,
        evidence: evidenceOfConfig,
        dependsOn: [],
      },
    ]
  const framework = FRONTEND_DEPENDENCIES.find(([name]) => name in dependencies)
  const hasIndex = (await linesOf(path.posix.join(dir, 'index.html'))).length > 0
  if (!framework || !hasIndex) return []
  // A single-page app runs in the visitor's browser, so the browser is the part that calls the API.
  const units: Unit[] = [
    {
      name: 'Browser',
      kind: 'client',
      tech: framework[1],
      host: 'Vercel',
      dir,
      evidence: evidenceOfConfig,
      dependsOn: [],
    },
  ]
  // Vercel runs the files in api/ as the app's server.
  const apiDir = path.posix.join(configDir, 'api')
  const apiFile = graph.files.find((candidate) => path.posix.dirname(candidate.path) === apiDir)
  if (apiFile)
    units.push({
      name: 'api',
      kind: 'service',
      tech: LANGUAGE_TO_TECH[apiFile.language] ?? apiFile.language,
      host: 'Vercel',
      dir: apiDir,
      evidence: evidence(apiFile.path, 1, 'Vercel function'),
      dependsOn: [],
    })
  return units
}

async function goMainDir(unit: Unit, graph: AnalysisGraph, linesOf: LinesOf): Promise<string> {
  const dir = unit.dir ?? '.'
  if (!unit.dockerfile) return dir
  const text = (await linesOf(unit.dockerfile)).join('\n')
  const entry = /go build[^\n]*?\.\/(cmd\/[\w\-./]+)/.exec(text)?.[1]
  return entry && graph.files.some((file) => underDir(file.path, entry)) ? entry : dir
}

function goCommandDirs(graph: AnalysisGraph): string[] {
  const dirs = new Set<string>()
  for (const file of graph.files) {
    const dir = /^((?:.*\/)?cmd\/[^/]+)\/[^/]+\.go$/.exec(file.path)?.[1]
    if (dir && file.language === 'go') dirs.add(dir)
  }
  return [...dirs].sort()
}

function techOf(
  dir: string,
  graph: AnalysisGraph,
  webProjects: Set<string>,
  nested: string[],
): string | undefined {
  const mine = (file: string) =>
    underDir(file, dir) && !nested.some((inner) => underDir(file, inner))
  const languageToLines = new Map<string, number>()
  for (const file of graph.files)
    if (mine(file.path))
      languageToLines.set(file.language, (languageToLines.get(file.language) ?? 0) + file.lines)
  const language = [...languageToLines].sort(
    (a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1),
  )[0]?.[0]
  if (!language) return undefined
  const frameworkToCount = new Map<string, number>()
  for (const route of graph.routes) {
    const name = FRAMEWORK_TO_TECH[route.framework]
    if (name && mine(route.fileId))
      frameworkToCount.set(name, (frameworkToCount.get(name) ?? 0) + 1)
  }
  let framework = [...frameworkToCount].sort((a, b) => b[1] - a[1])[0]?.[0]
  if (
    !framework &&
    language === 'csharp' &&
    [...webProjects].some((web) => underDir(`${web}/`, dir))
  )
    framework = 'ASP.NET'
  return [LANGUAGE_TO_TECH[language], framework].filter(Boolean).join(' / ')
}

function hostRegex(names: string[]): RegExp | undefined {
  if (names.length === 0) return undefined
  const escaped = names.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  return new RegExp(`https?://(${escaped.join('|')})(?=[:/'"\\s]|$)`)
}

interface DataFile {
  unit: Unit
  literal: SystemEvidence
  write?: SystemEvidence
  read?: SystemEvidence
}

/** Classes by name, so a call like `Dependencies.ConfigureServices` can be followed into another project. */
/** The page that best stands for an app: an index or layout, else the shallowest. */
function pageOf(files: string[]): string | undefined {
  const rank = (file: string) =>
    (/^(index|_layout|home|default)\./i.test(path.posix.basename(file)) ? 0 : 1000) +
    file.split('/').length
  return [...files].sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1))[0]
}

async function classFiles(graph: AnalysisGraph, linesOf: LinesOf): Promise<Map<string, string>> {
  const classToFile = new Map<string, string>()
  for (const file of graph.files.map((f) => f.path).filter((f) => f.endsWith('.cs') && counts(f)))
    for (const text of await linesOf(file)) {
      const name = /\b(?:class|record|struct)\s+(\w+)/.exec(text)?.[1]
      if (name && !classToFile.has(name)) classToFile.set(name, file)
    }
  return classToFile
}

/** Files outside `dir` that code inside it calls into, with the call that reaches each. */
async function sharedCalls(
  dir: string,
  graph: AnalysisGraph,
  classToFile: Map<string, string>,
  linesOf: LinesOf,
): Promise<Map<string, SystemEvidence>> {
  const fileToCall = new Map<string, SystemEvidence>()
  for (const file of graph.files
    .map((f) => f.path)
    .filter((f) => f.endsWith('.cs') && counts(f, dir))) {
    if (!underDir(file, dir)) continue
    const lines = await linesOf(file)
    lines.forEach((text, index) => {
      if (COMMENT.test(text)) return
      for (const [, name = '', method = ''] of text.matchAll(/\b([A-Z]\w+)\.(\w+)\(/g)) {
        const target = classToFile.get(name)
        if (target && !underDir(target, dir) && !fileToCall.has(target))
          fileToCall.set(target, evidence(file, index + 1, `calls ${name}.${method}`))
      }
    })
  }
  return fileToCall
}

async function firstMatch(
  dir: string,
  graph: AnalysisGraph,
  linesOf: LinesOf,
  pattern: RegExp,
): Promise<SystemEvidence | undefined> {
  for (const file of graph.files.map((f) => f.path).sort())
    if (underDir(file, dir) && counts(file, dir)) {
      const lines = await linesOf(file)
      const at = lines.findIndex((text) => !COMMENT.test(text) && pattern.test(text))
      if (at >= 0) return evidence(file, at + 1, '')
    }
  return undefined
}

async function firstSocketServer(
  dir: string,
  graph: AnalysisGraph,
  usesOfFile: UsesOf,
): Promise<SystemEvidence | undefined> {
  for (const file of graph.files.map((f) => f.path).sort())
    if (underDir(file, dir) && counts(file, dir))
      for (const use of await usesOfFile(file))
        if (
          (use.kind === 'import' && WEBSOCKET_MODULE.test(use.text)) ||
          (use.kind === 'call' && WEBSOCKET_CALL.test(use.text))
        )
          return evidence(file, use.line, '')
  return undefined
}

/** Data files a program names in its own folder, and whether it writes or reads them. */
async function dataFilesOf(dir: string, graph: AnalysisGraph, linesOf: LinesOf) {
  const nameToUse = new Map<string, Omit<DataFile, 'unit'>>()
  for (const file of graph.files.map((f) => f.path).sort()) {
    if (!underDir(file, dir) || !counts(file, dir)) continue
    const lines = await linesOf(file)
    lines.forEach((text, index) => {
      const name = COMMENT.test(text) ? undefined : DATA_FILE.exec(text)?.[1]
      if (!name || nameToUse.has(name)) return
      // Follow the variable the path was put in, so a program's other files are not mistaken for this one.
      const variable = /(\w+)\s*:?=/.exec(text)?.[1]
      const uses = (op: RegExp) =>
        lines.findIndex(
          (line) =>
            !COMMENT.test(line) &&
            op.test(line) &&
            (!variable || new RegExp(`\\b${variable}\\b`).test(line)),
        )
      const [write, read] = [uses(FILE_WRITE), uses(FILE_READ)]
      nameToUse.set(name, {
        literal: evidence(file, index + 1, 'names the file'),
        ...(write >= 0 && { write: evidence(file, write + 1, '') }),
        ...(read >= 0 && { read: evidence(file, read + 1, '') }),
      })
    })
  }
  return nameToUse
}

const proves = (tech: Tech, use: Use): boolean =>
  (use.kind === 'import' && tech.modules?.test(use.text)) ||
  (use.kind === 'call' && tech.calls?.test(use.text)) ||
  (use.kind === 'string' && tech.urls?.test(use.text)) ||
  false

async function scanCode(
  files: string[],
  linesOf: LinesOf,
  usesOfFile: UsesOf,
  dir: string,
  hostPattern?: RegExp,
  via?: Map<string, SystemEvidence>,
): Promise<Scan> {
  const scan: Scan = { stores: new Map(), externals: new Map(), hosts: new Map() }
  for (const file of [...new Set(files)].sort()) {
    if (!counts(file, dir)) continue
    const usedHere = new Set<string>()
    for (const use of await usesOfFile(file)) {
      const at = evidence(file, use.line, '')
      for (const store of STORES)
        if (proves(store, use)) {
          usedHere.add(store.id)
          if (!scan.stores.has(store.id))
            scan.stores.set(store.id, { first: at, via: via?.get(file) })
        }
      for (const api of EXTERNALS)
        if (proves(api, use) && !scan.externals.has(api.id)) scan.externals.set(api.id, at)
      const host = use.kind === 'string' ? hostPattern?.exec(use.text)?.[1] : undefined
      if (host && !scan.hosts.has(host)) scan.hosts.set(host, at)
    }
    if (usedHere.size === 0) continue
    const lines = await linesOf(file)
    for (const store of STORES) {
      const found = scan.stores.get(store.id)
      if (!found || !usedHere.has(store.id)) continue
      lines.forEach((text, index) => {
        if (COMMENT.test(text)) return
        if (store.publish?.test(text)) found.publish ??= evidence(file, index + 1, '')
        if (store.consume?.test(text)) found.consume ??= evidence(file, index + 1, '')
      })
    }
  }
  return scan
}

/** Build files and shell scripts are not parsed, so only a library listed in a .csproj or an address in a script counts. */
async function scanBuildFiles(
  files: string[],
  linesOf: LinesOf,
  hostPattern?: RegExp,
): Promise<Scan> {
  const scan: Scan = { stores: new Map(), externals: new Map(), hosts: new Map() }
  for (const file of files) {
    const lines = await linesOf(file)
    lines.forEach((text, index) => {
      if (COMMENT.test(text)) return
      const at = evidence(file, index + 1, '')
      const library = /<PackageReference\s+Include="([^"]+)"/.exec(text)?.[1]
      const use: Use | undefined = library
        ? { kind: 'import', text: library, line: index + 1 }
        : file.endsWith('.sh')
          ? { kind: 'string', text, line: index + 1 }
          : undefined
      if (use) {
        for (const store of STORES)
          if (proves(store, use) && !scan.stores.has(store.id))
            scan.stores.set(store.id, { first: at })
        for (const api of EXTERNALS)
          if (proves(api, use) && !scan.externals.has(api.id)) scan.externals.set(api.id, at)
      }
      const host = file.endsWith('.sh') ? hostPattern?.exec(text)?.[1] : undefined
      if (host && !scan.hosts.has(host)) scan.hosts.set(host, at)
    })
  }
  return scan
}

async function frontendLinks(
  client: Unit,
  apis: Unit[],
  graph: AnalysisGraph,
  linesOf: LinesOf,
  reach: (api: Unit) => Set<string>,
): Promise<LinkDraft[]> {
  const dir = client.dir ?? '.'
  const keyToLink = new Map<string, LinkDraft>()
  const callers = apis.filter((unit) => unit.kind === 'service' || unit.kind === 'web')
  const apiFiles = new Map(callers.map((api) => [api, reach(api)]))
  let firstCall: SystemEvidence | undefined
  for (const file of graph.files
    .map((f) => f.path)
    .filter((f) => underDir(f, dir) && counts(f, dir))) {
    const lines = await linesOf(file)
    if (!lines.some((text) => CLIENT_CALL.test(text))) continue
    lines.forEach((text, index) => {
      if (COMMENT.test(text)) return
      if (CLIENT_CALL.test(text)) firstCall ??= evidence(file, index + 1, '')
      const label = text.includes('WebSocket') ? 'WebSocket' : 'HTTP'
      // C# clients name the endpoint without a leading slash, like HttpGet("catalog-items").
      for (const [, word = ''] of file.endsWith('.cs')
        ? text.matchAll(/"([a-z][\w-]{4,})(?:[/?][^"]*)?"/g)
        : [])
        for (const api of callers)
          for (const route of graph.routes) {
            const key = `${api.name}\0HTTP`
            if (
              apiFiles.get(api)?.has(route.fileId) &&
              route.path.split('/').includes(word) &&
              !keyToLink.has(key)
            )
              keyToLink.set(key, {
                from: client,
                to: api,
                label: 'HTTP',
                certainty: 'found',
                evidence: [
                  evidence(
                    file,
                    index + 1,
                    `calls ${route.path}, which ${path.posix.basename(route.fileId)} defines`,
                  ),
                ],
              })
          }
      for (const [, literal = ''] of text.matchAll(/['"`}](\/[\w\-./]+)/g))
        for (const api of callers)
          for (const route of graph.routes) {
            const prefix = route.path.split(':')[0] ?? ''
            const matches =
              prefix.length > 1 &&
              apiFiles.get(api)?.has(route.fileId) &&
              (literal === prefix ||
                literal.startsWith(prefix.endsWith('/') ? prefix : `${prefix}/`))
            const key = `${api.name}\0${label}`
            if (matches && !keyToLink.has(key))
              keyToLink.set(key, {
                from: client,
                to: api,
                label,
                certainty: 'found',
                evidence: [
                  evidence(
                    file,
                    index + 1,
                    `calls ${route.path}, which ${path.posix.basename(route.fileId)} defines`,
                  ),
                ],
              })
          }
    })
  }
  const only = callers.filter((unit) => unit.kind === 'service')
  if (keyToLink.size === 0 && firstCall && only.length === 1 && only[0])
    return [
      {
        from: client,
        to: only[0],
        label: 'HTTP',
        certainty: 'likely',
        reason:
          'the frontend calls an API whose address is set at run time, and this is the only API in the repo',
        evidence: [{ ...firstCall, note: 'makes network calls' }],
      },
    ]
  return [...keyToLink.values()]
}

async function readConfig(root: string, warnings: Warning[]): Promise<SystemConfig> {
  const config: SystemConfig = { rename: new Map(), hide: new Set(), adds: [], links: [] }
  let text: string
  try {
    text = await readFile(path.join(root, CONFIG_FILE), 'utf8')
  } catch {
    return config
  }
  const lineCounter = new LineCounter()
  const doc = parseDocument(text, { lineCounter })
  const warn = (message: string) => warnings.push({ file: CONFIG_FILE, kind: 'other', message })
  if (doc.errors.length > 0) {
    warn('invalid YAML, ignored')
    return config
  }
  const system = doc.get('system', true)
  if (!isMap(system)) return config
  const lineOf = (node: { range?: [number, number, number] | null }) =>
    lineCounter.linePos(node.range?.[0] ?? 0).line
  const rename = system.get('rename', true)
  if (isMap(rename))
    for (const pair of rename.items)
      if (isScalar(pair.key) && isScalar(pair.value))
        config.rename.set(String(pair.key.value), String(pair.value.value))
  for (const { name } of namesWithLines(system.get('hide', true), lineOf)) config.hide.add(name)
  const list = (key: string): YAMLMap[] => {
    const node = system.get(key, true)
    return isSeq(node) ? node.items.filter((item): item is YAMLMap => isMap(item)) : []
  }
  for (const item of list('add')) {
    const name = asString(item.get('name'))
    const kind = KINDS.find((candidate) => candidate === item.get('kind'))
    if (!name || !kind) {
      warn(`an "add" entry needs a name and a kind (${KINDS.join(', ')})`)
      continue
    }
    config.adds.push({ name, kind, tech: asString(item.get('tech')), line: lineOf(item) })
  }
  for (const item of list('links')) {
    const [from, to] = [asString(item.get('from')), asString(item.get('to'))]
    if (!from || !to) {
      warn('a "links" entry needs from and to')
      continue
    }
    config.links.push({
      from,
      to,
      label: asString(item.get('label')) ?? 'HTTP',
      line: lineOf(item),
    })
  }
  return config
}

function applyConfig(
  units: Unit[],
  links: SystemLink[],
  config: SystemConfig,
  warnings: Warning[],
): SystemDesign {
  const slug = (name: string) =>
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
  const nameToId = new Map<string, string>()
  const parts: SystemPart[] = []
  const usedIds = new Set<string>()
  const add = (originalName: string, part: Omit<SystemPart, 'id' | 'name'>) => {
    const name = config.rename.get(originalName) ?? originalName
    let id = slug(name) || 'part'
    for (let n = 2; usedIds.has(id); n++) id = `${slug(name)}-${n}`
    usedIds.add(id)
    parts.push({ id, name, ...part })
    nameToId.set(originalName, id)
    nameToId.set(name, id)
  }
  for (const unit of units) {
    if (config.hide.has(unit.name) || config.hide.has(config.rename.get(unit.name) ?? unit.name))
      continue
    add(unit.name, {
      kind: unit.kind,
      ...(unit.tech && { tech: unit.tech }),
      ...(unit.dev && { dev: true }),
      evidence: [unit.evidence],
    })
  }
  for (const added of config.adds)
    add(added.name, {
      kind: added.kind,
      ...(added.tech && { tech: added.tech }),
      evidence: [evidence(CONFIG_FILE, added.line, 'added in .archmap.yml')],
      addedByYou: true,
    })
  const result: SystemLink[] = []
  for (const link of links) {
    const [from, to] = [nameToId.get(link.from), nameToId.get(link.to)]
    if (from && to) result.push({ ...link, from, to })
  }
  for (const link of config.links) {
    const [from, to] = [nameToId.get(link.from), nameToId.get(link.to)]
    if (!from || !to) {
      warnings.push({
        file: CONFIG_FILE,
        kind: 'other',
        message: `link ${link.from} to ${link.to} names a part that is not drawn`,
      })
      continue
    }
    result.push({
      from,
      to,
      label: link.label,
      certainty: 'found',
      evidence: [evidence(CONFIG_FILE, link.line, 'added in .archmap.yml')],
      addedByYou: true,
    })
  }
  const byName = <T extends { name: string }>(a: T, b: T) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0
  const key = (link: SystemLink) => `${link.from}\0${link.to}\0${link.label}`
  return {
    parts: parts.sort(byName),
    links: result.sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0)),
  }
}
