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

function buildMenu() {
  const sizesByProduct = new Map();
  for (const z of db.listActiveProductSizes()) {
    if (!sizesByProduct.has(z.product_id)) sizesByProduct.set(z.product_id, []);
    sizesByProduct
      .get(z.product_id)
      .push({ id: z.id, label: z.label, price: z.price });
  }

  const hiddenNames = new Set([
    "coca-cola / fanta / sprite",
    "energetik ichimliklar",
  ]);
  const products = db
    .listActiveProducts()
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

  const usedCategoryIds = new Set(products.map((p) => p.category_id));
  const categories = db
    .listMenuCategories()
    .filter((c) => usedCategoryIds.has(c.id))
    .map((c) => ({
      id: c.id,
      name: c.name === "Extras" ? "Qo‘shimchalar" : c.name,
      emoji: c.emoji,
    }));

  return {
    restaurant: require("./settings").current(),
    categories,
    products,
    popular: db.db
      .prepare(
        "SELECT product_id id FROM order_items i JOIN orders o ON o.id=i.order_id WHERE o.status='done' GROUP BY product_id ORDER BY sum(qty) DESC LIMIT 6",
      )
      .all()
      .map((r) => r.id),
  };
}

/**
 * Promokodni tekshiradi (savatdagi ko'rsatma uchun). Haqiqiy chegirma buyurtma yaratilganda
 * (2-bosqich) serverda qayta hisoblanadi — bu yerdagi natijaga ishonilmaydi.
 */
function checkPromo(rawCode) {
  const code = String(rawCode || "")
    .trim()
    .toUpperCase();
  const fail = (message) => ({ ok: false, message });

  if (!/^[A-Z0-9_-]{1,24}$/.test(code))
    return fail("Promokod noto‘g‘ri formatda");
  const p = db.findPromoByCode(code);
  if (!p || !p.is_active) return fail("Bunday promokod topilmadi");

  const now = new Date().toISOString();
  if (p.valid_from && now < p.valid_from)
    return fail("Promokod hali boshlanmagan");
  if (p.valid_until && now > p.valid_until)
    return fail("Promokod muddati tugagan");
  if (p.max_uses != null && p.used_count >= p.max_uses)
    return fail("Promokod limiti tugagan");

  return {
    ok: true,
    promo: {
      code: p.code,
      type: p.type, // 'percent' | 'free_delivery'
      value: p.value,
      min_subtotal: p.min_subtotal,
      label:
        p.type === "percent" ? `${p.value}% chegirma` : "Bepul yetkazib berish",
    },
  };
}

module.exports = { buildMenu, checkPromo, imageUrl };
