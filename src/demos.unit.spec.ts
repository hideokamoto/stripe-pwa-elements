import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('element demos', () => {
  it('includes a currency example and a payment element codesandbox demo', () => {
    expect(existsSync(join(repoRoot, 'example/currency-example.html'))).toBe(true);
    expect(existsSync(join(repoRoot, 'examples/codesandbox/payment.html'))).toBe(true);

    const featureMap = readFileSync(join(repoRoot, 'example/FEATURE_MAP.md'), 'utf8');
    expect(featureMap).toContain('currency-example.html');

    const index = readFileSync(join(repoRoot, 'examples/codesandbox/index.html'), 'utf8');
    expect(index).toContain('href="./payment.html"');

    const currencyExample = readFileSync(join(repoRoot, 'example/currency-example.html'), 'utf8');
    expect(currencyExample).toContain('submitGeneration');

    const paymentJs = readFileSync(join(repoRoot, 'examples/codesandbox/payment.js'), 'utf8');
    expect(paymentJs).toContain('detail instanceof Error');
    expect(paymentJs).toContain('el.isConnected');
  });
});
