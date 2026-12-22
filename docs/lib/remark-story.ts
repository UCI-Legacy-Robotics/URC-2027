import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Node, Root } from 'mdast';
import { visit } from 'unist-util-visit';
import type { VFile } from 'vfile';

const storybookIndex = resolve(import.meta.dirname, '../public/storybook/index.json');
const shotsIndex = resolve(import.meta.dirname, '../public/storybook-images/index.json');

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

type Sizes = Record<string, { width: number; height: number }>;
let sizes: Sizes | undefined;
let sizesMtime = 0;

/** Each story screenshot's size, from scripts/screenshot-stories.mjs, or undefined before it has run. */
function loadSizes(): Sizes | undefined {
  if (!existsSync(shotsIndex)) return;
  const mtime = statSync(shotsIndex).mtimeMs;
  if (sizes && mtime === sizesMtime) return sizes;
  sizes = JSON.parse(readFileSync(shotsIndex, 'utf8')) as Sizes;
  sizesMtime = mtime;
  return sizes;
}

/**
 * Fails the build on a `<Story id="...">` that the gui/frontend Storybook doesn't have, and gives each one its
 * screenshot's width and height, so the page doesn't shift as images load.
 */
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
      const size = loadSizes()?.[id];
      if (!size) {
        if (process.env.NODE_ENV === 'production' && process.env.NEXT_PUBLIC_STORYBOOK_LIVE !== '1') {
          throw new Error(`${file.path}: no screenshot of "${id}": run pnpm build:screenshots`);
        }
        return;
      }
      node.attributes.push(
        { type: 'mdxJsxAttribute', name: 'width', value: String(size.width) },
        { type: 'mdxJsxAttribute', name: 'height', value: String(size.height) },
      );
    });
  };
}
