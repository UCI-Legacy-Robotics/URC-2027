'use client';

import { use, useId, useRef, useSyncExternalStore } from 'react';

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

function MermaidContent({ chart }: { chart: string }) {
  const id = useId();
  const theme = useSyncExternalStore(subscribeTheme, () =>
    document.documentElement.classList.contains('dark') ? 'dark' : 'default',
  );
  const { default: mermaid } = use(cachePromise('mermaid', () => import('mermaid')));

  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'loose',
    fontFamily: 'inherit',
    themeCSS: 'margin: 1.5rem auto 0;',
    theme,
  });

  const { svg, bindFunctions } = use(
    cachePromise(`${chart}-${theme}`, () => mermaid.render(id, chart.replaceAll('\\n', '\n'))),
  );
  const dialog = useRef<HTMLDialogElement>(null);

  // The system diagrams are several thousand pixels wide: fitted to the column their labels are unreadable,
  // so a click opens the diagram at its own size to scroll around in.
  const naturalWidth = /max-width:\s*([\d.]+)px/.exec(svg)?.[1];
  const fullSize = naturalWidth ? svg.replace('width="100%"', `width="${naturalWidth}"`) : svg;

  return (
    <>
      <button
        type="button"
        title="Open full size"
        className="block w-full cursor-zoom-in"
        onClick={() => dialog.current?.showModal()}
        ref={(container) => {
          if (container) bindFunctions?.(container);
        }}
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <dialog
        ref={dialog}
        closedby="any"
        className="m-auto h-[90vh] w-[95vw] max-w-none overflow-auto rounded-lg border bg-fd-background p-4 backdrop:bg-black/60"
      >
        <button
          type="button"
          className="sticky left-0 top-0 mb-2 rounded-md border bg-fd-secondary px-3 py-1 text-sm"
          onClick={() => dialog.current?.close()}
        >
          Close
        </button>
        <div className="[&_svg]:max-w-none!" dangerouslySetInnerHTML={{ __html: fullSize }} />
      </dialog>
    </>
  );
}
