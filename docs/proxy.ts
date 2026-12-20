import { NextRequest, NextResponse } from 'next/server';
import { isMarkdownPreferred } from 'fumadocs-core/negotiation';

/**
 * Serves a page's Markdown from `/llms.mdx`: at `<page>.md` (`/index.md` for `/`), or at the page's own URL
 * for a client that asks for Markdown.
 */
export default function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (/\.(md|txt)$/.test(pathname)) {
    return NextResponse.rewrite(new URL(`/llms.mdx${pathname}`, request.nextUrl));
  }
  if (!isMarkdownPreferred(request)) return NextResponse.next();

  const markdown = pathname === '/' ? '/index.md' : `${pathname.replace(/\/$/, '')}.md`;
  return NextResponse.rewrite(new URL(`/llms.mdx${markdown}`, request.nextUrl), {
    // this URL has two representations, selected by `Accept`
    headers: { Vary: 'Accept' },
  });
}

export const config = {
  // /llms.txt and /llms-full.txt have their own routes; /storybook is the static Storybook build
  matcher: ['/((?!api|og|llms|_next|storybook).*)'],
};
