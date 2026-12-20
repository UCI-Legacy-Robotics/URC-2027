'use client';

import { useEffect, useRef, useState } from 'react';

/** `pnpm dev` loads stories from the Storybook running in gui/frontend; a build serves its own copy. */
const dev = process.env.NODE_ENV === 'development';
const base = dev ? 'http://localhost:6006' : '/storybook';

/**
 * One Storybook story in a frame, e.g. `<Story id="widgets-jetson-stats--normal" mode="viewer" />`. The build
 * fails on an id Storybook doesn't have (lib/remark-story.ts).
 */
export function Story({ id, mode = 'control' }: { id: string; mode?: 'control' | 'viewer' }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(320);
  const [running, setRunning] = useState(true);

  useEffect(() => {
    if (!dev) return;
    fetch(`${base}/index.json`, { mode: 'no-cors' }).catch(() => setRunning(false));
  }, []);

  // The built Storybook is on this site's origin, so the frame can fit the story. The app's CSS makes the body
  // fill the frame, so measure the story's root and add Storybook's padding above and below it.
  function fit() {
    const root = frame.current?.contentDocument?.getElementById('storybook-root');
    if (!root) return;
    const resize = () => {
      const { top, height } = root.getBoundingClientRect();
      if (height) setHeight(Math.ceil(height + 2 * top));
    };
    resize();
    new ResizeObserver(resize).observe(root);
  }

  if (!running) {
    return (
      <p className="rounded-lg border p-4 text-sm">
        Story <code>{id}</code>: start Storybook to see it (<code>pnpm storybook</code> in <code>gui/frontend</code>).
      </p>
    );
  }

  return (
    <iframe
      ref={frame}
      title={id}
      src={`${base}/iframe.html?id=${id}&viewMode=story&globals=mode:${mode}`}
      onLoad={fit}
      style={{ height }}
      className="my-4 w-full rounded-lg border"
    />
  );
}
