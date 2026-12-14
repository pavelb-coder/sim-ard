/**
 * parts.js — каталог деталей: геометрия выводов и отрисовка (SVG).
 *
 * Платы (Uno / ESP32 / Pico) генерируются из таблицы boards.js одной и той
 * же рисовалкой. Остальные детали описаны по отдельности: размеры, выводы
 * (id, подпись, координаты, направление провода), render() и update().
 */

import { BOARDS } from './boards.js';
import { ARENA, TRACK, CAR, newPose } from './linecar.js';
import { renderBoardArt } from './board-art.js';
import {
  lead, resistorBody, ledLens, electrolyticCan, diodeBody, to92, to220, dipBody, pcbModule, shade,
} from './realism.js';

export const GRID = 10;

const pinLabelStyle = 'font:6px ui-monospace,monospace;fill:#cfe6ff;text-anchor:middle';

/**
 * Короткие подписи под деталями и префиксы позиционных обозначений.
 * Обозначения (R1, D2, A1) присваивает schematic.js по порядку деталей.
 */
export const SHORT_NAME = {
  led: 'светодиод', resistor: 'резистор', capacitor: 'конденсатор', electrolytic: 'электролит',
  inductor: 'катушка', button: 'кнопка', pot: 'потенциометр', servo: 'сервопривод',
  lcd1602: 'LCD 1602', lcd1602p: 'LCD 1602 (параллельный)', oled: 'OLED 128×64', buzzer: 'зуммер', ldr: 'фоторезистор',
  pir: 'PIR', dht11: 'DHT11', hcsr04: 'HC-SR04',
  diode: 'диод', npn: 'транзистор', rgbled: 'светодиод RGB', toggle: 'тумблер',
  battery9: 'батарейка 9 В', batteryAA: 'отсек 4×AA', psu: 'источник питания', scope: 'осциллограф',
  multimeter: 'мультиметр', logicprobe: 'логический пробник',
  ledBicolor: 'двухцветный светодиод', ledBar: 'линейка светодиодов', traffic: 'светофор',
  pnp: 'транзистор PNP', mosfet: 'MOSFET', tip120: 'Дарлингтон TIP120',
  l298n: 'драйвер L298N', dcmotor: 'мотор постоянного тока', keypad: 'клавиатура 4×4',
  ws2812: 'лента WS2812', ws2812m: 'матрица WS2812', ws2812r: 'кольцо WS2812',
  ws2812s: 'светодиод WS2812',
  linecar: 'робот-тележка (по линии)',
  sr595: 'сдвиговый регистр 74HC595', sr165: 'сдвиговый регистр 74HC165',
  seg7: 'индикатор', relay: 'реле', joystick: 'джойстик', stepper28byj: 'шаговый двигатель',
  uno: 'Arduino Uno', esp32: 'ESP32 DevKit V1', pico: 'Raspberry Pi Pico', rpi5: 'Raspberry Pi 5',
  nano: 'Arduino Nano', promini: 'Arduino Pro Mini', leonardo: 'Arduino Leonardo', mega: 'Arduino Mega 2560',
  usbcable: 'USB-кабель',
  mpu6050: 'MPU-6050', bmp280: 'BMP280', ds18b20: 'DS18B20', bh1750: 'BH1750',
  mq2: 'датчик газа', soil: 'влажность почвы', sound: 'датчик звука',
  acs712: 'датчик тока', reed: 'геркон', encoder: 'энкодер KY-040',
  rtc: 'часы DS3231', max7219: 'матрица MAX7219',
};

export const REF_PREFIX = {
  led: 'D', resistor: 'R', capacitor: 'C', electrolytic: 'C', inductor: 'L', button: 'S',
  pot: 'RV', servo: 'M', lcd1602: 'LCD', lcd1602p: 'LCD', oled: 'DS', buzzer: 'BZ', ldr: 'R', pir: 'PIR',
  dht11: 'DHT', hcsr04: 'SR', uno: 'A', esp32: 'A', pico: 'A', rpi5: 'A',
  diode: 'VD', npn: 'VT', rgbled: 'D', toggle: 'S', seg7: 'HG', relay: 'K', joystick: 'RV', stepper28byj: 'M',
  battery9: 'GB', batteryAA: 'GB', psu: 'G', scope: 'OS', multimeter: 'PA', logicprobe: 'PL',
  ledBicolor: 'D', ledBar: 'HL', traffic: 'HL', pnp: 'VT', mosfet: 'VT', tip120: 'VT',
  usbcable: 'X',
  mpu6050: 'MPU', bmp280: 'BMP', ds18b20: 'T', bh1750: 'LX', mq2: 'GAS', soil: 'SM', sound: 'MIC',
  l298n: 'DA', dcmotor: 'M', keypad: 'SB', sr595: 'DD', sr165: 'DD',
  ws2812: 'D', ws2812m: 'D', ws2812r: 'D', ws2812s: 'D', linecar: 'RB',
  acs712: 'ACS', reed: 'SF', encoder: 'ENC', rtc: 'DS', max7219: 'HG',
  nano: 'A', promini: 'A', leonardo: 'A', mega: 'A',
};

/** Вид сгоревшей детали: копоть, дым и перечёркнутая метка сверху. */
function burnMark(comp, w, h) {
  if (!comp.props?.burned) return '';
  // копоть по размеру детали, но не шире корпуса: у платы пятно не должно
  // закрывать всю плату целиком
  const rx = Math.min(34, Math.max(7, w * 0.26)), ry = Math.min(26, Math.max(5, h * 0.26));
  return `<g class="burn" pointer-events="none">
     <ellipse cx="0" cy="0" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" fill="#0b0806" opacity=".62"/>
     <ellipse cx="${(-rx * 0.25).toFixed(1)}" cy="${(-ry * 0.2).toFixed(1)}" rx="${(rx * 0.5).toFixed(1)}" ry="${(ry * 0.5).toFixed(1)}" fill="#1d1310" opacity=".75"/>
     <path class="burn-smoke" d="M ${(-rx * 0.4).toFixed(1)} ${(-ry * 0.6).toFixed(1)} q 5 -7 0 -14 q -4 -6 2 -11"
           stroke="#8d949a" stroke-width="1.7" fill="none" stroke-linecap="round" opacity=".55"/>
     <path class="burn-smoke burn-smoke2" d="M ${(rx * 0.35).toFixed(1)} ${(-ry * 0.5).toFixed(1)} q -5 -6 1 -12 q 5 -6 -1 -10"
           stroke="#8d949a" stroke-width="1.4" fill="none" stroke-linecap="round" opacity=".4"/>
     <g transform="translate(${(w / 2 - 6).toFixed(1)} ${(-h / 2 + 5).toFixed(1)})">
       <circle r="6" fill="#2a0d0d" stroke="#c0392b" stroke-width="1"/>
       <path d="M -2.6 -2.6 L 2.6 2.6 M 2.6 -2.6 L -2.6 2.6" stroke="#ff6b5e" stroke-width="1.3" stroke-linecap="round"/>
     </g>
   </g>`;
}

/** Подпись под деталью: «R1 · резистор», «A1 · Arduino Uno». */
function partLabel(comp, type) {
  const name = SHORT_NAME[type] || comp.__def?.name || type;
  return comp.ref ? `${comp.ref} · ${name}` : name;
}

/** Дорожка ползунка у датчика: тянется мышью влево-вправо, значение — в props. */
const sensorKnob = (cx, cy, alpha, w = 42, key = '') => `
  <rect x="${cx - w / 2}" y="${cy}" width="${w}" height="4" rx="2" fill="#0b161d" stroke="#2a3d4a" stroke-width=".6"/>
  <rect x="${cx - w / 2}" y="${cy}" width="${Math.max(2, w * alpha)}" height="4" rx="2" fill="#37b6ff" opacity=".8"/>
  <circle cx="${cx - w / 2 + w * alpha}" cy="${cy + 2}" r="3.2" fill="#d6e6f5" stroke="#0b1218" stroke-width=".7"/>
  <rect data-role="knob"${key ? ` data-knob="${key}"` : ''} x="${cx - w / 2 - 3}" y="${cy - 5}" width="${w + 6}" height="14"
        fill="transparent" style="cursor:ew-resize"/>`;

/* ---------------------------------------------------------- номиналы ----
 * Ёмкость (и индуктивность) школьник вводит как на детали: «100н», «0,1 мкФ»,
 * «10u», «4700 пФ». Здесь — разбор такой строки в фарады и обратная запись
 * «по-человечески», чтобы подпись на детали и подсказка в окне совпадали.
 */
const numRu = (v, digits = 2) => String(Number(v.toFixed(digits))).replace('.', ',');

/** Фарады словами: 1e-7 → «100 нФ», 4.7e-6 → «4,7 мкФ», 1e-3 → «1 мФ». */
export function fmtFarads(farads) {
  const f = Number(farads);
  if (!Number.isFinite(f) || f <= 0) return '—';
  const uf = f * 1e6;
  if (uf >= 1000) return `${numRu(uf / 1000)} мФ`;
  if (uf >= 1) return `${numRu(uf)} мкФ`;
  const nf = f * 1e9;
  if (nf >= 1) return `${numRu(nf)} нФ`;
  return `${numRu(f * 1e12, 0)} пФ`;
}

// длинные единицы проверяем раньше коротких: «мкФ» не должно стать «мФ»
const FARAD_UNITS = [
  ['мкф', 1e-6], ['µf', 1e-6], ['μf', 1e-6], ['uf', 1e-6], ['мк', 1e-6], ['mc', 1e-6], ['u', 1e-6],
  ['нф', 1e-9], ['nf', 1e-9], ['н', 1e-9], ['n', 1e-9],
  ['пф', 1e-12], ['pf', 1e-12], ['п', 1e-12], ['p', 1e-12],
  ['мф', 1e-3], ['mf', 1e-3],
  ['ф', 1], ['f', 1],
];
// у катушки свои приставки: мкГн, мГн, Гн
const HENRY_UNITS = [
  ['мкгн', 1e-6], ['µh', 1e-6], ['μh', 1e-6], ['uh', 1e-6], ['мк', 1e-6], ['u', 1e-6],
  ['мгн', 1e-3], ['mh', 1e-3], ['м', 1e-3], ['m', 1e-3],
  ['гн', 1], ['н', 1], ['h', 1],
];

/**
 * Разбор номинала из строки. Без единицы число считается в микрофарадах —
 * именно так подписаны детали в наборе («470» → 470 мкФ).
 * Возвращает NaN, если строку не понять.
 */
export function parseFarads(input, { def = 1e-6, min = 1e-12, max = 0.1, units = FARAD_UNITS } = {}) {
  if (typeof input === 'number') return clampNominal(input, min, max);
  const raw = String(input ?? '').trim().toLowerCase().replace(/\s+/g, '').replace(',', '.');
  const m = /^([-+]?\d*\.?\d+(?:e[-+]?\d+)?)\s*([a-zа-яёµμ]*)$/.exec(raw);
  if (!m) return NaN;
  const value = Number(m[1]);
  if (!Number.isFinite(value)) return NaN;
  const unit = m[2];
  // «4.7e-6» — это уже фарады, приставку тут не подставляем
  let mult = /e/i.test(m[1]) ? 1 : def;
  if (unit) {
    const hit = units.find(([suffix]) => unit === suffix || unit.endsWith(suffix));
    if (!hit) return NaN;
    mult = hit[1];
  }
  return clampNominal(value * mult, min, max);
}

function clampNominal(v, min, max) {
  if (!Number.isFinite(v) || v <= 0) return NaN;
  return Math.min(max, Math.max(min, v));
}

/** Индуктивность: 1e-3 → «1 мГн», 4.7e-6 → «4,7 мкГн». */
/** Разбор индуктивности: «100мкГн», «4,7 мГн», «1». */
export function parseHenries(input) {
  return parseFarads(input, { def: 1e-3, min: 1e-9, max: 10, units: HENRY_UNITS });
}

export function fmtHenries(henries) {
  const h = Number(henries);
  if (!Number.isFinite(h) || h <= 0) return '—';
  if (h >= 1) return `${numRu(h)} Гн`;
  if (h >= 1e-3) return `${numRu(h * 1e3)} мГн`;
  return `${numRu(h * 1e6)} мкГн`;
}

/** Плата датчика-модуля: зелёный текстолит и два крепёжных отверстия. */
const sensorBoard = (comp, w, h, body, extra = '', readout = '') => partTag(comp, w, h, `
  <rect x="${-w / 2 + 4}" y="${-h / 2 + 4}" width="${w - 8}" height="${h - 8}" rx="3"
        fill="url(#sim-pcb-soft)" stroke="#0b3a25" stroke-width="1.1"/>
  <circle cx="${-w / 2 + 11}" cy="${-h / 2 + 11}" r="2.2" fill="#0d2a1d" stroke="#2c5c46" stroke-width=".6"/>
  <circle cx="${w / 2 - 11}" cy="${-h / 2 + 11}" r="2.2" fill="#0d2a1d" stroke="#2c5c46" stroke-width=".6"/>
  ${body}`, extra, readout);

const partTag = (comp, w, h, body, extra = '', readout = '') => {
  const label = partLabel(comp, comp.type);
  // шильдик стоит ниже самой нижней подписи вывода, чтобы они не наезжали
  const pins = comp.__def?.pins ? comp.__def.pins(comp) : [];
  const lowest = pins.reduce((m, p) => Math.max(m, p.y + (p.dir === 'down' ? 16 : 6)), h / 2);
  const base = Math.round(lowest);
  const tw = Math.round(label.length * 3.5 + 12);
  return `<g class="part" data-id="${comp.id}">
     <rect class="hit" x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" fill="transparent"/>
     <g class="body">${body}</g>${extra}${burnMark(comp, w, h)}
     <g class="tag">
       <rect class="part-tag" x="${-tw / 2}" y="${base + 12}" width="${tw}" height="14" rx="7"
             fill="#0c141b" stroke="#22323f" stroke-width=".8"/>
       <text class="part-label" x="0" y="${base + 22}"
             style="font:6px ui-monospace,monospace;fill:#9db2c5;text-anchor:middle;pointer-events:none">${esc(label)}</text>
       ${readout ? `<g class="readout">
         <rect x="${-Math.round(String(readout).length * 3.1 + 10) / 2}" y="${base + 28}"
               width="${Math.round(String(readout).length * 3.1 + 10)}" height="13" rx="6.5"
               fill="#08161d" stroke="#1c4a3a" stroke-width=".8"/>
         <text x="0" y="${base + 37.2}"
               style="font:6px ui-monospace,monospace;fill:#5ee0a0;text-anchor:middle;pointer-events:none">${esc(readout)}</text>
       </g>` : ''}
     </g>
   </g>`;
};

// ------------------------------------------------------------- платы ----
function renderBoard(comp, spec) {
  return partTag(comp, spec.w, spec.h, renderBoardArt(spec));
}

// ------------------------------------------------------- дискретные ----
const DISCRETE = {
  led: {
    name: 'Светодиод', category: 'Компоненты', w: 56, h: 34,
    pins: () => [
      { id: 'A', label: 'A', x: -26, y: 0, dir: 'left' },
      { id: 'K', label: 'K', x: 26, y: 0, dir: 'right' },
    ],
    render(comp) {
      const c = comp.props?.color || '#ff5544';
      return partTag(comp, 56, 34, `
        ${lead(-26, -12)}
        ${lead(12, 26)}
        ${ledLens({ color: c, r: 12, label: '' })}
        <text x="-22" y="-12" style="font:6px ui-monospace,monospace;fill:#7d93a6">A</text>
        <text x="17" y="-12" style="font:6px ui-monospace,monospace;fill:#7d93a6">K</text>`);
    },
    update(g, comp, env) {
      const b = Math.min(1, env.brightness || 0);
      const halo = g.querySelector('.glow'), core = g.querySelector('.glow-core');
      const lens = g.querySelector('.lens-fill');
      if (halo) halo.setAttribute('opacity', String(b * 0.35));
      if (core) core.setAttribute('opacity', String(b * 0.45));
      if (lens) lens.setAttribute('opacity', String(0.34 + b * 0.5));
    },
  },

  resistor: {
    name: 'Резистор', category: 'Компоненты', w: 70, h: 26,
    pins: () => [
      { id: '1', label: '1', x: -32, y: 0, dir: 'left' },
      { id: '2', label: '2', x: 32, y: 0, dir: 'right' },
    ],
    render(comp) {
      const v = comp.props?.value ?? 220;
      return partTag(comp, 70, 26, `
        ${resistorBody({ value: v, x1: -18, x2: 18 })}
        <text x="0" y="20" style="font:6px ui-monospace,monospace;fill:#a8c0d2;text-anchor:middle">${fmtR(v)}</text>`);
    },
  },

  capacitor: {
    name: 'Конденсатор', category: 'Компоненты', w: 64, h: 30,
    pins: () => [
      { id: '1', label: '1', x: -30, y: 0, dir: 'left' },
      { id: '2', label: '2', x: 30, y: 0, dir: 'right' },
    ],
    render(comp) {
      const farads = Number(comp.props?.farads ?? 1e-5);
      const uf = farads * 1e6;
      const text = fmtFarads(farads);
      // маркировка как на настоящей керамике: «104» = 10·10⁴ пФ = 100 нФ
      const mark = uf >= 1
        ? `${Number(uf.toFixed(2))}u`
        : `${Number((farads * 1e9).toFixed(2))}n`;
      return partTag(comp, 64, 30, `
        ${lead(-30, -15)}
        ${lead(15, 30)}
        <rect x="-.7" y="-9" width="30" height="22" rx="7" fill="#04070a" opacity=".35"/>
        <rect x="-15" y="-11" width="30" height="22" rx="7" fill="url(#sim-ceramic)" stroke="#8a4a18" stroke-width=".9"/>
        <rect x="-12.5" y="-9" width="25" height="6" rx="3" fill="rgba(255,255,255,.45)"/>
        <ellipse cx="-6" cy="-7.4" rx="5" ry="2" fill="rgba(255,255,255,.5)" transform="rotate(-8 -6 -7.4)"/>
        <text x="0" y="4.2" style="font:6px ui-monospace,monospace;fill:#5c2f0f;text-anchor:middle;letter-spacing:.5px">${mark}</text>
        <rect class="charge" x="-13" y="-9" width="26" height="18" rx="6" fill="#bfe8ff" opacity="0"/>
        <text x="0" y="22" style="font:6px ui-monospace;fill:#a8c0d2;text-anchor:middle">${text}</text>`);
    },
    update(g, comp, env) {
      // чем больше напряжение — тем ярче «заряд» внутри корпуса
      const charge = Math.min(1, Math.abs(env.voltage || 0) / 5);
      const glow = g.querySelector('.charge');
      if (glow) glow.setAttribute('opacity', String(charge * 0.45));
    },
  },

  electrolytic: {
    name: 'Электролит', category: 'Компоненты', w: 64, h: 34,
    pins: () => [
      { id: '1', label: '+', x: -30, y: 0, dir: 'left' },
      { id: '2', label: '−', x: 30, y: 0, dir: 'right' },
    ],
    render(comp) {
      const text = fmtFarads(comp.props?.farads ?? 1e-4);
      return partTag(comp, 64, 34, `
        ${lead(-30, -12)}
        ${lead(12, 30)}
        ${electrolyticCan({ r: 13 })}
        <text x="0" y="26" style="font:6px ui-monospace,monospace;fill:#a8c0d2;text-anchor:middle">${text}</text>`);
    },
  },

  inductor: {
    name: 'Катушка', category: 'Компоненты', w: 70, h: 30,
    pins: () => [
      { id: '1', label: '1', x: -32, y: 0, dir: 'left' },
      { id: '2', label: '2', x: 32, y: 0, dir: 'right' },
    ],
    render(comp) {
      const text = fmtHenries(comp.props?.henries ?? 1e-3);
      // дроссель: тёмный ферритовый сердечник и витки медного провода поверх
      const turns = [0, 1, 2, 3].map((i) => {
        const x = -14 + i * 7.4;
        return `<path d="M ${x} 9 a 5 7.4 0 0 1 0 -18" fill="none" stroke="url(#sim-copper)" stroke-width="2.6"/>
                <path d="M ${x} 9 a 5 7.4 0 0 1 0 -18" fill="none" stroke="rgba(255,255,255,.25)" stroke-width=".7"/>`;
      }).join('');
      return partTag(comp, 70, 30, `
        ${lead(-32, -16)}
        ${lead(16, 32)}
        <rect x="-.7" y="-8" width="30" height="20" rx="6" fill="#04070a" opacity=".35"/>
        <rect x="-16" y="-9.5" width="32" height="19" rx="6" fill="url(#sim-plastic)" stroke="#20272e" stroke-width=".9"/>
        ${turns}
        <rect x="-13" y="-8.4" width="26" height="3" rx="1.5" fill="rgba(255,255,255,.10)"/>
        <text x="0" y="22" style="font:6px ui-monospace;fill:#a8c0d2;text-anchor:middle">${text}</text>`);
    },
  },

  button: {
    name: 'Кнопка', category: 'Компоненты', w: 64, h: 36,
    pins: () => [
      { id: '1', label: '1', x: -30, y: 8, dir: 'left' },
      { id: '2', label: '2', x: 30, y: 8, dir: 'right' },
    ],
    render(comp) {
      return partTag(comp, 64, 36, `
        ${lead(-30, -14, 8)}${lead(14, 30, 8)}
        <rect x="-18" y="-12" width="36" height="24" rx="3" fill="#4a5560" stroke="#6c7883" stroke-width="1"/>
        <rect x="-15" y="-9" width="30" height="18" rx="2" fill="url(#sim-metal)" stroke="#8b98a4" stroke-width=".8"/>
        <rect class="cap" x="-11" y="-7" width="22" height="14" rx="6" fill="url(#sim-metal-h)" stroke="#7b8894" stroke-width=".8"/>
        <ellipse cx="-4" cy="-3" rx="5.5" ry="2.6" fill="rgba(255,255,255,.6)"/>
        <text x="0" y="26" style="font:6px ui-monospace,monospace;fill:#7d93a6;text-anchor:middle">нажмите</text>`);
    },
    update(g, comp) {
      const cap = g.querySelector('.cap');
      if (cap) cap.setAttribute('y', comp.props?.pressed ? '-4' : '-7');
    },
  },

  pot: {
    name: 'Потенциометр', category: 'Компоненты', w: 76, h: 60,
    pins: () => [
      { id: 'A', label: 'A', x: -34, y: 6, dir: 'left' },
      { id: 'B', label: 'B', x: 34, y: 6, dir: 'right' },
      { id: 'W', label: 'W', x: 0, y: 34, dir: 'down' },
    ],
    render(comp) {
      const a = comp.props?.value ?? 0.5;
      const wx = -16 + 32 * a;
      return partTag(comp, 76, 60, `
        ${lead(-34, -22, 6)}${lead(22, 34, 6)}
        <line x1="0" y1="34" x2="0" y2="18" stroke="url(#sim-metal-h)" stroke-width="2.6" stroke-linecap="round"/>
        <rect x="-22" y="-8" width="44" height="26" rx="3" fill="#1b3a5c" stroke="#2c5c8a"/>
        <rect x="-19" y="-16" width="38" height="22" rx="3" fill="url(#sim-metal)" stroke="#7b8894" stroke-width=".8"/>
        ${[0, 1, 2, 3, 4, 5].map((i) => `<line x1="${-16 + i * 6.4}" y1="-15" x2="${-16 + i * 6.4}" y2="-9" stroke="rgba(0,0,0,.28)" stroke-width="1.4"/>`).join('')}
        <rect x="-14" y="-4" width="28" height="6" rx="3" fill="#12202c"/>
        <rect data-role="knob" x="-22" y="-16" width="44" height="34" fill="transparent" style="cursor:ew-resize"/>
        <polygon class="wiper" points="${wx},-3 ${wx - 4},3 ${wx + 4},3" fill="#ffd166"/>
        <text class="pot-value" x="0" y="-22" style="font:6px ui-monospace,monospace;fill:#a8c0d2;text-anchor:middle">${Math.round(a * 100)}%</text>`);
    },
    update(g, comp) {
      const a = comp.props?.value ?? 0.5;
      const wx = -18 + 36 * a;
      const w = g.querySelector('.wiper');
      if (w) w.setAttribute('points', `${wx},-2 ${wx - 4},4 ${wx + 4},4`);
      const t = g.querySelector('.pot-value');
      if (t) t.textContent = `${Math.round(a * 100)}%`;
    },
  },

  ldr: {
    name: 'Фоторезистор', category: 'Датчики', w: 64, h: 44,
    pins: () => [
      { id: '1', label: '1', x: -28, y: 0, dir: 'left' },
      { id: '2', label: '2', x: 28, y: 0, dir: 'right' },
    ],
    render(comp) {
      const light = comp.props?.light ?? 0.5;
      return partTag(comp, 64, 44, `
        <line x1="-28" y1="0" x2="-15" y2="0" stroke="#8aa4b8" stroke-width="1.4"/>
        <line x1="15" y1="0" x2="28" y2="0" stroke="#8aa4b8" stroke-width="1.4"/>
        <circle cx=".8" cy="1.4" r="13.4" fill="rgba(0,0,0,.42)"/>
        <circle cx="0" cy="0" r="13" fill="#e9e4d8" stroke="#9aa3ab" stroke-width=".9"/>
        <path d="M -8 -7 H 8 M 8 -7 V -2.4 M 8 -2.4 H -8 M -8 -2.4 V 2.2 M -8 2.2 H 8 M 8 2.2 V 6.8 M 8 6.8 H -8"
              fill="none" stroke="#8a5a2a" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M -8 -7 H 8" stroke="rgba(255,255,255,.35)" stroke-width=".8"/>
        <path d="M -11.4 -3.6 V 3.6 M 11.4 -3.6 V 3.6" stroke="#b8c0c7" stroke-width="2.4" stroke-linecap="round"/>
        <ellipse class="dark" cx="0" cy="0" rx="12.6" ry="12.6" fill="#141b21" opacity="${(1 - light) * 0.55}"/>
        <path d="M -6.4 -8.4 A 10.6 10.6 0 0 1 4.6 -10.2" fill="none" stroke="rgba(255,255,255,.5)" stroke-width="1.5"/>
        <text x="0" y="24" style="font:6px ui-monospace;fill:#a8c0d2;text-anchor:middle">свет ${Math.round(light * 100)}%</text>
        <rect data-role="knob" x="-13" y="-13" width="26" height="26" fill="transparent" style="cursor:ew-resize"/>`);
    },
    update(g, comp) {
      const light = comp.props?.light ?? 0.5;
      const t = g.querySelector('.body text');
      if (t) t.textContent = `свет ${Math.round(light * 100)}%`;
      const dark = g.querySelector('.dark');
      if (dark) dark.setAttribute('opacity', String((1 - light) * 0.55));
    },
  },

  pir: {
    name: 'Датчик движения', category: 'Датчики', w: 72, h: 56,
    pins: () => [
      { id: 'VCC', label: '+', x: -20, y: 24, dir: 'down' },
      { id: 'OUT', label: 'OUT', x: 0, y: 24, dir: 'down' },
      { id: 'GND', label: '−', x: 20, y: 24, dir: 'down' },
    ],
    render(comp) {
      const on = !!comp.props?.motion;
      return partTag(comp, 72, 56, `
        <path d="M -22 -4 a 22 22 0 0 1 44 0 z" fill="#e8eef4" stroke="#9fb0bf"/>
        <circle cx="0" cy="-6" r="7" fill="${on ? '#ffd166' : '#cfdae4'}" opacity=".9"/>
        <line x1="-20" y1="-4" x2="-20" y2="24" stroke="#8aa4b8" stroke-width="1.4"/>
        <line x1="0" y1="-4" x2="0" y2="24" stroke="#8aa4b8" stroke-width="1.4"/>
        <line x1="20" y1="-4" x2="20" y2="24" stroke="#8aa4b8" stroke-width="1.4"/>
        <text x="0" y="-18" style="font:6px ui-monospace;fill:${on ? '#ffd166' : '#7d93a6'};text-anchor:middle">${on ? 'движение' : 'тихо'}</text>`);
    },
    update() {},
  },

  dht11: {
    name: 'Датчик DHT11', category: 'Датчики', w: 66, h: 54,
    pins: () => [
      { id: 'VCC', label: '+', x: -20, y: 22, dir: 'down' },
      { id: 'DATA', label: 'D', x: 0, y: 22, dir: 'down' },
      { id: 'GND', label: '−', x: 20, y: 22, dir: 'down' },
    ],
    render(comp) {
      const t = comp.props?.temp ?? 24, h = comp.props?.hum ?? 45;
      return partTag(comp, 66, 54, `
        <rect x="-22" y="-24" width="44" height="34" rx="3" fill="#1b3a5c" stroke="#2c5c8a"/>
        <rect x="-16" y="-18" width="32" height="14" rx="1" fill="#0d2233"/>
        <text x="0" y="4" style="font:6px ui-monospace;fill:#a9d4f5;text-anchor:middle">${t.toFixed(0)}°C ${h.toFixed(0)}%</text>
        <line x1="-20" y1="10" x2="-20" y2="22" stroke="#8aa4b8" stroke-width="1.4"/>
        <line x1="20" y1="10" x2="20" y2="22" stroke="#8aa4b8" stroke-width="1.4"/>`);
    },
    update(g, comp) {
      const t = g.querySelector('.body text');
      if (t) t.textContent = `${(comp.props?.temp ?? 24).toFixed(0)}°C ${(comp.props?.hum ?? 45).toFixed(0)}%`;
    },
  },

  hcsr04: {
    name: 'Дальномер HC-SR04', category: 'Датчики', w: 96, h: 54,
    pins: () => [
      { id: 'VCC', label: '+', x: -30, y: 22, dir: 'down' },
      { id: 'TRIG', label: 'T', x: -10, y: 22, dir: 'down' },
      { id: 'ECHO', label: 'E', x: 10, y: 22, dir: 'down' },
      { id: 'GND', label: '−', x: 30, y: 22, dir: 'down' },
    ],
    render(comp) {
      const dist = comp.props?.distance ?? 50;
      const eye = (cx) => `
        <circle cx="${cx}" cy="0" r="12.5" fill="#0b1218" stroke="#7d8b96" stroke-width="1"/>
        <circle cx="${cx}" cy="0" r="10" fill="url(#sim-metal)"/>
        <circle cx="${cx}" cy="0" r="7" fill="none" stroke="rgba(0,0,0,.25)"/>
        <circle cx="${cx}" cy="0" r="3.6" fill="#1b232b"/>
        <ellipse cx="${cx - 3}" cy="-3.6" rx="3" ry="1.8" fill="rgba(255,255,255,.5)"/>`;
      return partTag(comp, 96, 54, `
        <rect x="-40" y="-20" width="80" height="40" rx="3" fill="url(#sim-pcb-soft)" stroke="#0b3a25" stroke-width="1.1"/>
        ${eye(-20)}${eye(20)}
        <rect x="-14" y="-10" width="28" height="20" rx="2" fill="#151c23" stroke="#2b3945"/>
        <text x="0" y="4" style="font:6.4px ui-monospace,monospace;fill:#8ce8a4;text-anchor:middle">${Math.round(dist)} см</text>
        <text x="0" y="15" style="font:4.6px ui-monospace,monospace;fill:#cfe9dc;text-anchor:middle">HC-SR04</text>`);
    },
    update(g, comp) {
      const t = g.querySelector('.body text');
      if (t) t.textContent = `${Math.round(comp.props?.distance ?? 50)} см`;
    },
  },

  // ------------------------------------------- датчики для метеостанции ----
  /* У всех новых датчиков есть «ползунок» под корпусом: потяните его мышью —
   * изменится измеряемая величина, и скетч сразу увидит новое значение. */

  mpu6050: {
    name: 'Гироскоп и акселерометр MPU-6050', category: 'Датчики', w: 100, h: 84,
    pins: () => [
      { id: 'VCC', label: '+', x: -33, y: 34, dir: 'down' },
      { id: 'GND', label: '−', x: -11, y: 34, dir: 'down' },
      { id: 'SDA', label: 'SDA', x: 11, y: 34, dir: 'down' },
      { id: 'SCL', label: 'SCL', x: 33, y: 34, dir: 'down' },
    ],
    knob: {
      set(part, a, key) {
        if (key === 'shake') part.props.shake = Math.round(a * 100) / 100;
        else part.props.tilt = Math.round(-60 + 120 * a);
      },
    },
    render(comp) {
      const tilt = Number(comp.props?.tilt ?? 0);
      const a = (tilt + 60) / 120;
      const shake = Math.min(1, Math.max(0, Number(comp.props?.shake ?? 0)));
      return sensorBoard(comp, 100, 84, `
        <rect x="-22" y="-30" width="44" height="30" rx="2" fill="#151c23" stroke="#2b3945"/>
        <text x="0" y="-16" style="font:6px ui-monospace;fill:#8fbde3;text-anchor:middle">MPU</text>
        <text x="0" y="-8" style="font:5.4px ui-monospace;fill:#6f93b0;text-anchor:middle">6050</text>
        <g transform="rotate(${tilt} 0 8)">
          <line x1="-24" y1="8" x2="24" y2="8" stroke="#7ef29d" stroke-width="1.2"/>
          <line x1="-4" y1="8" x2="-4" y2="-2" stroke="#ffd166" stroke-width="1.2"/>
          <circle cx="-4" cy="8" r="2.4" fill="#7ef29d"/>
        </g>
        <text class="val" x="0" y="24" style="font:6.4px ui-monospace;fill:#8ce8a4;text-anchor:middle">${tilt > 0 ? '+' : ''}${tilt}°</text>
        ${sensorKnob(-2, 12, a, 34, 'tilt')}
        ${sensorKnob(20, 12, shake, 34, 'shake')}
        <text x="-2" y="4" style="font:4.6px ui-monospace;fill:#6f93b0;text-anchor:middle">наклон</text>
        <text x="20" y="4" style="font:4.6px ui-monospace;fill:#6f93b0;text-anchor:middle">тряска</text>`);
    },
    update(g, comp) {
      const tilt = Number(comp.props?.tilt ?? 0);
      const t = g.querySelector('.val');
      if (t) t.textContent = `${tilt > 0 ? '+' : ''}${tilt}°`;
      const axis = g.querySelector('.body g[transform]');
      if (axis) axis.setAttribute('transform', `rotate(${tilt} 0 8)`);
    },
  },

  bmp280: {
    name: 'Барометр BMP280', category: 'Датчики', w: 92, h: 78,
    pins: () => [
      { id: 'VCC', label: '+', x: -30, y: 31, dir: 'down' },
      { id: 'GND', label: '−', x: -10, y: 31, dir: 'down' },
      { id: 'SDA', label: 'SDA', x: 10, y: 31, dir: 'down' },
      { id: 'SCL', label: 'SCL', x: 30, y: 31, dir: 'down' },
    ],
    knob: { set(part, a) { part.props.pressure = Math.round(950 + 100 * a); } },
    render(comp) {
      const hPa = Math.round(comp.props?.pressure ?? 1013);
      const a = Math.min(1, Math.max(0, (hPa - 950) / 100));
      return sensorBoard(comp, 92, 78, `
        <rect x="-20" y="-28" width="40" height="26" rx="2" fill="url(#sim-metal)" stroke="#7d8b96"/>
        <rect x="-13" y="-22" width="26" height="3" rx="1.5" fill="#0d1a22" opacity=".5"/>
        <text x="0" y="-10" style="font:5px ui-monospace;fill:#25313b;text-anchor:middle">BMP280</text>
        <text class="val" x="0" y="10" style="font:6.6px ui-monospace;fill:#8ce8a4;text-anchor:middle">${hPa} гПа</text>
        ${sensorKnob(0, 14, a)}`);
    },
    update(g, comp) {
      const hPa = Math.round(comp.props?.pressure ?? 1013);
      const t = g.querySelector('.val');
      if (t) t.textContent = `${hPa} гПа`;
    },
  },

  ds18b20: {
    name: 'Термометр DS18B20', category: 'Датчики', w: 72, h: 86,
    pins: () => [
      { id: 'GND', label: '−', x: -18, y: 34, dir: 'down' },
      { id: 'DATA', label: 'D', x: 0, y: 34, dir: 'down' },
      { id: 'VCC', label: '+', x: 18, y: 34, dir: 'down' },
    ],
    knob: { set(part, a) { part.props.temp = Math.round(-10 + 60 * a); } },
    render(comp) {
      const t0 = Number(comp.props?.temp ?? 24);
      const a = Math.min(1, Math.max(0, (t0 + 10) / 60));
      return sensorBoard(comp, 72, 86, `
        <path d="M -16 -32 h 32 v 30 a 6 6 0 0 1 -6 6 h -20 a 6 6 0 0 1 -6 -6 z" fill="url(#sim-plastic)" stroke="#1b232b"/>
        <rect x="-16" y="-32" width="32" height="10" fill="#2b3945" opacity=".55"/>
        <text x="0" y="-18" style="font:5px ui-monospace;fill:#cfe9dc;text-anchor:middle">DS18B20</text>
        <text class="val" x="0" y="4" style="font:6.6px ui-monospace;fill:#8ce8a4;text-anchor:middle">${t0.toFixed(1)}°C</text>
        ${sensorKnob(0, 14, a)}`);
    },
    update(g, comp) {
      const t = g.querySelector('.val');
      if (t) t.textContent = `${Number(comp.props?.temp ?? 24).toFixed(1)}°C`;
    },
  },

  bh1750: {
    name: 'Люксметр BH1750', category: 'Датчики', w: 88, h: 70,
    pins: () => [
      { id: 'VCC', label: '+', x: -28, y: 27, dir: 'down' },
      { id: 'GND', label: '−', x: -9, y: 27, dir: 'down' },
      { id: 'SDA', label: 'SDA', x: 10, y: 27, dir: 'down' },
      { id: 'SCL', label: 'SCL', x: 29, y: 27, dir: 'down' },
    ],
    knob: { set(part, a) { part.props.lux = Math.round(2000 * a); } },
    render(comp) {
      const lux = Math.round(comp.props?.lux ?? 300);
      const a = Math.min(1, Math.max(0, lux / 2000));
      return sensorBoard(comp, 88, 70, `
        <rect x="-16" y="-26" width="32" height="20" rx="2" fill="#0d1a22" stroke="#2b3945"/>
        <rect x="-12" y="-22" width="24" height="12" rx="1" fill="#8fd3ff" opacity=".75"/>
        <text x="0" y="-11" style="font:4.6px ui-monospace;fill:#08202c;text-anchor:middle">BH1750</text>
        <text class="val" x="0" y="6" style="font:6.4px ui-monospace;fill:#8ce8a4;text-anchor:middle">${lux} лк</text>
        ${sensorKnob(0, 10, a)}`);
    },
    update(g, comp) {
      const t = g.querySelector('.val');
      if (t) t.textContent = `${Math.round(comp.props?.lux ?? 300)} лк`;
    },
  },

  mq2: {
    name: 'Датчик газа и дыма MQ-2', category: 'Датчики', w: 88, h: 80,
    pins: () => [
      { id: 'VCC', label: '+', x: -30, y: 32, dir: 'down' },
      { id: 'GND', label: '−', x: -10, y: 32, dir: 'down' },
      { id: 'AO', label: 'AO', x: 10, y: 32, dir: 'down' },
      { id: 'DO', label: 'DO', x: 30, y: 32, dir: 'down' },
    ],
    knob: { set(part, a) { part.props.value = Math.round(a * 100) / 100; } },
    render(comp) {
      const v = Math.min(1, Math.max(0, Number(comp.props?.value ?? 0)));
      const ppm = Math.round(v * 1000);
      const alarm = v > 0.5;
      return sensorBoard(comp, 88, 80, `
        <circle cx="0" cy="-12" r="18" fill="url(#sim-metal-h)" stroke="#6a7680"/>
        <circle cx="0" cy="-12" r="13" fill="none" stroke="#59646e" stroke-width=".8"/>
        <g stroke="#3c464f" stroke-width=".7">
          <line x1="-11" y1="-12" x2="11" y2="-12"/><line x1="-11" y1="-17" x2="11" y2="-17"/>
          <line x1="-11" y1="-7" x2="11" y2="-7"/><line x1="-6" y1="-25" x2="-6" y2="1"/>
          <line x1="0" y1="-25" x2="0" y2="1"/><line x1="6" y1="-25" x2="6" y2="1"/>
        </g>
        <text class="val" x="0" y="12" style="font:6.4px ui-monospace;fill:${alarm ? '#ff8a7a' : '#8ce8a4'};text-anchor:middle">${ppm} ppm</text>
        <text class="st" x="0" y="22" style="font:5.2px ui-monospace;fill:${alarm ? '#ff5544' : '#6f8a9b'};text-anchor:middle">${alarm ? 'газ!' : 'чисто'}</text>
        ${sensorKnob(0, 5, v)}`);
    },
    update(g, comp) {
      const v = Math.min(1, Math.max(0, Number(comp.props?.value ?? 0)));
      const t = g.querySelector('.val');
      if (t) t.textContent = `${Math.round(v * 1000)} ppm`;
      const st = g.querySelector('.st');
      if (st) st.textContent = v > 0.5 ? 'газ!' : 'чисто';
    },
  },

  soil: {
    name: 'Датчик влажности почвы', category: 'Датчики', w: 76, h: 92,
    pins: () => [
      { id: 'VCC', label: '+', x: -18, y: 40, dir: 'down' },
      { id: 'GND', label: '−', x: 0, y: 40, dir: 'down' },
      { id: 'AO', label: 'AO', x: 18, y: 40, dir: 'down' },
    ],
    knob: { set(part, a) { part.props.value = Math.round(a * 100) / 100; } },
    render(comp) {
      const v = Math.min(1, Math.max(0, Number(comp.props?.value ?? 0.4)));
      const dry = v < 0.35;
      return sensorBoard(comp, 76, 92, `
        <rect x="-18" y="-34" width="36" height="26" rx="2" fill="#1b4f8a" stroke="#2f74b8"/>
        <text x="0" y="-18" style="font:5px ui-monospace;fill:#a9d4f5;text-anchor:middle">YL-69</text>
        <line x1="-8" y1="-8" x2="-8" y2="18" stroke="#c9d6df" stroke-width="2.4"/>
        <line x1="8" y1="-8" x2="8" y2="18" stroke="#c9d6df" stroke-width="2.4"/>
        <text class="val" x="0" y="16" style="font:6.4px ui-monospace;fill:${dry ? '#ffd166' : '#8ce8a4'};text-anchor:middle">${Math.round(v * 100)}%</text>
        <text class="st" x="0" y="26" style="font:5.2px ui-monospace;fill:${dry ? '#ffd166' : '#6f8a9b'};text-anchor:middle">${dry ? 'сухо' : 'влажно'}</text>
        ${sensorKnob(0, 0, v)}`);
    },
    update(g, comp) {
      const v = Math.min(1, Math.max(0, Number(comp.props?.value ?? 0.4)));
      const t = g.querySelector('.val');
      if (t) t.textContent = `${Math.round(v * 100)}%`;
      const st = g.querySelector('.st');
      if (st) st.textContent = v < 0.35 ? 'сухо' : 'влажно';
    },
  },

  sound: {
    name: 'Датчик звука (микрофон)', category: 'Датчики', w: 84, h: 72,
    pins: () => [
      { id: 'VCC', label: '+', x: -28, y: 28, dir: 'down' },
      { id: 'GND', label: '−', x: -9, y: 28, dir: 'down' },
      { id: 'AO', label: 'AO', x: 10, y: 28, dir: 'down' },
      { id: 'DO', label: 'DO', x: 29, y: 28, dir: 'down' },
    ],
    knob: { set(part, a) { part.props.value = Math.round(a * 100) / 100; } },
    render(comp) {
      const v = Math.min(1, Math.max(0, Number(comp.props?.value ?? 0)));
      const loud = v > 0.5;
      return sensorBoard(comp, 84, 72, `
        <circle cx="-8" cy="-14" r="11" fill="#151c23" stroke="#3b4a58"/>
        <circle cx="-8" cy="-14" r="6" fill="#0a0f14"/>
        <circle cx="-8" cy="-14" r="6" fill="none" stroke="#2b3945" stroke-width=".6"/>
        <g stroke="${loud ? '#ffd166' : '#4a5b6b'}" stroke-width="1" fill="none">
          <path d="M 8 -20 a 8 8 0 0 1 0 12"/><path d="M 14 -24 a 14 14 0 0 1 0 20"/>
        </g>
        <text class="val" x="0" y="8" style="font:6.4px ui-monospace;fill:${loud ? '#ffd166' : '#8ce8a4'};text-anchor:middle">${Math.round(40 + 50 * v)} дБ</text>
        ${sensorKnob(0, 12, v)}`);
    },
    update(g, comp) {
      const v = Math.min(1, Math.max(0, Number(comp.props?.value ?? 0)));
      const t = g.querySelector('.val');
      if (t) t.textContent = `${Math.round(40 + 50 * v)} дБ`;
    },
  },

  // ---------------------------------------------------- новые детали ----
  diode: {
    name: 'Диод', category: 'Компоненты', w: 60, h: 34,
    pins: () => [
      { id: 'A', label: 'A', x: -28, y: 0, dir: 'left' },
      { id: 'K', label: 'K', x: 28, y: 0, dir: 'right' },
    ],
    render(comp) {
      return partTag(comp, 60, 34, `
        ${lead(-28, -14)}
        ${lead(14, 28)}
        <circle class="glow" cx="0" cy="0" r="19" fill="#ffd166" opacity="0"/>
        ${diodeBody({ x1: -14, x2: 14 })}
        <rect class="tri" x="5.2" y="-6.4" width="4.2" height="12.8" rx="1.6" fill="#c9d3db"/>
        <text x="0" y="23" style="font:6px ui-monospace,monospace;fill:#7d93a6;text-anchor:middle">A→K · 0,65 В</text>`);
    },
    update(g, comp, env) {
      const i = env.current || 0;
      const on = i > 0.0005;
      const glow = g.querySelector('.glow'), tri = g.querySelector('.tri');
      if (glow) glow.setAttribute('opacity', String(Math.min(0.35, i * 6)));
      if (tri) tri.setAttribute('fill', on ? '#fff0c2' : '#c9d3db');
    },
  },

  npn: {
    name: 'Транзистор NPN', category: 'Компоненты', w: 70, h: 72,
    pins: () => [
      { id: 'B', label: 'B', x: -32, y: 0, dir: 'left' },
      { id: 'C', label: 'C', x: 10, y: -30, dir: 'up' },
      { id: 'E', label: 'E', x: 10, y: 30, dir: 'down' },
    ],
    render(comp) {
      return partTag(comp, 70, 72, `
        ${lead(-32, -16)}
        <line x1="10" y1="-30" x2="10" y2="-12" stroke="url(#sim-metal-h)" stroke-width="3" stroke-linecap="round"/>
        <line x1="10" y1="12" x2="10" y2="30" stroke="url(#sim-metal-h)" stroke-width="3" stroke-linecap="round"/>
        <path d="M -16 -20 L 8 -20 A 12 12 0 0 1 8 20 L -16 20 Z" fill="url(#sim-dip)" stroke="#0b0f13" stroke-width="1.2"/>
        <path d="M -15 -18.6 L 7 -18.6" stroke="rgba(255,255,255,.16)" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M -14 17 L 5 17 L 5 19.4 L -14 19.4 Z" fill="rgba(255,255,255,.05)"/>
        <line x1="-16" y1="0" x2="-4" y2="0" stroke="#c6d1da" stroke-width="1.8"/>
        <line x1="-4" y1="-11" x2="-4" y2="11" stroke="#c6d1da" stroke-width="2.4"/>
        <line x1="-4" y1="-6" x2="10" y2="-12" stroke="#c6d1da" stroke-width="1.6"/>
        <line x1="-4" y1="6" x2="10" y2="12" stroke="#c6d1da" stroke-width="1.6"/>
        <path class="arrow" d="M 12 12 L 3 11 L 7 5 Z" fill="#c6d1da"/>
        <circle class="state" cx="15" cy="-16" r="3.2" fill="#3a4b5c" stroke="#1b2530"/>
        <text x="-4" y="17" style="font:5px ui-monospace,monospace;fill:#93a4b2;text-anchor:middle">BC547</text>
        <text x="0" y="50" style="font:6px ui-monospace,monospace;fill:#7d93a6;text-anchor:middle">NPN · hFE≈100</text>`);
    },
    update(g, comp, env) {
      const on = !!env.info?.on;
      const st = g.querySelector('.state'), ar = g.querySelector('.arrow');
      if (st) st.setAttribute('fill', on ? '#7ef29d' : '#3a4b5c');
      if (ar) ar.setAttribute('fill', on ? '#c9ffe0' : '#d8e4ee');
    },
  },

  rgbled: {
    name: 'Светодиод RGB', category: 'Компоненты', w: 76, h: 60,
    pins: () => [
      { id: 'R', label: 'R', x: -21, y: 24, dir: 'down' },
      { id: 'G', label: 'G', x: -7, y: 24, dir: 'down' },
      { id: 'B', label: 'B', x: 7, y: 24, dir: 'down' },
      { id: 'K', label: '−', x: 21, y: 24, dir: 'down' },
    ],
    render(comp) {
      return partTag(comp, 76, 60, `
        <circle class="halo halo-r" cx="0" cy="-6" r="24" fill="#ff3b30" opacity="0"/>
        <circle class="halo halo-g" cx="0" cy="-6" r="24" fill="#28d17c" opacity="0"/>
        <circle class="halo halo-b" cx="0" cy="-6" r="24" fill="#3b82f6" opacity="0"/>
        <path d="M -13 4 L -13 24 M -7 8 L -7 24 M 7 8 L 7 24 M 13 4 L 13 24"
              stroke="url(#sim-metal-h)" stroke-width="2.4" fill="none" stroke-linecap="round"/>
        <circle cx=".8" cy="-5.2" r="14.4" fill="rgba(0,0,0,.45)"/>
        <circle cx="0" cy="-6" r="14" fill="#0f1a22" opacity=".55"/>
        <circle class="core" cx="0" cy="-6" r="14" fill="#dfe8ef" stroke="#9fb0bf" stroke-width="1.1"/>
        <circle cx="0" cy="-6" r="14" fill="url(#sim-lens)" opacity=".5"/>
        <rect x="-7.6" y="-14.6" width="3.2" height="7" rx="1.2" fill="#e05a52" opacity=".85"/>
        <rect x="-1.6" y="-14.6" width="3.2" height="7" rx="1.2" fill="#4cc47c" opacity=".8"/>
        <rect x="4.4" y="-14.6" width="3.2" height="7" rx="1.2" fill="#5b7ee0" opacity=".8"/>
        <path d="M -12 -1.4 A 12 12 0 0 0 12 -1.4" fill="none" stroke="rgba(255,255,255,.3)" stroke-width="1.6"/>
        <ellipse cx="-5" cy="-12" rx="4.6" ry="2.6" fill="rgba(255,255,255,.85)" transform="rotate(-25 -5 -12)"/>
        <path d="M -10.6 1.4 A 12.6 12.6 0 0 0 10.6 1.4" fill="none" stroke="rgba(0,0,0,.28)" stroke-width="1.6"/>
        <text x="0" y="46" style="font:5.6px ui-monospace,monospace;fill:#7d93a6;text-anchor:middle">общий катод</text>`);
    },
    update(g, comp, env) {
      const ch = env.info?.channels || [0, 0, 0];
      const set = (sel, b) => { const el = g.querySelector(sel); if (el) el.setAttribute('opacity', String(Math.min(1, b) * 0.85)); };
      set('.halo-r', ch[0]); set('.halo-g', ch[1]); set('.halo-b', ch[2]);
      const core = g.querySelector('.core');
      if (core) {
        const m = Math.max(ch[0], ch[1], ch[2]);
        core.setAttribute('fill', m > 0.05
          ? `rgb(${Math.round(120 + 135 * Math.min(1, ch[0]))},${Math.round(120 + 135 * Math.min(1, ch[1]))},${Math.round(120 + 135 * Math.min(1, ch[2]))})`
          : '#dfe8ef');
      }
    },
  },

  toggle: {
    name: 'Тумблер', category: 'Компоненты', w: 64, h: 58,
    pins: () => [
      { id: '1', label: '1', x: -28, y: 12, dir: 'left' },
      { id: '2', label: '2', x: 28, y: 12, dir: 'right' },
      { id: '3', label: '3', x: 0, y: 26, dir: 'down' },
    ],
    render(comp) {
      const on = !!comp.props?.on;
      return partTag(comp, 64, 58, `
        <line x1="-28" y1="12" x2="-16" y2="12" stroke="#8aa4b8" stroke-width="1.4"/>
        <line x1="16" y1="12" x2="28" y2="12" stroke="#8aa4b8" stroke-width="1.4"/>
        <line x1="0" y1="26" x2="0" y2="12" stroke="#8aa4b8" stroke-width="1.4"/>
        <circle cx="-14" cy="12" r="2.2" fill="#cfdae4"/>
        <circle cx="14" cy="12" r="2.2" fill="#cfdae4"/>
        <circle cx="0" cy="12" r="2.2" fill="#cfdae4"/>
        <line x1="-14" y1="12" x2="14" y2="12" stroke="#3a4b5c" stroke-width="1"/>
        <g class="lever" transform="rotate(${on ? 34 : -34} 0 12)">
          <rect x="-3" y="-16" width="6" height="26" rx="3" fill="#c3ccd4" stroke="#7d93a6" stroke-width=".8"/>
          <circle cx="0" cy="-16" r="4" fill="#e9eef3" stroke="#7d93a6" stroke-width=".8"/>
        </g>
        <text class="sw-text" x="0" y="-24" style="font:6px ui-monospace;fill:${on ? '#7ef29d' : '#7d93a6'};text-anchor:middle">${on ? 'вкл' : 'выкл'}</text>`);
    },
    update(g, comp) {
      const on = !!comp.props?.on;
      const lv = g.querySelector('.lever');
      if (lv) lv.setAttribute('transform', `rotate(${on ? 34 : -34} 0 12)`);
      const t = g.querySelector('.sw-text');
      if (t) { t.textContent = on ? 'вкл' : 'выкл'; t.setAttribute('fill', on ? '#7ef29d' : '#7d93a6'); }
    },
  },

  seg7: {
    name: 'Индикатор 7 сегментов', category: 'Модули', w: 84, h: 120,
    pins: () => [
      ...['A', 'B', 'C', 'D', 'E', 'F', 'G', 'DP'].map((id, i) => (
        { id, label: id, x: -34, y: -35 + i * 10, dir: 'left', labelDx: -8, labelDy: 2, labelAnchor: 'end' })),
      { id: 'COM', label: '−', x: 34, y: 0, dir: 'right' },
    ].sort((a, b) => a.y - b.y),
    render(comp) {
      const SEG = {
        A: 'M -11 -40 l 3 -3 h 16 l 3 3 l -3 3 h -16 z',
        B: 'M 13 -37 l 3 3 v 15 l -3 3 l -3 -3 v -15 z',
        C: 'M 13 -13 l 3 3 v 15 l -3 3 l -3 -3 v -15 z',
        D: 'M -11 10 l 3 -3 h 16 l 3 3 l -3 3 h -16 z',
        E: 'M -13 -13 l 3 3 v 15 l -3 3 l -3 -3 v -15 z',
        F: 'M -13 -37 l 3 3 v 15 l -3 3 l -3 -3 v -15 z',
        G: 'M -11 -13 l 3 -3 h 16 l 3 3 l -3 3 h -16 z',
        DP: 'M 19 7 h 6 v 6 h -6 z',
      };
      const segs = Object.entries(SEG).map(([k, d]) =>
        `<path class="seg seg-${k}" d="${d}" fill="#33201a"/>`).join('');
      return partTag(comp, 84, 120, `
        <rect x="-24" y="-48" width="52" height="64" rx="3" fill="rgba(0,0,0,.45)"/>
        <rect x="-25" y="-49" width="52" height="64" rx="3.4" fill="#161b20" stroke="#3a424a" stroke-width="1"/>
        <rect x="-23.4" y="-47.4" width="48.8" height="60.8" rx="2.6" fill="#0c0f13" stroke="#05080a" stroke-width=".8"/>
        ${segs}
        <rect x="-23.4" y="-47.4" width="48.8" height="60.8" rx="2.6" fill="url(#sim-glass-d)" opacity=".2"/>
        <path d="M -22 -46 L 22 -46 L 22 -20 L -22 -34 Z" fill="rgba(255,255,255,.05)"/>
        <text class="dig" x="0" y="42" style="font:9px ui-monospace;fill:#8a6a4a;text-anchor:middle">—</text>
        ${['A', 'B', 'C', 'D', 'E', 'F', 'G', 'DP'].map((id, i) =>
          `<line x1="-34" y1="${-35 + i * 10}" x2="-24" y2="${Math.max(-46, Math.min(14, -35 + i * 10))}" stroke="#8aa4b8" stroke-width="1.2"/>`).join('')}
        <line x1="34" y1="0" x2="28" y2="0" stroke="#8aa4b8" stroke-width="1.2"/>`);
    },
    update(g, comp, env) {
      const on = env.info?.segs || {};
      for (const k of ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'DP']) {
        const el = g.querySelector(`.seg-${k}`);
        if (!el) continue;
        const b = Math.min(1, on[k] || 0);
        el.setAttribute('fill', b > 0.02 ? `rgba(255,${Math.round(70 + 60 * (1 - b))},40,${0.35 + 0.65 * b})` : '#3a2114');
      }
      const dig = g.querySelector('.dig');
      if (dig) {
        const map = [['A', 'B', 'C', 'D', 'E', 'F'], ['B', 'C'], ['A', 'B', 'D', 'E', 'G'], ['A', 'B', 'C', 'D', 'G'],
          ['B', 'C', 'F', 'G'], ['A', 'C', 'D', 'F', 'G'], ['A', 'C', 'D', 'E', 'F', 'G'], ['A', 'B', 'C'],
          ['A', 'B', 'C', 'D', 'E', 'F', 'G'], ['A', 'B', 'C', 'D', 'F', 'G']];
        const lit = (k) => (on[k] || 0) > 0.35;
        const idx = map.findIndex((pat) => ['A', 'B', 'C', 'D', 'E', 'F', 'G'].every((k) => lit(k) === pat.includes(k)));
        dig.textContent = idx >= 0 ? String(idx) : '—';
        dig.setAttribute('fill', idx >= 0 ? '#ffb26b' : '#8a6a4a');
      }
    },
  },
};

// ---------------------------------------------------------- модули ----
const MODULES = {
  servo: {
    name: 'Сервопривод', category: 'Модули', w: 90, h: 64,
    pins: () => [
      { id: 'PWM', label: 'S', x: -30, y: 26, dir: 'down' },
      { id: 'VCC', label: '+', x: -10, y: 26, dir: 'down' },
      { id: 'GND', label: '−', x: 10, y: 26, dir: 'down' },
    ],
    render(comp) {
      const a = comp.props?.angle ?? 90;
      return partTag(comp, 90, 64, `
        <rect x="-26" y="-22" width="52" height="38" rx="4" fill="url(#sim-servo)" stroke="#123c60" stroke-width="1.1"/>
        <rect x="-23" y="-19" width="46" height="8" rx="3" fill="rgba(255,255,255,.22)"/>
        ${[0, 1, 2].map((i) => `<rect x="${-20 + i * 14}" y="8" width="10" height="4" rx="1" fill="rgba(0,0,0,.22)"/>`).join('')}
        <circle cx="0" cy="-4" r="13" fill="#0f2c42" stroke="#2c74ab"/>
        <g transform="rotate(${a - 90} 0 -4)">
          <rect x="-3.4" y="-30" width="6.8" height="26" rx="2.4" fill="#e9eef3" stroke="#b7c3cc" stroke-width=".7"/>
          <circle cx="0" cy="-30" r="4" fill="#f7fafc" stroke="#b7c3cc" stroke-width=".8"/>
          <circle cx="0" cy="-4" r="4.4" fill="#cfd8e0"/>
        </g>
        <text x="0" y="7" style="font:6px ui-monospace,monospace;fill:#9fc9e6;text-anchor:middle">${Math.round(a)}°</text>
        <text x="0" y="16" style="font:4.6px ui-monospace,monospace;fill:#7fb2d6;text-anchor:middle">SG90</text>
        <line x1="-30" y1="16" x2="-30" y2="26" stroke="url(#sim-metal-h)" stroke-width="2.4" stroke-linecap="round"/>
        <line x1="-10" y1="16" x2="-10" y2="26" stroke="#c0392b" stroke-width="2.4" stroke-linecap="round"/>
        <line x1="10" y1="16" x2="10" y2="26" stroke="#1b1b1b" stroke-width="2.4" stroke-linecap="round"/>`);
    },
    update(g, comp) {
      const a = comp.props?.angle ?? 90;
      const horn = g.querySelector('g[transform]');
      if (horn) horn.setAttribute('transform', `rotate(${a - 90} 0 -4)`);
      const t = g.querySelector('.body text');
      if (t) t.textContent = `${Math.round(a)}°`;
    },
  },

  lcd1602: {
    name: 'LCD 1602 (I2C)', category: 'Модули', w: 160, h: 76,
    pins: () => [
      { id: 'GND', label: 'G', x: -45, y: -34, dir: 'up' },
      { id: 'VCC', label: 'V', x: -25, y: -34, dir: 'up' },
      { id: 'SDA', label: 'SDA', x: -5, y: -34, dir: 'up' },
      { id: 'SCL', label: 'SCL', x: 15, y: -34, dir: 'up' },
    ],
    render(comp) {
      const lines = comp.props?.lines || ['', ''];
      const on = comp.props?.backlight !== false;
      const row = (i) => `<text x="-62" y="${-8 + i * 14}" style="font:9px ui-monospace,monospace;fill:${on ? '#0a2b1d' : '#0d1712'};letter-spacing:.6px">${esc((lines[i] || '').padEnd(16).slice(0, 16)).replace(/ /g, '\u00a0')}</text>`;
      return partTag(comp, 160, 76, `
        <rect x="-72" y="-30" width="144" height="56" rx="3" fill="url(#sim-pcb-soft)" stroke="#0b3a25" stroke-width="1.1"/>
        <rect x="-66" y="-26" width="132" height="48" rx="2" fill="#151c23" stroke="#2b3945"/>
        <rect x="-63" y="-23" width="126" height="42" rx="1.5" fill="${on ? '#8ce8a4' : '#3f7a52'}" stroke="#0d3a1f"/>
        <rect x="-63" y="-23" width="126" height="10" rx="1.5" fill="rgba(255,255,255,.18)"/>
        ${row(0)}${row(1)}
        ${[[-45, -30], [-25, -30], [-5, -30], [15, -30]].map(([x, y]) => `<line x1="${x}" y1="${y}" x2="${x}" y2="${y - 4}" stroke="url(#sim-metal-h)" stroke-width="2.4" stroke-linecap="round"/>`).join('')}
        <text x="0" y="22" style="font:4.8px ui-monospace,monospace;fill:#cfe9dc;text-anchor:middle">1602 · I2C · PCF8574</text>`);
    },
    update() {},
  },

  /**
   * LCD 1602 без I2C-переходника: настоящий HD44780 с 16-контактным разъёмом.
   * Выводы идут как в паспорте: 1 VSS, 2 VDD, 3 V0, 4 RS, 5 RW, 6 E,
   * 7…14 D0…D7, 15 A, 16 K. Шина данных подключается к выводам платы
   * напрямую — по 4 проводам (D4…D7) или по восьми, как в железе.
   */
  lcd1602p: {
    name: 'LCD 1602 (параллельный)', category: 'Модули', w: 252, h: 92,
    pins: () => {
      // имена выводов написаны на шелкографии (VSS, VDD, V0, RS, RW, E, D0…D7, A, K),
      // поэтому автоматические подписи у площадок не дублируем
      const ids = ['VSS', 'VDD', 'V0', 'RS', 'RW', 'E', 'D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'A', 'K'];
      return ids.map((id, i) => ({ id, label: '', x: -105 + i * 14, y: -40, dir: 'up' }));
    },
    render(comp) {
      const lines = comp.props?.lines || ['', ' '];
      const on = comp.props?.backlight !== false;
      const cells = (i) => esc(String(lines[i] || '').padEnd(16).slice(0, 16)).replace(/ /g, '\u00a0');
      const row = (i) => `<text class="lcd-row" x="-104" y="${-5 + i * 15}"
        style="font:11px ui-monospace,monospace;fill:${on ? '#0a2b1d' : '#0d1712'};letter-spacing:1.3px">${cells(i)}</text>`;
      const pads = Array.from({ length: 16 }, (_, i) => {
        const x = -105 + i * 14;
        return `<rect x="${x - 4}" y="-45" width="8" height="7" rx="1" fill="#d9b44a" stroke="#8a6f22" stroke-width=".5"/>
          <line x1="${x}" y1="-45" x2="${x}" y2="-49" stroke="url(#sim-metal-h)" stroke-width="2" stroke-linecap="round"/>
          <text x="${x}" y="-31" style="font:4.4px ui-monospace,monospace;fill:#dff2e6;text-anchor:middle">${
            ['VSS', 'VDD', 'V0', 'RS', 'RW', 'E', 'D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'A', 'K'][i]}</text>
          <text x="${x}" y="-25" style="font:3.6px ui-monospace,monospace;fill:#7fae95;text-anchor:middle">${i + 1}</text>`;
      }).join('');
      return partTag(comp, 252, 92, `
        <rect x="-126" y="-38" width="252" height="78" rx="3" fill="url(#sim-pcb-soft)" stroke="#0b3a25" stroke-width="1.1"/>
        ${pads}
        <circle cx="-119" cy="-33" r="2.1" fill="#0a1c14" stroke="#2f5c45" stroke-width=".6"/>
        <circle cx="119" cy="-33" r="2.1" fill="#0a1c14" stroke="#2f5c45" stroke-width=".6"/>
        <rect x="-110" y="-19" width="220" height="40" rx="2" fill="#151c23" stroke="#2b3945"/>
        <rect class="lcd-glass" x="-107" y="-16" width="214" height="34" rx="1.5" fill="${on ? '#8ce8a4' : '#4d8a60'}" stroke="#0d3a1f"/>
        <rect class="lcd-glow" x="-107" y="-16" width="214" height="34" rx="1.5" fill="#d8ffe6" opacity="0"/>
        <rect x="-107" y="-16" width="214" height="10" rx="1.5" fill="rgba(255,255,255,.16)"/>
        ${row(0)}${row(1)}
        <text x="0" y="31" style="font:4.8px ui-monospace,monospace;fill:#cfe9dc;text-anchor:middle">1602 · HD44780 · параллельный · RS/E/D4…D7 · подсветка A/K</text>`);
    },
    update(g, comp, env) {
      // Подсветка честная: яркость берётся из тока через A/K, а «выключить свет»
      // может и скетч (noBacklight). Без тока стекло просто зеленоватое, как у
      // настоящего экрана без подсветки, — буквы на нём всё равно видны.
      const b = Math.min(1, env.brightness || 0);
      const lit = b > 0.05 && comp.props?.backlight !== false;
      const glow = g.querySelector('.lcd-glow');
      if (glow) glow.setAttribute('opacity', String(Math.min(0.5, b * 0.5)));
      const glass = g.querySelector('.lcd-glass');
      if (glass) glass.setAttribute('fill', lit ? '#8ce8a4' : '#4d8a60');
      g.querySelectorAll('.lcd-row').forEach((t) => t.setAttribute('fill', lit ? '#0a2b1d' : '#12351f'));
    },
  },

  oled: {
    name: 'OLED 128×64', category: 'Модули', w: 120, h: 92,
    pins: () => [
      { id: 'GND', label: 'G', x: -30, y: -42, dir: 'up' },
      { id: 'VCC', label: 'V', x: -10, y: -42, dir: 'up' },
      { id: 'SDA', label: 'SDA', x: 10, y: -42, dir: 'up' },
      { id: 'SCL', label: 'SCL', x: 30, y: -42, dir: 'up' },
    ],
    render(comp) {
      const lines = comp.props?.lines || [];
      const text = lines.slice(0, 8).map((l, i) =>
        `<text x="-45" y="${-26 + i * 7}" style="font:6.5px ui-monospace,monospace;fill:#bde6ff">${esc(String(l).slice(0, 18))}</text>`).join('');
      return partTag(comp, 120, 92, `
        <rect x="-54" y="-38" width="108" height="76" rx="4" fill="url(#sim-dark-cell)" stroke="#24405c" stroke-width="1.1"/>
        <rect x="-49" y="-33" width="98" height="60" rx="2.5" fill="#050a12" stroke="#1b2f3f"/>
        <rect x="-47" y="-31" width="94" height="56" rx="2" fill="#04121f"/>
        <rect x="-47" y="-31" width="94" height="18" rx="2" fill="url(#sim-glass)"/>
        ${text}
        ${[[-30, -38], [-10, -38], [10, -38], [30, -38]].map(([x, y]) => `<line x1="${x}" y1="${y}" x2="${x}" y2="${y - 4}" stroke="url(#sim-metal-h)" stroke-width="2.4" stroke-linecap="round"/>`).join('')}
        <text x="0" y="33" style="font:4.8px ui-monospace,monospace;fill:#4f7799;text-anchor:middle">SSD1306 · 128×64</text>`);
    },
    update() {},
  },

  buzzer: {
    name: 'Зуммер', category: 'Модули', w: 60, h: 46,
    pins: () => [
      { id: '1', label: '+', x: -22, y: 12, dir: 'left' },
      { id: '2', label: '−', x: 22, y: 12, dir: 'right' },
    ],
    render(comp) {
      return partTag(comp, 60, 46, `
        ${lead(-22, -14, 12)}${lead(14, 22, 12)}
        <circle cx="0" cy="0" r="15" fill="#0b1116" opacity=".5"/>
        <circle cx="0" cy="0" r="14.5" fill="url(#sim-plastic)" stroke="#46586a" stroke-width="1"/>
        <circle cx="0" cy="0" r="9.5" fill="#111820" stroke="#2b3945"/>
        <circle cx="0" cy="0" r="2.4" fill="#05080a"/>
        ${[[-5, -3], [5, -3], [0, 5], [-5, 4], [5, 4]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.3" fill="#05080a"/>`).join('')}
        <ellipse cx="-4.6" cy="-6.5" rx="4" ry="2.4" fill="rgba(255,255,255,.35)" transform="rotate(-28 -4.6 -6.5)"/>
        <text class="note" x="0" y="-19" style="font:9px ui-monospace,monospace;fill:#5a6b7d;text-anchor:middle">♪</text>`);
    },
    update(g, comp, env) {
      const n = g.querySelector('.note');
      if (n) n.setAttribute('fill', env.sounding ? '#ffd166' : '#5a6b7d');
    },
  },

  // ---------------------------------------------------- новые модули ----
  relay: {
    name: 'Модуль реле 5 В', category: 'Модули', w: 124, h: 84,
    pins: () => [
      { id: 'IN', label: 'IN', x: -48, y: 32, dir: 'down' },
      { id: 'VCC', label: '+', x: -32, y: 32, dir: 'down' },
      { id: 'GND', label: '−', x: -16, y: 32, dir: 'down' },
      { id: 'COM', label: 'COM', x: 16, y: 32, dir: 'down' },
      { id: 'NO', label: 'NO', x: 34, y: 32, dir: 'down' },
      { id: 'NC', label: 'NC', x: 52, y: 32, dir: 'down' },
    ],
    render(comp) {
      const on = !!comp.props?.energized;
      return partTag(comp, 124, 84, `
        <rect x="-60" y="-32" width="120" height="58" rx="3" fill="#123047" stroke="#24506e"/>
        <rect x="-52" y="-24" width="52" height="42" rx="2" fill="#1b4f8a" stroke="#2f74b8"/>
        <text x="-26" y="-8" style="font:7px ui-monospace;fill:#a9d4f5;text-anchor:middle">SRD</text>
        <text x="-26" y="2" style="font:6px ui-monospace;fill:#8fbde3;text-anchor:middle">05VDC</text>
        <text x="-26" y="12" style="font:5.6px ui-monospace;fill:#8fbde3;text-anchor:middle">10A 250V</text>
        <line x1="2" y1="-32" x2="2" y2="26" stroke="#3f6f92" stroke-width="1" stroke-dasharray="3 3"/>
        <text x="0" y="-34" style="font:5.4px ui-monospace;fill:#5f8ba8;text-anchor:middle">изоляция</text>
        <circle class="coil" cx="14" cy="-12" r="6" fill="none" stroke="#c98a3a" stroke-width="1.6"/>
        <text x="14" y="2" style="font:5.4px ui-monospace;fill:#c9a06a;text-anchor:middle">катушка</text>
        <g class="arm" transform="rotate(${on ? 12 : -12} 30 12)">
          <line x1="30" y1="12" x2="44" y2="12" stroke="#cfe6ff" stroke-width="2"/>
        </g>
        <circle cx="30" cy="12" r="2" fill="#cfdae4"/>
        <circle cx="44" cy="6" r="2" fill="#cfdae4"/>
        <circle cx="44" cy="20" r="2" fill="#cfdae4"/>
        <circle class="ind" cx="14" cy="-24" r="2.6" fill="${on ? '#ff5544' : '#4a2a2a'}"/>
        <text class="rl-state" x="34" y="-22" style="font:6px ui-monospace;fill:${on ? '#ffd166' : '#7d93a6'};text-anchor:middle">${on ? 'щёлк: NO' : 'покой: NC'}</text>`);
    },
    update(g, comp) {
      const on = !!comp.props?.energized;
      const arm = g.querySelector('.arm');
      if (arm) arm.setAttribute('transform', `rotate(${on ? 12 : -12} 30 12)`);
      const ind = g.querySelector('.ind');
      if (ind) ind.setAttribute('fill', on ? '#ff5544' : '#4a2a2a');
      const t = g.querySelector('.rl-state');
      if (t) { t.textContent = on ? 'щёлк: NO' : 'покой: NC'; t.setAttribute('fill', on ? '#ffd166' : '#7d93a6'); }
    },
  },

  joystick: {
    name: 'Джойстик KY-023', category: 'Модули', w: 108, h: 104,
    pins: () => [
      { id: 'GND', label: '−', x: -40, y: 46, dir: 'down' },
      { id: 'VCC', label: '+', x: -20, y: 46, dir: 'down' },
      { id: 'VRx', label: 'VRx', x: 0, y: 46, dir: 'down' },
      { id: 'VRy', label: 'VRy', x: 20, y: 46, dir: 'down' },
      { id: 'SW', label: 'SW', x: 40, y: 46, dir: 'down' },
    ],
    render(comp) {
      const x = comp.props?.x ?? 0, y = comp.props?.y ?? -0.35;
      const px = x * 22, py = -y * 22;
      const pressed = !!comp.props?.pressed;
      return partTag(comp, 108, 104, `
        <rect x="-50" y="-42" width="100" height="82" rx="4" fill="#1b2430" stroke="#33465a"/>
        <rect x="-38" y="-34" width="76" height="66" rx="3" fill="#141c26" stroke="#27384a"/>
        <g class="base">
          <path d="M -30 26 h 60 M -30 26 l 6 -4 M -30 26 l 6 4 M 30 26 l -6 -4 M 30 26 l -6 4"
                stroke="#2f4a63" stroke-width="1.2" fill="none"/>
          <path d="M 0 -30 v 60 M 0 -30 l -4 6 M 0 -30 l 4 6 M 0 30 l -4 -6 M 0 30 l 4 -6"
                stroke="#2f4a63" stroke-width="1.2" fill="none"/>
        </g>
        <g class="stick" transform="translate(${px.toFixed(1)} ${py.toFixed(1)})">
          <circle cx="0" cy="0" r="15" fill="#0e1620" stroke="#3d5872" stroke-width="1.4"/>
          <circle cx="0" cy="0" r="${pressed ? 8 : 10}" fill="#2b3d4e" stroke="#5f7c8c"/>
          <circle cx="0" cy="0" r="4" fill="${pressed ? '#ffd166' : '#46586a'}"/>
        </g>
        <text class="js-vals" x="0" y="-34" style="font:6px ui-monospace;fill:#a8c0d2;text-anchor:middle">X ${x.toFixed(2)}  Y ${y.toFixed(2)}${pressed ? '  SW' : ''}</text>
        <rect data-role="stick" x="-46" y="-40" width="92" height="78" fill="transparent" style="cursor:move"/>`);
    },
    update(g, comp) {
      const x = comp.props?.x ?? 0, y = comp.props?.y ?? -0.35;
      const pressed = !!comp.props?.pressed;
      const st = g.querySelector('.stick');
      if (st) st.setAttribute('transform', `translate(${(x * 22).toFixed(1)} ${(-y * 22).toFixed(1)})`);
      const vals = g.querySelector('.js-vals');
      if (vals) vals.textContent = `X ${x.toFixed(2)}  Y ${y.toFixed(2)}${pressed ? '  SW' : ''}`;
    },
  },

  stepper28byj: {
    name: 'Шаговый 28BYJ-48 + ULN2003', category: 'Модули', w: 150, h: 122,
    pins: () => [
      { id: 'IN1', label: 'IN1', x: -50, y: 58, dir: 'down' },
      { id: 'IN2', label: 'IN2', x: -30, y: 58, dir: 'down' },
      { id: 'IN3', label: 'IN3', x: -10, y: 58, dir: 'down' },
      { id: 'IN4', label: 'IN4', x: 10, y: 58, dir: 'down' },
      { id: 'VCC', label: '+', x: 30, y: 58, dir: 'down' },
      { id: 'GND', label: '−', x: 50, y: 58, dir: 'down' },
    ],
    render(comp) {
      const ph = comp.props?.phases || [false, false, false, false];
      const a = comp.props?.angle ?? 0;
      const leds = ph.map((on, i) => `
        <circle class="ph ph${i}" cx="${-40 + i * 11}" cy="20" r="3" fill="${on ? '#ff5544' : '#3d2a2a'}"/>`).join('');
      return partTag(comp, 150, 122, `
        <rect x="-70" y="-56" width="140" height="106" rx="4" fill="#123a2c" stroke="#22614a"/>
        <rect x="-64" y="-50" width="58" height="94" rx="3" fill="#155f47" stroke="#2b8f6a"/>
        <text x="-35" y="-38" style="font:6px ui-monospace;fill:#9fe0c4;text-anchor:middle">ULN2003</text>
        <rect x="-56" y="-30" width="42" height="26" rx="2" fill="#0d1712" stroke="#2b8f6a"/>
        <text x="-35" y="-14" style="font:5.4px ui-monospace;fill:#6fae92;text-anchor:middle">2003A</text>
        ${leds}
        <g class="motor" transform="translate(34 -6)">
          <circle r="30" fill="#9aa6b2" stroke="#6d7885" stroke-width="1.4"/>
          <circle r="23" fill="#b7c2cc" stroke="#8b97a3" stroke-width="1"/>
          <g class="shaft" transform="rotate(${a.toFixed(1)})">
            <rect x="-2.6" y="-28" width="5.2" height="22" rx="2" fill="#5f6b78"/>
            <rect x="-2.6" y="6" width="5.2" height="22" rx="2" fill="#5f6b78"/>
            <circle r="7" fill="#e6edf3" stroke="#8b97a3"/>
            <path d="M 0 -6 v -4" stroke="#c0392b" stroke-width="3"/>
          </g>
        </g>
        <text class="sp-vals" x="34" y="34" style="font:6px ui-monospace;fill:#9fe0c4;text-anchor:middle">${Math.round(a)}° / ${comp.props?.steps || 0} шаг.</text>`);
    },
    update(g, comp) {
      const ph = comp.props?.phases || [false, false, false, false];
      ph.forEach((on, i) => {
        const el = g.querySelector(`.ph${i}`);
        if (el) el.setAttribute('fill', on ? '#ff5544' : '#3d2a2a');
      });
      const a = comp.props?.angle ?? 0;
      const sh = g.querySelector('.shaft');
      if (sh) sh.setAttribute('transform', `rotate(${a.toFixed(1)})`);
      const t = g.querySelector('.sp-vals');
      if (t) t.textContent = `${Math.round(a)}° / ${comp.props?.steps || 0} шаг.`;
    },
  },
};


// ------------------------------------------------------------- питание ----
const POWER = {
  battery9: {
    name: 'Батарейка 9 В', category: 'Питание', w: 78, h: 66,
    pins: () => [
      { id: '+', label: '+', x: -20, y: 30, dir: 'down' },
      { id: '−', label: '−', x: 20, y: 30, dir: 'down' },
    ],
    render(comp) {
      const v = Number(comp.props?.voltage) || 9;
      return partTag(comp, 78, 66, `
        <line x1="-20" y1="30" x2="-20" y2="24" stroke="#c0392b" stroke-width="2"/>
        <line x1="20" y1="30" x2="20" y2="24" stroke="#8aa4b8" stroke-width="2"/>
        <rect x="-30" y="-22" width="60" height="46" rx="4" fill="url(#sim-dark-cell)" stroke="#0d1218" stroke-width="1"/>
        <rect x="-30" y="-22" width="60" height="46" rx="4" fill="none" stroke="rgba(255,255,255,.12)"/>
        <rect x="-19" y="-30" width="17" height="9" rx="2.4" fill="url(#sim-metal)" stroke="#7d2b20"/>
        <rect x="3" y="-30" width="15" height="9" rx="2.4" fill="url(#sim-metal)" stroke="#7d93a6"/>
        <rect x="-24" y="-14" width="48" height="18" rx="2" fill="#1c5fa8" opacity=".85"/>
        <text x="0" y="0" style="font:12px ui-monospace,monospace;fill:#f2f7fb;text-anchor:middle;font-weight:700">${v.toFixed(1)} В</text>
        <text x="0" y="12" style="font:5.4px ui-monospace,monospace;fill:#dbe8f2;text-anchor:middle">КРОНА · 6F22</text>
        <text x="0" y="20" style="font:4.6px ui-monospace,monospace;fill:#a9c6e0;text-anchor:middle">алкалиновая</text>`);
    },
    update() {},
  },

  batteryAA: {
    name: 'Отсек 4×AA', category: 'Питание', w: 132, h: 72,
    pins: () => [
      { id: '+', label: '+', x: -22, y: 32, dir: 'down' },
      { id: '−', label: '−', x: 22, y: 32, dir: 'down' },
    ],
    render(comp) {
      const v = Number(comp.props?.voltage) || 6;
      const cells = [-48, -24, 0, 24].map((x, i) => `
        <rect x="${x}" y="-30" width="18" height="38" rx="3" fill="#2a3440" stroke="#46586a"/>
        <rect x="${x + 6}" y="-34" width="6" height="5" rx="1.5" fill="#c3ccd4"/>
        <rect x="${x + 2}" y="-22" width="14" height="8" rx="1" fill="${i % 2 ? '#c0392b' : '#3d5a7a'}"/>
        <text x="${x + 9}" y="2" style="font:5px ui-monospace;fill:#7d93a6;text-anchor:middle">1,5</text>`).join('');
      return partTag(comp, 132, 72, `
        <rect x="-62" y="-40" width="124" height="70" rx="3" fill="#101820" stroke="#2b3945"/>
        ${cells}
        <text x="0" y="20" style="font:6px ui-monospace;fill:#ffd166;text-anchor:middle">${v.toFixed(1)} В = 4 × 1,5 В</text>
        <line x1="-22" y1="22" x2="-22" y2="32" stroke="#c0392b" stroke-width="1.6"/>
        <line x1="22" y1="22" x2="22" y2="32" stroke="#8aa4b8" stroke-width="1.6"/>`);
    },
    update() {},
  },

  psu: {
    name: 'Лабораторный источник', category: 'Питание', w: 126, h: 84,
    pins: () => [
      { id: '+', label: '+', x: -24, y: 38, dir: 'down' },
      { id: '−', label: '−', x: 0, y: 38, dir: 'down' },
    ],
    render(comp) {
      const v = Number(comp.props?.voltage) || 5;
      return partTag(comp, 126, 84, `
        <rect x="-58" y="-38" width="116" height="66" rx="4" fill="#151d26" stroke="#33465a"/>
        <rect x="-50" y="-32" width="62" height="26" rx="2" fill="#04121f" stroke="#24405c"/>
        <text class="psu-v" x="-19" y="-13" style="font:13px ui-monospace;fill:#7ef29d;text-anchor:middle">${v.toFixed(1)}</text>
        <text x="-19" y="-2" style="font:5px ui-monospace;fill:#4f7799;text-anchor:middle">ВОЛЬТ</text>
        <circle cx="34" cy="-18" r="11" fill="#2a3440" stroke="#46586a"/>
        <line class="psu-knob" x1="34" y1="-18" x2="${34 + 8 * Math.cos((v / 12) * 4.7 - 2.35)}" y2="${-18 + 8 * Math.sin((v / 12) * 4.7 - 2.35)}"
              stroke="#c3ccd4" stroke-width="2"/>
        <text x="34" y="2" style="font:5px ui-monospace;fill:#5f8ba8;text-anchor:middle">0…12 В</text>
        <text x="-30" y="16" style="font:5.4px ui-monospace;fill:#8fbde3;text-anchor:middle">выход DC</text>
        <line x1="-24" y1="28" x2="-24" y2="38" stroke="#c0392b" stroke-width="1.6"/>
        <line x1="0" y1="28" x2="0" y2="38" stroke="#8aa4b8" stroke-width="1.6"/>`);
    },
    update(g, comp) {
      const v = Number(comp.props?.voltage) || 5;
      const t = g.querySelector('.psu-v');
      if (t) t.textContent = v.toFixed(1);
      const k = g.querySelector('.psu-knob');
      if (k) {
        const a = (v / 12) * 4.7 - 2.35;
        k.setAttribute('x2', String(34 + 8 * Math.cos(a)));
        k.setAttribute('y2', String(-18 + 8 * Math.sin(a)));
      }
    },
  },

  scope: {
    name: 'Осциллограф', category: 'Приборы', w: 156, h: 112,
    pins: () => [
      { id: 'CH1', label: '1', x: -74, y: -18, dir: 'left' },
      { id: 'CH2', label: '2', x: -74, y: 8, dir: 'left' },
      { id: 'GND', label: '⊥', x: 0, y: 50, dir: 'down' },
    ],
    render(comp) {
      return partTag(comp, 156, 112, `
        <rect x="-74" y="-50" width="148" height="94" rx="4" fill="#1a222c" stroke="#3a4b5c"/>
        <rect x="-62" y="-42" width="112" height="66" rx="2" fill="#04121f" stroke="#24405c"/>
        <g class="grid" stroke="#12283a" stroke-width=".6">
          ${[-3, -2, -1, 0, 1, 2, 3].map((i) => `<line x1="${-62}" y1="${-9 + i * 8}" x2="${50}" y2="${-9 + i * 8}"/>`).join('')}
          ${[-5, -3, -1, 1, 3, 5].map((i) => `<line x1="${-6 + i * 9}" y1="-42" x2="${-6 + i * 9}" y2="24"/>`).join('')}
        </g>
        <polyline class="ch1" points="" fill="none" stroke="#ffd166" stroke-width="1.4"/>
        <polyline class="ch2" points="" fill="none" stroke="#5ad2ff" stroke-width="1.4"/>
        <text class="read" x="0" y="34" style="font:6px ui-monospace;fill:#8fbde3;text-anchor:middle">— нет сигнала</text>
        <text x="-34" y="34" style="font:5px ui-monospace;fill:#4f7799;text-anchor:middle">1</text>
        <text x="-34" y="26" style="font:6px ui-monospace;fill:#ffd166;text-anchor:middle">●</text>
        <text x="-20" y="34" style="font:5px ui-monospace;fill:#4f7799;text-anchor:middle">2</text>
        <text x="-14" y="26" style="font:6px ui-monospace;fill:#5ad2ff;text-anchor:middle">●</text>
        <line x1="-74" y1="-18" x2="-62" y2="-18" stroke="#8aa4b8" stroke-width="1.2"/>
        <line x1="-74" y1="8" x2="-62" y2="8" stroke="#8aa4b8" stroke-width="1.2"/>
        <line x1="0" y1="44" x2="0" y2="50" stroke="#8aa4b8" stroke-width="1.2"/>`);
    },
    update(g, comp) {
      const tr = comp.__trace || { ch1: [], ch2: [], max: 0 };
      const draw = (sel, arr) => {
        const el = g.querySelector(sel);
        if (!el) return;
        if (!arr || arr.length < 2) { el.setAttribute('points', ''); return; }
        const full = Math.max(5, tr.max || 5);
        const n = arr.length;
        const pts = arr.map((v, i) => {
          const x = -62 + (i / (n - 1)) * 112;
          const y = 12 - Math.max(-1, Math.min(1, (v || 0) / full)) * 48;
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        });
        el.setAttribute('points', pts.join(' '));
      };
      draw('.ch1', tr.ch1);
      draw('.ch2', tr.ch2);
      const read = g.querySelector('.read');
      if (read) {
        const a = tr.ch1?.length ? tr.ch1[tr.ch1.length - 1] : null;
        const b = tr.ch2?.length ? tr.ch2[tr.ch2.length - 1] : null;
        if (a === null && b === null) read.textContent = '— нет сигнала';
        else if (tr.ch1pwm) read.textContent = `ШИМ ${Math.round(tr.ch1pwm.duty * 100)}% · ${tr.ch1pwm.vcc.toFixed(1)} В · CH1`;
        else if (tr.ch2pwm) read.textContent = `ШИМ ${Math.round(tr.ch2pwm.duty * 100)}% · ${tr.ch2pwm.vcc.toFixed(1)} В · CH2`;
        else {
          const fmt = (v) => (Math.abs(v) < 0.005 ? '0.00' : v.toFixed(2));
          read.textContent = `${a === null ? '—' : fmt(a)} / ${b === null ? '—' : fmt(b)} В`;
        }
      }
    },
  },

  multimeter: {
    name: 'Мультиметр', category: 'Приборы', w: 152, h: 122,
    pins: () => [
      { id: 'COM', label: 'COM', x: -46, y: 60, dir: 'down' },
      { id: 'VΩ', label: 'VΩ', x: -10, y: 60, dir: 'down' },
      { id: 'mA', label: 'mA', x: 26, y: 60, dir: 'down' },
    ],
    render(comp) {
      return partTag(comp, 152, 122, `
        <rect x="-74" y="-56" width="148" height="108" rx="7" fill="#161f29" stroke="#33465a"/>
        <rect x="-74" y="-56" width="148" height="19" rx="7" fill="#1d2833" stroke="#33465a"/>
        <text x="-62" y="-43" style="font:6px ui-monospace;fill:#8fbde3;text-anchor:start">DIGITAL MULTIMETER</text>
        <text x="60" y="-43" style="font:5.5px ui-monospace;fill:#4f7799;text-anchor:end">DT-830</text>
        <rect x="-66" y="-32" width="88" height="46" rx="3" fill="#0b1a14" stroke="#2c5c46"/>
        <text class="mm-value" x="-22" y="-9" style="font:15px ui-monospace;fill:#7ef29d;text-anchor:middle">0.00</text>
        <text class="mm-sub" x="-22" y="4" style="font:5.5px ui-monospace;fill:#57a884;text-anchor:middle">В · DC</text>
        <circle cx="46" cy="-18" r="16" fill="#232f3a" stroke="#46586a"/>
        <circle cx="46" cy="-18" r="11" fill="#1a232c" stroke="#2f3f4d"/>
        <line class="mm-dial" x1="46" y1="-18" x2="46" y2="-29" stroke="#e6eef5" stroke-width="2"/>
        <circle data-role="knob" cx="46" cy="-18" r="17" fill="transparent" style="cursor:pointer"/>
        <text class="mm-mode" x="46" y="6" style="font:6px ui-monospace;fill:#ffd166;text-anchor:middle">V DC</text>
        <text x="46" y="14" style="font:4.6px ui-monospace;fill:#5f8ba8;text-anchor:middle">режим</text>
        <circle cx="-46" cy="44" r="4.5" fill="#0d141b" stroke="#8aa4b8"/>
        <circle cx="-10" cy="44" r="4.5" fill="#0d141b" stroke="#c0392b"/>
        <circle cx="26" cy="44" r="4.5" fill="#0d141b" stroke="#c0392b"/>
        <line x1="-46" y1="48" x2="-46" y2="60" stroke="#8aa4b8" stroke-width="1.4"/>
        <line x1="-10" y1="48" x2="-10" y2="60" stroke="#c0392b" stroke-width="1.4"/>
        <line x1="26" y1="48" x2="26" y2="60" stroke="#c0392b" stroke-width="1.4"/>
        <text x="-74" y="52" style="font:4.4px ui-monospace;fill:#4f7799;text-anchor:start">CAT II 600V</text>`);
    },
    update(g, comp, env) {
      const info = env?.info || {};
      const mode = comp.props?.mode || 'V';
      const val = g.querySelector('.mm-value');
      const sub = g.querySelector('.mm-sub');
      const dial = g.querySelector('.mm-dial');
      const mlab = g.querySelector('.mm-mode');
      let main = '—';
      let subText = '';
      let warn = false;
      if (mode === 'A') {
        const i = Number(info.reading) || 0;
        if (info.overload) { main = '1L.'; subText = 'А · перегруз'; warn = true; }
        else if (i < 0.001) { main = (i * 1e6).toFixed(0); subText = 'мкА · DC'; }
        else if (i < 1) { main = (i * 1000).toFixed(1); subText = 'мА · DC'; }
        else { main = i.toFixed(2); subText = 'А · DC'; }
      } else if (mode === 'OHM' || mode === 'CONT') {
        const r = Number(info.resistance);
        if (!Number.isFinite(r) || r > 1e6) { main = '1L.'; subText = 'Ом · перегруз'; warn = true; }
        else if (r < 1000) { main = r.toFixed(1); subText = 'Ом'; }
        else { main = (r / 1000).toFixed(2); subText = 'кОм'; }
        if (mode === 'CONT') subText = (info.continuity ? 'ПИК · есть контакт' : 'обрыв') + '';
        if (info.busy) { subText += ' ⚠U'; warn = true; }
      } else {
        const v = Number(info.reading) || 0;
        main = v < 10 ? v.toFixed(2) : v.toFixed(1);
        subText = 'В · DC';
      }
      if (val) { val.textContent = main; val.setAttribute('fill', warn ? '#ff8a7a' : '#7ef29d'); }
      if (sub) sub.textContent = subText;
      if (dial) {
        const a = { V: -2.4, A: -0.9, OHM: 0.6, CONT: 2.1 }[mode] ?? -2.4;
        dial.setAttribute('x2', String(46 + 11 * Math.cos(a - Math.PI / 2)));
        dial.setAttribute('y2', String(-18 + 11 * Math.sin(a - Math.PI / 2)));
      }
      if (mlab) mlab.textContent = { V: 'V DC', A: 'A DC', OHM: 'Ω', CONT: 'ПИК' }[mode] || 'V DC';
    },
  },

  logicprobe: {
    name: 'Логический пробник', category: 'Приборы', w: 96, h: 118,
    pins: () => [
      { id: 'SIG', label: 'SIG', x: -48, y: -12, dir: 'left' },
      { id: 'GND', label: '⊥', x: 0, y: 52, dir: 'down' },
    ],
    render(comp) {
      return partTag(comp, 96, 118, `
        <rect x="-42" y="-46" width="84" height="92" rx="8" fill="#1b2430" stroke="#3a4b5c"/>
        <path d="M -42 -12 L -54 -12 L -54 -10 L -42 -10 Z" fill="#8aa4b8" stroke="#8aa4b8"/>
        <line x1="-48" y1="-12" x2="-42" y2="-12" stroke="#8aa4b8" stroke-width="1.6"/>
        <circle class="probe-led" cx="0" cy="-22" r="11" fill="#1e2a35" stroke="#4a5f72"/>
        <circle class="probe-core" cx="0" cy="-22" r="6" fill="#1e2a35"/>
        <text class="probe-text" x="0" y="4" style="font:8px ui-monospace;fill:#7d93a6;text-anchor:middle">LOW</text>
        <text class="probe-sub" x="0" y="17" style="font:5.5px ui-monospace;fill:#5f8ba8;text-anchor:middle">0.00 В</text>
        <text class="probe-freq" x="0" y="28" style="font:5.5px ui-monospace;fill:#ffd166;text-anchor:middle"></text>
        <line x1="0" y1="46" x2="0" y2="52" stroke="#8aa4b8" stroke-width="1.4"/>`);
    },
    update(g, comp, env) {
      const info = env?.info || {};
      const level = info.level || 'LOW';
      const led = g.querySelector('.probe-led');
      const core = g.querySelector('.probe-core');
      const txt = g.querySelector('.probe-text');
      const sub = g.querySelector('.probe-sub');
      const frq = g.querySelector('.probe-freq');
      const colors = { HIGH: '#ff5a4d', LOW: '#3fd07a', PULSE: '#ffd166', MID: '#ff9f43' };
      const c = colors[level] || '#7d93a6';
      if (led) { led.setAttribute('fill', c); led.setAttribute('opacity', '0.55'); }
      if (core) { core.setAttribute('fill', c); core.setAttribute('opacity', '0.95'); }
      if (txt) {
        txt.textContent = { HIGH: 'HIGH', LOW: 'LOW', PULSE: 'ИМП', MID: '??' }[level] || '—';
        txt.setAttribute('fill', c);
      }
      if (env?.level !== 'PULSE') {}
      if (sub) sub.textContent = `${(Number(info.voltage) || 0).toFixed(2)} В`;
      if (frq) {
        frq.textContent = level === 'PULSE'
          ? `≈${Math.round(info.freq || 490)} Гц · ${Math.round((info.duty || 0) * 100)} %`
          : '';
      }
    },
  },
};

function esc(s) { return String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])); }

// ------------------------------------------------------------- сборка ----

// ---------------------------------------------------------------- ещё детали ----
// Светодиоды разных видов, транзисторы, модули Arduino и сдвиговые регистры.
const EXTRA = {
  /**
   * USB-кабель: соединяет USB-разъёмы двух плат. Электрически это не провод —
   * данные идут «по протоколу»: Serial одной платы появляется в /dev/ttyACM0
   * другой (см. js/app.js → updateUsbLinks). Поэтому у выводов нет номиналов
   * и они ничего не закорачивают.
   */
  usbcable: {
    name: 'USB-кабель', category: 'Связь', w: 104, h: 54,
    pins: () => [
      { id: 'A', label: 'A', x: -52, y: 0, dir: 'left' },
      { id: 'B', label: 'B', x: 52, y: 0, dir: 'right' },
    ],
    render(comp) {
      return partTag(comp, 104, 54, `
        <path d="M -42 0 C -16 -20 16 20 42 0" stroke="#39434e" stroke-width="7" fill="none" stroke-linecap="round"/>
        <path d="M -42 0 C -16 -20 16 20 42 0" stroke="#8b9aa8" stroke-width="4.6" fill="none" stroke-linecap="round" opacity=".55"/>
        <path d="M -42 0 C -16 -20 16 20 42 0" stroke="#20272f" stroke-width="2.4" fill="none" stroke-linecap="round"/>
        <g class="plug-a">
          <rect x="-52" y="-9" width="18" height="18" rx="3" fill="url(#sim-metal)" stroke="#7f8b96" stroke-width=".9"/>
          <rect x="-49" y="-5" width="11" height="10" rx="1.6" fill="#1b2127"/>
        </g>
        <g class="plug-b">
          <rect x="34" y="-9" width="18" height="18" rx="3" fill="url(#sim-metal)" stroke="#7f8b96" stroke-width=".9"/>
          <rect x="38" y="-5" width="11" height="10" rx="1.6" fill="#1b2127"/>
        </g>
        <circle class="usb-led" cx="0" cy="-6" r="3.4" fill="#3fd07a" opacity=".16"/>
        <text x="0" y="-14" style="font:6px ui-monospace,monospace;fill:#7d93a6;text-anchor:middle">USB</text>`);
    },
    update(g, comp) {
      // зелёная точка горит, пока по кабелю идут данные
      const led = g.querySelector('.usb-led');
      const a = g.querySelector('.plug-a rect');
      const active = Date.now() - (Number(comp.props?.usbAt) || 0) < 300;
      if (led) led.setAttribute('opacity', active ? '.95' : '.16');
      if (a) a.setAttribute('stroke', active ? '#3fd07a' : '#7f8b96');
    },
  },

  ledBicolor: {
    name: 'Двухцветный светодиод', category: 'Компоненты', w: 70, h: 56,
    pins: () => [
      { id: 'A1', label: 'A1', x: -30, y: -8, dir: 'left' },
      { id: 'A2', label: 'A2', x: -30, y: 8, dir: 'left' },
      { id: 'K', label: 'K', x: 30, y: 0, dir: 'right' },
    ],
    render(comp) {
      return partTag(comp, 70, 56, `
        ${lead(-30, -13, -8)}${lead(-30, -13, 8)}${lead(13, 30, 0)}
        <circle class="halo1" cx="0" cy="-4" r="19" fill="#ff5544" opacity="0"/>
        <circle class="halo2" cx="0" cy="4" r="19" fill="#3fd07a" opacity="0"/>
        <circle cx="0" cy="1" r="13" fill="#0f1a22" opacity=".55"/>
        <circle cx="0" cy="0" r="13" fill="url(#sim-lens)" stroke="#9fb0bf" stroke-width="1.1"/>
        <circle cx="0" cy="0" r="12" fill="#e9eef3" fill-opacity=".16"/>
        <path d="M -3 -7 L 6 0 L -3 7 Z" fill="#e9a0a0" opacity=".75"/>
        <path d="M 3 7 L -6 0 L 3 -7 Z" fill="#9fe0b4" opacity=".6"/>
        <circle class="core" cx="0" cy="0" r="4.6" fill="#dfe8ef" opacity=".5"/>
        <ellipse cx="-4" cy="-5" rx="3.4" ry="2.2" fill="rgba(255,255,255,.8)" transform="rotate(-25 -4 -5)"/>
        <text x="0" y="27" style="font:5.5px ui-monospace,monospace;fill:#7d93a6;text-anchor:middle">2 кристалла · общий K</text>`);
    },
    update(g, comp, env) {
      const ch = env.info?.channels || [0, 0];
      const set = (sel, b) => { const el = g.querySelector(sel); if (el) el.setAttribute('opacity', String(Math.min(1, b) * 0.85)); };
      set('.halo1', ch[0]); set('.halo2', ch[1]);
      const core = g.querySelector('.core');
      if (core) {
        const m = Math.max(ch[0] || 0, ch[1] || 0);
        core.setAttribute('fill', m > 0.05
          ? `rgb(${Math.round(120 + 135 * Math.min(1, ch[0] || 0))},${Math.round(120 + 135 * Math.min(1, ch[1] || 0))},110)`
          : '#dfe8ef');
      }
    },
  },

  ledBar: {
    name: 'Линейка светодиодов (10)', category: 'Компоненты', w: 196, h: 52,
    pins: () => {
      const out = [];
      for (let i = 0; i < 10; i++) out.push({ id: String(i + 1), label: String(i + 1), x: -81 + i * 18, y: 28, dir: 'down' });
      out.push({ id: 'K', label: 'K', x: 104, y: 0, dir: 'right' });
      return out;
    },
    render(comp) {
      const leds = Array.from({ length: 10 }, (_, i) => `
        <circle class="halo" data-i="${i}" cx="${-81 + i * 18}" cy="0" r="13" fill="#7ef29d" opacity="0"/>
        <circle cx="${-81 + i * 18}" cy="0" r="7.6" fill="#0d151c" stroke="#33465a"/>
        <circle cx="${-81 + i * 18}" cy="-0.6" r="6.6" fill="url(#sim-lens)" opacity=".9"/>
        <circle cx="${-81 + i * 18 - 2}" cy="-3.4" r="2.2" fill="rgba(255,255,255,.6)"/>`).join('');
      return partTag(comp, 196, 52, `
        <rect x="-92" y="-15" width="184" height="30" rx="4" fill="url(#sim-dark-cell)" stroke="#33465a" stroke-width="1.1"/>
        <rect x="-90" y="-13" width="180" height="7" rx="3" fill="rgba(255,255,255,.10)"/>
        ${leds}
        <line x1="104" y1="0" x2="92" y2="0" stroke="url(#sim-metal-h)" stroke-width="2.4" stroke-linecap="round"/>`);
    },
    update(g, comp, env) {
      const ch = env.info?.channels || [];
      for (let i = 0; i < 10; i++) {
        const el = g.querySelector(`.halo[data-i="${i}"]`);
        if (el) el.setAttribute('opacity', String(Math.min(1, ch[i] || 0) * 0.8));
      }
    },
  },

  traffic: {
    name: 'Светофорный модуль', category: 'Компоненты', w: 82, h: 136,
    pins: () => [
      { id: 'R', label: 'R', x: -27, y: 68, dir: 'down' },
      { id: 'Y', label: 'Y', x: -9, y: 68, dir: 'down' },
      { id: 'G', label: 'G', x: 9, y: 68, dir: 'down' },
      { id: 'GND', label: '−', x: 27, y: 68, dir: 'down' },
    ],
    render(comp) {
      const lens = (cls, cy, color) => `
        <circle class="lamp ${cls}" cx="0" cy="${cy}" r="14" fill="${color}" stroke="rgba(0,0,0,.5)"/>
        <path d="M -17 ${cy - 17} a 17 17 0 0 1 34 0 z" fill="#0e141a" opacity=".85"/>
        <ellipse cx="-4" cy="${cy - 6}" rx="4.6" ry="2.8" fill="rgba(255,255,255,.35)" transform="rotate(-25 -4 ${cy - 6})"/>`;
      return partTag(comp, 82, 136, `
        <rect x="-33" y="-62" width="66" height="124" rx="8" fill="url(#sim-dark-cell)" stroke="#33465a" stroke-width="1.2"/>
        <rect x="-30" y="-59" width="60" height="118" rx="6" fill="none" stroke="rgba(255,255,255,.08)"/>
        ${lens('r', -38, '#4a1f1c')}
        ${lens('y', 0, '#4a3d1c')}
        ${lens('g', 38, '#1c4a2b')}
        ${['-27', '-9', '9', '27'].map((x) => `<line x1="${x}" y1="62" x2="${x}" y2="68" stroke="url(#sim-metal-h)" stroke-width="2.4" stroke-linecap="round"/>`).join('')}`);
    },
    update(g, comp, env) {
      const ch = env.info?.channels || [0, 0, 0];
      const colors = ['#ff5a4d', '#ffd166', '#3fd07a'];
      const dim = ['#4a1f1c', '#4a3d1c', '#1c4a2b'];
      ['r', 'y', 'g'].forEach((k, i) => {
        const el = g.querySelector(`.lamp.${k}`);
        if (!el) return;
        const b = Math.min(1, ch[i] || 0);
        el.setAttribute('fill', b > 0.05 ? colors[i] : dim[i]);
        el.setAttribute('opacity', b > 0.05 ? String(0.7 + b * 0.3) : '1');
      });
    },
  },

  pnp: {
    name: 'Транзистор PNP (BC557)', category: 'Компоненты', w: 78, h: 76,
    pins: () => [
      { id: 'B', label: 'B', x: -30, y: 6, dir: 'left' },
      { id: 'C', label: 'C', x: 22, y: -26, dir: 'up' },
      { id: 'E', label: 'E', x: 22, y: 32, dir: 'down' },
    ],
    render(comp) {
      return partTag(comp, 70, 72, `
        ${lead(-32, -16)}
        <line x1="10" y1="-30" x2="10" y2="-12" stroke="url(#sim-metal-h)" stroke-width="3" stroke-linecap="round"/>
        <line x1="10" y1="12" x2="10" y2="30" stroke="url(#sim-metal-h)" stroke-width="3" stroke-linecap="round"/>
        <path d="M -16 -20 L 8 -20 A 12 12 0 0 1 8 20 L -16 20 Z" fill="url(#sim-plastic)" stroke="#2b3945" stroke-width="1.2"/>
        <path d="M -10 -14 L 0 -14" stroke="rgba(255,255,255,.22)" stroke-width="2.6"/>
        <ellipse cx="-8" cy="-13" rx="5" ry="2.6" fill="rgba(255,255,255,.14)" transform="rotate(-12 -8 -13)"/>
        <line x1="-16" y1="0" x2="-4" y2="0" stroke="#dfe8ef" stroke-width="1.8"/>
        <line x1="-4" y1="-11" x2="-4" y2="11" stroke="#dfe8ef" stroke-width="2.4"/>
        <line x1="-4" y1="-6" x2="10" y2="-12" stroke="#dfe8ef" stroke-width="1.6"/>
        <line x1="-4" y1="6" x2="10" y2="12" stroke="#dfe8ef" stroke-width="1.6"/>
        <path class="arrow" d="M -1 -6 L 8 -6 L 2 -12 Z" fill="#8aa4b8"/>
        <text x="-4" y="17" style="font:5px ui-monospace,monospace;fill:#93a4b2;text-anchor:middle">BC557</text>
        <text x="0" y="50" style="font:6px ui-monospace,monospace;fill:#7d93a6;text-anchor:middle">PNP · открыт низким</text>`);
    },
    update(g, comp, env) {
      const on = !!env.info?.on;
      const arrow = g.querySelector('.arrow');
      if (arrow) arrow.setAttribute('fill', on ? '#7ef29d' : '#8aa4b8');
    },
  },

  mosfet: {
    name: 'MOSFET IRF540N', category: 'Компоненты', w: 86, h: 80,
    pins: () => [
      { id: 'G', label: 'G', x: -34, y: 6, dir: 'left' },
      { id: 'D', label: 'D', x: 24, y: -28, dir: 'up' },
      { id: 'S', label: 'S', x: 24, y: 34, dir: 'down' },
    ],
    render(comp) {
      return partTag(comp, 86, 80, `
        <line x1="-34" y1="6" x2="-20" y2="6" stroke="url(#sim-metal-h)" stroke-width="3" stroke-linecap="round"/>
        <line x1="24" y1="-28" x2="24" y2="-6" stroke="url(#sim-metal-h)" stroke-width="3" stroke-linecap="round"/>
        <line x1="24" y1="18" x2="24" y2="34" stroke="url(#sim-metal-h)" stroke-width="3" stroke-linecap="round"/>
        <rect x="8" y="-24" width="32" height="18" rx="2" fill="url(#sim-metal)" stroke="#7d8790" stroke-width="1"/>
        <circle cx="24" cy="-17" r="3.6" fill="#0e1318" stroke="#98a4ae"/>
        <rect x="-20" y="-6" width="40" height="34" rx="4" fill="url(#sim-plastic)" stroke="#2b3945" stroke-width="1.2"/>
        <path d="M -14 -2 L 12 -2" stroke="rgba(255,255,255,.22)" stroke-width="2.2"/>
        <line x1="-20" y1="-6" x2="-20" y2="22" stroke="#c3ccd4" stroke-width="2"/>
        <line x1="-14" y1="-6" x2="-14" y2="22" stroke="#c3ccd4" stroke-width="2"/>
        <line x1="-14" y1="-6" x2="24" y2="-6" stroke="#c3ccd4" stroke-width="1.6"/>
        <line x1="-14" y1="22" x2="24" y2="22" stroke="#c3ccd4" stroke-width="1.6"/>
        <path class="chan" d="M -2 -6 L 8 -6 L 8 22 L -2 22" fill="none" stroke="#8aa4b8" stroke-width="1.6"/>
        <text x="16" y="14" style="font:5px ui-monospace,monospace;fill:#9db2c5;text-anchor:middle">IRF540N</text>
        <text class="hint" x="0" y="40" style="font:5.4px ui-monospace,monospace;fill:#7d93a6;text-anchor:middle">n-канал, Rds≈0,05 Ом</text>`);
    },
    update(g, comp, env) {
      const on = !!env.info?.on;
      const ch = g.querySelector('.chan');
      if (ch) ch.setAttribute('stroke', on ? '#7ef29d' : '#8aa4b8');
      const hint = g.querySelector('.hint');
      if (hint) {
        const r = env.info?.rds;
        hint.textContent = on ? `открыт · ${(Math.max(0.05, r || 0.05)).toFixed(2)} Ом` : 'n-канал, закрыт';
      }
    },
  },

  tip120: {
    name: 'Транзистор Дарлингтон TIP120', category: 'Компоненты', w: 84, h: 84,
    pins: () => [
      { id: 'B', label: 'B', x: -32, y: 8, dir: 'left' },
      { id: 'C', label: 'C', x: 24, y: -30, dir: 'up' },
      { id: 'E', label: 'E', x: 24, y: 36, dir: 'down' },
    ],
    render(comp) {
      return partTag(comp, 84, 84, `
        <line x1="-32" y1="8" x2="-14" y2="8" stroke="url(#sim-metal-h)" stroke-width="3" stroke-linecap="round"/>
        <line x1="24" y1="-30" x2="24" y2="-6" stroke="url(#sim-metal-h)" stroke-width="3" stroke-linecap="round"/>
        <line x1="24" y1="16" x2="24" y2="36" stroke="url(#sim-metal-h)" stroke-width="3" stroke-linecap="round"/>
        <rect x="6" y="-26" width="36" height="20" rx="2" fill="url(#sim-metal)" stroke="#7d8790" stroke-width="1"/>
        <circle cx="24" cy="-18" r="4" fill="#0e1318" stroke="#98a4ae"/>
        <rect x="-6" y="-8" width="60" height="42" rx="4" fill="url(#sim-plastic)" stroke="#2b3945" stroke-width="1.2"/>
        <path d="M 0 -4 L 30 -4" stroke="rgba(255,255,255,.22)" stroke-width="2.4"/>
        <line x1="-14" y1="0" x2="-14" y2="26" stroke="#dfe8ef" stroke-width="2"/>
        <line x1="-14" y1="8" x2="24" y2="4" stroke="#dfe8ef" stroke-width="1.6"/>
        <line x1="-14" y1="20" x2="24" y2="22" stroke="#dfe8ef" stroke-width="1.6"/>
        <text x="16" y="10" style="font:5.4px ui-monospace,monospace;fill:#9db2c5;text-anchor:middle">TIP120</text>
        <text class="hint" x="16" y="56" style="font:5.4px ui-monospace,monospace;fill:#7d93a6;text-anchor:middle">hFE≈1000, 5 А</text>`);
    },
    update(g, comp, env) {
      const hint = g.querySelector('.hint');
      if (hint) {
        const ic = env.info?.ic;
        hint.textContent = env.info?.on ? `открыт · ${(ic || 0).toFixed(2)} А` : 'hFE≈1000, 5 А';
      }
    },
  },

  l298n: {
    name: 'Драйвер двигателя L298N', category: 'Модули', w: 160, h: 124,
    // У модуля два канала: IN1/IN2 через ENA — мотор A, IN3/IN4 через ENB — мотор B.
    pins: () => [
      { id: 'ENA', label: 'ENA', x: -86, y: -46, dir: 'left' },
      { id: 'IN1', label: 'IN1', x: -86, y: -28, dir: 'left' },
      { id: 'IN2', label: 'IN2', x: -86, y: -10, dir: 'left' },
      { id: 'IN3', label: 'IN3', x: -86, y: 8, dir: 'left' },
      { id: 'IN4', label: 'IN4', x: -86, y: 26, dir: 'left' },
      { id: 'ENB', label: 'ENB', x: -86, y: 44, dir: 'left' },
      { id: 'OUT1', label: 'OUT1', x: 86, y: -40, dir: 'right' },
      { id: 'OUT2', label: 'OUT2', x: 86, y: -22, dir: 'right' },
      { id: 'OUT3', label: 'OUT3', x: 86, y: 2, dir: 'right' },
      { id: 'OUT4', label: 'OUT4', x: 86, y: 20, dir: 'right' },
      { id: 'VCC', label: '5V', x: -28, y: 66, dir: 'down' },
      { id: 'GND', label: '−', x: 28, y: 66, dir: 'down' },
    ],
    render(comp) {
      const holes = [[-70, -54], [70, -54], [-70, 54], [70, 54]];
      const header = Array.from({ length: 6 }, (_, i) => `
        <rect x="-76" y="${-52 + i * 18}" width="12" height="14" rx="1.5" fill="#0d1319"/>
        <circle cx="-70" cy="${-45 + i * 18}" r="3" fill="url(#sim-gold)"/>
        <circle cx="-70" cy="${-45 + i * 18}" r="1.2" fill="#0a0f14"/>`).join('');
      const terminal = (x, y, n) => Array.from({ length: n }, (_, i) => `
        <rect x="${x}" y="${y + i * 15}" width="18" height="13" rx="1.5" fill="#126b3f"/>
        <circle cx="${x + 9}" cy="${y + i * 15 + 6.5}" r="4.2" fill="#0e1519" stroke="#cfd8e0" stroke-width=".8"/>
        <line x1="${x + 5.4}" y1="${y + i * 15 + 6.5}" x2="${x + 12.6}" y2="${y + i * 15 + 6.5}" stroke="#8d9aa6" stroke-width="1.6"/>`).join('');
      return partTag(comp, 160, 124, `
        <rect x="-80" y="-62" width="160" height="124" rx="4" fill="url(#sim-pcb-soft)" stroke="#0b3a25" stroke-width="1.2"/>
        ${holes.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.2" fill="#0a1218" stroke="#cfd8e0" stroke-width=".9"/>`).join('')}

        <!-- радиатор: под ним силовая микросхема моста -->
        <rect x="-30" y="-54" width="78" height="42" rx="2" fill="url(#sim-heatsink)" stroke="#5e1a14" stroke-width="1"/>
        ${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="${-28 + i * 13}" y="-54" width="4" height="42" fill="rgba(0,0,0,.24)"/>`).join('')}
        <text x="9" y="-38" style="font:7px ui-monospace,monospace;fill:#ffe6df;text-anchor:middle">L298N</text>
        <text x="9" y="-28" style="font:4.6px ui-monospace,monospace;fill:#f3c9c1;text-anchor:middle">DUAL H-BRIDGE</text>

        <!-- гребёнка входов: ENA, IN1…IN4, ENB -->
        <rect x="-77" y="-54" width="14" height="106" rx="2" fill="#10171d" stroke="#22303c" stroke-width=".7"/>
        ${header}

        <!-- клеммники выходов: два канала -->
        ${terminal(56, -50, 2)}
        ${terminal(56, -6, 2)}
        <text x="65" y="-54" style="font:4.6px ui-monospace,monospace;fill:#9db2c5;text-anchor:middle">MOTOR A</text>
        <text x="65" y="-10" style="font:4.6px ui-monospace,monospace;fill:#9db2c5;text-anchor:middle">MOTOR B</text>

        <!-- питание: +5…35 В и земля -->
        <rect x="-42" y="46" width="84" height="16" rx="2" fill="#126b3f" stroke="#0b3a25" stroke-width=".8"/>
        ${[-28, 28].map((x) => `<circle cx="${x}" cy="54" r="5" fill="#0e1519" stroke="#cfd8e0" stroke-width=".9"/>
          <line x1="${x - 3.8}" y1="54" x2="${x + 3.8}" y2="54" stroke="#8d9aa6" stroke-width="1.7"/>`).join('')}
        <text x="-28" y="42" style="font:5px ui-monospace,monospace;fill:#9db2c5;text-anchor:middle">−</text>
        <text x="28" y="42" style="font:5px ui-monospace,monospace;fill:#9db2c5;text-anchor:middle">+5…35 В</text>

        <circle class="led" cx="44" cy="30" r="3.6" fill="#3a4b5c" stroke="#1b2530"/>
        <text x="44" y="41" style="font:4.6px ui-monospace,monospace;fill:#9db2c5;text-anchor:middle">ON</text>`);
    },
    update(g, comp, env) {
      const led = g.querySelector('.led');
      if (led) led.setAttribute('fill', env.info?.enabled ? '#3fd07a' : '#3a4b5c');
    },
  },

  dcmotor: {
    name: 'Мотор постоянного тока', category: 'Модули', w: 108, h: 96,
    pins: () => [
      { id: 'M+', label: '+', x: -38, y: 0, dir: 'left' },
      { id: 'M-', label: '−', x: 20, y: 46, dir: 'down' },
    ],
    render(comp) {
      return partTag(comp, 108, 96, `
        <line x1="-38" y1="0" x2="-28" y2="0" stroke="#c0392b" stroke-width="2.4"/>
        <line x1="20" y1="34" x2="20" y2="46" stroke="#1b1b1b" stroke-width="2.4"/>
        <rect x="-28" y="-26" width="58" height="62" rx="7" fill="url(#sim-metal)" stroke="#6f7b86" stroke-width="1.2"/>
        <rect x="-26" y="-24" width="54" height="10" rx="4" fill="rgba(255,255,255,.35)"/>
        <rect x="-28" y="-26" width="10" height="62" rx="4" fill="rgba(0,0,0,.18)"/>
        ${[0, 1, 2].map((i) => `<rect x="-24" y="${8 + i * 9}" width="48" height="3" rx="1.5" fill="rgba(0,0,0,.22)"/>`).join('')}
        <circle cx="0" cy="0" r="19" fill="url(#sim-dark-cell)" stroke="#4a5a67" stroke-width="1.2"/>
        <circle cx="0" cy="0" r="15" fill="none" stroke="rgba(255,255,255,.10)"/>
        <g class="rotor">
          <path d="M 0 -13 L 5 0 L 0 13 L -5 0 Z" fill="#8fbde3" opacity=".9"/>
          <circle cx="0" cy="0" r="3" fill="#dfe8ef"/>
        </g>
        <circle cx="0" cy="0" r="3.4" fill="url(#sim-metal)" stroke="#5a6672"/>
        <text x="0" y="27" style="font:5.4px ui-monospace,monospace;fill:#7d93a6;text-anchor:middle">DC 3…6 В</text>
        <text class="hint" x="21" y="52" style="font:5.4px ui-monospace,monospace;fill:#8fbde3;text-anchor:middle">0 об/мин</text>`);
    },
    update(g, comp, env) {
      const rotor = g.querySelector('.rotor');
      const a = Number(env.info?.angle) || 0;
      if (rotor) rotor.setAttribute('transform', `rotate(${a.toFixed(1)})`);
      const hint = g.querySelector('.hint');
      if (hint) hint.textContent = `${Math.round(env.info?.rpm || 0)} об/мин`;
    },
  },

  keypad: {
    name: 'Клавиатура 4×4', category: 'Модули', w: 128, h: 148,
    pins: () => {
      const out = [];
      for (let i = 0; i < 4; i++) out.push({ id: `R${i + 1}`, label: `R${i + 1}`, x: -54, y: -42 + i * 15, dir: 'left' });
      for (let i = 0; i < 4; i++) out.push({ id: `C${i + 1}`, label: `C${i + 1}`, x: 54, y: -42 + i * 15, dir: 'right' });
      return out;
    },
    render(comp) {
      const keys = ['1', '2', '3', 'A', '4', '5', '6', 'B', '7', '8', '9', 'C', '*', '0', '#', 'D'];
      const cells = keys.map((k, i) => {
        const r = Math.floor(i / 4), c = i % 4;
        const x = -34 + c * 23, y = -42 + r * 23;
        return `<g>
            <rect x="${x - 9}" y="${y - 8.4}" width="18" height="18" rx="4" fill="rgba(0,0,0,.45)"/>
            <rect data-role="key" data-key="${i}" x="${x - 9}" y="${y - 9.6}" width="18" height="18" rx="4"
                  fill="#22303c" stroke="#3d5566" stroke-width="1" style="cursor:pointer"/>
            <rect x="${x - 7.6}" y="${y - 8.4}" width="15.2" height="5.4" rx="2.6" fill="rgba(255,255,255,.12)" pointer-events="none"/>
            <text x="${x}" y="${y + 2.4}" style="font:7px ui-monospace,monospace;fill:#dfe9f2;text-anchor:middle;pointer-events:none">${k}</text>
          </g>`;
      }).join('');
      return partTag(comp, 128, 148, `
        <rect x="-46" y="-56" width="92" height="110" rx="6" fill="url(#sim-dark-cell)" stroke="#33465a" stroke-width="1.2"/>
        <rect x="-43" y="-53" width="86" height="104" rx="5" fill="#182029" stroke="#243442"/>
        ${cells}
        ${[[-46, -42], [-46, -27], [-46, -12], [-46, 3], [46, -42], [46, -27], [46, -12], [46, 3]]
          .map(([x, y]) => `<line x1="${x}" y1="${y}" x2="${x > 0 ? 40 : -40}" y2="${y}" stroke="url(#sim-metal-h)" stroke-width="2.2" stroke-linecap="round"/>`).join('')}`);
    },
    update(g, comp, env) {
      const pressed = comp.props?.pressed;
      g.querySelectorAll('[data-role="key"]').forEach((el) => {
        const on = pressed !== null && pressed !== undefined && Number(pressed) === Number(el.dataset.key);
        el.setAttribute('fill', on ? '#3fd07a' : '#22303c');
      });
    },
  },

  sr595: {
    name: 'Сдвиговый регистр 74HC595', category: 'Модули', w: 156, h: 158,
    pins: () => {
      const left = [['DS', 'DS'], ['SHCP', 'SH'], ['STCP', 'ST'], ['OE', 'OE'], ['MR', 'MR']];
      const out = left.map(([id, label], i) => ({ id, label, x: -84, y: -54 + i * 22, dir: 'left' }));
      for (let i = 0; i < 8; i++) out.push({ id: `Q${'ABCDEFGH'[i]}`, label: `Q${'ABCDEFGH'[i]}`, x: 84, y: -54 + i * 15, dir: 'right' });
      return out;
    },
    render(comp) {
      const outs = 'ABCDEFGH'.split('').map((n, i) => `
        <line x1="60" y1="${-54 + i * 15}" x2="84" y2="${-54 + i * 15}" stroke="url(#sim-metal-h)" stroke-width="2.6" stroke-linecap="round"/>
        <circle class="bit" data-i="${i}" cx="72" cy="${-54 + i * 15}" r="2.8" fill="#2a3440" stroke="#46586a"/>`).join('');
      const ins = ['DS', 'SH', 'ST', 'OE', 'MR'].map((n, i) => `
        <line x1="-84" y1="${-54 + i * 22}" x2="-60" y2="${-54 + i * 22}" stroke="url(#sim-metal-h)" stroke-width="2.6" stroke-linecap="round"/>`).join('');
      return partTag(comp, 156, 158, `
        ${dipBody({ w: 120, h: 124, label: '74HC595', sub: '8-bit shift register · DIP-16', legs: 8 })}
        ${ins}${outs}
        <rect x="-46" y="-24" width="40" height="12" rx="2" fill="#08130d" stroke="#1d3b2a"/>
        <text class="bind" x="-26" y="-15" style="font:7px ui-monospace,monospace;fill:#3fd07a;text-anchor:middle;letter-spacing:1px">00000000</text>
        <text x="-26" y="-30" style="font:5px ui-monospace,monospace;fill:#5f8ba8;text-anchor:middle">выходы QA…QH</text>`);
    },
    update(g, comp, env) {
      const bits = env.info?.bits || [0, 0, 0, 0, 0, 0, 0, 0];
      g.querySelectorAll('.bit').forEach((el) => {
        el.setAttribute('fill', bits[Number(el.dataset.i)] ? '#3fd07a' : '#2a3440');
      });
      const b = g.querySelector('.bind');
      if (b) b.textContent = bits.join('');
    },
  },

  sr165: {
    name: 'Сдвиговый регистр 74HC165', category: 'Модули', w: 156, h: 150,
    pins: () => {
      const out = [];
      for (let i = 0; i < 8; i++) out.push({ id: `D${i}`, label: `D${i}`, x: -84, y: -56 + i * 15, dir: 'left' });
      [['PL', -56], ['CP', -38], ['CE', -20], ['Q7', -2]].forEach(([id, y]) => out.push({ id, label: id, x: 84, y, dir: 'right' }));
      return out;
    },
    render(comp) {
      const ins = Array.from({ length: 8 }, (_, i) => `
        <line x1="-84" y1="${-56 + i * 15}" x2="-60" y2="${-56 + i * 15}" stroke="url(#sim-metal-h)" stroke-width="2.6" stroke-linecap="round"/>`).join('');
      const outs = [['PL', -56], ['CP', -38], ['CE', -20], ['Q7', -2]].map(([n, y]) => `
        <line x1="60" y1="${y}" x2="84" y2="${y}" stroke="url(#sim-metal-h)" stroke-width="2.6" stroke-linecap="round"/>`).join('');
      return partTag(comp, 156, 150, `
        ${dipBody({ w: 120, h: 118, label: '74HC165', sub: 'parallel-in / serial-out', legs: 8 })}
        ${ins}${outs}
        <circle class="q" cx="72" cy="-2" r="3.2" fill="#2a3440" stroke="#46586a"/>`);
    },
    update(g, comp, env) {
      const q = g.querySelector('.q');
      if (q) q.setAttribute('fill', env.info?.q7 ? '#3fd07a' : '#2a3440');
    },
  },
};

// ---------------------------------------------- адресные светодиоды WS2812 ----
/*
 * WS2812 / NeoPixel: внутри каждого светодиода стоит микросхема-драйвер, и все
 * они соединены в цепочку «данные → данные». Поэтому с платы идёт всего один
 * провод DIN, а цвет каждого светодиода задаётся по адресу.
 *
 * Деталь показывает то, что попало на ленту после show(): до этого горит
 * прежняя картинка — как у настоящей адресной ленты.
 */
/** Цвет одного светодиода: и для первой отрисовки, и для обновления на ходу.
 *  Глаз видит яркость нелинейно, поэтому к картинке применяем гамму — при
 *  setBrightness(40) лента всё равно светится, как настоящая. */
function wsShade(comp, i, power = 1) {
  const bright = Math.max(0, Math.min(255, Number(comp?.props?.brightness ?? 255))) / 255;
  const k = Math.pow(bright, 0.62) * power;
  const px = Array.isArray(comp?.props?.pixels) ? comp.props.pixels : [];
  const c = px[i] || [0, 0, 0];
  const r0 = Number(c[0]) || 0, g0 = Number(c[1]) || 0, b0 = Number(c[2]) || 0;
  const r = Math.round(r0 * k), gg = Math.round(g0 * k), b = Math.round(b0 * k);
  const lum = (r0 + g0 + b0) / 765;
  // горящий кристалл светится ярче корпуса: подмешиваем белый — так лента
  // читается и на малой яркости, как настоящая под прозрачной заливкой
  const m = Math.min(0.8, Math.pow(lum, 0.5) * k * 1.1 + 0.12);
  const lit = r + gg + b > 8;
  return {
    lit,
    fill: `rgb(${r},${gg},${b})`,
    core: lit
      ? `rgb(${Math.round(r + (255 - r) * m)},${Math.round(gg + (255 - gg) * m)},${Math.round(b + (255 - b) * m)})`
      : '#0b1015',
    glowOpacity: (lum * k * 0.6).toFixed(2),
  };
}

/** Корпус одного светодиода ленты. sh — заранее посчитанный цвет (wsShade). */
const WS_CELL = (x, y, size, i, sh = null, blur = 0, glowFactor = 0.85) => `
  <circle class="px-glow" data-i="${i}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(size * glowFactor).toFixed(1)}"
          fill="${sh ? sh.fill : '#000'}" opacity="${sh ? sh.glowOpacity : 0}"
          ${blur ? `style="filter:blur(${blur}px)"` : ''}/>
  <rect x="${(x - size / 2).toFixed(1)}" y="${(y - size / 2).toFixed(1)}" width="${size}" height="${size}"
        rx="${(size * 0.2).toFixed(1)}" fill="#131a21" stroke="#232e39" stroke-width=".7"/>
  <rect class="px" data-i="${i}" x="${(x - size * 0.33).toFixed(1)}" y="${(y - size * 0.33).toFixed(1)}"
        width="${(size * 0.66).toFixed(1)}" height="${(size * 0.66).toFixed(1)}"
        rx="${(size * 0.14).toFixed(1)}" fill="${sh ? sh.fill : '#1b232c'}"/>
  <circle class="px-core" data-i="${i}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}"
          r="${(size * 0.19).toFixed(1)}" fill="${sh ? sh.core : '#0b1015'}"/>
  <rect x="${(x - size * 0.27).toFixed(1)}" y="${(y - size * 0.28).toFixed(1)}" width="${(size * 0.26).toFixed(1)}"
        height="${(size * 0.14).toFixed(1)}" rx=".6" fill="rgba(255,255,255,.16)"/>`;

/** Контактные площадки на конце ленты: золото и сверление, как на текстолите. */
const WS_PADS = (pins) => pins.map((p) => `
  <rect x="${(p.x - 4.8).toFixed(1)}" y="${(p.y - 4.8).toFixed(1)}" width="9.6" height="9.6" rx="1.2" fill="#0a0f14"/>
  <rect x="${(p.x - 4).toFixed(1)}" y="${(p.y - 4).toFixed(1)}" width="8" height="8" rx="1" fill="url(#sim-gold)" opacity=".95"/>
  <circle cx="${p.x}" cy="${p.y}" r="1.7" fill="url(#sim-drill)"/>`).join('');

/** Сколько светодиодов у детали на схеме (физический размер, не адресов в скетче). */
const WS_CAPACITY = { ws2812: 8, ws2812m: 64, ws2812r: 12, ws2812s: 1 };

/** Обновление картинки: цвет из props.pixels, яркость и наличие питания. */
function wsUpdate(g, comp, env) {
  const cap = WS_CAPACITY[comp.type] || 8;
  const power = env?.info?.powered === false ? 0 : 1;
  for (let i = 0; i < cap; i++) {
    const sh = wsShade(comp, i, power);
    const el = g.querySelector(`.px[data-i="${i}"]`);
    if (el) {
      el.setAttribute('fill', sh.fill);
      el.setAttribute('opacity', sh.lit ? '1' : '.9');
    }
    const core = g.querySelector(`.px-core[data-i="${i}"]`);
    if (core) core.setAttribute('fill', sh.core);
    const glow = g.querySelector(`.px-glow[data-i="${i}"]`);
    if (glow) {
      glow.setAttribute('fill', sh.fill);
      glow.setAttribute('opacity', sh.glowOpacity);
    }
  }
}

const WS2812 = {
  ws2812: {
    name: 'Лента WS2812 (8)', category: 'Компоненты', w: 216, h: 48, pixels: 8,
    pins: () => [
      { id: '5V', label: '5V', x: -108, y: -12, dir: 'left' },
      { id: 'DIN', label: 'DIN', x: -108, y: 0, dir: 'left' },
      { id: 'GND', label: 'GND', x: -108, y: 12, dir: 'left' },
      { id: 'DOUT', label: 'DOUT', x: 108, y: 0, dir: 'right' },
    ],
    render(comp) {
      const pins = this.pins(comp);
      const cells = Array.from({ length: 8 }, (_, i) => WS_CELL(-66 + i * 22, 0, 19, i, wsShade(comp, i))).join('');
      return partTag(comp, 216, 48, `
        <rect x="-109" y="-21" width="218" height="42" rx="6" fill="rgba(0,0,0,.45)"/>
        <rect x="-108" y="-20" width="216" height="40" rx="6" fill="#12181e" stroke="#2b3540" stroke-width="1"/>
        <rect x="-106" y="-18" width="212" height="6" rx="3" fill="rgba(255,255,255,.07)"/>
        ${cells}
        ${Array.from({ length: 7 }, (_, i) => `<path d="M ${-55 + i * 22} -15 l 5 3 l -5 3" fill="none" stroke="#3d4b57" stroke-width="1.2"/>`).join('')}
        ${WS_PADS(pins)}
        ${['5V', 'DIN', 'GND'].map((t, i) => `<text x="-97" y="${-8 + i * 12}" style="font:4.6px ui-monospace,monospace;fill:#8fa4b6">${t}</text>`).join('')}
        <text x="97" y="-8" style="font:4.6px ui-monospace,monospace;fill:#8fa4b6;text-anchor:end">DOUT</text>
        <text x="56" y="17" style="font:4.6px ui-monospace,monospace;fill:#4d5c69">WS2812B · 5 В</text>`);
    },
    update: wsUpdate,
  },

  /* Одинокий адресный светодиод — тот самый модуль из набора: маленькая плата,
   * один корпус 5050 и дорожка данных дальше, на DOUT. Внутри светодиода такая
   * же микросхема-драйвер, поэтому скетч для него — тот же Adafruit_NeoPixel,
   * только с одним адресом (0). */
  ws2812s: {
    name: 'Светодиод WS2812B (1)', category: 'Компоненты', w: 104, h: 62, pixels: 1,
    pins: () => [
      { id: '5V', label: '5V', x: -52, y: -14, dir: 'left' },
      { id: 'DIN', label: 'DIN', x: -52, y: 0, dir: 'left' },
      { id: 'GND', label: 'GND', x: -52, y: 14, dir: 'left' },
      { id: 'DOUT', label: 'DOUT', x: 52, y: 0, dir: 'right' },
    ],
    render(comp) {
      const pins = this.pins(comp);
      return partTag(comp, 104, 62, `
        <rect x="-53" y="-32" width="106" height="64" rx="5" fill="rgba(0,0,0,.45)"/>
        <rect x="-52" y="-31" width="104" height="62" rx="5" fill="#12181e" stroke="#2b3540" stroke-width="1"/>
        <rect x="-50" y="-29" width="100" height="6" rx="3" fill="rgba(255,255,255,.06)"/>
        ${WS_CELL(0, -8, 30, 0, wsShade(comp, 0), 5, 0.62)}
        <path d="M -34 16 H 34" stroke="#243039" stroke-width="1.1"/>
        <path d="M 34 16 l -5 -2.4 M 34 16 l -5 2.4" fill="none" stroke="#3d4b57" stroke-width="1.1"/>
        <text x="0" y="26" style="font:4.4px ui-monospace,monospace;fill:#4d5c69;text-anchor:middle">WS2812B · 5 В</text>
        ${WS_PADS(pins)}
        ${['5V', 'DIN', 'GND'].map((t, i) => `<text x="-42" y="${-10.5 + i * 14}" style="font:4.6px ui-monospace,monospace;fill:#8fa4b6">${t}</text>`).join('')}
        <text x="42" y="3.5" style="font:4.6px ui-monospace,monospace;fill:#8fa4b6;text-anchor:end">DOUT</text>`);
    },
    update: wsUpdate,
  },

  ws2812m: {
    name: 'Матрица WS2812 8×8', category: 'Компоненты', w: 132, h: 132, pixels: 64,
    pins: () => [
      { id: 'GND', label: 'GND', x: -26, y: 66, dir: 'down' },
      { id: 'DIN', label: 'DIN', x: 0, y: 66, dir: 'down' },
      { id: '5V', label: '5V', x: 26, y: 66, dir: 'down' },
      { id: 'DOUT', label: 'DOUT', x: 0, y: -66, dir: 'up' },
    ],
    render(comp) {
      const pins = this.pins(comp);
      const cells = [];
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          cells.push(WS_CELL(-49 + c * 14, -49 + r * 14, 13, r * 8 + c, wsShade(comp, r * 8 + c)));
        }
      }
      return partTag(comp, 132, 132, `
        <rect x="-65" y="-65" width="130" height="130" rx="5" fill="rgba(0,0,0,.45)"/>
        <rect x="-64" y="-64" width="128" height="128" rx="5" fill="#12181e" stroke="#2b3540" stroke-width="1"/>
        <rect x="-62" y="-62" width="124" height="6" rx="3" fill="rgba(255,255,255,.06)"/>
        ${cells.join('')}
        ${WS_PADS(pins)}
        <text x="0" y="${-54}" style="font:5px ui-monospace,monospace;fill:#4d5c69;text-anchor:middle">8 × 8 · WS2812B</text>`);
    },
    update: wsUpdate,
  },

  ws2812r: {
    name: 'Кольцо WS2812 (12)', category: 'Компоненты', w: 120, h: 120, pixels: 12,
    pins: () => [
      { id: '5V', label: '5V', x: -22, y: 56, dir: 'down' },
      { id: 'DIN', label: 'DIN', x: 0, y: 56, dir: 'down' },
      { id: 'GND', label: 'GND', x: 22, y: 56, dir: 'down' },
      { id: 'DOUT', label: 'DOUT', x: 0, y: -56, dir: 'up' },
    ],
    render(comp) {
      const pins = this.pins(comp);
      const cells = Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
        return WS_CELL(Math.cos(a) * 42, Math.sin(a) * 42 - 4, 16, i, wsShade(comp, i));
      }).join('');
      return partTag(comp, 120, 120, `
        <circle cx="1" cy="1" r="58" fill="rgba(0,0,0,.45)"/>
        <circle cx="0" cy="0" r="57" fill="#12181e" stroke="#2b3540" stroke-width="1"/>
        <circle cx="0" cy="0" r="29" fill="#0b0f13" stroke="#232d38" stroke-width="1"/>
        <circle cx="0" cy="0" r="45" fill="none" stroke="rgba(255,255,255,.05)" stroke-width="14"/>
        ${cells}
        ${WS_PADS(pins)}`);
    },
    update: wsUpdate,
  },
};


/* --------------------------------------------------------------------------
 * Робот-тележка «Эвольвектор» — езда по линии.
 *
 * Деталь — это маленький полигон: поле с напечатанной замкнутой линией и
 * тележка на двух моторах с двумя датчиками линии. Тележка правда едет:
 * колесо тянет редуктор 1:48, положение считается по оборотам колёс
 * (linecar.js), а датчики видят линию по геометрии поля. Выводы — как у
 * настоящей тележки: четыре провода к датчикам и четыре к обмоткам моторов.
 * ------------------------------------------------------------------------ */

/** Один модуль TCRT5000 на плате датчиков: ИК-светодиод, фотоприёмник и индикатор. */
const lineSensor = (x, y, side) => `
  <rect x="${x - 8}" y="${y - 5}" width="16" height="10" rx="1.4" fill="#101820" stroke="#243240" stroke-width=".6"/>
  <rect x="${x - 6}" y="${y - 2.8}" width="4" height="5.6" rx="1" fill="#0a0f14"/>
  <rect x="${x + 2}" y="${y - 2.8}" width="4" height="5.6" rx="1" fill="#0a0f14"/>
  <circle class="senled" data-side="${side}" cx="${x - 6}" cy="${y - 4.6}" r="1.7" fill="#3a1a1a" stroke="#0b0f14" stroke-width=".4"/>`;

/** Колесо сверху: покрышка с протектором; рисунок «бежит», когда тележка едет. */
const lineWheel = (comp, side) => {
  const cid = `wcl-${comp.id}-${side > 0 ? 'R' : 'L'}`;
  const y = (side * CAR.trackW) / 2;
  const half = CAR.wheelR;
  return `
    <clipPath id="${cid}"><rect x="${-half}" y="-11" width="${half * 2}" height="22" rx="9"/></clipPath>
    <g transform="translate(0 ${y})">
      <rect x="${-half}" y="-11" width="${half * 2}" height="22" rx="9" fill="#141619" stroke="#3b4249" stroke-width="1"/>
      <g clip-path="url(#${cid})">
        <g class="tread" data-side="${side > 0 ? 'R' : 'L'}">
          ${Array.from({ length: 12 }, (_, i) => `<line x1="${-half + i * 6}" y1="-11.5" x2="${-half + i * 6}" y2="11.5"
            stroke="#31373d" stroke-width="3"/>`).join('')}
        </g>
      </g>
      <rect x="${-half + 5}" y="-9.6" width="${half * 2 - 10}" height="2.2" rx="1.1" fill="rgba(255,255,255,.09)"/>
      <circle cx="0" cy="0" r="6" fill="#454d55" stroke="#151a1e" stroke-width="1"/>
      <circle cx="0" cy="0" r="2.4" fill="#1d2227"/>
    </g>`;
};

/** Тележка сверху: рама, отсек батареек, редукторы, колёса и плата датчиков. */
const lineCarBody = (comp) => {
  const bW = CAR.bodyW / 2, bH = CAR.bodyH / 2;
  const nose = bW - 8;
  return `
    <ellipse cx="2" cy="6" rx="${bW + 3}" ry="${bH + 8}" fill="rgba(0,0,0,.22)"/>

    <!-- рама из чёрного акрила -->
    <rect x="${-bW}" y="${-bH}" width="${bW * 2}" height="${bH * 2}" rx="8" fill="#23282e" stroke="#101316" stroke-width="1.3"/>
    <rect x="${-bW + 3}" y="${-bH + 3}" width="${bW * 2 - 6}" height="9" rx="4.5" fill="rgba(255,255,255,.08)"/>
    <rect x="${-bW}" y="${-bH}" width="${bW * 2}" height="${bH * 2}" rx="8" fill="url(#sim-gloss)" opacity=".3"/>
    ${[[-bW + 7, -bH + 7], [bW - 7, -bH + 7], [-bW + 7, bH - 7], [bW - 7, bH - 7]]
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.2" fill="#4a525a" stroke="#14181c" stroke-width=".6"/>`).join('')}

    <!-- отсек с четырьмя батарейками AA -->
    <rect x="${-bW + 6}" y="${-bH + 12}" width="58" height="${bH * 2 - 24}" rx="3" fill="#15191d" stroke="#0d1013" stroke-width=".8"/>
    ${[0, 1].map((r) => [0, 1].map((c) => `<rect x="${-bW + 10 + c * 26}" y="${-bH + 16 + r * 22}"
        width="24" height="18" rx="7" fill="url(#sim-metal-h)" stroke="#5a6672" stroke-width=".7"/>
      <rect x="${-bW + 10 + c * 26}" y="${-bH + 22 + r * 22}" width="24" height="4" rx="2" fill="rgba(0,0,0,.22)"/>`).join('')).join('')}
    <text x="${-bW + 35}" y="${bH - 6}" style="font:4.4px ui-monospace,monospace;fill:#8fa4b6;text-anchor:middle">4×AA</text>

    <!-- редукторы TT: жёлтый корпус рядом с колесом -->
    ${[-1, 1].map((side) => `<rect x="${-17}" y="${side * 21 - 11}" width="36" height="22" rx="3"
        fill="#d9b52a" stroke="#8a7014" stroke-width=".9"/>
      <rect x="${-14}" y="${side * 21 - 8}" width="30" height="5" rx="2" fill="rgba(255,255,255,.3)"/>
      <circle cx="-4" cy="${side * 27}" r="6" fill="#b8971f" stroke="#8a7014" stroke-width=".7"/>
      <circle cx="-4" cy="${side * 27}" r="2" fill="#6d5c14"/>`).join('')}

    <!-- плата датчиков линии на носу -->
    <rect x="26" y="${-bH + 5}" width="32" height="${bH * 2 - 10}" rx="2.5"
          fill="url(#sim-pcb-blue)" stroke="#0d3350" stroke-width=".9"/>
    <rect x="28.5" y="${-bH + 8}" width="27" height="${bH * 2 - 16}" rx="1.5" fill="rgba(255,255,255,.05)"/>
    ${lineSensor(CAR.sensorAhead, -CAR.sensorSpread, 'L')}
    ${lineSensor(CAR.sensorAhead, CAR.sensorSpread, 'R')}
    <text x="52" y="${bH - 6}" style="font:3.8px ui-monospace,monospace;fill:#d6ebff;text-anchor:middle">TCRT5000</text>

    <!-- клеммник, с которого провода уходят на схему -->
    <rect x="${-bW + 70}" y="${-13}" width="26" height="26" rx="2" fill="#126b3f" stroke="#0b3a25" stroke-width=".8"/>
    ${[-7, 0, 7].map((yy) => `<circle cx="${-bW + 78}" cy="${yy}" r="3" fill="#0e1519" stroke="#cfd8e0" stroke-width=".7"/>`).join('')}

    <!-- опорное колесо сзади -->
    <circle cx="${-bW + 3}" cy="0" r="7" fill="#2c3238" stroke="#12161a" stroke-width="1"/>
    <circle cx="${-bW + 3}" cy="0" r="2.8" fill="#8d9aa6"/>

    <!-- нос и подпись -->
    <path d="M ${bW - 16} 0 l 8 -5 v 10 z" fill="#e8eef4" opacity=".8"/>
    <text x="18" y="${bH - 6}" style="font:4.8px ui-monospace,monospace;fill:#9db2c5;text-anchor:middle">Эвольвектор</text>
    ${lineWheel(comp, -1)}${lineWheel(comp, 1)}`;
};

const LINECAR = {
  linecar: {
    name: 'Робот-тележка «Эвольвектор»', category: 'Модули', w: ARENA.w, h: ARENA.h,
    pins: () => [
      { id: '5V', label: '+5В', x: -150, y: ARENA.h / 2, dir: 'down' },
      { id: 'GND', label: '−', x: -122, y: ARENA.h / 2, dir: 'down' },
      { id: 'SL', label: 'SL', x: -94, y: ARENA.h / 2, dir: 'down' },
      { id: 'SR', label: 'SR', x: -66, y: ARENA.h / 2, dir: 'down' },
      { id: 'M1+', label: 'M1+', x: 44, y: ARENA.h / 2, dir: 'down' },
      { id: 'M1-', label: 'M1−', x: 74, y: ARENA.h / 2, dir: 'down' },
      { id: 'M2+', label: 'M2+', x: 104, y: ARENA.h / 2, dir: 'down' },
      { id: 'M2-', label: 'M2−', x: 134, y: ARENA.h / 2, dir: 'down' },
    ],
    render(comp) {
      const pose = comp.props?.pose || newPose();
      const deg = (pose.th * 180) / Math.PI;
      const floorW = ARENA.w - ARENA.pad * 2, floorH = ARENA.h - ARENA.pad * 2;
      const gridLines = [];
      for (let x = -floorW / 2 + 20; x < floorW / 2; x += 20) {
        gridLines.push(`<line x1="${x}" y1="${-floorH / 2}" x2="${x}" y2="${floorH / 2}" stroke="#e2e6ea" stroke-width=".6"/>`);
      }
      for (let y = -floorH / 2 + 20; y < floorH / 2; y += 20) {
        gridLines.push(`<line x1="${-floorW / 2}" y1="${y}" x2="${floorW / 2}" y2="${y}" stroke="#e2e6ea" stroke-width=".6"/>`);
      }
      return partTag(comp, ARENA.w, ARENA.h, `
        <rect x="${-ARENA.w / 2}" y="${-ARENA.h / 2}" width="${ARENA.w}" height="${ARENA.h}" rx="10"
              fill="#2b3138" stroke="#14181c" stroke-width="1.6"/>
        <rect x="${-floorW / 2}" y="${-floorH / 2}" width="${floorW}" height="${floorH}" rx="4"
              fill="#eef0f3" stroke="#c3c9d0" stroke-width=".8"/>
        <g opacity=".6">${gridLines.join('')}</g>
        <ellipse cx="${TRACK.cx}" cy="${TRACK.cy}" rx="${TRACK.a}" ry="${TRACK.b}" fill="none"
                 stroke="#191d21" stroke-width="${TRACK.width}" stroke-linecap="round"/>
        <ellipse cx="${TRACK.cx}" cy="${TRACK.cy}" rx="${TRACK.a}" ry="${TRACK.b}" fill="none"
                 stroke="#3d434a" stroke-width="${TRACK.width - 10}" opacity=".3"/>
        <rect x="${TRACK.cx - TRACK.a - 13}" y="${TRACK.cy - 11}" width="26" height="5" rx="1" fill="#eef0f3"/>
        <text x="${TRACK.cx - TRACK.a}" y="${TRACK.cy + TRACK.b + 34}" style="font:6.4px ui-monospace,monospace;fill:#5a6470;text-anchor:middle;letter-spacing:.6px">СТАРТ</text>
        <path d="M ${TRACK.cx - TRACK.a} ${TRACK.cy + TRACK.b + 24} l -4 -8 h 8 z" fill="#5a6470"/>
        <text x="${ARENA.w / 2 - 12}" y="${-ARENA.h / 2 + 16}" style="font:5.2px ui-monospace,monospace;fill:#7c8794;text-anchor:end">поле 44 × 34 см</text>
        <g class="car" transform="translate(${pose.x.toFixed(1)} ${pose.y.toFixed(1)}) rotate(${deg.toFixed(1)})">
          ${lineCarBody(comp)}
        </g>`, '', '');
    },
    update(g, comp, env) {
      const pose = comp.props?.pose || newPose();
      const car = g.querySelector('.car');
      if (car) car.setAttribute('transform',
        `translate(${pose.x.toFixed(1)} ${pose.y.toFixed(1)}) rotate(${((pose.th * 180) / Math.PI).toFixed(1)})`);
      // протектор «бежит» по колесу: сдвиг на длину дуги, остаток по модулю шага
      for (const side of ['L', 'R']) {
        const tread = g.querySelector(`.tread[data-side="${side}"]`);
        const angle = Number(env?.info?.[side === 'L' ? 'angleL' : 'angleR']) || 0;
        if (tread) {
          const arc = ((angle * Math.PI) / 180) * CAR.wheelR;
          tread.setAttribute('transform', `translate(${(-((arc % 6) + 6) % 6).toFixed(2)} 0)`);
        }
      }
      // индикаторы на плате датчиков: горит тот, под которым линия
      const on = Array.isArray(comp.props?.sensors) ? comp.props.sensors : [false, false];
      for (const el of g.querySelectorAll('.senled')) {
        const i = el.getAttribute('data-side') === 'L' ? 0 : 1;
        el.setAttribute('fill', on[i] ? '#ff4d4d' : '#3a1a1a');
      }
    },
  },
};


/* --------------------------------------------------------------------------
 * Датчики и модули второго набора: ток, магнит, энкодер, часы и матрица.
 * ------------------------------------------------------------------------ */

/** Толстая медная дорожка силового шунта — как на плате ACS712. */
const acsTrace = (x1, y1, x2, y2, w = 6) =>
  `<path d="M ${x1} ${y1} L ${x2} ${y2}" stroke="url(#sim-gold)" stroke-width="${w}" stroke-linecap="round" opacity=".85"/>`;

const NEWPARTS = {
  acs712: {
    name: 'Датчик тока ACS712 (5 А)', category: 'Датчики', w: 88, h: 74,
    pins: () => [
      { id: 'IP+', label: 'IP+', x: -44, y: -14, dir: 'left' },
      { id: 'IP-', label: 'IP−', x: -44, y: 14, dir: 'left' },
      { id: 'VCC', label: '+', x: -26, y: 31, dir: 'down' },
      { id: 'GND', label: '−', x: -6, y: 31, dir: 'down' },
      { id: 'OUT', label: 'OUT', x: 22, y: 31, dir: 'down' },
    ],
    render(comp) {
      const amps = Number(comp.props?.amps ?? 0);   // обновится из телеметрии цепи
      return sensorBoard(comp, 88, 74, `
        ${acsTrace(-40, -14, -8, -6, 7)}
        ${acsTrace(-40, 14, -8, 6, 7)}
        <rect x="-14" y="-16" width="30" height="32" rx="2" fill="#15181c" stroke="#2b3138"/>
        <rect x="-11" y="-13" width="24" height="6" rx="1" fill="#20262c"/>
        <text x="1" y="8" style="font:4.6px ui-monospace;fill:#8fa4b6;text-anchor:middle">ACS712</text>
        <rect x="-42" y="-20" width="8" height="14" rx="1.5" fill="#126b3f" stroke="#0b3a25"/>
        <rect x="-42" y="8" width="8" height="14" rx="1.5" fill="#126b3f" stroke="#0b3a25"/>
        <circle cx="-38" cy="-13" r="1.8" fill="#c9d6df"/>
        <circle cx="-38" cy="15" r="1.8" fill="#c9d6df"/>
        <text class="val" x="30" y="-3" style="font:6px ui-monospace;fill:${amps > 0.02 ? '#8ce8a4' : '#6f8a9b'};text-anchor:middle">${amps.toFixed(2)} А</text>
        <text x="30" y="7" style="font:4px ui-monospace;fill:#6f8a9b;text-anchor:middle">185 мВ/А</text>`);
    },
    update(g, comp, env) {
      const amps = Number(env?.info?.amps ?? comp.props?.amps ?? 0);
      const t = g.querySelector('.val');
      if (t) {
        t.textContent = `${amps.toFixed(2)} А`;
        t.setAttribute('fill', amps > 0.02 ? '#8ce8a4' : '#6f8a9b');
      }
    },
  },

  reed: {
    name: 'Геркон (датчик магнита)', category: 'Датчики', w: 84, h: 62,
    pins: () => [
      { id: '1', label: '1', x: -22, y: 27, dir: 'down' },
      { id: '2', label: '2', x: 22, y: 27, dir: 'down' },
    ],
    render(comp) {
      const magnet = Boolean(comp.props?.magnet);
      return partTag(comp, 84, 62, `
        <rect x="-32" y="-6" width="64" height="24" rx="2.5" fill="url(#sim-pcb-soft)" stroke="#0b3a25" stroke-width="1.1"/>
        <circle cx="-27" cy="0" r="1.8" fill="#0d2a1d" stroke="#2c5c46" stroke-width=".6"/>
        <circle cx="27" cy="0" r="1.8" fill="#0d2a1d" stroke="#2c5c46" stroke-width=".6"/>
        <text x="0" y="3" style="font:4.2px ui-monospace;fill:#7fae95;text-anchor:middle">ГЕРКОН</text>
        <!-- стеклянная колба с двумя контактами -->
        <rect x="-19" y="-24" width="38" height="11" rx="5.5" fill="#cfe0ec" opacity=".14" stroke="#a9c3d6" stroke-width=".9"/>
        <line x1="-22" y1="-18.5" x2="-11" y2="-18.5" stroke="#c9d6df" stroke-width="1.6"/>
        <line x1="11" y1="-18.5" x2="22" y2="-18.5" stroke="#c9d6df" stroke-width="1.6"/>
        <line x1="-12" y1="-18.5" x2="${magnet ? 6 : -3}" y2="-18.5" stroke="#eef4f9" stroke-width="1.6"/>
        <line x1="${magnet ? 6 : 2}" y1="-18.5" x2="12" y2="-18.5" stroke="#eef4f9" stroke-width="1.6"/>
        <line x1="-22" y1="-18.5" x2="-22" y2="27" stroke="#8aa4b8" stroke-width="1.4"/>
        <line x1="22" y1="-18.5" x2="22" y2="27" stroke="#8aa4b8" stroke-width="1.4"/>
        <text class="st" x="0" y="14.5" style="font:4.2px ui-monospace;fill:${magnet ? '#5ee0a0' : '#6f8a9b'};text-anchor:middle">${magnet ? 'магнит — замкнут' : 'разомкнут'}</text>
        <g class="magnet" opacity="${magnet ? 1 : 0}" transform="translate(30 -26) rotate(-16)">
          <rect x="-14" y="-7" width="28" height="14" rx="2" fill="#c0392b" stroke="#7c241a"/>
          <rect x="1" y="-7" width="13" height="14" rx="2" fill="#2c4a7a" stroke="#1b2f4d"/>
          <text x="-6.5" y="3.4" style="font:6px ui-monospace;fill:#fff;text-anchor:middle">N</text>
          <text x="7.5" y="3.4" style="font:6px ui-monospace;fill:#fff;text-anchor:middle">S</text>
        </g>`);
    },
    update(g, comp) {
      const closed = Boolean(comp.props?.magnet);
      const mag = g.querySelector('.magnet');
      if (mag) mag.setAttribute('opacity', closed ? '1' : '0');
      const st = g.querySelector('.st');
      if (st) {
        st.textContent = closed ? 'магнит — замкнут' : 'разомкнут';
        st.setAttribute('fill', closed ? '#5ee0a0' : '#6f8a9b');
      }
      const blade = g.querySelectorAll('.body line');
      if (blade.length >= 5) blade[3].setAttribute('x2', closed ? '6' : '-3');
    },
  },

  encoder: {
    name: 'Энкодер KY-040', category: 'Датчики', w: 92, h: 88,
    pins: () => [
      { id: 'CLK', label: 'CLK', x: -34, y: 40, dir: 'down' },
      { id: 'DT', label: 'DT', x: -12, y: 40, dir: 'down' },
      { id: 'SW', label: 'SW', x: 10, y: 40, dir: 'down' },
      { id: 'VCC', label: '+', x: 32, y: 40, dir: 'down' },
      { id: 'GND', label: '−', x: 46, y: 40, dir: 'down' },
    ],
    knob: {
      set(part, a) {
        // поворот ручки мышью: −32…32 «щелчка», как у настоящего энкодера
        part.props.steps = Math.round((a - 0.5) * 64);
        part.props.clicks = (Number(part.props.clicks) || 0) + 1;
      },
    },
    render(comp) {
      const steps = Number(comp.props?.steps) || 0;
      const pressed = Boolean(comp.props?.pressed);
      const ang = (steps * 9) % 360;
      return sensorBoard(comp, 92, 88, `
        <circle cx="0" cy="-10" r="24" fill="#1d2429" stroke="#39424a" stroke-width="1.1"/>
        <circle cx="0" cy="-10" r="18" fill="url(#sim-metal-h)" stroke="#6a7680"/>
        <g transform="translate(0 -10) rotate(${ang})">
          <rect x="-14" y="-2.6" width="28" height="5.2" rx="2.6" fill="#39424a"/>
          <rect x="-2.6" y="-14" width="5.2" height="28" rx="2.6" fill="#39424a"/>
        </g>
        <circle cx="0" cy="-10" r="5.5" fill="${pressed ? '#ffb066' : '#4a545c'}" stroke="#151a1e"/>
        <text x="-38" y="20" style="font:4px ui-monospace;fill:#7fae95">KY-040</text>
        <rect data-role="knob" x="-30" y="-34" width="60" height="48" fill="transparent"
              style="cursor:grab"/>`, '', `${steps} щелчк.`);
    },
    update(g, comp) {
      const steps = Number(comp.props?.steps) || 0;
      const t = g.querySelector('.readout text');
      if (t) t.textContent = `${steps} щелчк.`;
      const handle = g.querySelector('.body > g[transform]');
      if (handle) handle.setAttribute('transform', `translate(0 -10) rotate(${(steps * 9) % 360})`);
    },
  },
};


/* --------------------------------------------------------------------------
 * Модули с библиотеками: часы реального времени DS3231 и матрица MAX7219.
 * ------------------------------------------------------------------------ */

/** Время на плате часов: «ЧЧ:ММ:СС» — то, что отдают rtc.now(). */
function rtcClockText(comp) {
  const d = new Date(Date.now() + (Number(comp.props?.offsetSec) || 0) * 1000);
  const p2 = (v) => String(v).padStart(2, '0');
  return `${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
}

const LIBPARTS = {
  rtc: {
    name: 'Часы реального времени DS3231', category: 'Модули', w: 96, h: 78,
    pins: () => [
      { id: 'VCC', label: '+', x: -33, y: 34, dir: 'down' },
      { id: 'GND', label: '−', x: -11, y: 34, dir: 'down' },
      { id: 'SDA', label: 'SDA', x: 11, y: 34, dir: 'down' },
      { id: 'SCL', label: 'SCL', x: 33, y: 34, dir: 'down' },
    ],
    render(comp) {
      const pins = this.pins(comp);
      const now = rtcClockText(comp);
      return partTag(comp, 96, 78, `
        <rect x="-44" y="-35" width="88" height="62" rx="3" fill="url(#sim-pcb-blue)" stroke="#0d3350" stroke-width="1.1"/>
        <circle cx="-24" cy="-10" r="17" fill="#20262c" stroke="#3a444d" stroke-width="1.2"/>
        <circle cx="-24" cy="-10" r="13" fill="url(#sim-metal-h)" stroke="#7d8b96" stroke-width=".8"/>
        <text x="-24" y="-7.5" style="font:4.4px ui-monospace;fill:#25313b;text-anchor:middle">CR2032</text>
        <rect x="2" y="-26" width="30" height="18" rx="1.5" fill="#15181c" stroke="#2b3138"/>
        <rect x="5" y="-23" width="24" height="3" rx="1" fill="#232a30"/>
        <text x="17" y="-13" style="font:4.4px ui-monospace;fill:#8fa4b6;text-anchor:middle">DS3231</text>
        <rect x="2" y="-2" width="18" height="12" rx="1.2" fill="#15181c" stroke="#2b3138"/>
        <text x="11" y="6" style="font:3.8px ui-monospace;fill:#8fa4b6;text-anchor:middle">24C32</text>
        <text x="-42" y="20" style="font:4.6px ui-monospace;fill:#bcd8ef">DS3231 · I²C</text>
        ${WS_PADS(pins)}`, '', now);
    },
    update(g, comp) {
      const t = g.querySelector('.readout text');
      if (t) t.textContent = rtcClockText(comp);
    },
  },

  max7219: {
    name: 'Матрица 8×8 на MAX7219', category: 'Модули', w: 116, h: 124, rows: 8, cols: 8,
    pins: () => [
      { id: 'VCC', label: '+', x: -42, y: 58, dir: 'down' },
      { id: 'GND', label: '−', x: -24, y: 58, dir: 'down' },
      { id: 'DIN', label: 'DIN', x: -6, y: 58, dir: 'down' },
      { id: 'CS', label: 'CS', x: 12, y: 58, dir: 'down' },
      { id: 'CLK', label: 'CLK', x: 30, y: 58, dir: 'down' },
    ],
    render(comp) {
      const pins = this.pins(comp);
      const grid = comp.props?.grid || [];
      const dots = [];
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const on = Boolean(grid[r]?.[c]);
          dots.push(`<circle class="dot" data-r="${r}" data-c="${c}" cx="${-31 + c * 8.6}" cy="${-40 + r * 8.6}"
            r="2.9" fill="${on ? '#ff3b2f' : '#2a1010'}" opacity="${on ? 1 : '.85'}"/>`);
        }
      }
      return partTag(comp, 116, 124, `
        <rect x="-54" y="-57" width="108" height="94" rx="2" fill="#101418" stroke="#2b3138" stroke-width="1.1"/>
        <rect x="-38" y="-47" width="76" height="76" rx="2" fill="#08090b" stroke="#1b2026"/>
        ${dots.join('')}
        <rect x="24" y="-52" width="26" height="17" rx="1.2" fill="#15181c" stroke="#2b3138"/>
        <text x="37" y="-41.5" style="font:3.6px ui-monospace;fill:#8fa4b6;text-anchor:middle">MAX7219</text>
        <text x="46" y="-14" style="font:4.2px ui-monospace;fill:#6f8a9b;text-anchor:middle">8×8</text>
        <text x="-52" y="36" style="font:4.4px ui-monospace;fill:#6f8a9b">SPI · 5 В</text>
        ${WS_PADS(pins)}`);
    },
    update(g, comp) {
      const grid = comp.props?.grid || [];
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const el = g.querySelector(`.dot[data-r="${r}"][data-c="${c}"]`);
          if (!el) continue;
          const on = Boolean(grid[r]?.[c]);
          el.setAttribute('fill', on ? '#ff3b2f' : '#2a1010');
          el.setAttribute('opacity', on ? '1' : '.85');
        }
      }
    },
  },
};

export const PARTS = { ...DISCRETE, ...MODULES, ...POWER, ...EXTRA, ...WS2812, ...LINECAR, ...NEWPARTS, ...LIBPARTS };

/**
 * Полярность у готовых модулей: плюс питания — на выводе VCC, минус — на GND.
 * Электроника внутри модуля не выдержит даже «мягкой» переполюсовки:
 * −0,6 В на входе питания хватает, чтобы модуль вышел из строя.
 */
const MODULE_POL = {
  vMin: -0.6, plus: 'VCC', minus: 'GND',
  revHint: 'плюс питания должен идти на VCC, минус — на GND',
};

/**
 * Паспортные номиналы деталей: что деталь выдержит и когда сгорает.
 *   vMax   — максимальное напряжение между любыми двумя выводами, В;
 *   iMax   — максимальный ток через деталь, А;
 *   pMax   — максимальная рассеиваемая мощность, Вт.
 *   vMin   — предел обратного напряжения между выводами «plus» и «minus», В
 *            (отрицательное число: −5 значит «минус 5 вольт выдержит, глубже сгорит»);
 *   plus   — вывод, который должен быть со стороны плюса питания;
 *   minus  — вывод, который должен быть со стороны земли;
 *   revHint — что сказать ученику, если он перепутал полярность.
 * Чего нет в таблице — то не горит (провода, кнопки, измерительные приборы).
 * У деталей без «plus/minus» полярность не важна (резистор, конденсатор,
 * моторчик — он просто крутится в другую сторону).
 */
export const RATINGS = {
  led:        { vMax: 5,   iMax: 0.03,  pMax: 0.1,  hint: 'поставьте резистор 220–330 Ом',
                vMin: -4, plus: 'A', minus: 'K',
                revHint: 'анод (A) — со стороны плюса, катод (K) — со стороны земли' },
  ledBicolor: { vMax: 5,   iMax: 0.03,  pMax: 0.1,  hint: 'на каждый вывод нужен свой резистор' },
  rgbled:     { vMax: 5,   iMax: 0.03,  pMax: 0.1,  hint: 'на каждый цвет нужен свой резистор' },
  ledBar:     { vMax: 5,   iMax: 0.03,  pMax: 0.1,  hint: 'на каждый светодиод нужен свой резистор' },
  traffic:    { vMax: 5,   iMax: 0.03,  pMax: 0.1,  hint: 'на каждый светодиод нужен свой резистор' },
  seg7:       { vMax: 6,   iMax: 0.03,  pMax: 0.1,  hint: 'на каждый сегмент — резистор 220 Ом' },
  capacitor:  { vMax: 50,  hint: 'предел плёночного конденсатора — 50 В' },
  electrolytic: { vMax: 16, hint: 'электролит рассчитан на 16 В',
                vMin: -1, plus: '1', minus: '2',
                revHint: 'плюс электролита — на выводе «+», минус — на выводе «−»' },
  resistor:   { pMax: 0.25, hint: 'взяли бы резистор мощнее — на 1 Вт' },
  pot:        { pMax: 0.5,  hint: 'у потенциометра предел 0,5 Вт' },
  diode:      { vMax: 100, iMax: 1,  pMax: 1,   hint: 'для 1N4007 предел — 1 А' },
  npn:        { vMax: 45,  iMax: 0.1, pMax: 0.5, hint: 'коллектор держит не больше 100 мА' },
  pnp:        { vMax: 45,  iMax: 0.1, pMax: 0.5, hint: 'коллектор держит не больше 100 мА' },
  tip120:     { vMax: 60,  iMax: 5,  pMax: 65,  hint: 'держит 5 А, дальше нужен радиатор' },
  mosfet:     { vMax: 100, iMax: 30, pMax: 150, hint: '30 А — только с радиатором' },
  ic555:      { vMax: 16,  hint: 'таймер питается от 4,5 до 16 В' },
  sr595:      { vMax: 6,   iMax: 0.07, hint: 'микросхема работает от 5 В' },
  sr165:      { vMax: 6,   iMax: 0.07, hint: 'микросхема работает от 5 В' },
  buzzer:     { vMax: 5.5, hint: 'рабочее напряжение 3–5 В',
                vMin: -1, plus: '1', minus: '2',
                revHint: 'у активного зуммера плюс — на выводе «+», минус — на «−»' },
  relay:      { vMax: 5.5, hint: 'питание модуля — ровно 5 В', ...MODULE_POL },
  servo:      { vMax: 6.5, hint: 'питание сервопривода — 4,8–6 В', ...MODULE_POL },
  dht11:      { vMax: 5.5, hint: 'рабочее напряжение 3–5,5 В', ...MODULE_POL },
  hcsr04:     { vMax: 5.5, hint: 'дальномер работает только от 5 В', ...MODULE_POL },
  pir:        { vMax: 6,   hint: 'рабочее напряжение 4,5–6 В', ...MODULE_POL },
  lcd1602:    { vMax: 5.5, hint: 'экран работает только от 5 В', ...MODULE_POL },
  lcd1602p:   { vMax: 5.5, vMin: -0.6, plus: 'VDD', minus: 'VSS',
                hint: 'экран работает только от 5 В (VDD — вывод 2, VSS — вывод 1)',
                revHint: 'плюс питания идёт на VDD (вывод 2), минус — на VSS (вывод 1)' },
  oled:       { vMax: 5.5, hint: 'питание модуля — 3,3…5 В', ...MODULE_POL },
  joystick:   { vMax: 5.5, hint: 'питание — до 5 В' },
  dcmotor:    { vMax: 6,   iMax: 0.6, hint: 'моторчик рассчитан на 3–6 В' },
  stepper28byj: { vMax: 6, hint: 'шаговый мотор рассчитан на 5 В', ...MODULE_POL },
  ws2812:     { vMax: 5.5, vMin: -0.6, plus: '5V', minus: 'GND',
                hint: 'адресная лента питается от 5 В, плюс — на «5V», минус — на «GND»',
                revHint: 'плюс питания ленты — вывод «5V», минус — «GND»' },
  ws2812m:    { vMax: 5.5, vMin: -0.6, plus: '5V', minus: 'GND',
                hint: 'матрица 8×8 при полной яркости тянет 3,8 А — нужно внешнее питание',
                revHint: 'плюс питания матрицы — вывод «5V», минус — «GND»' },
  ws2812r:    { vMax: 5.5, vMin: -0.6, plus: '5V', minus: 'GND',
                hint: 'кольцо питается от 5 В, на все 12 светодиодов нужен общий провод',
                revHint: 'плюс питания кольца — вывод «5V», минус — «GND»' },
  ws2812s:    { vMax: 5.5, vMin: -0.6, plus: '5V', minus: 'GND',
                hint: 'адресному светодиоду нужно 5 В: плюс — на «5V», минус — на «GND»',
                revHint: 'плюс питания светодиода — вывод «5V», минус — «GND»' },
};

for (const [type, rate] of Object.entries(RATINGS)) {
  if (PARTS[type]) PARTS[type].rating = rate;
}

for (const spec of Object.values(BOARDS)) {
  PARTS[spec.id] = {
    name: spec.name,
    category: 'Платы',
    w: spec.w,
    h: spec.h,
    board: true,
    spec,
    pins: () => spec.pins.filter((p) => !p.decor),   // служебные (EN, RUN) — только краска
    render: (comp) => renderBoard(comp, spec),
    update(g, comp, env) {
      const glow = g.querySelector('.builtin-glow');
      if (glow) glow.setAttribute('opacity', env.builtinOn ? '0.95' : '0');
    },
  };
}

export function fmtR(v) {
  if (v >= 1e6) return `${(v / 1e6).toFixed(v % 1e6 ? 1 : 0)} МОм`;
  if (v >= 1000) return `${(v / 1000).toFixed(v % 1000 ? 1 : 0)} кОм`;
  return `${Math.round(v)} Ом`;
}

export function pinWorld(comp, pinId) {
  const def = PARTS[comp.type];
  if (!def) return null;
  const p = def.pins(comp).find((q) => q.id === pinId);
  if (!p) return null;
  return { x: comp.x + p.x, y: comp.y + p.y, dir: p.dir, label: p.label };
}

export function allPins(comp) {
  return PARTS[comp.type].pins(comp).map((p) => ({
    ...p,
    compId: comp.id, pin: p.id, x: comp.x + p.x, y: comp.y + p.y,
  }));
}

export const BOARDS_LIST = Object.values(BOARDS);
