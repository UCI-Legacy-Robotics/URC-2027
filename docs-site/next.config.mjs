import { relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMDX } from 'fumadocs-mdx/next';

// The pages are the repo's docs/ folder, one level up.
const appRoot = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = fileURLToPath(new URL('..', import.meta.url));
// Pages compiled from docs/ import these, but docs/ has no node_modules of its own.
const fromDocs = (pkg) => `./${relative(appRoot, fileURLToPath(import.meta.resolve(pkg)))}`;

const withMDX = createMDX();

/** @type {import('next').NextConfig} */
const config = {
  reactStrictMode: true,
  turbopack: {
    root: repoRoot,
    resolveAlias: {
      'fumadocs-core/server': fromDocs('fumadocs-core/server'),
    },
  },
  outputFileTracingRoot: repoRoot,
  async rewrites() {
    return [
      {
        source: '/docs/:path*.md',
        destination: '/llms.mdx/docs/:path*.md',
      },
      {
        source: '/docs/:path*.txt',
        destination: '/llms.mdx/docs/:path*.txt',
      },
    ];
  },
};

export default withMDX(config);
