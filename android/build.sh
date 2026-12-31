#!/bin/bash
# สร้าง CoopOne_<รุ่น>.apk โดยไม่ใช้ Android Studio
# ต้องมี: JDK 17+, apt install aapt apksigner zipalign dalvik-exchange
# ใช้: KEYSTORE=/path/coopone.jks KEYPASS_FILE=/path/pass.txt android/build.sh <โฟลเดอร์ปลายทาง>
# ต้องใช้ keystore เดิมทุกครั้ง ไม่เช่นนั้นมือถือจะอัปเดตทับไม่ได้ (ห้ามใส่ keystore ใน repo)
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); root=$(dirname "$here"); out=${1:-$here/build}
: "${KEYSTORE:?}" "${KEYPASS_FILE:?}"
w=$(mktemp -d); trap 'rm -rf "$w"' EXIT; mkdir -p "$out" "$w"/{cls,assets/www,gen}
sdk=${ANDROID_JAR:-$HOME/.cache/coopone/android-all-14.jar}
if [ ! -f "$sdk" ]; then mkdir -p "$(dirname "$sdk")"; curl -fsSL -o "$sdk" https://repo1.maven.org/maven2/org/robolectric/android-all/14-robolectric-10818077/android-all-14-robolectric-10818077.jar; fi
ver=$(sed -n "s/^const APP_VERSION = '\(.*\)';.*/\1/p" "$root/app.js"); IFS=. read -r a b c <<<"$ver"
(cd "$root" && cp -r index.html app.js styles.css manifest.webmanifest icon.svg icon-192.png icon-512.png fonts lib "$w/assets/www/")
aapt2 compile --dir "$here/res" -o "$w/res.zip"
aapt2 link -o "$w/base.apk" -I "$sdk" --manifest "$here/AndroidManifest.xml" -A "$w/assets" --min-sdk-version 26 --target-sdk-version 34 \
  --version-code $((a * 10000 + b * 100 + c)) --version-name "$ver" "$w/res.zip"
javac -nowarn -Xlint:-options --release 8 -classpath "$sdk" -encoding UTF-8 -d "$w/cls" "$here"/src/th/coopone/app/*.java
dalvik-exchange --dex --min-sdk-version=26 --output="$w/classes.dex" "$w/cls"
(cd "$w" && zip -qj base.apk classes.dex)
zipalign -f 4 "$w/base.apk" "$w/al.apk"
apksigner sign --ks "$KEYSTORE" --ks-pass "file:$KEYPASS_FILE" --out "$out/CoopOne_$ver.apk" "$w/al.apk"
rm -f "$out/CoopOne_$ver.apk.idsig"; apksigner verify --min-sdk-version 26 "$out/CoopOne_$ver.apk"
echo "$out/CoopOne_$ver.apk"
