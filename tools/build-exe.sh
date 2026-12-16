#!/usr/bin/env bash
# Сборка портативного .exe (Windows x64) из server.js + страниц симулятора.
#
#   ./tools/build-exe.sh                Windows x64 → release/robosim-server.exe
#   ./tools/build-exe.sh linux-x64      то же для Linux (проверка на месте)
#
# Один файл, ничего ставить не нужно: node внутри. Рядом с exe можно положить папку
# robosim/ с index.html — тогда сервер отдаст её (правки видны сразу), иначе страницы
# берутся из снапшота внутри exe. Нужен Node.js 18+ и интернет при первой сборке
# (pkg скачивает базовый бинарник Node для целевой платформы, ~45 МБ, кэшируется).
set -euo pipefail
cd "$(dirname "$0")/.."

TARGET="${1:-win-x64}"
case "$TARGET" in
  win-x64|win32-x64|windows) NODE_TARGET="node18-win-x64"; NAME="robosim-server.exe" ;;
  linux-x64|linux)          NODE_TARGET="node18-linux-x64"; NAME="robosim-server" ;;
  macos-x64|mac)            NODE_TARGET="node18-macos-x64"; NAME="robosim-server" ;;
  *) echo "Неизвестная платформа: $TARGET (win-x64 | linux-x64 | macos-x64)" >&2; exit 1 ;;
esac

mkdir -p release

if [ ! -d node_modules/pkg ]; then
  echo "→ ставлю pkg (devDependency)…"
  npm install --no-audit --no-fund
fi

echo "→ собираю $NAME ($NODE_TARGET)…"
npx --yes pkg . --targets "$NODE_TARGET" --output "release/$NAME" --compress GZip

SIZE=$(du -h "release/$NAME" | cut -f1)
echo "✓ release/$NAME — $SIZE"
echo "  Проверка: release/$NAME --help"

# подсказка для проверки портативной сборки
if [ "$NAME" = "robosim-server.exe" ]; then
  echo "  Windows: двойной клик по release/$NAME → http://localhost:8080"
fi
