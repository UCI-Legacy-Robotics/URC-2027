import { source } from '@/lib/source';
import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
  MarkdownCopyButton,
  ViewOptionsPopover,
} from 'fumadocs-ui/layouts/docs/page';
import { notFound, redirect } from 'next/navigation';
import { flattenTree } from 'fumadocs-core/page-tree';
import { getMDXComponents } from '@/components/mdx';
import { PageIndex } from '@/components/page-index';
import type { Metadata } from 'next';
import { createRelativeLink } from 'fumadocs-ui/mdx';
import { appName, getPageImageUrl, gitConfig, siteDescription } from '@/lib/shared';

export default async function Page(props: PageProps<'/[[...slug]]'>) {
  const params = await props.params;
  const page = getPageOrRedirect(params.slug);

  const { body: MDX, toc } = await page.data.load();
  const markdownUrl = page.url === '/' ? '/index.md' : `${page.url}.md`;

  return (
    <DocsPage toc={toc} full={page.data.full}>
      <DocsTitle>{page.data.title}</DocsTitle>
      <DocsDescription className="mb-0">{page.data.description}</DocsDescription>
      <div className="flex flex-row gap-2 items-center border-b pb-6">
        <MarkdownCopyButton markdownUrl={markdownUrl} />
        <ViewOptionsPopover
          markdownUrl={markdownUrl}
          githubUrl={`https://github.com/${gitConfig.user}/${gitConfig.repo}/blob/${gitConfig.branch}/docs/content/${encodeURI(page.path)}`}
        />
      </div>
      <DocsBody>
        <MDX
          components={getMDXComponents({
            // this allows you to link to other pages with relative file paths
            a: createRelativeLink(source, page),
            // Passed here, not in components/mdx.tsx: it reads the page tree, and the compiled pages import that file.
            PageIndex,
          })}
        />
      </DocsBody>
    </DocsPage>
  );
}

/** A folder without an index page, such as `/setup`, opens its first page in sidebar order. */
function getPageOrRedirect(slug: string[] | undefined) {
  const page = source.getPage(slug);
  if (page) return page;

  const folderUrl = `/${(slug ?? []).join('/')}/`;
  const firstPage = flattenTree(source.getPageTree().children).find((item) => item.url.startsWith(folderUrl));
  if (firstPage) redirect(firstPage.url);
  notFound();
}

export async function generateStaticParams() {
  return source.generateParams();
}

export async function generateMetadata(props: PageProps<'/[[...slug]]'>): Promise<Metadata> {
  const params = await props.params;
  const page = getPageOrRedirect(params.slug);

  const isHome = page.slugs.length === 0;
  const title = isHome ? appName : page.data.title;
  const description = isHome ? siteDescription : (page.data.description ?? siteDescription);

  return {
    title: isHome ? { absolute: appName } : page.data.title,
    description,
    alternates: { canonical: page.url },
    openGraph: {
      siteName: appName,
      type: isHome ? 'website' : 'article',
      url: page.url,
      title,
      description,
      images: getPageImageUrl(page).url,
    },
  };
}
