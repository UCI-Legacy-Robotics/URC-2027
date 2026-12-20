# docs

The docs site at https://docs.legacyuci.com: [Fumadocs](https://fumadocs.dev) on Next.js, built from the MDX pages in `content/`. Deployed by Vercel.

```bash
pnpm install
pnpm dev          # http://localhost:3000, reloads as you edit content/; stories need `pnpm storybook` in gui/frontend
pnpm build        # what Vercel and CI run: builds gui/frontend's Storybook, then the site; fails on a broken ::embed or <Story> id
pnpm types:check && pnpm lint
```

Docs: [writing docs](https://docs.legacyuci.com/writing-docs)
