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

// Discord and other link unfurlers cache a preview image by URL, so each deploy gets a new one.
const commitSha = process.env.VERCEL_GIT_COMMIT_SHA;
const imageVersion = commitSha ? `?v=${commitSha.slice(0, 7)}` : '';

export function getPageImageUrl(page: { slugs: string[]; locale?: string }) {
  const segments = [...page.slugs, 'image.png'];

  return { segments, url: `${getImageUrl(segments, page.locale)}${imageVersion}` };
}
