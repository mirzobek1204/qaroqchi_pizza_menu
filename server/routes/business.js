"use strict";
const biz = require("../services/business");
const { int } = require("../services/settings");
const { notify } = require("../services/events");
module.exports = (app, wrap, limit) => {
  app.get(
    "/api/admin/business",
    wrap(async (req, res) =>
      res.json({
        loyalty: await biz.config("loyalty"),
        calendar: await biz.config("calendar"),
      }),
    ),
  );
  app.get(
    "/api/admin/wallet/:id",
    wrap(async (req, res) =>
      res.json(await biz.wallet(int(+req.params.id, 1))),
    ),
  );
  app.post(
    "/api/admin/business",
    limit(60),
    wrap(async (req, res) => {
      await biz.modify(req.body, req.adminId);
      if (req.body.action === "calendar") notify("menu");
      if (["adjust", "loyalty"].includes(req.body.action)) notify("customers");
      res.json({ ok: true });
    }),
  );
  app.get(
    "/api/admin/finance",
    limit(60),
    wrap(async (req, res) => {
      const data = await biz.finance(req.query);
      if (req.query.csv !== "1") return res.json(data);
      const keys =
        "period completed cancelled revenue discount bonus refunds cost missing gross expenses net".split(
          " ",
        );
      const csv = [
        keys.join(","),
        ...data.rows.map((row) => keys.map((k) => row[k]).join(",")),
      ].join("\r\n");
      res
        .attachment("qaroqchi-" + data.span.from + ".csv")
        .type("text/csv")
        .send("\uFEFF" + csv);
    }),
  );
};
