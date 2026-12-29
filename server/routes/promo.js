"use strict";
const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { checkPromo } = require("../services/menu");

const router = express.Router();

// Promokodlarni terib topishga (brute force) qarshi: IP bo'yicha daqiqasiga 30 ta so'rov
const limiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Juda ko‘p urinish. Biroz kutib qayta urinib ko‘ring." },
});

// GET /api/promo/:code — savatda promokod tekshirish (ko'rsatma uchun; yakuniy hisob buyurtmada serverda)
async function validate(req, res, next) {
  try {
    res.set("Cache-Control", "no-store");
    const r = await checkPromo(req.params.code ?? req.body?.code);
    if (!r.ok) return res.status(404).json({ error: r.message });
    res.json(r.promo);
  } catch (err) {
    next(err);
  }
}
router.get("/:code", limiter, validate);
router.post("/validate", limiter, validate);
module.exports = router;
