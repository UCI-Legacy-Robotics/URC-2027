import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { notFound } from 'next/navigation';
import { source } from '@/lib/source';
import { appName, getPageImageUrl, siteDescription } from '@/lib/shared';

export const revalidate = false;

export async function GET(_req: Request, { params }: RouteContext<'/og/[...slug]'>) {
  const { slug } = await params;
  const page = source.getPage(slug.slice(0, -1));
  if (!page) notFound();

  const isHome = page.slugs.length === 0;
  const [logo, regular, bold] = await Promise.all([
    readFile(join(process.cwd(), 'public/og-logo.png')),
    readFile(join(process.cwd(), 'app/og/fonts/NotoSans-Regular.ttf')),
    readFile(join(process.cwd(), 'app/og/fonts/NotoSans-Bold.ttf')),
  ]);
  const logoSrc = `data:image/png;base64,${logo.toString('base64')}`;

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        gap: 72,
        padding: '0 96px',
        background: '#0c0c0c',
        color: 'white',
        fontFamily: 'Noto Sans',
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse renders plain <img> only */}
      <img src={logoSrc} width={300} height={300} alt="" />
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
        {!isHome && <div style={{ fontSize: 32, color: 'rgba(255,255,255,0.55)', marginBottom: 20 }}>{appName}</div>}
        <div style={{ fontSize: 72, fontWeight: 700, lineHeight: 1.1, letterSpacing: '-0.02em' }}>
          {isHome ? appName : page.data.title}
        </div>
        <div style={{ fontSize: 34, color: 'rgba(255,255,255,0.7)', marginTop: 28, lineHeight: 1.35 }}>
          {isHome ? siteDescription : (page.data.description ?? siteDescription)}
        </div>
      </div>
    </div>,
    {
      width: 1200,
      height: 630,
      // The site uses the visitor's system font; Noto Sans is the one from its stack we can ship.
      fonts: [
        { name: 'Noto Sans', data: regular, weight: 400, style: 'normal' },
        { name: 'Noto Sans', data: bold, weight: 700, style: 'normal' },
      ],
    },
  );
}

export function generateStaticParams() {
  return source.getPages().map((page) => ({
    lang: page.locale,
    slug: getPageImageUrl(page).segments,
  }));
}
