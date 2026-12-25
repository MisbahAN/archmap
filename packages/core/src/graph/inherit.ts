import type { ModelField, ModelNode } from './types.js'

/**
 * Adds the fields a model inherits from its parent classes, which may live in other files.
 * shortcut: parents are matched by class name, the first by id wins when two share a name.
 */
export function inheritFields(models: ModelNode[], superclasses: ModelNode[]): ModelNode[] {
  const nameToParent = new Map<string, ModelNode>()
  for (const parent of [...superclasses].sort((a, b) => (a.id < b.id ? -1 : 1)))
    if (!nameToParent.has(parent.name)) nameToParent.set(parent.name, parent)

  const fieldsFrom = (name: string | undefined, seen: Set<string>): ModelField[] => {
    const parent = name ? nameToParent.get(name) : undefined
    if (!parent || seen.has(parent.name)) return []
    seen.add(parent.name)
    return [...fieldsFrom(parent.extends, seen), ...parent.fields]
  }

  return models.map(({ extends: parent, ...model }) =>
    parent ? { ...model, fields: [...fieldsFrom(parent, new Set()), ...model.fields] } : model,
  )
}
