import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { llms, loader } from 'fumadocs-core/source';
import { docsRoute } from './shared';
import { defineDocs } from 'fumadocs-mdx/macro';
import { metaSchema, pageSchema } from 'fumadocs-core/source/schema';
import { z } from 'zod';

/**
 * The docs have no frontmatter so they read cleanly on GitHub; a page's title is its first `# heading`.
 * `path` is relative to this app's folder. Every route is built ahead of time, so this only runs at build
 * time, and content/ isn't traced into the server code.
 */
function headingTitle(path: string): string | undefined {
  const source = readFileSync(resolve(/*turbopackIgnore: true*/ process.cwd(), path), 'utf8');
  return /^# (.+)$/m.exec(source)?.[1].trim();
}

const docs = defineDocs({
  dir: 'content',
  docs: {
    schema: ({ path }) => pageSchema.extend({ title: z.string().default(headingTitle(path) ?? path) }),
  },
  meta: {
    schema: metaSchema,
  },
});

// See https://fumadocs.dev/docs/headless/source-api for more info
export const source = loader({
  baseUrl: docsRoute,
  source: docs.toFumadocsSource(),
  // README.md is a folder's index, so GitHub shows it when browsing content/.
  slugs(file, next) {
    const slugs = next();
    if (slugs.at(-1) === 'README') return slugs.slice(0, -1);
  },
});

export const docsLlms = llms(source, {
  renderPage: async (page) => `# ${page.data.title} (${page.url})

${await page.data.getText('processed')}`,
});
