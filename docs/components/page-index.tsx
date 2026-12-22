import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Folder, Item, Node } from 'fumadocs-core/page-tree';
import { source } from '@/lib/source';

type Describe = Map<string, string | undefined>;

function Entry({ name, url, description }: { name: ReactNode; url?: string; description?: string }) {
  const className = '-ms-px block border-s border-transparent py-1 ps-3';
  const body = (
    <>
      {name}
      {description && <span className="block text-xs text-fd-muted-foreground/70">{description}</span>}
    </>
  );
  if (!url) return <span className={`${className} text-fd-foreground`}>{body}</span>;
  return (
    <Link
      href={url}
      className={`${className} text-fd-muted-foreground transition-colors hover:border-fd-primary hover:text-fd-foreground`}
    >
      {body}
    </Link>
  );
}

/** One level of the tree: pages and subfolders under `nodes`, in sidebar order, indented under a guide line. */
function Branch({ nodes, describe }: { nodes: Node[]; describe: Describe }) {
  return (
    <ul className="border-s border-fd-border">
      {nodes.map((node, i) => {
        if (node.type === 'page') {
          return (
            <li key={node.url}>
              <Entry name={node.name} url={node.url} description={describe.get(node.url)} />
            </li>
          );
        }
        if (node.type !== 'folder') return null;
        const url = node.index?.url;
        return (
          <li key={node.$id ?? i}>
            <Entry name={node.name} url={url} description={url ? describe.get(url) : undefined} />
            <div className="ps-3">
              <Branch nodes={node.children} describe={describe} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Section({ name, url, description, nodes, describe }: {
  name: ReactNode;
  url?: string;
  description?: string;
  nodes: Node[];
  describe: Describe;
}) {
  return (
    <section className="not-prose text-sm">
      <h2 className="font-semibold text-fd-foreground">
        {url ? (
          <Link href={url} className="transition-colors hover:text-fd-primary">
            {name}
          </Link>
        ) : (
          name
        )}
      </h2>
      {description && <p className="mt-1 text-fd-muted-foreground">{description}</p>}
      <div className="mt-3">
        <Branch nodes={nodes} describe={describe} />
      </div>
    </section>
  );
}

function findFolder(nodes: Node[], url: string): Folder | undefined {
  for (const node of nodes) {
    if (node.type !== 'folder') continue;
    if (node.index?.url === url) return node;
    const found = findFolder(node.children, url);
    if (found) return found;
  }
}

/**
 * The home page's contents, built from the sidebar: one tree per top-level folder, in `meta.json` order. Each
 * page shows its title and frontmatter description. Top-level pages other than the home page come last.
 *
 * With `folder`, the URL of a folder's index page, only that folder's pages, e.g. the widget index.
 */
export function PageIndex({ folder }: { folder?: string }) {
  const describe: Describe = new Map(source.getPages().map((page) => [page.url, page.data.description]));
  if (folder) {
    const node = findFolder(source.pageTree.children, folder);
    if (!node) throw new Error(`PageIndex: no folder with index ${folder}`);
    return (
      <div className="not-prose mt-6 text-sm">
        <Branch nodes={node.children.filter((child) => child.type !== 'separator')} describe={describe} />
      </div>
    );
  }
  const root: Node[] = source.pageTree.children;
  const folders = root.filter((node): node is Folder => node.type === 'folder');
  const loose = root.filter((node): node is Item => node.type === 'page' && node.url !== '/');

  return (
    <div className="mt-10 grid gap-x-10 gap-y-10 sm:grid-cols-2">
      {folders.map((folder) => (
        <Section
          key={folder.$id ?? String(folder.name)}
          name={folder.name}
          url={folder.index?.url}
          description={folder.index ? describe.get(folder.index.url) : undefined}
          nodes={folder.children.filter((node) => node.type !== 'separator')}
          describe={describe}
        />
      ))}
      {loose.length > 0 && <Section name="More" nodes={loose} describe={describe} />}
    </div>
  );
}
