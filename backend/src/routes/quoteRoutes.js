const express = require("express");
const quoteController = require("../controllers/quoteController");
const { authenticate, requireRoles } = require("../middleware/auth");
const { validate, validateRequest } = require("../middleware/validate");
const {
  createQuoteSchema,
  updateQuoteSchema,
  quoteActiveQuerySchema,
  idParamSchema,
} = require("../validators/quoteValidators");

const router = express.Router();

router.get(
  "/active",
  validate(quoteActiveQuerySchema, "query"),
  quoteController.getActive,
);

router.get(
  "/admin",
  authenticate,
  requireRoles("admin", "editor"),
  quoteController.listAdmin,
);

router.post(
  "/",
  authenticate,
  requireRoles("admin", "editor"),
  validate(createQuoteSchema),
  quoteController.create,
);

router.put(
  "/:id",
  authenticate,
  requireRoles("admin", "editor"),
  validateRequest({ params: idParamSchema, body: updateQuoteSchema }),
  quoteController.update,
);

router.delete(
  "/:id",
  authenticate,
  requireRoles("admin", "editor"),
  validateRequest({ params: idParamSchema }),
  quoteController.remove,
);

module.exports = router;
