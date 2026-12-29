// Usage: node test/verify-menu.js <local HTML snapshot of the official menu>
const assert = require("node:assert/strict");
const fs = require("node:fs");
const data = require("../server/menu.json");
const source = fs.readFileSync(process.argv[2], "utf8");
const groups = source
  .split(/<div class="menu-category(?: active)?" id="cat-[^"]+">/)
  .slice(1);
assert.equal(groups.length, 7);
const normalize = (s) =>
  s
    .replaceAll("'", "‘")
    .replace("Go‘shli", "Go‘shtli")
    .replace("Tamatniy", "Pomidor")
    .replace("Masarella", "Motsarella")
    .replace("Indirjka", "Kurka go‘shti")
    .replace("Bolgarskiy", "Bulg‘or qalampiri")
    .replace("Qiziqorin", "Qo‘ziqorin")
    .replace("Chisnokli", "Sarimsoqli")
    .replace("±Chimchi", "Istakka ko‘ra kimchi")
    .replace("Sirniy sous", "Pishloqli sous")
    .replace("Sariq sir", "Sariq pishloq")
    .replace("Xohland sir", "Xoxland pishlog‘i");
let count = 0;
for (const [index, group] of groups.entries()) {
  const cards = group.split('<div class="menu-card">').slice(1);
  assert.equal(cards.length, [12, 3, 2, 3, 5, 3, 6][index]);
  for (const part of cards) {
    const item = data[count++];
    assert.equal(item.category, index);
    assert.equal(
      item.name,
      normalize(part.match(/menu-card-name">([^<]+)/)[1]),
    );
    assert.equal(
      item.description,
      normalize(part.match(/menu-card-desc">([^<]+)/)?.[1] || ""),
    );
    const price = part.match(/menu-card-price[^>]*>([^<]+)/)[1].trim();
    if (index === 0) {
      const sizes = [...part.matchAll(/data-price="(\d+)">(\d+) sm/g)];
      assert.deepEqual(
        item.sizes,
        sizes.map((m) => [m[2] + " cm", Number(m[1])]),
      );
    } else if (price === "Narx so'rang") assert.deepEqual(item.sizes, []);
    else
      assert.deepEqual(item.sizes, [
        ["Oddiy", Number(price.replaceAll(" ", ""))],
      ]);
    console.log(
      item.name,
      "·",
      item.sizes.flatMap((s) => s[1]).join(" / ") || "so‘rov",
    );
  }
}
assert.equal(count, 34);
