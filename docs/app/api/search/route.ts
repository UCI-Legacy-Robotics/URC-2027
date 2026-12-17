import { source } from '@/lib/source';
import { createFromSource } from 'fumadocs-core/search/server';

// Built once at build time: pages read their titles from docs/, which isn't deployed with the server code.
export const revalidate = false;
export const { staticGET: GET } = createFromSource(source);
