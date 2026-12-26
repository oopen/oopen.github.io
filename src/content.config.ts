import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { APP_STATUSES } from './lib/status';

const apps = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/apps' }),
  schema: z.object({
    name: z.string(),
    tagline: z.string(),
    description: z.string(),
    status: z.enum(APP_STATUSES),
    category: z.string().optional(),
    order: z.number().default(99),
    featured: z.boolean().default(false),
    features: z
      .array(z.object({ title: z.string(), description: z.string() }))
      .default([]),
    roadmap: z
      .array(
        z.object({
          title: z.string(),
          status: z.enum(APP_STATUSES),
          description: z.string().optional(),
        }),
      )
      .default([]),
    links: z
      .object({
        repo: z.string().url().optional(),
        website: z.string().url().optional(),
        download: z.string().url().optional(),
      })
      .default({}),
  }),
});

export const collections = { apps };
