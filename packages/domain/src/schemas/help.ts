import { z } from 'zod';
import { HelpArticleCategory } from '../enums.js';

const slug = z
  .string()
  .trim()
  .min(3)
  .max(80)
  .regex(/^[a-z0-9-]+$/, 'Slug invalide (minuscules, chiffres, tirets)')
  .refine((s) => !s.startsWith('-') && !s.endsWith('-') && !s.includes('--'), {
    message: 'Slug invalide (pas de tiret en tête/fin ni doublé)',
  });

export const helpArticleUpsertSchema = z.object({
  slug,
  titre: z.string().trim().min(3).max(160),
  categorie: z.nativeEnum(HelpArticleCategory),
  resume: z.string().trim().min(10).max(400),
  corps: z.string().trim().min(20).max(20_000),
  ordre: z.number().int().min(0).max(9999).default(100),
  publie: z.boolean().default(true),
});
export type HelpArticleUpsertInput = z.infer<typeof helpArticleUpsertSchema>;

export const helpArticleSchema = z.object({
  id: z.string().uuid(),
  slug: z.string(),
  titre: z.string(),
  categorie: z.nativeEnum(HelpArticleCategory),
  resume: z.string(),
  corps: z.string(),
  ordre: z.number().int(),
  publie: z.boolean(),
  updatedAt: z.string(),
});
export type HelpArticle = z.infer<typeof helpArticleSchema>;

export const helpArticleListItemSchema = helpArticleSchema.omit({ corps: true });
export type HelpArticleListItem = z.infer<typeof helpArticleListItemSchema>;
