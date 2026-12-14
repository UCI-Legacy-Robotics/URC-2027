import { createGetUrl } from 'fumadocs-core/source';

export const appName = 'Legacy Robotics';
export const siteUrl = 'https://legacy.ethanshih.com';
export const docsRoute = '/docs';
export const docsImageRoute = '/og/docs';

export const gitConfig = {
  user: 'UCI-Legacy-Robotics',
  repo: 'URC-2027',
  branch: 'main',
};

const getImageUrl = createGetUrl(docsImageRoute);

export function getPageImageUrl(page: { slugs: string[]; locale?: string }) {
  const segments = [...page.slugs, 'image.png'];

  return { segments, url: getImageUrl(segments, page.locale) };
}
