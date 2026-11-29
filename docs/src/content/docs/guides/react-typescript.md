---
title: React と TypeScript
description: React アプリで stripe-pwa-elements のカスタム要素を JSX 型付けする方法。
---

Stencil は `dist/types/components.d.ts` に各タグの JSX 属性型を出力します。React 向けに再エクスポートすると
TSX で `<stripe-payment-element>` などが型チェックされます。

`stripe-pwa-elements-jsx.d.ts` を追加します（既存のグローバル型定義に追記しても構いません）:

```ts
import type { JSX as StripeElementsJSX } from 'stripe-pwa-elements/dist/types/components';

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements extends StripeElementsJSX.IntrinsicElements {}
  }
}
```

`tsconfig.json` の `include` にそのファイルを入れてください。各タグは
`stripe-pwa-elements/dist/components/<tag>` から import します（Vite では lazy `loader` は使わないでください）。

カスタムイベントは `ref` に `addEventListener` で付けます。React の `onFormSubmit` はカスタム要素では
期待どおり動かないことがあります。イベント名は [Agent Skill](/guides/ai-agents/) の統合メモを参照してください。