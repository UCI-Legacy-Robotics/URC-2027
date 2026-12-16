import { dirname, relative, resolve } from 'node:path';
import { defineConfig } from 'fumadocs-mdx/config';
import { remarkMdxMermaid } from 'fumadocs-core/mdx-plugins/remark-mdx-mermaid';
import remarkDirective from 'remark-directive';
import type { Heading, Link, Root } from 'mdast';
import { visit } from 'unist-util-visit';
import type { VFile } from 'vfile';
import { remarkEmbed } from './lib/remark-embed';
import { docsRoute, gitConfig } from './lib/shared';

const repoRoot = resolve(import.meta.dirname, '..');
const docsRoot = resolve(import.meta.dirname, 'content');

/** The page's title is its first `# heading` (see lib/source.ts), which the layout already shows. */
function remarkDropTitleHeading() {
  return (tree: Root) => {
    const index = tree.children.findIndex(
      (node) => node.type === 'heading' && (node as Heading).depth === 1,
    );
    if (index !== -1) tree.children.splice(index, 1);
  };
}

/**
 * The docs link to each other and to code with relative paths, which work on GitHub. On the site, a link to a
 * doc goes to its page, and a link to anything else in the repo goes to the file on GitHub.
 */
function remarkRepoLinks() {
  return (tree: Root, file: VFile) => {
    if (!file.path) return;
    visit(tree, 'link', (node: Link) => {
      if (/^[a-z]+:|^#|^\//i.test(node.url)) return;
      const [path, hash] = node.url.split('#');
      const target = resolve(dirname(file.path), path);
      const anchor = hash ? `#${hash}` : '';
      if (target.startsWith(docsRoot + '/') && target.endsWith('.md')) {
        const slug = relative(docsRoot, target)
          .replace(/\.md$/, '')
          .replace(/(^|\/)README$/, '');
        node.url = `${docsRoute}${slug ? `/${slug}` : ''}${anchor}`;
        return;
      }
      const blob = `https://github.com/${gitConfig.user}/${gitConfig.repo}/blob/${gitConfig.branch}`;
      node.url = `${blob}/${relative(repoRoot, target)}${anchor}`;
    });
  };
}

export default defineConfig({
  mdxOptions: {
    remarkPlugins: (plugins) => [
      remarkDirective,
      remarkEmbed,
      remarkDropTitleHeading,
      remarkRepoLinks,
      ...plugins,
      remarkMdxMermaid,
    ],
  },
});
