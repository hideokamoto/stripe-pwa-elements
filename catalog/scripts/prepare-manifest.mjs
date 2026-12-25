#!/usr/bin/env node
/**
 * Adapts the Custom Elements Manifest written by Stencil for the catalog's Controls and args table.
 *
 * - Stencil marks every prop that is not `mutable` as `readonly`: the component does not change it, but the page can.
 *   The catalog offers no control for a readonly field, so the mark is removed.
 * - Stencil lists a prop as a field and again as an attribute. Only the field is kept, with the attribute's name in its description.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('../.generated/custom-elements.json', import.meta.url));
const target = fileURLToPath(new URL('../.generated/manifest.json', import.meta.url));

if (!existsSync(source)) {
  console.error('prepare-manifest: run `pnpm exec stencil build --docs` in the repository root first');
  process.exit(1);
}

const manifest = JSON.parse(readFileSync(source, 'utf8'));

for (const component of manifest.modules.flatMap(module => module.declarations ?? []).filter(declaration => declaration.tagName)) {
  const fields = (component.members ?? []).filter(member => member.kind === 'field');

  for (const field of fields) {
    delete field.readonly;
    if (field.attribute) {
      field.description = [field.description, `Attribute: \`${field.attribute}\``].filter(Boolean).join('\n\n');
    }
  }

  const documented = new Set(fields.map(field => field.name));

  component.attributes = (component.attributes ?? []).filter(attribute => !documented.has(attribute.fieldName));
}

writeFileSync(target, JSON.stringify(manifest, null, 2));
