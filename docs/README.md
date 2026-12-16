# docs

The docs site at https://legacy.ethanshih.com/docs: [Fumadocs](https://fumadocs.dev) on Next.js, built from the Markdown in [`content/`](content/README.md), where the docs themselves are. Deployed by Vercel.

```bash
pnpm install
pnpm dev          # http://localhost:3000/docs, reloads as you edit content/
pnpm build        # what Vercel and CI run; fails on a broken ::embed
pnpm types:check && pnpm lint
```

Docs: [writing docs](content/README.md#writing-docs)
