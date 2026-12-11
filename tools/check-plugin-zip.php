<?php
/**
 * Проверка ZIP-архива плагина теми же правилами, что у Moodle.
 *
 *   php tools/check-plugin-zip.php mod_robosim-1.0.11.zip [версия Moodle]
 *
 * Moodle (admin/tool/installaddon) принимает архив только если:
 *   1) все файлы лежат в одном каталоге верхнего уровня (robosim/);
 *   2) version.php находится ровно на втором уровне (robosim/version.php);
 *   3) в version.php есть строка $plugin->component = 'mod_robosim';
 *   4) $plugin->requires не новее установленного Moodle.
 *
 * Скрипт печатает, что именно не так, и выходит с кодом 1 при ошибке.
 */

if (PHP_SAPI !== 'cli') {
    fwrite(STDERR, "Запускать из командной строки: php tools/check-plugin-zip.php <архив.zip>\n");
    exit(2);
}

$zipfile = $argv[1] ?? '';
$moodleversion = isset($argv[2]) ? (int) $argv[2] : null;

if ($zipfile === '' || !is_file($zipfile)) {
    fwrite(STDERR, "Не нахожу архив: {$zipfile}\n");
    fwrite(STDERR, "Пример: php tools/check-plugin-zip.php releases/mod_robosim-1.0.11.zip\n");
    exit(2);
}

if (!class_exists('ZipArchive')) {
    fwrite(STDERR, "Нужно расширение php-zip (sudo apt install php-zip).\n");
    exit(2);
}

$zip = new ZipArchive();
if ($zip->open($zipfile) !== true) {
    fwrite(STDERR, "✗ Архив не открывается — файл битый или недокачан.\n");
    exit(1);
}
echo "Архив: {$zipfile} (" . $zip->numFiles . " записей, " . round(filesize($zipfile) / 1024) . " КБ)\n";

$root = null;
$versionfile = null;
$outside = [];
for ($i = 0; $i < $zip->numFiles; $i++) {
    $name = $zip->getNameIndex($i);
    $parts = explode('/', $name);
    if ($root === null) {
        $root = $parts[0];
    }
    if ($parts[0] !== $root) {
        $outside[] = $name;
    }
    if (count($parts) === 2 && $parts[1] === 'version.php') {
        $versionfile = $name;
    }
}

$ok = true;
$macos = array_values(array_filter($outside, fn($n) => str_starts_with($n, '__MACOSX')));
if ($outside) {
    $ok = false;
    echo "✗ В архиве больше одного каталога верхнего уровня — Moodle такие не берёт.\n";
    echo '  лишние: ' . implode(', ', array_slice($outside, 0, 5)) . (count($outside) > 5 ? ' …' : '') . "\n";
}
if (!$versionfile) {
    $ok = false;
    echo "✗ Файл version.php не на втором уровне (нужно <плагин>/version.php).\n";
    echo "  Скорее всего это архив репозитория с GitHub: внутри sim-ard-moodle/mod/robosim/….\n";
    echo "  Качайте готовый архив: releases/mod_robosim-<версия>.zip\n";
}
if ($versionfile) {
    $code = $zip->getFromName($versionfile);
    echo "Каталог плагина: {$root}/\n";
    if (preg_match('#^\s*\$plugin->component\s*=\s*([\'"])(.+?_\..+?)\1#m', $code, $m)
        || preg_match('#^\s*\$plugin->component\s*=\s*([\'"])(.+?_.+?)\1\s*;#m', $code, $m)) {
        echo "Компонент: {$m[2]}\n";
    } else {
        $ok = false;
        echo "✗ В version.php нет строки \$plugin->component = 'тип_имя';\n";
    }
    foreach (['version', 'release', 'requires'] as $k) {
        if (preg_match('#\$plugin->' . $k . '\s*=\s*([\'"]?)([^\'";]+)\1\s*;#', $code, $mm)) {
            echo ucfirst($k) . ": " . trim($mm[2]) . "\n";
            if ($k === 'requires' && $moodleversion && (int) trim($mm[2]) > $moodleversion) {
                $ok = false;
                echo "✗ Плагину нужен Moodle новее вашего ({$moodleversion}).\n";
            }
        }
    }
    if (str_contains($code, 'MOODLE_INTERNAL')) {
        echo "Защита MOODLE_INTERNAL: есть\n";
    } else {
        echo "! В version.php нет строки defined('MOODLE_INTERNAL') || die();\n";
    }
}

$zip->close();

if ($macos && !$outside === false) {
    echo "! Внутри есть каталог __MACOSX — он не мешает, но лучше собирать архив без него.\n";
}

if ($ok) {
    echo "\n✓ Архив годится для «Установить плагин из ZIP» в Moodle.\n";
    exit(0);
}
echo "\n✗ Архив не подойдёт — правьте сборку (tools/release.sh).\n";
exit(1);
