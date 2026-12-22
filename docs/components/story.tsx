'use client';

import { type ReactNode, useEffect, useRef, useState } from 'react';

/**
 * Pages show a screenshot of each story (`pnpm build:screenshots`), and open the live story from the Storybook
 * built into public/storybook on click: a frame is a whole Storybook app, too heavy to keep one per story.
 * `pnpm dev:live` shows live frames from the Storybook running in gui/frontend instead, so widget changes show
 * up as you make them.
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

/** A live story frame inline, for `pnpm dev:live`. */
function LiveFrame({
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

/**
 * One Storybook story, e.g. `<Story id="widgets-jetson-stats--normal" mode="viewer" />`. Text inside the tag is
 * its caption. lib/remark-story.ts fails the build on an id Storybook doesn't have, and adds the screenshot's
 * `width` and `height`.
 */
export function Story(props: {
  id: string;
  mode?: 'control' | 'viewer';
  width?: string;
  height?: string;
  children?: ReactNode;
}) {
  if (live) return <LiveFrame id={props.id} mode={props.mode}>{props.children}</LiveFrame>;
  return <Shot {...props} />;
}

function Shot({
  id,
  mode = 'control',
  width,
  height,
  children,
}: {
  id: string;
  mode?: 'control' | 'viewer';
  width?: string;
  height?: string;
  children?: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  // Shrink out before closing, as the diagram popup does. Escape and backdrop clicks come here too.
  const close = () => {
    const el = dialog.current;
    if (!el?.open || el.classList.contains('closing')) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.close();
      return;
    }
    el.classList.add('closing');
    const finish = () => {
      if (!el.classList.contains('closing')) return;
      el.classList.remove('closing');
      el.close();
    };
    el.addEventListener('animationend', finish, { once: true });
    window.setTimeout(finish, 200);
  };

  if (!width || !height) {
    return (
      <figure className="my-4">
        <p className="my-0 rounded-lg border p-4 text-sm">
          Story <code>{id}</code>: build its screenshot to see it (<code>pnpm build:storybook</code>, then{' '}
          <code>pnpm build:screenshots</code> in <code>docs</code>).
        </p>
        {children && <Caption>{children}</Caption>}
      </figure>
    );
  }

  return (
    <figure className="my-4">
      <button
        type="button"
        title="Open the live story"
        className="group relative block max-w-full cursor-zoom-in overflow-hidden rounded-lg border"
        onClick={() => {
          dialog.current?.showModal();
          setOpen(true);
        }}
      >
        {/* A static screenshot: next/image would only add a loader for an image already at its final size. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`/storybook-images/${id}.png`}
          alt={`The ${id.split('--')[1]?.replaceAll('-', ' ')} story`}
          width={width}
          height={height}
          loading="lazy"
          decoding="async"
          className="my-0! block h-auto max-w-full"
        />
        <span className="absolute right-2 bottom-2 rounded-md border bg-fd-background/90 px-2 py-0.5 text-xs opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
          Open live
        </span>
      </button>
      {children && <Caption>{children}</Caption>}
      <dialog
        ref={dialog}
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) close();
        }}
        onClose={() => setOpen(false)}
        className="diagram-dialog m-auto max-h-[90vh] max-w-[95vw] overflow-hidden rounded-lg border bg-fd-background p-0 backdrop:bg-black/60"
        // Inline: the prose styles zero the margins of a figure's children, which would pin the popup to the top.
        style={{ ...popupSize(id, Number(width), Number(height)), margin: 'auto' }}
      >
        <div className="flex h-10 items-center justify-between border-b px-3 text-sm">
          <span className="text-fd-muted-foreground">Live story</span>
          <button
            type="button"
            className="rounded-md p-1 hover:bg-fd-accent"
            onClick={close}
            aria-label="Close"
            title="Close"
          >
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        {open && (
          <iframe
            title={id}
            src={`${base}/iframe.html?id=${id}&viewMode=story&globals=mode:${mode}`}
            className="block h-[calc(100%-2.5rem)] w-full"
          />
        )}
      </dialog>
    </figure>
  );
}

/**
 * The popup is the story's own size plus a header with its close button, centered on screen. A modal story needs the app's width, and room for
 * the modal at most 90% of the frame's height.
 */
function popupSize(id: string, width: number, height: number) {
  const modal = id.includes('--details');
  // Plus the popup's 2.5rem header and its 1px borders.
  const frame = { width: modal ? modalWidth : width, height: modal ? Math.ceil(height / 0.9) : height };
  return { width: frame.width + 2, height: frame.height + 40 + 2 };
}

function Caption({ children }: { children: ReactNode }) {
  return <figcaption className="mt-2 text-sm text-fd-muted-foreground [&>p]:my-0">{children}</figcaption>;
}
