import type { Node, Tree } from 'web-tree-sitter'
import type { ModelField, ModelNode } from '../graph/types.js'

const DRIZZLE_TABLES = new Set(['pgTable', 'mysqlTable', 'sqliteTable'])
const TYPEORM_RELATIONS = new Set(['ManyToOne', 'OneToMany', 'OneToOne', 'ManyToMany'])

// Field `references` hold a model name here; linkReferences turns names into ids.

export function extractPrismaModels(fileId: string, text: string): ModelNode[] {
  const models: ModelNode[] = []
  for (const block of text.matchAll(/^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm)) {
    const name = block[1] ?? ''
    const body = block[2] ?? ''
    const compositeKey =
      /@@id\(\s*\[([^\]]*)\]/
        .exec(body)?.[1]
        ?.split(',')
        .map((part) => part.trim()) ?? []
    const fields: ModelField[] = []
    for (const line of body.split('\n')) {
      const trimmed = line.trim()
      if (trimmed.startsWith('//') || trimmed.startsWith('@@')) continue
      const match = /^(\w+)\s+(\w+)(\[\])?(\?)?(.*)$/.exec(trimmed)
      if (!match) continue
      const [, fieldName = '', type = '', list, optional, attributes = ''] = match
      fields.push({
        name: fieldName,
        type: `${type}${list ?? ''}`,
        optional: optional === '?',
        primaryKey: /@id\b/.test(attributes) || compositeKey.includes(fieldName) || undefined,
        unique: /@unique\b/.test(attributes) || undefined,
        // Scalars never name a model, so linkReferences drops the ones that match nothing.
        references: type,
      })
    }
    models.push({ id: `${fileId}#${name}`, fileId, name, orm: 'prisma', fields })
  }
  return models
}

export function extractDrizzleModels(fileId: string, tree: Tree): ModelNode[] {
  const variableToTable = new Map<string, string>()
  const tables: Array<{ name: string; columns: Node }> = []

  for (const call of tree.rootNode.descendantsOfType('call_expression')) {
    const callee = call?.childForFieldName('function')
    const args = call?.childForFieldName('arguments')?.namedChildren ?? []
    const name = args[0]?.type === 'string' ? args[0].text.slice(1, -1) : null
    const columns = args[1]
    if (!callee || !DRIZZLE_TABLES.has(callee.text) || !name || columns?.type !== 'object') continue
    const declarator = call?.parent
    if (declarator?.type === 'variable_declarator') {
      const variable = declarator.childForFieldName('name')?.text
      if (variable) variableToTable.set(variable, name)
    }
    tables.push({ name, columns })
  }

  return tables.map(({ name, columns }) => {
    const fields: ModelField[] = []
    for (const pair of columns.namedChildren) {
      const key = pair?.childForFieldName('key')?.text
      const value = pair?.childForFieldName('value')
      if (key && value?.type === 'call_expression') {
        fields.push(drizzleField(key, value, variableToTable))
      }
    }
    return { id: `${fileId}#${name}`, fileId, name, orm: 'drizzle', fields }
  })
}

function drizzleField(name: string, chain: Node, variableToTable: Map<string, string>): ModelField {
  const methods = new Set<string>()
  let references: string | undefined
  let type = 'unknown'
  let node: Node | null = chain
  // `serial('id').primaryKey().notNull()` nests outward: the innermost call names the column type.
  while (node?.type === 'call_expression') {
    const callee: Node | null = node.childForFieldName('function')
    if (callee?.type !== 'member_expression') {
      type = callee?.text ?? type
      break
    }
    const method = callee.childForFieldName('property')?.text ?? ''
    methods.add(method)
    if (method === 'references') {
      const argument = node.childForFieldName('arguments')?.namedChildren[0]
      const variable = argument
        ?.descendantsOfType('member_expression')[0]
        ?.childForFieldName('object')?.text
      if (variable) references = variableToTable.get(variable) ?? variable
    }
    node = callee.childForFieldName('object')
  }
  const primaryKey = methods.has('primaryKey')
  return {
    name,
    type,
    optional: !methods.has('notNull') && !primaryKey,
    primaryKey: primaryKey || undefined,
    unique: methods.has('unique') || undefined,
    references,
  }
}

export function extractTypeormModels(fileId: string, tree: Tree): ModelNode[] {
  const models: ModelNode[] = []
  for (const klass of tree.rootNode.descendantsOfType('class_declaration')) {
    if (!klass) continue
    // Decorators of an exported class hang off the export statement.
    const outer = klass.parent?.type === 'export_statement' ? klass.parent.children : []
    const isEntity = [...klass.children, ...outer].some(
      (node) => node?.type === 'decorator' && decoratorName(node) === 'Entity',
    )
    if (!isEntity) continue

    const fields: ModelField[] = []
    for (const field of klass.childForFieldName('body')?.namedChildren ?? []) {
      if (field?.type !== 'public_field_definition') continue
      const decorators = field.namedChildren.filter((node) => node?.type === 'decorator')
      const names = decorators.map(decoratorName)
      const isColumn = names.some(
        (name) =>
          name.endsWith('Column') ||
          name.startsWith('PrimaryGenerated') ||
          TYPEORM_RELATIONS.has(name),
      )
      if (!isColumn) continue

      const relation = decorators.find((node) => TYPEORM_RELATIONS.has(decoratorName(node)))
      fields.push({
        name: field.childForFieldName('name')?.text ?? '',
        type: field.childForFieldName('type')?.text.replace(/^:\s*/, '') ?? 'unknown',
        optional:
          field.children.some((node) => node?.type === '?') ||
          decorators.some((node) => /nullable:\s*true/.test(node.text)),
        primaryKey: names.some((name) => name.startsWith('Primary')) || undefined,
        unique: decorators.some((node) => /unique:\s*true/.test(node.text)) || undefined,
        references: relation?.descendantsOfType('arrow_function')[0]?.childForFieldName('body')
          ?.text,
      })
    }
    const name = klass.childForFieldName('name')?.text ?? ''
    models.push({ id: `${fileId}#${name}`, fileId, name, orm: 'typeorm', fields })
  }
  return models
}

function decoratorName(decorator: Node): string {
  const expression = decorator.namedChildren[0]
  const callee =
    expression?.type === 'call_expression' ? expression.childForFieldName('function') : expression
  return callee?.text ?? ''
}

const matches = (model: ModelNode, references: string | undefined) =>
  references !== undefined && (model.name === references || model.table === references)

/** Turns model names in `references` into model ids and drops names that match no model. Same-file matches win. */
export function linkReferences(models: ModelNode[]): ModelNode[] {
  return models.map((model) => ({
    ...model,
    fields: model.fields.map(({ references, ...field }) => {
      const target =
        models.find((other) => matches(other, references) && other.fileId === model.fileId) ??
        models.find((other) => matches(other, references))
      return target ? { ...field, references: target.id } : field
    }),
  }))
}
