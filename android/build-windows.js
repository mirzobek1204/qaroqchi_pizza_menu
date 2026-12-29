"use strict";
// Build with the installed Android SDK. No debug or replacement keys.
const { execFileSync } = require("node:child_process");
const fs = require("node:fs"),
  path = require("node:path"),
  { createHash } = require("node:crypto");
const { zipSync, unzipSync } = require("fflate");
const { JAVA_HOME, ANDROID_JAR, BUILD_TOOLS, KEYSTORE, PASS_FILE } =
  process.env;
const inspect = process.argv.includes("--unsigned");
if (
  !JAVA_HOME ||
  !ANDROID_JAR ||
  !BUILD_TOOLS ||
  (!inspect && (!KEYSTORE || !PASS_FILE))
)
  throw Error(
    "Set JAVA_HOME, ANDROID_JAR, BUILD_TOOLS, KEYSTORE and PASS_FILE",
  );
process.chdir(path.join(__dirname, ".."));
fs.mkdirSync("qa", { recursive: true });
const out = fs.mkdtempSync(path.resolve("qa", "android-"));
const temp = (f) => path.join(out, f),
  sdk = (f) => path.join(BUILD_TOOLS, f);
const run = (cmd, ...args) =>
  execFileSync(cmd, args, {
    windowsHide: true,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });
const java = (jar, ...args) =>
  run(
    path.join(JAVA_HOME, "bin/java.exe"),
    "-jar",
    sdk("lib/" + jar + ".jar"),
    ...args,
  );
for (const d of [
  "res/drawable-nodpi",
  "res/mipmap-nodpi",
  "classes",
  "assets/shop/assets",
])
  fs.mkdirSync(temp(d), { recursive: true });
fs.cpSync("android/res", temp("res"), { recursive: true });
for (const [size, f] of [
  [512, "drawable-nodpi/pizza"],
  [192, "mipmap-nodpi/logo"],
])
  fs.copyFileSync(
    "public/assets/icon-" + size + ".png",
    temp("res/" + f + ".png"),
  );
const shop = temp("assets/shop");
const html = fs
  .readFileSync("public/index.html", "utf8")
  .replace(/^.*(?:src="\/pwa.js"|rel="manifest").*$/gm, "");
fs.writeFileSync(path.join(shop, "index.html"), html);
for (const file of [
  "base.css",
  "shop.css",
  "checkout.css",
  "shop.js",
  "common.js",
  "maps.js",
  "address.js",
])
  fs.copyFileSync("public/" + file, path.join(shop, file));
for (const file of fs
  .readdirSync("public/assets")
  .filter((f) =>
    /^(food|small|leaflet|banner.webp|logo.webp|icons.svg)$|\.(woff2|txt)$/.test(
      f,
    ),
  ))
  fs.cpSync("public/assets/" + file, path.join(shop, "assets", file), {
    recursive: true,
  });
run(sdk("aapt2.exe"), "compile", "--dir", temp("res"), "-o", temp("res.zip"));
run(
  sdk("aapt2.exe"),
  "link",
  "-A",
  temp("assets"),
  "--manifest",
  "android/AndroidManifest.xml",
  "-I",
  ANDROID_JAR,
  "-o",
  temp("raw.apk"),
  temp("res.zip"),
);
run(
  path.join(JAVA_HOME, "bin/javac.exe"),
  "-encoding",
  "UTF-8",
  "-source",
  "8",
  "-target",
  "8",
  "-bootclasspath",
  ANDROID_JAR + ";" + sdk("core-lambda-stubs.jar"),
  "-d",
  temp("classes"),
  ...fs
    .readdirSync("android/src")
    .filter((f) => f.endsWith(".java"))
    .map((f) => "android/src/" + f),
);
const classes = temp("classes/com/qaroqchipizza/app");
run(
  path.join(JAVA_HOME, "bin/java.exe"),
  "-cp",
  sdk("lib/d8.jar"),
  "com.android.tools.r8.D8",
  "--min-api",
  "24",
  "--lib",
  ANDROID_JAR,
  "--output",
  out,
  ...fs
    .readdirSync(classes)
    .filter((f) => f.endsWith(".class"))
    .map((f) => path.join(classes, f)),
);
// Windows aapt2 may emit backslashes. AssetManager uses slash-separated paths.
const files = Object.create(null);
for (const [entry, bytes] of Object.entries(
  unzipSync(fs.readFileSync(temp("raw.apk"))),
)) {
  const key = entry.replaceAll("\\", "/");
  if (Object.hasOwn(files, key)) throw Error("Duplicate archive entry " + key);
  files[key] = bytes;
}
for (const name of fs.readdirSync(shop, { recursive: true })) {
  const source = path.join(shop, name);
  if (!fs.statSync(source).isFile()) continue;
  const key = "assets/shop/" + name.replaceAll("\\", "/");
  if (!files[key] || !fs.readFileSync(source).equals(files[key]))
    throw Error("APK content mismatch " + key);
}
files["classes.dex"] = fs.readFileSync(temp("classes.dex"));
files["resources.arsc"] = [files["resources.arsc"], { level: 0 }];
fs.writeFileSync(temp("classes.apk"), zipSync(files));
const aligned = temp("unsigned.apk");
run(sdk("zipalign.exe"), "-f", "4", temp("classes.apk"), aligned);
const badging = run(sdk("aapt.exe"), "dump", "badging", aligned).split("\n")[0];
console.log(badging);
if (
  !badging.includes(
    "name='com.qaroqchipizza.app' versionCode='7' versionName='2.0.3'",
  )
)
  throw Error("Invalid package");
if (inspect) {
  console.log(
    "UNSIGNED inspection only",
    aligned,
    fs.statSync(aligned).size,
    createHash("sha256").update(fs.readFileSync(aligned)).digest("hex"),
  );
  process.exit(0);
}
const expected=fs.readFileSync("android/signing-certificate.sha256","utf8").trim();
if(expected!=="20d5df839a61aae6ddd768c0e024bb154f5cd0922f19ad5dd64dee878587959b")throw Error("Unexpected signing pin");
const certificate=execFileSync(path.join(JAVA_HOME,"bin/keytool.exe"),["-exportcert","-keystore",KEYSTORE,"-storetype","PKCS12","-storepass:file",PASS_FILE,"-alias","qaroqchi"],{windowsHide:true,stdio:["ignore","pipe","ignore"]});
if(createHash("sha256").update(certificate).digest("hex")!==expected)throw Error("Signing identity mismatch");
const signed = temp("signed.apk");
java(
  "apksigner",
  "sign",
  "--ks",
  KEYSTORE,
  "--ks-pass",
  "file:" + PASS_FILE,
  "--ks-key-alias",
  "qaroqchi",
  "--v4-signing-enabled",
  "false",
  "--out",
  signed,
  aligned,
);

if (!/^[a-f0-9]{64}$/.test(expected)) throw Error("Invalid pinned signer");
const check = java("apksigner", "verify", "--verbose", "--print-certs", signed);
if (
  !check.includes(
    "Signer #1 certificate SHA-256 digest: " + expected,
  ) ||
  !check.includes("Verified using v2 scheme (APK Signature Scheme v2): true")
)
  throw Error("Pinned V2.0.3 signing certificate required");
run(sdk("zipalign.exe"),"-c","4",signed);const dest = "Qaroqchi-Pizza-v2.0.3.apk";
fs.copyFileSync(signed, dest, fs.constants.COPYFILE_EXCL);
console.log(
  dest,
  fs.statSync(dest).size,
  createHash("sha256").update(fs.readFileSync(dest)).digest("hex"),
);
