#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${ANDROID_JAR:?set Android 35 android.jar path}" "${BUILD_TOOLS:?set Android build-tools directory}" "${KEYSTORE:?set signing file}" "${PASS_FILE:?set private password file}"
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
mkdir -p "$out/classes" "$out/res/drawable-nodpi" "$out/res/mipmap-nodpi"
cp -R android/res/. "$out/res/"
cp public/assets/icon-512.png "$out/res/drawable-nodpi/pizza.png"
cp public/assets/icon-192.png "$out/res/mipmap-nodpi/logo.png"
"$BUILD_TOOLS/aapt2" compile --dir "$out/res" -o "$out/res.zip"
mkdir -p "$out/assets/shop/assets"
cp public/{index.html,shop.css,checkout.css,base.css,shop.js,common.js,maps.js,address.js} "$out/assets/shop/"
cp -R public/assets/{banner.webp,leaflet,small,food,logo.webp,icons.svg,*.woff2,*.txt} "$out/assets/shop/assets/"
sed -i '/src="\/pwa.js"/s/.*//; /rel="manifest"/s/.*//' "$out/assets/shop/index.html"
"$BUILD_TOOLS/aapt2" link -A "$out/assets" --manifest android/AndroidManifest.xml -I "$ANDROID_JAR" -o "$out/unsigned.apk" "$out/res.zip"
if [ -n "${ECJ:-}" ]; then
 java -jar "$ECJ" -proc:none -warn:none -1.8 -bootclasspath "$ANDROID_JAR:$BUILD_TOOLS/core-lambda-stubs.jar" -d "$out/classes" android/src/*.java
else
 javac -source 8 -target 8 -bootclasspath "$ANDROID_JAR:$BUILD_TOOLS/core-lambda-stubs.jar" -d "$out/classes" android/src/*.java
fi
"$BUILD_TOOLS/d8" --min-api 24 --lib "$ANDROID_JAR" --output "$out" "$out"/classes/com/qaroqchipizza/app/*.class
(cd "$out" && zip -q unsigned.apk classes.dex)
"$BUILD_TOOLS/zipalign" -f 4 "$out/unsigned.apk" "$out/aligned.apk"
apk="${APK_OUTPUT:-Qaroqchi-Pizza-v2.0.3.apk}"
expected=$(tr -d '\r\n' < android/signing-certificate.sha256)
[[ "$expected" == "20d5df839a61aae6ddd768c0e024bb154f5cd0922f19ad5dd64dee878587959b" ]]
actual=$(keytool -exportcert -keystore "$KEYSTORE" -storetype PKCS12 -storepass:file "$PASS_FILE" -alias qaroqchi | sha256sum | cut -d' ' -f1)
[[ "$actual" == "$expected" ]]
[[ ! -e "$apk" ]] || { echo "Refusing to overwrite APK" >&2; exit 1; }
signed="$out/signed.apk"
"$BUILD_TOOLS/apksigner" sign --ks "$KEYSTORE" --ks-pass "file:$PASS_FILE" --ks-key-alias qaroqchi --v4-signing-enabled false --out "$signed" "$out/aligned.apk"
"$BUILD_TOOLS/apksigner" verify --verbose --print-certs "$signed" | tee "$out/signing.txt"
grep -Fq "Signer #1 certificate SHA-256 digest: $expected" "$out/signing.txt"
grep -Fq 'Verified using v2 scheme (APK Signature Scheme v2): true' "$out/signing.txt"
"$BUILD_TOOLS/zipalign" -c 4 "$signed"
"$BUILD_TOOLS/aapt" dump badging "$signed" | grep -F "name='com.qaroqchipizza.app' versionCode='7' versionName='2.0.3'"
cp -n "$signed" "$apk"
"$BUILD_TOOLS/aapt" dump badging "$apk" | head -12 || true
sha256sum "$apk"
