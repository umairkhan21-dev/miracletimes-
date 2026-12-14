const { z } = require("zod");
const { languageCode } = require("./articleValidators");

const createQuoteSchema = z.object({
  textHi: z.string().trim().min(1).max(500),
  textEn: z.string().trim().min(1).max(500),
  /** Optional start time; defaults to now. Expiry is always start + 24 hours. */
  startsAt: z.string().datetime().optional().nullable(),
});

const updateQuoteSchema = z.object({
  textHi: z.string().trim().min(1).max(500).optional(),
  textEn: z.string().trim().min(1).max(500).optional(),
  startsAt: z.string().datetime().optional().nullable(),
});

const quoteActiveQuerySchema = z.object({
  language: languageCode.optional().default("hi"),
});

const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

module.exports = {
  createQuoteSchema,
  updateQuoteSchema,
  quoteActiveQuerySchema,
  idParamSchema,
};
