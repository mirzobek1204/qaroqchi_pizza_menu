"use strict";
const express = require("express");
const { buildMenu } = require("../services/menu");

const router = express.Router();

// GET /api/menu — faqat is_active=1 mahsulotlar; is_available=0 bo'lsa mijoz saytida "Tugagan" chiqadi.
router.get("/", async (req, res, next) => {
  try {
    res.set("Cache-Control", "no-cache"); // stop-list o'zgarishi darrov ko'rinsin
    const data = await buildMenu();
    req.app.locals.rememberMenu?.(data);
    res.json(data);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
