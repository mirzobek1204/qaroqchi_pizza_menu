const U = (id) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=900&q=85`;

// [kategoriya, nomi, tavsif, rasm, [[o'lcham, narx], ...], mashhurmi, chegirma %]
const PRODUCTS = [
  [
    "Pitsa",
    "Margarita",
    "Pishloq, pomidor va rayhon",
    U("1579751626657-72bc17010498"),
    [
      ["28 sm", 55000],
      ["32 sm", 65000],
      ["45 sm", 85000],
    ],
    true,
    20,
  ],
  [
    "Pitsa",
    "Pepperoni",
    "Pepperoni va eritilgan pishloq",
    U("1628840042765-356cda07504e"),
    [
      ["28 sm", 65000],
      ["32 sm", 75000],
      ["45 sm", 95000],
    ],
    true,
    0,
  ],
  [
    "Pitsa",
    "Tovuq go‘shti bilan",
    "Tovuq, pishloq va maxsus sous",
    U("1593560708920-61dd98c46a4e"),
    [
      ["28 sm", 60000],
      ["32 sm", 70000],
      ["45 sm", 90000],
    ],
    true,
    0,
  ],
  [
    "Pitsa",
    "Qaroqchi Max",
    "Ko‘p masalliqli maxsus pitsa",
    U("1513104890138-7c749659a591"),
    [
      ["28 sm", 70000],
      ["32 sm", 80000],
      ["45 sm", 105000],
    ],
    true,
    15,
  ],
  [
    "Doner",
    "Go‘shtli doner",
    "Go‘sht, sabzavot va maxsus sous",
    U("1529006557810-274b9b2fc783"),
    [["Oddiy", 35000]],
    false,
    0,
  ],
  [
    "Doner",
    "Tovuqli doner",
    "Tovuq go‘shti va yangi sabzavotlar",
    U("1561651823-34feb02250e4"),
    [["Oddiy", 30000]],
    false,
    0,
  ],
  [
    "Burger",
    "Klassik burger",
    "Kotlet, pishloq va yangi sabzavotlar",
    U("1568901346375-23c9450c58cd"),
    [["Oddiy", 40000]],
    false,
    10,
  ],
  [
    "Burger",
    "Cheeseburger",
    "Pishloqli burger va maxsus sous",
    U("1550547660-d9450f859349"),
    [["Oddiy", 45000]],
    false,
    0,
  ],
  [
    "Extras",
    "Kartoshka fri",
    "Qarsildoq kartoshka fri",
    U("1573080496219-bb080dd4f877"),
    [["Oddiy", 18000]],
    false,
    0,
  ],
  [
    "Extras",
    "Tovuq naggets",
    "Yengil va qarsildoq gazak",
    U("1562967914-608f82629710"),
    [["6 dona", 25000]],
    false,
    0,
  ],
  [
    "Ichimliklar",
    "Cola",
    "Sovuq ichimlik",
    U("1629203851122-3726ecdf080e"),
    [
      ["0.5 l", 10000],
      ["1 l", 15000],
    ],
    false,
    0,
  ],
  [
    "Ichimliklar",
    "Limonad",
    "Salqin ichimlik",
    U("1513558161293-cdaf765edfd4"),
    [["0.5 l", 12000]],
    false,
    0,
  ],
];

if (require.main === module) {
  require("dotenv").config();
  if (process.env.DATABASE_URL)
    throw Error("Use npm run db:migrate for PostgreSQL");
  require("./migrate")();
  console.log("Menyu tayyor");
}
module.exports.samples = PRODUCTS;
