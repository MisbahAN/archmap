import type { ModelNode } from '../graph/types.js'

const normalize = (name: string) => name.replace(/_/g, '').toLowerCase()

/**
 * Labels per field. A field that points at another model is a relation. The foreign key is the plain
 * field next to it, named like `<relation>Id`.
 */
export function fieldLabels(model: ModelNode): string[][] {
  const foreignKeys = new Set(
    model.fields.filter((field) => field.references).map((field) => `${normalize(field.name)}id`),
  )
  return model.fields.map((field) => {
    const labels: string[] = []
    if (field.primaryKey) labels.push('PK')
    if (field.references) labels.push('relation')
    else if (foreignKeys.has(normalize(field.name))) labels.push('FK')
    if (field.unique) labels.push('UK')
    return labels
  })
}
