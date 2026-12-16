const { query } = require("../config/database");
const { AppError } = require("../utils/AppError");
const { toIsoString, toMysqlDatetime } = require("../utils/datetime");

function mapQuoteRow(row) {
  const startsAt = toIsoString(row.starts_at);
  const expiresAt = toIsoString(row.expires_at);
  const now = Date.now();
  const startMs = startsAt ? new Date(startsAt).getTime() : NaN;

  // Quotes stay live until a newer one replaces them. expires_at is unused.
  let status = "active";
  if (!Number.isNaN(startMs) && now < startMs) status = "scheduled";

  return {
    id: Number(row.id),
    textHi: row.text_hi,
    textEn: row.text_en,
    startsAt,
    expiresAt,
    status,
    createdBy: row.created_by == null ? null : Number(row.created_by),
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  };
}

function resolveWindow(startsAtInput) {
  const starts = startsAtInput ? new Date(startsAtInput) : new Date();
  if (Number.isNaN(starts.getTime())) {
    throw new AppError("Invalid startsAt", 400, { code: "VALIDATION_ERROR" });
  }
  // Column is still required; quotes no longer expire on a timer.
  return {
    startsAt: toMysqlDatetime(starts),
    expiresAt: "9999-12-31 23:59:59",
  };
}

/**
 * Keep one live quote per language: clear that language on other rows,
 * then delete any row left with no text in either language.
 */
async function replaceLiveQuotesForLanguages(keepId, { textHi, textEn }) {
  if (textHi) {
    await query(
      `UPDATE daily_quotes
       SET text_hi = ''
       WHERE id <> ?
         AND TRIM(text_hi) <> ''`,
      [keepId],
    );
  }
  if (textEn) {
    await query(
      `UPDATE daily_quotes
       SET text_en = ''
       WHERE id <> ?
         AND TRIM(text_en) <> ''`,
      [keepId],
    );
  }
  await query(
    `DELETE FROM daily_quotes
     WHERE id <> ?
       AND TRIM(COALESCE(text_hi, '')) = ''
       AND TRIM(COALESCE(text_en, '')) = ''`,
    [keepId],
  );
}

async function listAdminQuotes() {
  const rows = await query(
    `SELECT id, text_hi, text_en, starts_at, expires_at, created_by,
            created_at, updated_at
     FROM daily_quotes
     ORDER BY starts_at DESC, id DESC`,
  );
  return rows.map(mapQuoteRow);
}

async function getActiveQuote(language = "hi") {
  const useEnglish = language === "en";
  const rows = await query(
    `SELECT id, text_hi, text_en, starts_at, expires_at, created_by,
            created_at, updated_at
     FROM daily_quotes
     WHERE starts_at <= UTC_TIMESTAMP()
       AND TRIM(${useEnglish ? "text_en" : "text_hi"}) <> ''
     ORDER BY starts_at DESC, id DESC
     LIMIT 1`,
  );
  if (!rows.length) return null;

  const quote = mapQuoteRow(rows[0]);
  const text = useEnglish ? quote.textEn : quote.textHi;
  if (!String(text || "").trim()) return null;

  return {
    id: quote.id,
    text,
    language: useEnglish ? "en" : "hi",
    startsAt: quote.startsAt,
    expiresAt: quote.expiresAt,
  };
}

async function createQuote(payload, actor = null) {
  const textHi = String(payload.textHi || "").trim();
  const textEn = String(payload.textEn || "").trim();
  if (!textHi && !textEn) {
    throw new AppError("Provide Hindi or English quote text (or both).", 400, {
      code: "VALIDATION_ERROR",
    });
  }

  const { startsAt, expiresAt } = resolveWindow(payload.startsAt || null);
  const result = await query(
    `INSERT INTO daily_quotes
       (text_hi, text_en, starts_at, expires_at, created_by)
     VALUES (?, ?, ?, ?, ?)`,
    [
      textHi,
      textEn,
      startsAt,
      expiresAt,
      actor?.id ?? null,
    ],
  );

  await replaceLiveQuotesForLanguages(result.insertId, { textHi, textEn });

  const rows = await query(
    `SELECT id, text_hi, text_en, starts_at, expires_at, created_by,
            created_at, updated_at
     FROM daily_quotes WHERE id = ? LIMIT 1`,
    [result.insertId],
  );
  return mapQuoteRow(rows[0]);
}

async function updateQuote(id, payload) {
  const existing = await query(
    `SELECT id, text_hi, text_en, starts_at, expires_at, created_by,
            created_at, updated_at
     FROM daily_quotes WHERE id = ? LIMIT 1`,
    [id],
  );
  if (!existing.length) {
    throw new AppError("Quote not found", 404, { code: "NOT_FOUND" });
  }

  const current = existing[0];
  const textHi =
    payload.textHi !== undefined
      ? String(payload.textHi || "").trim()
      : current.text_hi;
  const textEn =
    payload.textEn !== undefined
      ? String(payload.textEn || "").trim()
      : current.text_en;

  if (!textHi && !textEn) {
    throw new AppError("Provide Hindi or English quote text (or both).", 400, {
      code: "VALIDATION_ERROR",
    });
  }

  let startsAt = current.starts_at;
  let expiresAt = current.expires_at;
  if (payload.startsAt !== undefined && payload.startsAt !== null) {
    const window = resolveWindow(payload.startsAt);
    startsAt = window.startsAt;
    expiresAt = window.expiresAt;
  }

  await query(
    `UPDATE daily_quotes
     SET text_hi = ?, text_en = ?, starts_at = ?, expires_at = ?
     WHERE id = ?`,
    [textHi, textEn, startsAt, expiresAt, id],
  );

  await replaceLiveQuotesForLanguages(id, { textHi, textEn });

  const rows = await query(
    `SELECT id, text_hi, text_en, starts_at, expires_at, created_by,
            created_at, updated_at
     FROM daily_quotes WHERE id = ? LIMIT 1`,
    [id],
  );
  return mapQuoteRow(rows[0]);
}

async function deleteQuote(id) {
  const result = await query(`DELETE FROM daily_quotes WHERE id = ?`, [id]);
  if (!result.affectedRows) {
    throw new AppError("Quote not found", 404, { code: "NOT_FOUND" });
  }
  return id;
}

module.exports = {
  listAdminQuotes,
  getActiveQuote,
  createQuote,
  updateQuote,
  deleteQuote,
};
