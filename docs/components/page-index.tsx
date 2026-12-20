import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Folder, Item, Node } from 'fumadocs-core/page-tree';
import { source } from '@/lib/source';

interface Row {
  /** For each ancestor level, whether its line continues past this row (it has later siblings). */
  guides: boolean[];
  /** Whether this row is the last child of its parent: its connector stops at this row. */
  last: boolean;
  name: ReactNode;
  url?: string;
  description?: string;
}

/** One row per page and subfolder under `nodes`, in sidebar order. */
function treeRows(nodes: Node[], guides: boolean[], describe: Map<string, string | undefined>): Row[] {
  const shown = nodes.filter((node) => node.type !== 'separator');
  return shown.flatMap((node, i): Row[] => {
    const last = i === shown.length - 1;
    if (node.type === 'page') {
      return [{ guides, last, name: node.name, url: node.url, description: describe.get(node.url) }];
    }
    if (node.type !== 'folder') return [];
    const index = node.index;
    return [
      { guides, last, name: node.name, url: index?.url, description: index ? describe.get(index.url) : undefined },
      ...treeRows(node.children, [...guides, !last], describe),
    ];
  });
}

const line = 'absolute border-fd-muted-foreground/30';

/**
 * The tree lines left of a row. They fill the row's full height, so they stay joined when a description wraps.
 * The horizontal stub sits at the middle of the row's first line of text.
 */
function Connectors({ row }: { row: Row }) {
  return (
    <>
      {row.guides.map((continues, i) => (
        <span key={i} className="relative w-5 shrink-0">
          {continues && <span className={`${line} inset-y-0 left-1.5 border-l`} />}
        </span>
      ))}
      <span className="relative w-5 shrink-0">
        <span className={`${line} top-0 left-1.5 border-l ${row.last ? 'h-[0.875rem]' : 'bottom-0'}`} />
        <span className={`${line} top-[0.875rem] left-1.5 w-2.5 border-t`} />
      </span>
    </>
  );
}

function PageName({ row }: { row: Row }) {
  if (!row.url) return <span className="font-medium">{row.name}</span>;
  return (
    <Link
      href={row.url}
      className="font-medium text-fd-foreground underline decoration-fd-primary decoration-[1.5px] underline-offset-[3.5px] transition-opacity hover:opacity-80"
    >
      {row.name}
    </Link>
  );
}

function Tree({ root, rows }: { root: Omit<Row, 'guides' | 'last'>; rows: Row[] }) {
  return (
    <section className="not-prose text-sm">
      <div className="grid grid-cols-[16rem_1fr] gap-x-4 pb-2 max-sm:grid-cols-1">
        <h2 className="text-base font-semibold">
          {root.url ? <PageName row={{ ...root, guides: [], last: true }} /> : root.name}
        </h2>
        <span className="self-center text-fd-muted-foreground">{root.description}</span>
      </div>
      {rows.map((row, i) => (
        <div key={`${row.url ?? ''}-${i}`} className="grid grid-cols-[16rem_1fr] gap-x-4 max-sm:grid-cols-1">
          <div className="flex">
            <Connectors row={row} />
            <span className="py-1">
              <PageName row={row} />
            </span>
          </div>
          <span className="py-1 text-fd-muted-foreground max-sm:pt-0 max-sm:pl-5">{row.description}</span>
        </div>
      ))}
    </section>
  );
}

/**
 * The home page's contents, built from the sidebar: one tree per top-level folder, in `meta.json` order, with each
 * page's title and frontmatter description. Pages at the top level, other than the home page, come last.
 */
export function PageIndex() {
  const describe = new Map(source.getPages().map((page) => [page.url, page.data.description]));
  const root: Node[] = source.pageTree.children;
  const folders = root.filter((node): node is Folder => node.type === 'folder');
  const loose = root.filter((node): node is Item => node.type === 'page' && node.url !== '/');

  return (
    <div className="mt-10 flex flex-col gap-8">
      {folders.map((folder) => (
        <Tree
          key={folder.$id ?? String(folder.name)}
          root={{
            name: folder.name,
            url: folder.index?.url,
            description: folder.index ? describe.get(folder.index.url) : undefined,
          }}
          rows={treeRows(folder.children, [], describe)}
        />
      ))}
      {loose.length > 0 && <Tree root={{ name: 'More' }} rows={treeRows(loose, [], describe)} />}
    </div>
  );
}
