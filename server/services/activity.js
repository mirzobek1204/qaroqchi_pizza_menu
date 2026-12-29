"use strict";
const { db, nowIso } = require("../db");
const { randomUUID } = require("node:crypto");
async function record(
  action,
  subject = null,
  admin = null,
  details = {},
  at = nowIso(),
) {
  await db
    .prepare(
      "INSERT INTO activity(id,admin_id,action,subject,at,details) VALUES(?,?,?,?,?,?)",
    )
    .run(randomUUID(), admin, action, subject, at, JSON.stringify(details));
}
async function history() {
  return db
    .prepare(
      "SELECT a.action,a.subject,a.at,b.username FROM activity a LEFT JOIN admins b ON b.id=a.admin_id WHERE a.admin_id IS NOT NULL ORDER BY a.at DESC LIMIT 100",
    )
    .all();
}
module.exports = { record, history };
