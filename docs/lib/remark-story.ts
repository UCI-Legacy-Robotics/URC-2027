import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Node, Root } from 'mdast';
import { visit } from 'unist-util-visit';
import type { VFile } from 'vfile';

const storybookIndex = resolve(import.meta.dirname, '../public/storybook/index.json');

/** The parts of an MDX JSX element (`<Story id="..." />`) this plugin reads. */
interface JsxElement extends Node {
  type: 'mdxJsxFlowElement' | 'mdxJsxTextElement';
  name: string | null;
  attributes: { type: string; name?: string; value?: unknown }[];
}

let storyIds: Set<string> | undefined;
// `pnpm dev` keeps this module loaded, so reread the index when a Storybook rebuild replaces it.
let loadedMtime = 0;

/** Story ids in the Storybook build, or undefined in `pnpm dev`, which uses the running Storybook instead. */
function loadStoryIds(): Set<string> | undefined {
  if (!existsSync(storybookIndex)) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(`${storybookIndex} is missing: build Storybook first (pnpm build:storybook)`);
    }
    return;
  }
  const mtime = statSync(storybookIndex).mtimeMs;
  if (storyIds && mtime === loadedMtime) return storyIds;
  const index = JSON.parse(readFileSync(storybookIndex, 'utf8')) as { entries: Record<string, unknown> };
  storyIds = new Set(Object.keys(index.entries));
  loadedMtime = mtime;
  return storyIds;
}

/** Fails the build on a `<Story id="...">` that the gui/frontend Storybook doesn't have. */
export function remarkStory() {
  return (tree: Root, file: VFile) => {
    visit(tree, (child) => {
      if (child.type !== 'mdxJsxFlowElement' && child.type !== 'mdxJsxTextElement') return;
      const node = child as unknown as JsxElement;
      if (node.name !== 'Story') return;
      const ids = loadStoryIds();
      if (!ids) return;
      const id = node.attributes.find((a) => a.type === 'mdxJsxAttribute' && a.name === 'id')?.value;
      if (typeof id !== 'string') throw new Error(`${file.path}: <Story> needs an id string`);
      if (!ids.has(id)) throw new Error(`${file.path}: no story "${id}" in the gui/frontend Storybook`);
    });
  };
}
