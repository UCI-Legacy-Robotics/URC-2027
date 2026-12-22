import { createGetUrl } from 'fumadocs-core/source';

export const appName = 'Legacy Robotics';
export const siteUrl = 'https://docs.legacyuci.com';
export const siteDescription = 'Documentation for UCI Legacy Robotics';
export const docsImageRoute = '/og';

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
