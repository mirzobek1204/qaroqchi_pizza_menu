"use strict";
/**
 * Menyu va promokod xizmatlari (SQL yo'q — hammasi db.js orqali).
 * Express'dan mustaqil, shuning uchun alohida sinash oson.
 */
const db = require("../db");

/** image_path -> brauzer uchun URL. To'liq https:// havola o'zgarmaydi, fayl nomi /uploads/ ostiga tushadi. */
function imageUrl(imagePath) {
  if (!imagePath) return null;
  if (imagePath.startsWith("/assets/")) return imagePath;
  if (/^https:\/\//i.test(imagePath)) return imagePath;
  return (
    "/uploads/" + String(imagePath).replace(/^\/+/, "").replace(/\.\./g, "")
  );
}

async function buildMenu() {
  const [sizes, active, groups, config, campaigns, popular] =
    await db.menuRows();
  const sizesByProduct = new Map();
  for (const z of sizes) {
    if (!sizesByProduct.has(z.product_id)) sizesByProduct.set(z.product_id, []);
    sizesByProduct
      .get(z.product_id)
      .push({ id: z.id, label: z.label, price: z.price });
  }

  const hiddenNames = new Set([
    "coca-cola / fanta / sprite",
    "energetik ichimliklar",
  ]);
  let products = active
    // Bu ikki yozuv ma'lumotlar bazasida saqlanadi, ammo narx tasdiqlanmaguncha
    // mijoz menyusi va buyurtma API'siga chiqarilmaydi.
    .filter((p) => !hiddenNames.has(String(p.name).trim().toLowerCase()))

    .map((p) => ({
      id: p.id,
      category_id: p.category_id,
      category:
        p.category_name === "Extras" ? "Qo‘shimchalar" : p.category_name,
      name: p.name,
      description: p.description,
      ingredients: p.ingredients,
      stop_until: p.stop_until,
      image: imageUrl(p.image_path),
      sample: !!p.sample,
      is_available:
        !!p.is_available || (p.stop_until > 0 && p.stop_until <= Date.now()), // false => "Tugagan"
      is_featured: !!p.is_featured,
      discount_percent: p.discount_percent,
      sizes: sizesByProduct.get(p.id) || [],
    }));

  const bundles = new Map(
    active.filter((p) => p.bundle).map((p) => [p.id, JSON.parse(p.bundle)]),
  );
  const variants = new Map(
    products
      .filter((p) => !bundles.has(p.id))
      .flatMap((p) => p.sizes.map((s) => [s.id, { p, s }])),
  );
  const windows = [];
  products = products.filter((p) => {
    const bundle = bundles.get(p.id);
    if (!bundle) return true;
    const start = Date.parse(bundle.from),
      end = Date.parse(bundle.to);
    windows.push(start, end);
    if (start > Date.now() || end <= Date.now()) return false;
    let original = 0;
    const names = [];
    for (const x of bundle.parts) {
      const part = variants.get(x.sizeId);
      if (!part || !part.s.price) return false;
      if (!part.p.is_available) p.is_available = false;
      original += part.s.price * x.qty;
      names.push(x.qty + " × " + part.p.name + " · " + part.s.label);
    }
    p.original = original;
    p.components = names.join(", ");
    p.ingredients = p.components;
    return true;
  });
  const usedCategoryIds = new Set(products.map((p) => p.category_id));
  const categories = groups
    .filter((c) => usedCategoryIds.has(c.id))
    .map((c) => ({
      id: c.id,
      name: c.name === "Extras" ? "Qo‘shimchalar" : c.name,
      emoji: c.emoji,
    }));

  return {
    restaurant: await require("./settings").current(Date.now(), config),
    categories,
    products,
    campaigns: publicCampaigns(campaigns),
    nextCampaign:
      campaigns
        .flatMap((p) => [
          Date.parse(p.starts_at || p.valid_from),
          Date.parse(p.expires_at || p.valid_until),
        ])
        .concat(windows)
        .filter((t) => t > Date.now())
        .sort((a, b) => a - b)[0] || null,
    popular: popular.map((r) => r.id),
  };
}

/**
 * Promokodni tekshiradi (savatdagi ko'rsatma uchun). Haqiqiy chegirma buyurtma yaratilganda
 * (2-bosqich) serverda qayta hisoblanadi — bu yerdagi natijaga ishonilmaydi.
 */
function parseIds(value) {
  try {
    const list = JSON.parse(value || "[]");
    return Array.isArray(list) ? list.map(Number).filter(Number.isInteger) : [];
  } catch {
    return [];
  }
}
function promoStatus(p) {
  const now = Date.now();
  if (p.archived) return "archived";
  if (p.paused || !p.is_active) return "paused";
  if (Date.parse(p.starts_at || p.valid_from) > now) return "scheduled";
  if (Date.parse(p.expires_at || p.valid_until) <= now) return "expired";
  if (p.max_uses && p.used_count >= p.max_uses) return "limit";
  return "active";
}
async function checkPromo(rawCode, context = {}) {
  const code = String(rawCode || "")
    .trim()
    .toUpperCase();
  const fail = (message) => ({ ok: false, message });

  if (!/^[A-Z0-9_-]{1,24}$/.test(code))
    return fail("Promokod noto‘g‘ri formatda");
  const p = context.row || (await db.findPromoByCode(code));
  if (
    !p ||
    promoStatus(p) === "archived" ||
    (!p.public_announcement && promoStatus(p) !== "active")
  )
    return fail("Bunday promokod topilmadi");
  const status = promoStatus(p);
  if (status === "paused") return fail("Promokod vaqtincha to‘xtatilgan");
  if (status === "scheduled") return fail("Promokod hali boshlanmagan");
  if (status === "expired") return fail("Promokod muddati tugagan");
  if (status === "limit") return fail("Promokod limiti tugagan");

  if (context.customerKey) {
    const used = context.usage
      ? context.usage.get(p.id) || 0
      : (
          await db.db
            .prepare(
              "SELECT count(*) n FROM promo_redemptions r JOIN orders o ON r.order_id=o.id WHERE o.status<>'cancelled' AND r.promo_id=? AND (r.customer_key=? OR o.phone=?)",
            )
            .get(p.id, context.customerKey, context.phone || "")
        ).n;
    if (used >= 1)
      return fail(
        "Bu promokoddan ushbu telefon raqami yoki akkaunt orqali avval foydalanilgan",
      );
  }
  const productIds = parseIds(p.scope_product_ids);
  const categoryIds = parseIds(p.scope_category_ids);
  const eligibleIds = (context.products || [])
    .filter(
      (product) =>
        (!productIds.length || productIds.includes(product.id)) &&
        (!categoryIds.length || categoryIds.includes(product.category_id)),
    )
    .map((p) => p.id);
  if (context.items && context.products) {
    if (!context.items.some((item) => eligibleIds.includes(item.id)))
      return fail("Bu promokod tanlangan taomlar uchun amal qilmaydi");
  }

  return {
    ok: true,
    promo: {
      revision: p.revision || 0,
      code: p.code,
      productIds,
      categoryIds,
      eligibleIds,
      value: p.value,
      max_discount: p.max_discount || 0,
      type: p.type,
      min_subtotal: p.min_subtotal,
      starts_at: p.starts_at,
      expires_at: p.expires_at || p.valid_until,
      label:
        p.type === "percent"
          ? `${p.value}% chegirma`
          : p.type === "fixed"
            ? `${Number(p.value).toLocaleString("ru-RU")} so‘m chegirma`
            : "Bepul yetkazib berish",
    },
  };
}

function publicCampaigns(rows) {
  return rows
    .filter((p) => promoStatus(p) === "active")
    .map((p) => ({
      ...p,
      productIds: parseIds(p.scope_product_ids),
      categoryIds: parseIds(p.scope_category_ids),
      status: "active",
      per_customer_limit: 1,
      expires_at: p.expires_at || p.valid_until,
      max_discount: p.max_discount || 0,
    }));
}

module.exports = {
  buildMenu,
  checkPromo,
  imageUrl,
  publicCampaigns,
  promoStatus,
  parseIds,
};
