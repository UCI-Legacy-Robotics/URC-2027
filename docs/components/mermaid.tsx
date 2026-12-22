'use client';

import { use, useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';

export function Mermaid({ chart }: { chart: string }) {
  // `false` on the server and during hydration
  const isClient = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  if (!isClient) return;
  return <MermaidContent chart={chart} />;
}

const cache = new Map<string, Promise<unknown>>();

function cachePromise<T>(key: string, setPromise: () => Promise<T>): Promise<T> {
  const cached = cache.get(key);
  if (cached) return cached as Promise<T>;

  const promise = setPromise();
  cache.set(key, promise);
  return promise;
}

function subscribeTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ['class'] });
  return () => observer.disconnect();
}

type Theme = 'dark' | 'default';

/**
 * Classes every flowchart can use, so the same machine has the same color on every page (listed in
 * content/writing-docs.mdx). `planned` draws a part that isn't built yet as dashed.
 */
const classColors: Record<string, Record<Theme, [fill: string, stroke: string]>> = {
  jetson: { default: ['#dcfce7', '#16a34a'], dark: ['#052e16', '#22c55e'] },
  telempi: { default: ['#dbeafe', '#2563eb'], dark: ['#172554', '#60a5fa'] },
  mainpi: { default: ['#ffedd5', '#ea580c'], dark: ['#431407', '#fb923c'] },
  base: { default: ['#f3e8ff', '#9333ea'], dark: ['#2e1065', '#c084fc'] },
  link: { default: ['#f1f5f9', '#475569'], dark: ['#1e293b', '#94a3b8'] },
  hardware: { default: ['#fef9c3', '#ca8a04'], dark: ['#422006', '#facc15'] },
};

function withClasses(chart: string, theme: Theme): string {
  if (!/^\s*(flowchart|graph)\b/.test(chart)) return chart;
  const text = theme === 'dark' ? '#f8fafc' : '#0f172a';
  const defs = Object.entries(classColors).map(
    ([name, colors]) => `classDef ${name} fill:${colors[theme][0]},stroke:${colors[theme][1]},color:${text}`,
  );
  defs.push('classDef planned stroke-dasharray:6 4,opacity:0.75');
  return `${chart}\n${defs.join('\n')}`;
}

async function loadMermaid() {
  const [{ default: mermaid }, { default: elkLayouts }] = await Promise.all([
    import('mermaid'),
    import('@mermaid-js/layout-elk'),
  ]);
  mermaid.registerLayoutLoaders(elkLayouts);
  return mermaid;
}

function MermaidContent({ chart }: { chart: string }) {
  const id = useId();
  const theme = useSyncExternalStore(subscribeTheme, (): Theme =>
    document.documentElement.classList.contains('dark') ? 'dark' : 'default',
  );
  const mermaid = use(cachePromise('mermaid', loadMermaid));

  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'loose',
    fontFamily: 'inherit',
    themeCSS: 'margin: 1.5rem auto 0;',
    theme,
    // ELK routes edges around nodes with far fewer crossings than the default layout on big graphs.
    layout: 'elk',
    elk: { nodePlacementStrategy: 'NETWORK_SIMPLEX', mergeEdges: false },
  });

  const { svg } = use(
    cachePromise(`${chart}-${theme}`, () =>
      mermaid.render(id, withClasses(chart.replaceAll('\\n', '\n'), theme)),
    ),
  );
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  // Shrink out before closing. Escape and clicks on the backdrop come here too, instead of closing at once.
  const close = () => {
    const el = dialog.current;
    if (!el?.open || el.classList.contains('closing')) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.close();
      return;
    }
    el.classList.add('closing');
    // Close when the animation ends, or after its length if it never runs (e.g. a background tab).
    const finish = () => {
      if (!el.classList.contains('closing')) return;
      el.classList.remove('closing');
      el.close();
    };
    el.addEventListener('animationend', finish, { once: true });
    window.setTimeout(finish, 200);
  };

  return (
    <>
      <button
        type="button"
        title="Open to zoom and drag"
        className="block w-full cursor-zoom-in"
        onClick={() => {
          dialog.current?.showModal();
          setOpen(true);
        }}
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <dialog
        ref={dialog}
        onCancel={(e) => {
          e.preventDefault();
          close();
        }}
        onClick={(e) => {
          // The popup's content fills the dialog, so a click on the dialog itself is on the backdrop.
          if (e.target === e.currentTarget) close();
        }}
        onClose={() => setOpen(false)}
        className="diagram-dialog m-auto h-[90vh] w-[95vw] max-w-none overflow-hidden rounded-lg border bg-fd-background p-0 backdrop:bg-black/60"
      >
        {open && <PanZoom svg={svg} onClose={close} />}
      </dialog>
    </>
  );
}

const minScale = 0.1;
const maxScale = 8;

/** The diagram at any size: wheel or pinch to zoom at the cursor, drag to pan. */
function PanZoom({ svg, onClose }: { svg: string; onClose: () => void }) {
  const viewport = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number } | null>(null);

  // Mermaid sizes the SVG to its column; here it gets its natural size and the transform scales it.
  const naturalWidth = /max-width:\s*([\d.]+)px/.exec(svg)?.[1];
  const sized = naturalWidth ? svg.replace('width="100%"', `width="${naturalWidth}"`) : svg;

  const fit = useCallback(() => {
    const box = viewport.current?.getBoundingClientRect();
    // Layout size, before the transform scales it.
    const width = content.current?.offsetWidth;
    const height = content.current?.offsetHeight;
    if (!box || !width || !height) return;
    const scale = Math.min(box.width / width, box.height / height) * 0.95;
    setView({ scale, x: (box.width - width * scale) / 2, y: (box.height - height * scale) / 2 });
  }, []);

  useEffect(fit, [fit]);

  const zoomAt = useCallback((factor: number, px: number, py: number) => {
    setView((v) => {
      const scale = Math.min(maxScale, Math.max(minScale, v.scale * factor));
      const k = scale / v.scale;
      return { scale, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
    });
  }, []);

  // A non-passive listener, so the wheel zooms the diagram instead of scrolling the page.
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const box = el.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - box.left, e.clientY - box.top);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const zoomCenter = (factor: number) => {
    const box = viewport.current?.getBoundingClientRect();
    if (box) zoomAt(factor, box.width / 2, box.height / 2);
  };

  const button = 'rounded-md border bg-fd-secondary px-3 py-1 text-sm hover:bg-fd-accent';

  return (
    <div className="relative h-full w-full">
      <div
        ref={viewport}
        className="h-full w-full cursor-grab touch-none select-none overflow-hidden active:cursor-grabbing"
        onPointerDown={(e) => {
          // Without this a drag that starts on a label selects text instead of moving the diagram.
          e.preventDefault();
          drag.current = { x: e.clientX, y: e.clientY };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const start = drag.current;
          if (!start) return;
          drag.current = { x: e.clientX, y: e.clientY };
          setView((v) => ({ ...v, x: v.x + e.clientX - start.x, y: v.y + e.clientY - start.y }));
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
      >
        <div
          ref={content}
          className="inline-block origin-top-left [&_svg]:block [&_svg]:max-w-none!"
          style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}
          dangerouslySetInnerHTML={{ __html: sized }}
        />
      </div>
      <div className="absolute left-3 top-3 flex gap-2">
        <button type="button" className={button} onClick={() => zoomCenter(1.25)} aria-label="Zoom in">
          +
        </button>
        <button type="button" className={button} onClick={() => zoomCenter(0.8)} aria-label="Zoom out">
          −
        </button>
        <button type="button" className={button} onClick={fit}>
          Fit
        </button>
      </div>
      <button
        type="button"
        className="absolute right-3 top-3 rounded-md border bg-fd-secondary p-1.5 hover:bg-fd-accent"
        onClick={onClose}
        aria-label="Close"
        title="Close"
      >
        <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
      <p className="absolute bottom-3 left-3 text-xs text-fd-muted-foreground">Scroll to zoom, drag to move</p>
    </div>
  );
}
