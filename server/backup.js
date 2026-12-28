require("dotenv").config();
if (process.argv.includes("--preview")) process.env.DB_PATH = "data/preview.db";
const { backup } = require("node:sqlite");
const { db, DB_PATH } = require("./db");
const file = DB_PATH + "." + Date.now() + ".backup";
backup(db, file).then(() => console.log("Nusxa tayyor", file));
