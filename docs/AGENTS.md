# Docs site

This folder is the docs site app; the pages are the MDX in `content/`. Keep pages in `content/` and site code out of it. Read `content/writing-docs.mdx` before adding or changing a page: it has the sections, page types and their outlines, and the writing rules.

Run from `docs/`: `pnpm dev`, `pnpm build`, `pnpm types:check`, `pnpm lint`. CI runs all three on PRs that touch `docs/`. Load nvm in the same shell call (`. ~/.nvm/nvm.sh`).

## What you may change without asking

- Update facts in an existing section in the same change as the code they describe, and add rows to existing tables.
- Add a reference page for a new package or widget, following the reference outline in `writing-docs.mdx`, and list it in `meta.json` (the home page lists it from there).

Ask the user first before anything else: a new page of another type, a new section, moving or renaming a page, rewriting a page, deleting content, or using a component not listed in `writing-docs.mdx`. List every docs change in the PR description.

## Rules that are easy to break

- Each page has frontmatter `title` and `description` and no `# heading`.
- Write each fact once, on the page that owns it (table in `writing-docs.mdx#one-fact-one-place`), and link to it. Only bringup and setup pages use `::embed`.
- Planned work goes only in an architecture page's Future work table. Never add status or "what works today" tables.
- No history, dates, people's names or task IDs in pages.
- Machines are the Jetson, telempi, mainpi and the base station.

## Site code

- **`::embed[path#heading-id]`** (`lib/remark-embed.ts`) puts a section of another page in place of the line, without its heading, and rebases its links. Fumadocs' own `<include>` keeps the heading and doesn't rebase links, so don't use it.
- **`<Story id>`** (`components/story.tsx`) shows a screenshot of a gui/frontend Storybook story, and opens the live story in a popup on click. `pnpm build` builds Storybook into `public/storybook/`, then `pnpm build:screenshots` (Playwright, `scripts/screenshot-stories.mjs`) shoots every story the pages use into `public/storybook-images/` (both gitignored). Vercel's build machine is Amazon Linux without Chromium's system libraries, so `vercel.json`'s `installCommand` installs them with `dnf`; add any library a Playwright upgrade needs there. `lib/remark-story.ts` fails the build on an unknown id or a missing screenshot and adds each image's size. Run both before `pnpm dev`; `pnpm dev:live` shows live frames from a Storybook on port 6006 instead. Text inside `<Story>` is its caption. Don't go back to a live frame per story: each is a whole Storybook app, and a page of them used gigabytes.
- **Every route is static.** Don't add routes that load pages at request time (search is a static index for this reason).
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
