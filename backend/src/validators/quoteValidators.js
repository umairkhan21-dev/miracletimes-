const { z } = require("zod");
const { languageCode } = require("./articleValidators");

const quoteText = z.string().trim().max(500);

const createQuoteSchema = z
  .object({
    textHi: quoteText.optional().default(""),
    textEn: quoteText.optional().default(""),
    /** Optional start time; defaults to now. Quotes stay until replaced. */
    startsAt: z.string().datetime().optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (!data.textHi && !data.textEn) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Provide Hindi or English quote text (or both).",
        path: ["textHi"],
      });
    }
  });

const updateQuoteSchema = z
  .object({
    textHi: quoteText.optional(),
    textEn: quoteText.optional(),
    startsAt: z.string().datetime().optional().nullable(),
  })
  .superRefine((data, ctx) => {
    const touchingText =
      data.textHi !== undefined || data.textEn !== undefined;
    if (
      touchingText &&
      data.textHi !== undefined &&
      data.textEn !== undefined &&
      !data.textHi &&
      !data.textEn
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Provide Hindi or English quote text (or both).",
        path: ["textHi"],
      });
    }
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
