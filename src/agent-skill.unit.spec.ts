import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { i18n } from './utils/i18n';

const hasServiceFactoryCreateStripeServiceCall = (source: string): boolean => {
  const sourceFile = ts.createSourceFile('component.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let found = false;

  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === 'createStripeService' &&
      ts.isIdentifier(node.expression.expression) &&
      node.expression.expression.text === 'serviceFactory'
    ) {
      found = true;
    }

    ts.forEachChild(node, visit);
  };

  visit(sourceFile);

  return found;
};

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const skillName = 'stripe-pwa-elements';
const skillDir = join(repoRoot, 'plugins', 'stripe-pwa-elements', 'skills', skillName);
const read = (path: string): string => readFileSync(path, 'utf8');

const skillMd = read(join(skillDir, 'SKILL.md'));
const frontmatter = skillMd.split(/^---$/m)[1];

const tagsNotInSkill: Record<string, string> = {
  'stripe-payment-request-button': 'deprecated; migrate to stripe-express-checkout-element',
};

const languageNames: Record<string, string> = {
  'en': 'English',
  'ja': 'Japanese',
  'pt': 'Portuguese',
  'pt-BR': 'Brazilian Portuguese',
};

const componentTags = (): string[] =>
  readdirSync(join(repoRoot, 'src', 'components'))
    .map((dir: string) => join(repoRoot, 'src', 'components', dir, `${dir}.tsx`))
    .filter((file: string) => existsSync(file))
    .map((file: string) => read(file).match(/tag:\s*'([^']+)'/)?.[1])
    .filter((tag: string | undefined): tag is string => Boolean(tag))
    .sort();

const tagsIn = (text: string): string[] => [...new Set((text.match(/<stripe-[a-z-]+>/g) ?? []).map(tag => tag.slice(1, -1)))].sort();

describe('Agent Skill stays in step with the library', () => {
  it('names the skill after its directory', () => {
    expect(frontmatter).toMatch(new RegExp(`^name: ${skillName}$`, 'm'));
  });

  it('loads the CDN bundle that package.json `unpkg` points at', () => {
    const pkg = JSON.parse(read(join(repoRoot, 'package.json')));
    const cdnUrls = skillMd.match(/https:\/\/unpkg\.com\/[^"'\s)]+/g) ?? [];

    expect(cdnUrls.length).toBeGreaterThan(0);
    cdnUrls.forEach(url => expect(url).toBe(`https://unpkg.com/stripe-pwa-elements/${pkg.unpkg}`));
  });

  it('lists every component tag in the description and the component table', () => {
    const expected = componentTags().filter(tag => !(tag in tagsNotInSkill));

    expect(tagsIn(frontmatter)).toEqual(expected);
    expect(tagsIn(skillMd.split(/^## Choose the right component$/m)[1].split(/^## /m)[0])).toEqual(expected);
    expect(skillMd).toMatch(/await sheet\.present\(\)/);
  });

  it('is a single SKILL.md, so every way of fetching it gets the whole skill', () => {
    expect(readdirSync(skillDir)).toEqual(['SKILL.md']);
    expect(skillMd).not.toMatch(/\]\((?!https?:)[^)]+\)/);
  });

  it('only leaves out components that still exist', () => {
    const tags = componentTags();

    Object.keys(tagsNotInSkill).forEach(tag => expect(tags).toContain(tag));
  });

  it('names the languages that i18n ships translations for', () => {
    const keys = Object.keys(i18n.options.resources ?? {}).sort();

    expect(keys).toEqual(Object.keys(languageNames).sort());
    expect(skillMd).toContain(`i18n (${keys.map(key => languageNames[key]).join(', ')})`);
    expect(skillMd).toContain('pt` falls back to `pt-BR`');
  });

  it('documents React JSX typings', () => {
    expect(skillMd).toContain(`declare module 'react'`);
    expect(skillMd).toContain('stripe-pwa-elements/dist/types/components');
  });

  it('example index does not instantiate deprecated payment request button', () => {
    const source = read(join(repoRoot, 'example', 'index.html'));

    expect(source).not.toMatch(/createElement\('stripe-payment-request-button'\)/);
  });

  it('default Payment Element submit recipe does not call updateProgress', () => {
    const recipe = skillMd.split('### 1. Payment Element — default submit')[1]?.split('### 2. Payment Element — manual submit')[0] ?? '';
    const codeBlock = recipe.match(/```html[\s\S]*?```/)?.[0] ?? '';

    expect(codeBlock).not.toContain('updateProgress');
    expect(skillMd.split('### 2. Payment Element — manual submit')[1] ?? '').toContain('updateProgress');
  });

  it('payment flows guide documents return-url', () => {
    const en = read(join(repoRoot, 'docs', 'src', 'content', 'docs', 'en', 'guides', 'payment-flows.md'));
    const ja = read(join(repoRoot, 'docs', 'src', 'content', 'docs', 'guides', 'payment-flows.md'));

    expect(en).toContain('return-url');
    expect(en).toContain('example/return.html');
    expect(ja).toContain('return-url');
  });
});

describe('architecture guards for agent-friendly patterns', () => {
  const componentsDir = join(repoRoot, 'src', 'components');

  const componentMainFiles = (): string[] =>
    readdirSync(componentsDir)
      .map((dir: string) => join(componentsDir, dir, `${dir}.tsx`))
      .filter((path: string) => existsSync(path));

  it('Stripe-facing components use serviceFactory.createStripeService()', () => {
    const usesFactory = [
      'stripe-address-element',
      'stripe-card-element',
      'stripe-currency-selector',
      'stripe-express-checkout-element',
      'stripe-link-authentication-element',
      'stripe-payment-element',
      'stripe-payment-sheet',
    ];

    usesFactory.forEach(tag => {
      const path = join(componentsDir, tag, `${tag}.tsx`);
      const source = read(path);

      expect(hasServiceFactoryCreateStripeServiceCall(source)).toBe(true);
      expect(source).not.toMatch(/new StripeServiceClass\(/);
    });
  });

  it('canonical codesandbox demos do not use deprecated stripe-payment-request-button', () => {
    const codesandbox = join(repoRoot, 'examples', 'codesandbox');
    const files = readdirSync(codesandbox).filter((name: string) => /\.(html|js)$/.test(name));

    files.forEach(file => {
      const source = read(join(codesandbox, file));

      expect(source).not.toMatch(/stripe-payment-request-button/);
    });
  });

  it('only stripe-modal enables shadow DOM among components', () => {
    componentMainFiles().forEach(path => {
      const source = read(path);
      const tag = basename(dirname(path));

      if (tag === 'stripe-modal') {
        expect(source).toMatch(/shadow:\s*true/);

        return;
      }

      expect(source).not.toMatch(/shadow:\s*true/);
    });
  });
});
