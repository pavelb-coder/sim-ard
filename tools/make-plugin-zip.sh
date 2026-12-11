#!/bin/sh
# Собирает ZIP-архив плагина в том виде, в каком его ждёт Moodle:
#   robosim/version.php  …  robosim/simulator/…
# то есть ровно один корневой каталог и version.php на втором уровне.
#
#   ./tools/make-plugin-zip.sh                    архив из mod/robosim этой ветки
#   ./tools/make-plugin-zip.sh /путь/robosim       архив из своей копии плагина
#   ./tools/make-plugin-zip.sh /путь/robosim out.zip
set -e

here=$(cd "$(dirname "$0")/.." && pwd)
src=${1:-$here/mod/robosim}
out=${2:-$here/releases/mod_robosim-$(sed -n "s/.*release *= *'\([0-9][0-9.]*\).*/\1/p" "$src/version.php" | head -1).zip}

if [ ! -f "$src/version.php" ]; then
  echo "Не нахожу $src/version.php — укажите каталог самого плагина (внутри должен быть version.php)." >&2
  exit 1
fi

mkdir -p "$(dirname "$out")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

# Копируем только нужное и без мусора: .git, __MACOSX, .DS_Store и старые архивы
cp -a "$src" "$tmp/robosim"
rm -rf "$tmp/robosim/.git" "$tmp/robosim/__MACOSX"
find "$tmp/robosim" -name '.DS_Store' -delete 2>/dev/null || true
find "$tmp/robosim" -name '*.zip' -delete 2>/dev/null || true

rm -f "$out"
(cd "$tmp" && zip -qr "$out" robosim)

echo "✓ архив: $out"
php "$here/tools/check-plugin-zip.php" "$out" || {
  echo "Архив собран, но проверку не прошёл — смотрите сообщения выше." >&2
  exit 1
}
