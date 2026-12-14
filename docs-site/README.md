# docs-site

The docs site at https://legacy.ethanshih.com/docs: [Fumadocs](https://fumadocs.dev) on Next.js, built from the Markdown in [`docs/`](../docs/README.md). Deployed by Vercel.

```bash
pnpm install
pnpm dev          # http://localhost:3000/docs, reloads as you edit docs/
pnpm build        # what Vercel and CI run; fails on a broken ::embed
pnpm types:check && pnpm lint
```

Docs: [writing docs](../docs/README.md#writing-docs)
