'use client';

import { type ReactNode, useEffect, useRef, useState } from 'react';

/**
 * Stories come from the Storybook built into public/storybook (`pnpm build:storybook`). `pnpm dev:live` loads
 * them from the Storybook running in gui/frontend instead, so widget changes show up as you make them, at the
 * cost of far more code per frame.
 */
const live = process.env.NEXT_PUBLIC_STORYBOOK_LIVE === '1';
const base = live ? 'http://localhost:6006' : '/storybook';

/** Modals are laid out for the app's window: render them this wide and scale them down to the column. */
const modalWidth = 960;
/** Tall enough that a modal, at most 90% of the frame's height, isn't cut short before it's measured. */
const modalProbeHeight = 1600;
/**
 * Each frame is a whole Storybook app, so only frames near the screen are kept loaded: one loads within this
 * distance of the viewport and unloads beyond it, keeping its height so the page doesn't jump.
 */
const keepLoaded = '50% 0px';

/**
 * One Storybook story in a frame, e.g. `<Story id="widgets-jetson-stats--normal" mode="viewer" />`. Text inside
 * the tag is its caption. The build fails on an id Storybook doesn't have (lib/remark-story.ts).
 */
export function Story({
  id,
  mode = 'control',
  children,
}: {
  id: string;
  mode?: 'control' | 'viewer';
  /** The caption under the frame, e.g. when this state happens. */
  children?: ReactNode;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(320);
  const [modal, setModal] = useState(false);
  const [scale, setScale] = useState(1);
  const [near, setNear] = useState(false);
  const [available, setAvailable] = useState(true);

  useEffect(() => {
    fetch(`${base}/index.json`, live ? { mode: 'no-cors' } : undefined)
      .then((response) => setAvailable(live || response.ok))
      .catch(() => setAvailable(false));
  }, []);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), {
      rootMargin: keepLoaded,
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [available]);

  useEffect(() => {
    const el = box.current;
    if (!modal || !el) return;
    const update = () => setScale(Math.min(1, el.clientWidth / modalWidth));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [modal]);

  // The built Storybook is on this site's origin, so the frame can fit the story. The app's CSS makes the body
  // fill the frame, so measure the story's root and add Storybook's padding above and below it.
  function fit() {
    const doc = frame.current?.contentDocument;
    const root = doc?.getElementById('storybook-root');
    if (!doc || !root) return;
    let probing = false;
    const resize = () => {
      // A modal story renders its dialog in a portal outside the root, centered and at most 90% of the
      // frame's height. Open the frame tall first so the dialog takes its full height, then fit it.
      const dialog = doc.querySelector<HTMLElement>('[role="dialog"]');
      if (dialog) {
        setModal(true);
        if (!probing) {
          probing = true;
          setHeight(modalProbeHeight);
          // Measure once the frame has grown, whether or not the dialog changed size.
          window.setTimeout(resize, 200);
          return;
        }
        const natural = dialog.offsetHeight;
        if (natural) setHeight(Math.ceil(Math.max(natural + 48, natural / 0.9)));
        return;
      }
      const { top, height } = root.getBoundingClientRect();
      if (height) setHeight(Math.ceil(height + 2 * top));
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(root);
    // The dialog appears after the frame loads.
    new MutationObserver(() => {
      const dialog = doc.querySelector('[role="dialog"]');
      if (dialog) observer.observe(dialog);
      resize();
    }).observe(doc.body, { childList: true, subtree: true });
  }

  const caption = children && (
    <figcaption className="mt-2 text-sm text-fd-muted-foreground [&>p]:my-0">{children}</figcaption>
  );

  if (!available) {
    return (
      <figure className="my-4">
        <p className="my-0 rounded-lg border p-4 text-sm">
          Story <code>{id}</code>:{' '}
          {live ? (
            <>
              start Storybook to see it (<code>pnpm storybook</code> in <code>gui/frontend</code>).
            </>
          ) : (
            <>
              build Storybook to see it (<code>pnpm build:storybook</code> in <code>docs</code>).
            </>
          )}
        </p>
        {caption}
      </figure>
    );
  }

  return (
    <figure className="my-4">
      <div ref={box} className="overflow-hidden rounded-lg border" style={{ height: height * scale }}>
        {near && (
          <iframe
            ref={frame}
            title={id}
            src={`${base}/iframe.html?id=${id}&viewMode=story&globals=mode:${mode}`}
            onLoad={fit}
            className="block origin-top-left"
            style={{
              height,
              width: modal ? modalWidth : '100%',
              transform: modal ? `scale(${scale})` : undefined,
            }}
          />
        )}
      </div>
      {caption}
    </figure>
  );
}
