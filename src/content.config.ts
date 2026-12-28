import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { APP_STATUSES } from './lib/status';

const apps = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/apps' }),
  schema: ({ image }) =>
    z.object({
      name: z.string(),
      tagline: z.string(),
      description: z.string(),
      seoTitle: z.string().optional(),
      metaDescription: z.string().optional(),
      status: z.enum(APP_STATUSES),
      category: z.string().optional(),
      icon: z.string().optional(),
      ogImage: z.string().optional(),
      ogImageAlt: z.string().optional(),
      license: z.string().optional(),
      order: z.number().default(99),
      featured: z.boolean().default(false),
      updated: z.coerce.date().optional(),
      features: z
        .array(z.object({ title: z.string(), description: z.string(), icon: z.string().optional() }))
        .default([]),
      howItWorks: z
        .array(z.object({ title: z.string(), description: z.string(), icon: z.string().optional() }))
        .default([]),
      gallery: z
        .array(
          z.object({
            src: image(),
            alt: z.string(),
            caption: z.string().optional(),
            label: z.string().optional(),
            icon: z.string().optional(),
            featured: z.boolean().default(false),
            portrait: z.boolean().default(false),
          }),
        )
        .default([]),
      roadmap: z
        .array(
          z.object({
            title: z.string(),
            status: z.enum(APP_STATUSES),
            description: z.string().optional(),
            icon: z.string().optional(),
          }),
        )
        .default([]),
      links: z
        .object({
          repo: z.url().optional(),
          website: z.url().optional(),
          download: z.url().optional(),
        })
        .default({}),
    }),
});

const devlog = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/devlog' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    pubDate: z.coerce.date(),
    tags: z.array(z.string()).default([]),
    draft: z.boolean().default(false),
    ogImage: z.string().optional(),
    ogImageAlt: z.string().optional(),
  }),
});

export const collections = { apps, devlog };
