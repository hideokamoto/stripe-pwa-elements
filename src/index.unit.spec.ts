import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const srcRoot = dirname(fileURLToPath(import.meta.url));

describe('package entry', () => {
  it('does not load ionicons from the package entry', () => {
    const entry = readFileSync(join(srcRoot, 'index.ts'), 'utf8');
    const modal = readFileSync(join(srcRoot, 'components/stripe-modal/stripe-modal.tsx'), 'utf8');

    expect(entry).not.toContain('ionicons');
    expect(modal).toContain("import 'ionicons'");
  });
});
