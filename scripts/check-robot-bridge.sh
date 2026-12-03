#!/usr/bin/env bash
# Compila a ponte do robô contra o SDK oficial da FTC e testa com um robô falso.
# Uso: scripts/check-robot-bridge.sh   (precisa de Java 8+ e Node 22+)
set -euo pipefail

SDK_VERSION="${FTC_SDK_VERSION:-12.0.0}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="${RUNNER_TEMP:-${TMPDIR:-/tmp}}/ironlab-ftc-sdk-$SDK_VERSION"
MAVEN="https://repo1.maven.org/maven2"

mkdir -p "$WORK/libs" "$WORK/out" "$WORK/test"
for lib in RobotCore Hardware FtcCommon RobotServer Inspection Blocks OnBotJava Vision; do
  if [ ! -f "$WORK/libs/$lib.jar" ]; then
    curl -sSfL -o "$WORK/$lib.aar" "$MAVEN/org/firstinspires/ftc/$lib/$SDK_VERSION/$lib-$SDK_VERSION.aar"
    unzip -q -o -p "$WORK/$lib.aar" classes.jar > "$WORK/libs/$lib.jar"
  fi
done
if [ ! -f "$WORK/libs/android.jar" ]; then
  curl -sSfL -o "$WORK/libs/android.jar" "$MAVEN/com/google/android/android/4.1.1.4/android-4.1.1.4.jar"
fi

CP="$(ls "$WORK"/libs/*.jar | tr '\n' ':')"
echo "Compilando a ponte contra o FTC SDK $SDK_VERSION…"
javac --release 8 -Xlint:all,-options -Werror -encoding UTF-8 -cp "$CP" -d "$WORK/out" "$ROOT"/robot/ftc/*.java
javac -encoding UTF-8 -cp "$CP$WORK/out" -d "$WORK/test" "$ROOT/robot/test/PonteTeste.java"

echo "Testando com um robô falso…"
java -Dstdout.encoding=UTF-8 -cp "$CP$WORK/out:$WORK/test" PonteTeste "$WORK/payload.json"
node --experimental-strip-types --no-warnings "$ROOT/robot/test/parse-payload.mts" "$WORK/payload.json"
