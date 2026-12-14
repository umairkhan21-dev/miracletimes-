const { query } = require("../config/database");
const { AppError } = require("../utils/AppError");
const { toIsoString, toMysqlDatetime } = require("../utils/datetime");

const DAY_MS = 24 * 60 * 60 * 1000;

function mapQuoteRow(row) {
  const startsAt = toIsoString(row.starts_at);
  const expiresAt = toIsoString(row.expires_at);
  const now = Date.now();
  const startMs = startsAt ? new Date(startsAt).getTime() : NaN;
  const endMs = expiresAt ? new Date(expiresAt).getTime() : NaN;

  let status = "expired";
  if (!Number.isNaN(startMs) && !Number.isNaN(endMs)) {
    if (now < startMs) status = "scheduled";
    else if (now < endMs) status = "active";
  }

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
  const expires = new Date(starts.getTime() + DAY_MS);
  return {
    startsAt: toMysqlDatetime(starts),
    expiresAt: toMysqlDatetime(expires),
  };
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
  const rows = await query(
    `SELECT id, text_hi, text_en, starts_at, expires_at, created_by,
            created_at, updated_at
     FROM daily_quotes
     WHERE starts_at <= UTC_TIMESTAMP()
       AND expires_at > UTC_TIMESTAMP()
     ORDER BY starts_at DESC, id DESC
     LIMIT 1`,
  );
  if (!rows.length) return null;

  const quote = mapQuoteRow(rows[0]);
  const text = language === "en" ? quote.textEn : quote.textHi;
  return {
    id: quote.id,
    text,
    language: language === "en" ? "en" : "hi",
    startsAt: quote.startsAt,
    expiresAt: quote.expiresAt,
  };
}

async function createQuote(payload, actor = null) {
  const { startsAt, expiresAt } = resolveWindow(payload.startsAt || null);
  const result = await query(
    `INSERT INTO daily_quotes
       (text_hi, text_en, starts_at, expires_at, created_by)
     VALUES (?, ?, ?, ?, ?)`,
    [
      payload.textHi,
      payload.textEn,
      startsAt,
      expiresAt,
      actor?.id ?? null,
    ],
  );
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
  const textHi = payload.textHi !== undefined ? payload.textHi : current.text_hi;
  const textEn = payload.textEn !== undefined ? payload.textEn : current.text_en;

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
