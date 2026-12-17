# Docs site

This folder is the docs site app; the pages are the Markdown in `content/`, rendered as they are. Keep pages in `content/` and site code out of it. Read `content/README.md#writing-docs` before changing how pages are written.

Run from `docs/`: `pnpm dev`, `pnpm build`, `pnpm types:check`, `pnpm lint`. CI runs all three on PRs that touch `docs/`. Load nvm in the same shell call (`. ~/.nvm/nvm.sh`).

- **Pages stay plain Markdown that reads on GitHub:** no frontmatter, no MDX. `lib/source.ts` takes each title from the first `# heading`; `source.config.ts` drops that heading from the body, turns links to other docs into site URLs and links to code into GitHub URLs, and renders `mermaid` blocks.
- **`::embed[path#heading-id]`** (`lib/remark-embed.ts`) puts a section of another doc into a page, without its heading. Fumadocs' own `::include` keeps the heading and doesn't rebase links, so don't use it.
- **Every route is static.** Titles are read from `content/` at build time, which isn't deployed with server code, so don't add routes that load pages at request time (search is a static index for this reason).
- Fumadocs' APIs may differ from your training data: check https://fumadocs.dev/llms.txt for the page you need.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
