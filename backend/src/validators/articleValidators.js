const { z } = require("zod");

const languageCode = z.enum(["hi", "en"]);

/** True when the ISO datetime falls on today (UTC) or a later calendar day. */
function isOnOrAfterToday(iso) {
  if (iso == null || iso === "") return true;
  const value = Date.parse(iso);
  if (Number.isNaN(value)) return false;
  const now = new Date();
  const startOfTodayUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  return value >= startOfTodayUtc;
}

const notPastDatetime = z
  .string()
  .datetime()
  .refine(isOnOrAfterToday, {
    message: "must be today or a future date",
  });

const contentBlockSchema = z.object({
  type: z.enum(["p", "h2"]),
  text: z.string().trim().min(1).max(20000),
});

const translationSchema = z.object({
  languageCode,
  slug: z
    .string()
    .trim()
    .min(1)
    .max(280)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/i, "slug must be URL-safe"),
  title: z.string().trim().min(1).max(255),
  summary: z.string().trim().min(1).max(5000),
  authorDisplayName: z.string().trim().max(150).optional().nullable(),
  imageAlt: z.string().trim().max(500).optional().default(""),
  imageCaption: z.string().trim().max(500).optional().nullable(),
  imagePosition: z.string().trim().max(100).optional().nullable(),
  seoTitle: z.string().trim().max(255).optional().nullable(),
  seoDescription: z.string().trim().max(320).optional().nullable(),
  content: z.array(contentBlockSchema).min(1),
});

const articleBaseObject = z.object({
  publicId: z.string().trim().min(1).max(100),
  status: z.enum(["draft", "scheduled", "published", "archived"]).optional(),
  featured: z.boolean().optional(),
  breaking: z.boolean().optional(),
  demoRank: z.number().int().positive().nullable().optional(),
  featuredImageId: z.number().int().positive().nullable().optional(),
  galleryImageIds: z.array(z.number().int().positive()).max(5).optional(),
  authorId: z.number().int().positive().optional(),
  publishedAt: notPastDatetime.optional().nullable(),
  scheduledAt: notPastDatetime.optional().nullable(),
  categoryIds: z.array(z.number().int().positive()).optional(),
  categorySlugs: z.array(z.string().trim().min(1).max(120)).optional(),
  tags: z.array(z.string().trim().min(1).max(100)).max(30).optional(),
  translations: z.array(translationSchema).min(1),
});

function hasUniqueLanguageCodes(translations) {
  if (!translations?.length) return true;
  const codes = translations.map((item) => item.languageCode);
  return new Set(codes).size === codes.length;
}

function galleryMatchesFeatured(value) {
  const ids = value.galleryImageIds;
  if (!ids) return true;
  if (new Set(ids).size !== ids.length) return false;
  if (!ids.length) return value.featuredImageId == null;
  if (value.featuredImageId == null) return true;
  return ids.includes(value.featuredImageId);
}

const articleWriteSchema = articleBaseObject
  .refine(
    (value) =>
      (value.categoryIds && value.categoryIds.length > 0) ||
      (value.categorySlugs && value.categorySlugs.length > 0),
    { message: "At least one categoryIds or categorySlugs entry is required" },
  )
  .refine((value) => hasUniqueLanguageCodes(value.translations), {
    message: "translations must not contain duplicate languageCode values",
    path: ["translations"],
  })
  .refine(galleryMatchesFeatured, {
    message: "Featured image must be one of the article images (maximum 5)",
    path: ["galleryImageIds"],
  });

const articleUpdateSchema = articleBaseObject
  .partial()
  .extend({
    translations: z.array(translationSchema).min(1).optional(),
  })
  .refine((value) => hasUniqueLanguageCodes(value.translations), {
    message: "translations must not contain duplicate languageCode values",
    path: ["translations"],
  })
  .refine(galleryMatchesFeatured, {
    message: "Featured image must be one of the article images (maximum 5)",
    path: ["galleryImageIds"],
  });

const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

const adminListLanguage = z.enum(["hi", "en", "all"]);

const publicListQuerySchema = z.object({
  language: languageCode.optional().default("hi"),
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(20),
  category: z.string().trim().max(120).optional(),
  tag: z.string().trim().max(100).optional(),
  featured: z
    .union([z.literal("true"), z.literal("false"), z.boolean()])
    .optional()
    .transform((value) =>
      value === undefined ? undefined : value === true || value === "true",
    ),
  breaking: z
    .union([z.literal("true"), z.literal("false"), z.boolean()])
    .optional()
    .transform((value) =>
      value === undefined ? undefined : value === true || value === "true",
    ),
  q: z.string().trim().max(200).optional(),
});

const adminListQuerySchema = z.object({
  language: adminListLanguage.optional().default("all"),
  page: z.coerce.number().int().positive().optional().default(1),
  limit: z.coerce.number().int().positive().max(100).optional().default(20),
  status: z.enum(["draft", "scheduled", "published", "archived"]).optional(),
  q: z.string().trim().max(200).optional(),
});

const slugParamSchema = z.object({
  slug: z.string().trim().min(1).max(280),
});

const scheduleSchema = z.object({
  scheduledAt: notPastDatetime,
});

const publishSchema = z.object({
  publishedAt: notPastDatetime.optional(),
});

module.exports = {
  articleWriteSchema,
  articleUpdateSchema,
  idParamSchema,
  publicListQuerySchema,
  adminListQuerySchema,
  slugParamSchema,
  scheduleSchema,
  publishSchema,
  languageCode,
};
