const quoteService = require("../services/quoteService");
const { asyncHandler } = require("../utils/asyncHandler");
const { ok, created } = require("../utils/response");

const getActive = asyncHandler(async (req, res) => {
  const quote = await quoteService.getActiveQuote(req.query.language || "hi");
  return ok(res, quote);
});

const listAdmin = asyncHandler(async (_req, res) => {
  const quotes = await quoteService.listAdminQuotes();
  return ok(res, quotes);
});

const create = asyncHandler(async (req, res) => {
  const quote = await quoteService.createQuote(req.body, req.user);
  return created(res, quote);
});

const update = asyncHandler(async (req, res) => {
  const quote = await quoteService.updateQuote(req.params.id, req.body);
  return ok(res, quote);
});

const remove = asyncHandler(async (req, res) => {
  await quoteService.deleteQuote(req.params.id);
  return ok(res, { id: Number(req.params.id) });
});

module.exports = {
  getActive,
  listAdmin,
  create,
  update,
  remove,
};
