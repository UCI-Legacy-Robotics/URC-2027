import { readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import GithubSlugger from 'github-slugger';
import type { Heading, Root, RootContent } from 'mdast';
import { toString } from 'mdast-util-to-string';
import remarkDirective from 'remark-directive';
import remarkGfm from 'remark-gfm';
import remarkMdx from 'remark-mdx';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { SKIP, visit } from 'unist-util-visit';
import type { VFile } from 'vfile';

const parser = unified().use(remarkParse).use(remarkMdx).use(remarkGfm).use(remarkDirective);

/** Children under the heading with this ID, up to the next heading of its level or higher. */
function extractSection(root: Root, id: string): RootContent[] | undefined {
  const slugger = new GithubSlugger();
  const start = root.children.findIndex(
    (node) => node.type === 'heading' && slugger.slug(toString(node)) === id,
  );
  if (start === -1) return;
  const depth = (root.children[start] as Heading).depth;
  const end = root.children.findIndex(
    (node, i) => i > start && node.type === 'heading' && node.depth <= depth,
  );
  return root.children.slice(start + 1, end === -1 ? undefined : end);
}

/** Relative links were written from the embedded file's folder; make them relative to the page's. */
function rebaseLinks(nodes: RootContent[], from: string, fromDir: string, toDir: string) {
  for (const node of nodes) {
    visit(node, (child) => {
      if (child.type !== 'link' && child.type !== 'definition') return;
      if (/^[a-z]+:|^\//i.test(child.url)) return;
      const [path, hash] = child.url.split('#');
      const target = path ? resolve(fromDir, path) : from;
      child.url = relative(toDir, target) + (hash ? `#${hash}` : '');
    });
  }
}

/**
 * `::embed[../rover/rover-telemetry.mdx#run-over-the-radio]` puts the content of that section, without its
 * heading, in place of the line. A how-to page uses it to read top to bottom while each fact stays written
 * once in the doc that owns it. Fumadocs' own `::include` keeps the heading and the links as written.
 */
export function remarkEmbed() {
  return (tree: Root, file: VFile) => {
    if (!file.path) return;
    const pageDir = dirname(file.path);
    visit(tree, 'leafDirective', (node, index, parent) => {
      if (node.name !== 'embed' || !parent || index === undefined) return;
      const [path, id] = toString(node).trim().split('#');
      const target = resolve(pageDir, path);
      (file.data._compiler as { addDependency?: (file: string) => void } | undefined)?.addDependency?.(target);

      const root = parser.parse(readFileSync(target, 'utf8'));
      const nodes = id ? extractSection(root, id) : root.children;
      if (!nodes) throw new Error(`${file.path}: no section #${id} in ${target}`);
      rebaseLinks(nodes, target, dirname(target), pageDir);

      parent.children.splice(index, 1, ...nodes);
      return [SKIP, index + nodes.length];
    });
  };
}
