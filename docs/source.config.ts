import { dirname, relative, resolve } from 'node:path';
import { defineConfig } from 'fumadocs-mdx/config';
import { remarkMdxMermaid } from 'fumadocs-core/mdx-plugins/remark-mdx-mermaid';
import remarkDirective from 'remark-directive';
import type { Link, Root } from 'mdast';
import { visit } from 'unist-util-visit';
import type { VFile } from 'vfile';
import { remarkEmbed } from './lib/remark-embed';
import { remarkStory } from './lib/remark-story';
import { gitConfig } from './lib/shared';

const repoRoot = resolve(import.meta.dirname, '..');
const docsRoot = resolve(import.meta.dirname, 'content');

/**
 * Pages link to each other and to code with relative paths. A link to a page goes to its URL, and a link to
 * anything else in the repo goes to the file on GitHub.
 */
function remarkRepoLinks() {
  return (tree: Root, file: VFile) => {
    if (!file.path) return;
    visit(tree, 'link', (node: Link) => {
      if (/^[a-z]+:|^#|^\//i.test(node.url)) return;
      const [path, hash] = node.url.split('#');
      const target = resolve(dirname(file.path), path);
      const anchor = hash ? `#${hash}` : '';
      if (target.startsWith(docsRoot + '/') && target.endsWith('.mdx')) {
        const slug = relative(docsRoot, target)
          .replace(/\.mdx$/, '')
          .replace(/(^|\/)index$/, '');
        node.url = `/${slug}${anchor}`;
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
      remarkRepoLinks,
      remarkStory,
      ...plugins,
      remarkMdxMermaid,
    ],
  },
});
