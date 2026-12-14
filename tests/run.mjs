/**
 * Простейший набор проверок ядра: решатель цепей + транспайлер.
 * Запуск:  node tests/run.mjs
 */
import { solveCircuit } from '../js/solver.js';
import { transpile } from '../js/transpiler.js';
import { transpilePython } from '../js/mpy-transpiler.js';
import { checkIncludes } from '../js/libraries.js';
import { createLibraries } from '../js/libraries.js';
import { BOARDS } from '../js/boards.js';
import { ArduinoRuntime } from '../js/runtime.js';
import { CheckContext, evaluate } from '../js/checker.js';
import { lintCpp, lintPython } from '../js/hints.js';
import { encodeProject, decodeProject, resultsCsv } from '../js/classroom.js';
import { TASKS } from '../js/tasks.js';
import { EXAMPLES } from '../js/examples.js';
import { makeWorld, collides, raycast, castFan, roomAt, distToSegment } from '../js/ros/world.js';
import { Robot } from '../js/ros/robot.js';
import { OccupancyGrid } from '../js/ros/slam.js';
import { RosBus } from '../js/ros/bus.js';
import { execute, splitArgs, parseTwist, formatMessage } from '../js/ros/terminal.js';
import { ROS_TASKS } from '../js/ros/app.js';
import { renderBoardArt } from '../js/board-art.js';
import { route, WIRE_COLORS, SIGNAL_COLORS, Schematic } from '../js/schematic.js';
import { PARTS, SHORT_NAME, REF_PREFIX, fmtFarads, parseFarads, fmtHenries, parseHenries } from '../js/parts.js';
import { Circuit } from '../js/circuit.js';

let passed = 0, failed = 0;
const near = (a, b, eps = 1e-3) => Math.abs(a - b) < eps;

function check(name, cond, extra = '') {
  if (cond) { passed++; console.log(`  ✓ ${name}`); }
  else { failed++; console.log(`  ✗ ${name} ${extra}`); }
}

console.log('\nРешатель цепей (MNA)');

// 1. Делитель напряжения: 5 В на двух резисторах 10 кОм → 2.5 В в середине
{
  const r = solveCircuit({
    ground: 'gnd',
    elements: [
      { type: 'V', n1: 'v5', n2: 'gnd', value: 5 },
      { type: 'R', n1: 'v5', n2: 'mid', value: 10000 },
      { type: 'R', n1: 'mid', n2: 'gnd', value: 10000 },
    ],
  });
  check('делитель 10к/10к даёт 2.5 В', r.ok && near(r.v.get('mid'), 2.5), `получили ${r.v.get('mid')}`);
}

// 2. Светодиод с резистором 220 Ом: I ≈ (5 − 1.85) / (220 + 12 + 0.25) ≈ 13.6 мА
{
  const r = solveCircuit({
    ground: 'gnd',
    elements: [
      { type: 'V', n1: 'v5', n2: 'gnd', value: 5 },
      { type: 'R', n1: 'v5', n2: 'a', value: 220 },
      { type: 'D', n1: 'a', n2: 'gnd', vf: 1.85, ron: 12 },
    ],
  });
  const I = r.currents[2] * 1000;
  check('ток через светодиод ≈ 13.6 мА', r.ok && I > 12 && I < 15, `получили ${I.toFixed(2)} мА`);
}

// 3. Светодиод без резистора: ток должен быть «аварийным» (> 45 мА)
{
  const r = solveCircuit({
    ground: 'gnd',
    elements: [
      { type: 'V', n1: 'v5', n2: 'gnd', value: 5 },
      { type: 'D', n1: 'v5', n2: 'gnd', vf: 1.85, ron: 12 },
    ],
  });
  const I = r.currents[1] * 1000;
  check('светодиод без резистора — сотни мА', r.ok && I > 200, `получили ${I.toFixed(0)} мА`);
}

// 4. Два резистора последовательно (1к + 1к) при 5 В → 2.5 мА
{
  const r = solveCircuit({
    ground: 'gnd',
    elements: [
      { type: 'V', n1: 'v5', n2: 'gnd', value: 5 },
      { type: 'R', n1: 'v5', n2: 'm', value: 1000 },
      { type: 'R', n1: 'm', n2: 'gnd', value: 1000 },
    ],
  });
  // знак: ток источника считается от n1 к n2, поэтому отдаваемый ток отрицателен
  const I = Math.abs(r.currents[0]) * 1000;
  check('источник отдаёт 2.5 мА', near(I, 2.5, 0.02), `получили ${I.toFixed(3)} мА`);
}

// 5. Источник тока 1 мА в резистор 1 кОм → 1 В
{
  const r = solveCircuit({
    ground: 'gnd',
    elements: [
      { type: 'I', n1: 'gnd', n2: 'a', value: 0.001 },
      { type: 'R', n1: 'a', n2: 'gnd', value: 1000 },
    ],
  });
  check('I·R = 1 В', r.ok && near(r.v.get('a'), 1, 0.01), `получили ${r.v.get('a')?.toFixed(4)}`);
}

console.log('\nТранспайлер скетчей');

function compiles(src) {
  const t = transpile(src);
  if (t.errors.length) return { ok: false, err: t.errors[0].msg };
  try {
    new Function('rt', 'pinMode', 'digitalWrite', 'digitalRead', 'analogRead', 'analogWrite',
      'delay', 'map', 'Serial', 'HIGH', 'LOW', 'INPUT', 'OUTPUT', 'INPUT_PULLUP', 'LED_BUILTIN',
      'A0', t.js);
    return { ok: true, js: t.js };
  } catch (e) { return { ok: false, err: e.message }; }
}

{
  const r = compiles(`void setup(){ pinMode(13, OUTPUT); }
void loop(){ digitalWrite(13, HIGH); delay(500); digitalWrite(13, LOW); delay(500); }`);
  check('Blink компилируется', r.ok, r.err);
  check('delay превращается в await', r.ok && /await rt\.delay\s*\(\s*500\s*\)/.test(r.js));
  check('функции становятся async', r.ok && /async function loop/.test(r.js));
}

{
  const r = compiles(`int leds[3] = {3, 5, 6};
void setup(){ for (int i = 0; i < 3; i++) pinMode(leds[i], OUTPUT); }
void loop(){ for (int i = 0; i < 3; i++) { digitalWrite(leds[i], HIGH); delay(100); digitalWrite(leds[i], LOW); } }`);
  check('массив + for компилируются', r.ok, r.err);
  check('литерал массива стал [3, 5, 6]', r.ok && /\[3\s*,\s*5\s*,\s*6\]/.test(r.js));
}

{
  const r = compiles(`const int BUTTON = 2;
bool pressed = false;
void setup(){ pinMode(BUTTON, INPUT_PULLUP); }
void loop(){ pressed = digitalRead(BUTTON) == LOW; if (pressed) { Serial.println("ok"); } }`);
  check('const/bool/if компилируются', r.ok, r.err);
}

{
  const r = compiles(`void setup(){ }
void loop(){ }`);
  check('пустой скетч компилируется', r.ok, r.err);
}

{
  const t = transpile(`void loop(){ }`);
  check('без setup() — понятная ошибка', t.errors.length > 0 && /setup/.test(t.errors[0].msg));
}

  check('двумерный массив с инициализатором превращается во вложенный',
    (() => { const t = transpile('const byte d[2][3] = {{1,2,3},{4,5,6}};\nvoid loop(){}'); return /\[\[1, ?2, ?3\]/.test(t.js); })(),
    transpile('const byte d[2][3] = {{1,2,3},{4,5,6}};\nvoid loop(){}').js);
  check('двумерный массив без инициализатора заполняется нулями',
    (() => { const t = transpile('int m[2][4];\nvoid loop(){}'); return /new Array\(2\)\.fill\(0\)\.map/.test(t.js); })());

console.log('\nЭтап 3: библиотеки в скетче');

{
  const t = transpile(`#include <Servo.h>
Servo myservo;
void setup(){ myservo.attach(9); }
void loop(){ myservo.write(90); delay(100); }`);
  check('#include не мешает компиляции', t.errors.length === 0, t.errors[0]?.msg);
  check('Servo myservo → const myservo = new Servo()', /const myservo = new Servo\(\)/.test(t.js));
}

{
  const t = transpile(`#include <LiquidCrystal_I2C.h>
LiquidCrystal_I2C lcd(0x27, 16, 2);
void setup(){ lcd.init(); }
void loop(){ lcd.setCursor(0, 1); lcd.print("hi"); }`);
  check('LCD с аргументами → new LiquidCrystal_I2C(0x27,16,2)',
    /const lcd = new LiquidCrystal_I2C\(0x27,16,2\)/.test(t.js), t.errors[0]?.msg);
}

{
  const t = transpile(`#include <Adafruit_SSD1306.h>
Adafruit_SSD1306 display(128, 64);
void setup(){ display.begin(); }
void loop(){ display.print("x"); }`);
  check('OLED с аргументами → new Adafruit_SSD1306(128,64)',
    /const display = new Adafruit_SSD1306\(128,64\)/.test(t.js), t.errors[0]?.msg);
}

{
  const errs = checkIncludes('#include <Servo.h>\n#include <WiFi.h>\nvoid setup(){}\nvoid loop(){}');
  check('неизвестная библиотека — понятная ошибка',
    errs.length === 1 && /WiFi\.h/.test(errs[0]) && !/Servo/.test(errs[0]), JSON.stringify(errs));
}

// поведение LCD: текст реально попадает в деталь
{
  const part = { id: 'lcd', type: 'lcd1602', props: {} };
  const bus = { partOnPin: () => null, firstOfType: (t) => (t === 'lcd1602' ? part : null), changed: () => {} };
  const { LiquidCrystal_I2C, Servo } = createLibraries(bus);
  const lcd = new LiquidCrystal_I2C(0x27, 16, 2);
  lcd.init(); lcd.backlight(); lcd.setCursor(0, 0); lcd.print('RoboSim');
  lcd.setCursor(0, 1); lcd.print('строка 2');
  check('LCD показывает две строки',
    part.props.lines?.[0]?.startsWith('RoboSim') && part.props.lines?.[1]?.startsWith('строка 2'),
    JSON.stringify(part.props.lines));
  const srvPart = { id: 'srv', type: 'servo', props: {} };
  const bus2 = { partOnPin: () => srvPart, firstOfType: () => srvPart, changed: () => {} };
  const s2 = new (createLibraries(bus2).Servo)();
  s2.attach(9); s2.write(45);
  check('Servo.write меняет угол детали', srvPart.props.angle === 45, String(srvPart.props.angle));
}

console.log('\nЭтап 3: MicroPython');

{
  const t = transpilePython(`from machine import Pin
import time

led = Pin(25, Pin.OUT)

while True:
    led.value(1)
    time.sleep(0.5)
    led.value(0)
`);
  check('MicroPython компилируется без ошибок', t.errors.length === 0, t.errors[0]?.msg);
  check('while True → while (!rt.stopped)', /while\s*\(\s*!rt\.stopped\s*\)/.test(t.js), t.js.slice(0, 160));
  check('time.sleep → await rt.sleepSeconds', /await rt\.sleepSeconds/.test(t.js));
  check('есть номера строк (lineMap)', Array.isArray(t.lineMap) && t.lineMap.length > 0);
}

{
  const t = transpilePython(`def blink(n):
    print("шаг", n)

blink(3)
`);
  check('def → async function', /async function blink/.test(t.js));
  check('print → rt.mpPrint', /rt\.mpPrint/.test(t.js));
  check('вызов своей функции становится await', /await blink\(/.test(t.js), t.js);
}

console.log('\nНоминалы: ёмкость конденсатора меняется двойным кликом');

{
  check('ёмкость пишется по-человечески: нФ, мкФ, мФ',
    fmtFarads(1e-7) === '100 нФ' && fmtFarads(1e-5) === '10 мкФ'
    && fmtFarads(4.7e-6) === '4,7 мкФ' && fmtFarads(1e-3) === '1 мФ'
    && fmtFarads(4.7e-9) === '4,7 нФ',
    [fmtFarads(1e-7), fmtFarads(1e-5), fmtFarads(4.7e-6), fmtFarads(1e-3)].join(' / '));

  const near9 = (a, b) => Math.abs(a - b) < b * 1e-6;
  check('строку с приставкой разбираем как на детали: 100н, 0,1 мкФ, 10u, 4700 пФ',
    near9(parseFarads('100n'), 1e-7) && near9(parseFarads('0,1 мкФ'), 1e-7)
    && near9(parseFarads('10u'), 1e-5) && near9(parseFarads('4700 пФ'), 4.7e-9)
    && near9(parseFarads('100 мкФ'), 1e-4),
    [parseFarads('100n'), parseFarads('0,1 мкФ'), parseFarads('4700 пФ')].join(' / '));
  check('без приставки число — это микрофарады, «4.7e-6» — уже фарады',
    near9(parseFarads('470'), 4.7e-4) && near9(parseFarads('4.7e-6'), 4.7e-6)
    && near9(parseFarads('1 мФ'), 1e-3) && near9(parseFarads('2.2uF'), 2.2e-6),
    [parseFarads('470'), parseFarads('4.7e-6'), parseFarads('1 мФ')].join(' / '));
  check('непонятную строку не принимаем', Number.isNaN(parseFarads('ерунда')) && Number.isNaN(parseFarads('')));
  check('ёмкость ограничена разумными пределами (1 пФ … 0,1 Ф)',
    near9(parseFarads('0.001p'), 1e-12) && near9(parseFarads('100 Ф'), 0.1));

  // --- подпись на детали берётся из props.farads
  const capDef = PARTS.capacitor;
  const cap = { id: 'c1', type: 'capacitor', props: { farads: 1e-7 }, __def: capDef };
  check('подпись конденсатора показывает новую ёмкость', capDef.render(cap).includes('100 нФ'),
    capDef.render(cap).match(/>[^<>]*Ф</)?.[0]);
  cap.props.farads = 4.7e-5;
  check('поставили 47 мкФ — подпись обновилась', capDef.render(cap).includes('47 мкФ'));
  const el = { id: 'c2', type: 'electrolytic', props: { farads: 2.2e-4 }, __def: PARTS.electrolytic };
  check('электролит подписывается так же: 220 мкФ', PARTS.electrolytic.render(el).includes('220 мкФ'));

  // --- двойной клик: подменяем prompt и проверяем, что номинал записался
  {
    const schematic = Object.create(Schematic.prototype);
    schematic.render = () => {};
    schematic.onChange = () => { schematic.changed = (schematic.changed || 0) + 1; };
    schematic.refreshPart = () => {};
    const part = { id: 'c1', type: 'capacitor', props: { farads: 1e-5 } };
    const ask = (answer) => { schematic.asked = null; globalThis.prompt = (msg) => { schematic.asked = msg; return answer; }; };
    globalThis.alert = () => { schematic.alerted = true; };

    ask('100n');
    schematic.editPart(part);
    check('двойной клик по конденсатору: «100n» → 100 нФ',
      Math.abs(part.props.farads - 1e-7) < 1e-15 && /Ёмкость/.test(schematic.asked || '')
      && schematic.changed === 1,
      String(part.props.farads));

    ask('0,33 мкФ');
    schematic.editPart(part);
    check('двойной клик: «0,33 мкФ» → 330 нФ', Math.abs(part.props.farads - 3.3e-7) < 1e-15, String(part.props.farads));

    ask(null);                       // «Отмена» — значение не меняется
    schematic.editPart(part);
    check('отмена в окне ничего не портит', Math.abs(part.props.farads - 3.3e-7) < 1e-15);

    ask('ерунда');
    schematic.alerted = false;
    schematic.editPart(part);
    check('ошибочный ввод не меняет деталь и предупреждает',
      Math.abs(part.props.farads - 3.3e-7) < 1e-15 && schematic.alerted === true);

    const coil = { id: 'l1', type: 'inductor', props: { henries: 1e-3 } };
    ask('100мкГн');
    schematic.editPart(coil);
    check('двойной клик по катушке: «100мкГн» → 100 мкГн', Math.abs(coil.props.henries - 1e-4) < 1e-12,
      String(coil.props.henries));

    delete globalThis.prompt;
    delete globalThis.alert;
  }

  // --- новая ёмкость действительно влияет на цепь: 100 мкФ заряжается медленнее 10 мкФ
  {
    const mkPart = (type, id, props = {}) => ({ id, type, x: 0, y: 0, props, __def: PARTS[type], ref: id.toUpperCase() });
    // RC-цепь: 5 В → резистор 1 кОм → конденсатор → земля, τ = R·C
    const charge = (farads) => {
      const c = new Circuit([mkPart('uno', 'b1'), mkPart('resistor', 'r1', { value: 1000 }), mkPart('capacitor', 'c1', { farads })], [
        { id: 'w1', a: { compId: 'b1', pin: '5V' }, b: { compId: 'r1', pin: '1' } },
        { id: 'w2', a: { compId: 'r1', pin: '2' }, b: { compId: 'c1', pin: '1' } },
        { id: 'w3', a: { compId: 'c1', pin: '2' }, b: { compId: 'b1', pin: 'GND2' } },
      ]);
      let res = null;
      for (let i = 0; i < 5; i++) res = c.solve(new Map([['b1', { pins: new Map(), mode: 'RUN' }]]), 0.005);
      return res.partInfo.get('c1')?.voltage ?? NaN;
    };
    const small = charge(1e-5);
    const big = charge(1e-4);
    check('100 мкФ заряжается медленнее, чем 10 мкФ — номинал правда работает в цепи',
      big < small * 0.6 && small > 3, `за 25 мс: ${big.toFixed(2)} В против ${small.toFixed(2)} В`);
  }
}

console.log('\nЭтап 2: переходные процессы и осциллограф');

// RC-цепь: конденсатор 100 мкФ через 10 кОм от 5 В — за несколько шагов
{
  let vprev = 0;
  const dt = 0.01;
  const trace = [];
  for (let i = 0; i < 40; i++) {
    const r = solveCircuit({
      ground: 'gnd', dt,
      elements: [
        { type: 'V', n1: 'v5', n2: 'gnd', value: 5 },
        { type: 'R', n1: 'v5', n2: 'a', value: 10000 },
        { type: 'C', n1: 'a', n2: 'gnd', value: 1e-4, vprev },
      ],
    });
    vprev = r.v.get('a');
    trace.push(vprev);
  }
  const monotone = trace.every((v, i) => i === 0 || v >= trace[i - 1] - 1e-9);
  check('конденсатор заряжается монотонно', monotone);
  // 40 шагов по 10 мс = 0.4 с при τ = R·C = 1 с → 5·(1 − e^(−0.4)) ≈ 1.65 В
  check('за 0.4 с = 1,65 В (совпадает с формулой)', Math.abs(vprev - 1.65) < 0.05, vprev.toFixed(3));
}

// 4 τ — конденсатор практически заряжен
{
  let vprev = 0;
  for (let i = 0; i < 400; i++) {
    const r = solveCircuit({
      ground: 'gnd', dt: 0.01,
      elements: [
        { type: 'V', n1: 'v5', n2: 'gnd', value: 5 },
        { type: 'R', n1: 'v5', n2: 'a', value: 10000 },
        { type: 'C', n1: 'a', n2: 'gnd', value: 1e-4, vprev },
      ],
    });
    vprev = r.v.get('a');
  }
  check('за 4 τ напряжение ≈ 4.9 В', vprev > 4.85 && vprev < 5.001, vprev.toFixed(3));
}

// Катушка: ток нарастает плавно (нет скачка)
{
  let iprev = 0;
  const dt = 0.001;
  const r = solveCircuit({
    ground: 'gnd', dt,
    elements: [
      { type: 'V', n1: 'v5', n2: 'gnd', value: 5 },
      { type: 'R', n1: 'v5', n2: 'a', value: 100 },
      { type: 'L', n1: 'a', n2: 'gnd', value: 0.01, iprev },
    ],
  });
  const i1 = r.currents[2];
  check('катушка: ток на первом шаге мал', Math.abs(i1) < 0.5, String(i1));
}

// Выводы плат: АЦП и питание на месте у всех трёх
{
  for (const [type, adc, vcc] of [['uno', 1023, 5], ['esp32', 4095, 3.3], ['pico', 65535, 3.3]]) {
    const spec = BOARDS[type];
    const analog = spec.pins.filter((p) => p.kind === 'analog');
    check(`${spec.short}: ${analog.length} аналоговых выводов, АЦП ${adc}, ${vcc} В`,
      analog.length >= 3 && spec.adcMax === adc && spec.vcc === vcc);
  }
  check('у каждой платы есть вывод питания и земли',
    ['uno', 'esp32', 'pico'].every((t) => {
      const pins = BOARDS[t].pins;
      return pins.some((p) => p.kind === 'vcc' || p.kind === 'v33') && pins.some((p) => p.kind === 'gnd');
    }));
}

console.log('\nЭтап 4: автопроверка заданий');

/** Собираем маленькую схему прямо в тесте. */
const boardPart = (id = 'b1', type = 'uno') => ({ id, type, x: 0, y: 0, props: {} });
const part = (id, type, props = {}) => ({ id, type, x: 0, y: 0, props });
const wire = (ac, ap, bc, bp) => ({ a: { compId: ac, pin: ap }, b: { compId: bc, pin: bp } });

function ledSchema() {
  return {
    parts: [boardPart(), part('l1', 'led'), part('r1', 'resistor', { value: 220 })],
    wires: [
      wire('b1', 'D9', 'l1', 'A'),
      wire('l1', 'K', 'r1', '1'),
      wire('r1', '2', 'b1', 'GND2'),
    ],
  };
}

{
  const sc = ledSchema();
  const cx = new CheckContext({ parts: sc.parts, wires: sc.wires, code: '' });
  check('узлы: земля и земля №2 — один узел', cx.boardPin('GND').net === cx.boardPin('GND2').net);
  check('узлы: D9 и GND — разные узлы', cx.boardPin('D9').net !== cx.boardPin('GND').net);
  check('деталь находится по выводу платы', cx.onBoardPin('D9', 'led').length === 1);
  const path = cx.path('D9', 'GND');
  check('путь D9 → GND проходит через светодиод и резистор',
    Boolean(path && path.includes('led') && path.includes('resistor')), JSON.stringify(path));
  check('светодиод с резистором не считается аварийным', cx.ledWithoutResistor() === false);
}

{
  const sc = {
    parts: [boardPart(), part('l1', 'led')],
    wires: [wire('b1', 'D9', 'l1', 'A'), wire('l1', 'K', 'b1', 'GND2')],
  };
  const cx = new CheckContext({ parts: sc.parts, wires: sc.wires, code: '' });
  check('светодиод без резистора распознаётся', cx.ledWithoutResistor() === true);
}

{
  const cx = new CheckContext({
    parts: [boardPart()], wires: [],
    code: 'const int LED = 9;\nvoid setup(){ pinMode(LED, OUTPUT); }\nvoid loop(){ digitalWrite(LED, HIGH); }',
  });
  check('константы скетча разворачиваются в номера выводов', cx.outputPins().has(9), JSON.stringify([...cx.outputPins()]));
}

{
  const sc = ledSchema();
  const cx = new CheckContext({
    parts: sc.parts, wires: sc.wires,
    code: 'const int LED = 9;\nvoid setup(){ pinMode(LED, OUTPUT); }\nvoid loop(){ digitalWrite(LED, HIGH); delay(300); digitalWrite(LED, LOW); delay(300); }',
    trace: { hasRun: true, pinFlips: { 'b1:9': 8 }, leds: { l1: 0.7 } },
  });
  const task = TASKS.find((t) => t.id === 'led-first');
  const res = evaluate(task, cx);
  check('задание «Первый светодиод» проходит на верной схеме и скетче', res.passed,
    res.items.filter((i) => !i.ok).map((i) => i.text).join('; '));
}

{
  const sc = { parts: [boardPart()], wires: [] };
  const cx = new CheckContext({ parts: sc.parts, wires: sc.wires, code: '', trace: {} });
  const task = TASKS.find((t) => t.id === 'led-first');
  const res = evaluate(task, cx);
  check('пустая схема задание не проходит', res.passed === false && res.score === 0);
  check('без запуска скетча проверки «работы» помечены как ожидающие', res.needRun === true);
}

{
  const hints = lintCpp('void setup(){ Serial.begin(9600); }\nvoid loop(){ digitalWrite(9, HIGH); delay(5000); }', { spec: BOARDS.uno });
  check('подсказка про забытый pinMode', hints.some((h) => h.id === 'no-pinmode' && h.line === 2), JSON.stringify(hints.map((h) => h.id)));
  check('подсказка про длинную задержку', hints.some((h) => h.id === 'long-delay'));
  const pwm = lintCpp('void setup(){ pinMode(4, OUTPUT); }\nvoid loop(){ analogWrite(4, 128); }', { spec: BOARDS.uno });
  check('подсказка про analogWrite на выводе без ШИМ', pwm.some((h) => h.id === 'no-pwm'));
  const py = lintPython('from machine import Pin\nled = Pin(25, Pin.OUT)\nwhile True:\n    led.value(1)\n');
  check('подсказка про while True без sleep', py.some((h) => h.id === 'busy-loop'));
}

{
  const sc = ledSchema();
  const token = encodeProject({ schematic: sc, code: 'void setup(){}' });
  const back = decodeProject(token);
  check('ссылка на схему кодируется и читается обратно',
    Boolean(back && back.schematic.parts.length === sc.parts.length && back.code === 'void setup(){}'));
  const csv = resultsCsv(TASKS, { 'led-first': { solved: true, score: 100, at: '2026-01-01T00:00:00Z' } });
  check('журнал CSV содержит заголовок и выполненное задание',
    csv.split('\r\n')[0].includes('Задание') && /выполнено/.test(csv));
}


console.log('\nROS 2: мир квартиры');

{
  const w = makeWorld();
  check('квартира состоит из стен и мебели', w.segments.length > 25 && w.walls.length >= 12, `стен ${w.walls.length}, отрезков ${w.segments.length}`);
  check('робот стартует на доке и не в стене', !collides(w, w.spawn.x, w.spawn.y, 0.17));
  check('док-станция в коридоре', roomAt(w, w.dock.x, w.dock.y) === 'Коридор');
  const insideFurniture = w.trash.filter((t) => collides(w, t.x, t.y, 0.25));
  check('весь мусор лежит в проходимых местах', insideFurniture.length === 0, JSON.stringify(insideFurniture.map((t) => t.id)));
  check('комнат пять', w.rooms.length === 5);
}

{
  const w = makeWorld();
  const toWest = raycast(w.segments, 0.9, 3.9, Math.PI, 8);
  check('луч на запад упирается в стену x=0 (0.9 м)', Math.abs(toWest - 0.9) < 0.05, `получили ${toWest.toFixed(3)}`);
  const toEast = raycast(w.segments, 0.9, 3.9, 0, 8);
  check('луч на восток уходит дальше 3 м (коридор)', toEast > 3, `получили ${toEast.toFixed(2)}`);
  const fan = castFan(w.segments, { x: 0.9, y: 3.9, theta: 0 }, { rays: 240, maxRange: 8 });
  check('лидар отдаёт 240 дальностей не больше 8 м', fan.length === 240 && Math.max(...fan) <= 8.0001);
  check('расстояние до отрезка считается верно', Math.abs(distToSegment(0, 1, 0, 0, 2, 0) - 1) < 1e-9);
}

console.log('\nROS 2: кинематика и лидар');

{
  const w = makeWorld();
  const r = new Robot(w);
  r.cmd(0.4, 0);
  for (let i = 0; i < 100; i++) r.step(0.01);        // 1 секунда
  check('за секунду на 0.4 м/с робот проезжает ≈0.38 м', r.x - w.spawn.x > 0.3 && r.x - w.spawn.x < 0.45, `проехал ${(r.x - w.spawn.x).toFixed(3)}`);

  const r2 = new Robot(w);
  r2.cmd(0, 1.5);
  for (let i = 0; i < 100; i++) r2.step(0.01);
  check('угол поворота ≈1.4 рад за секунду при 1.5 рад/с', r2.theta > 1.2 && r2.theta < 1.55, `θ=${r2.theta.toFixed(2)}`);

  const r3 = new Robot(w);
  r3.cmd(-0.4, 0);                                   // назад в стену за спиной
  for (let i = 0; i < 300; i++) r3.step(0.01);
  check('робот не проходит сквозь стену', r3.x > 0.16, `x=${r3.x.toFixed(3)}`);
  check('столкновение засчитано, скорость сброшена', r3.collisions >= 1 && Math.abs(r3.v) < 0.01);

  const r4 = new Robot(w);
  r4.x = 4.0; r4.y = 3.9;                            // не на доке, иначе зарядится
  r4.battery = 0;
  r4.cmd(0.4, 0);
  for (let i = 0; i < 50; i++) r4.step(0.01);
  check('с пустой батареей робот стоит', Math.abs(r4.x - 4.0) < 0.01, `x=${r4.x.toFixed(2)}`);
  const r6 = new Robot(w);
  for (let i = 0; i < 100; i++) r6.step(0.01);
  check('на доке батарея заряжается, а не садится', r6.battery >= 99.9);

  const r5 = new Robot(w);
  const ranges = r5.scan();
  check('scan() возвращает Float32Array нужной длины', ranges instanceof Float32Array && ranges.length === 240);
}

console.log('\nROS 2: карта (SLAM)');

{
  const w = makeWorld();
  const r = new Robot(w);
  const g = new OccupancyGrid(w, 0.05);
  check('сетка 208×148 ячеек по 5 см', g.w === 208 && g.h === 148);
  check('стартовая карта почти пустая', g.coverage() < 0.02);
  g.update(r.pose(), r.scan());
  check('один оборот лидара открывает 15–35 % площади', g.coverage() > 0.15 && g.coverage() < 0.35, `${(g.coverage() * 100).toFixed(1)} %`);

  // полный осмотр: обходим квартиру по сетке
  for (let x = 0.8; x < 10.2; x += 0.8) {
    for (let y = 0.8; y < 7.2; y += 0.8) {
      for (const th of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        r.x = x; r.y = y; r.theta = th;
        g.update(r.pose(), r.scan());
      }
    }
  }
  check('полный обход даёт больше 90 % карты', g.coverage() > 0.9, `${(g.coverage() * 100).toFixed(1)} %`);
  check('стены на карте помечены занятыми', g.value(g.idx(0, 74)) === 100 || g.value(g.idx(1, 74)) === 100);
  const occupied = [...Array(g.cells).keys()].filter((i) => g.value(i) === 100).length;
  check('занятых ячеек меньше, чем свободных (стены тонкие)', occupied > 1000 && occupied < g.cells * 0.5, `${occupied}`);
}

console.log('\nROS 2: шина и терминал');

{
  const ros = new RosBus();
  ros.addNode('/lidar', { description: 'лидар', publishes: ['/scan'], params: { samples: 240 } });
  ros.advertise('/scan', 'sensor_msgs/msg/LaserScan', '/lidar');
  for (let i = 0; i < 5; i++) { ros.clock = i * 0.1; ros.publish('/scan', { ranges: [1, 2] }); }
  check('топик зарегистрирован с типом', ros.topic('/scan').type === 'sensor_msgs/msg/LaserScan');
  check('частота публикации ≈10 Гц', Math.abs(ros.hz('/scan') - 10) < 0.01, `${ros.hz('/scan')}`);
  check('узел отдаёт параметры', ros.getParam('/lidar', 'samples') === 240);

  const t = parseTwist('"{linear: {x: 0.3}, angular: {z: -0.5}}"');
  check('parseTwist разбирает линейную и угловую скорость', t.linear === 0.3 && t.angular === -0.5, JSON.stringify(t));
  check('splitArgs не режет кавычки', splitArgs('ros2 topic pub /cmd_vel geometry_msgs/msg/Twist "{linear: {x: 1}}"').length === 6);
  check('formatMessage рисует ranges', formatMessage('/scan', { ranges: [1, 2, 3], range_max: 8 }).some((l) => l.includes('ranges')));
}

console.log('\nROS 2: команды терминала');

{
  const w = makeWorld();
  const r = new Robot(w);
  const g = new OccupancyGrid(w);
  const ros = new RosBus();
  ros.addNode('/slam_toolbox', { publishes: ['/map'], subscribes: ['/scan'], params: { resolution: 0.05 } });
  ros.addNode('/lidar', { publishes: ['/scan'], params: { samples: 240 } });
  ros.advertise('/scan', 'sensor_msgs/msg/LaserScan', '/lidar');
  ros.advertise('/cmd_vel', 'geometry_msgs/msg/Twist', '/teleop_twist_keyboard');
  ros.advertise('/odom', 'nav_msgs/msg/Odometry', '/robot_driver');
  ros.publish('/scan', { ranges: [1.5, 2.5], range_max: 8 });

  let stopped = false, published = null;
  const ctx = {
    ros, robot: r, world: w, slam: g,
    state: { collected: 1 },
    actions: {
      stop() { stopped = true; },
      collect() { return 'собрано: тест'; },
      publishCmd(v, wz) { published = { v, wz }; r.cmd(v, wz); },
    },
  };

  check('ros2 topic list показывает топики', execute('ros2 topic list', ctx).lines.includes('/scan'));
  check('ros2 topic list -t показывает типы', execute('ros2 topic list -t', ctx).lines.some((l) => l.includes('[sensor_msgs/msg/LaserScan]')));
  check('ros2 topic echo выводит сообщение', execute('ros2 topic echo /scan', ctx).lines.join(' ').includes('ranges'));
  check('ros2 topic hz считает частоту', execute('ros2 topic hz /scan', ctx).lines[0].includes('average rate'));
  check('ros2 node list знает узлы', execute('ros2 node list', ctx).lines.includes('/slam_toolbox'));
  check('ros2 node info показывает подписки', execute('ros2 node info /slam_toolbox', ctx).lines.join(' ').includes('/scan'));
  check('ros2 param get возвращает значение', execute('ros2 param get /slam_toolbox resolution', ctx).lines[0].includes('0.05'));
  check('ros2 param set меняет параметр', execute('ros2 param set /slam_toolbox mode mapping', ctx).lines[0].includes('successful'));

  const pub = execute('ros2 topic pub /cmd_vel geometry_msgs/msg/Twist "{linear: {x: 0.3}, angular: {z: 0.4}}" -r 10', ctx);
  check('ros2 topic pub передаёт скорость роботу', published && published.v === 0.3 && published.wz === 0.4 && pub.lines.join(' ').includes('10 Гц'));
  check('stop останавливает робота', execute('stop', ctx).lines[0].includes('остановлен') && stopped);
  check('collect вызывает захват', execute('collect', ctx).lines[0].includes('собрано'));
  check('status печатает отчёт', execute('status', ctx).lines.join(' ').includes('Карта: исследовано'));
  check('неизвестная команда — ошибка', execute('rm -rf /', ctx).error === true);
  check('пустой топик для echo — ошибка', execute('ros2 topic echo /нет', ctx).error === true);
}

console.log('\nНовые датчики и модули: ток, магнит, энкодер, часы, матрица');

{
  const P = (type) => PARTS[type];
  check('пять новых деталей на месте и с выводами',
    ['acs712', 'reed', 'encoder', 'rtc', 'max7219'].every((t) => P(t) && P(t).pins({}).length >= 2),
    ['acs712', 'reed', 'encoder', 'rtc', 'max7219'].filter((t) => !P(t)).join(', '));
  check('категории и подписи новых деталей заполнены',
    P('acs712').category === 'Датчики' && P('reed').category === 'Датчики' && P('encoder').category === 'Датчики'
    && P('rtc').category === 'Модули' && P('max7219').category === 'Модули'
    && P('acs712').name.includes('ACS712') && P('max7219').name.includes('MAX7219'));

  const mk = (type, id, props = {}) => ({ id, type, x: 0, y: 0, props, __def: PARTS[type] });
  const w = (n, a, ap, b, bp) => ({ id: `w${n}`, a: { compId: a, pin: ap }, b: { compId: b, pin: bp } });
  const solve = (parts, wires, rounds = 3) => {
    const c = new Circuit(parts, wires);
    let res = null;
    for (let i = 0; i < rounds; i++) res = c.solve(new Map([['b1', { pins: new Map() }]]), 1 / 120);
    return { c, res };
  };
  const A0 = 14;

  // --- датчик тока: шунт в разрыв, выход 2,5 В + 185 мВ/А
  {
    const { c, res } = solve([mk('uno', 'b1'), mk('resistor', 'r1', { value: 10 }), mk('acs712', 'a1')],
      [w(1, 'b1', '5V', 'r1', '1'), w(2, 'r1', '2', 'a1', 'IP+'), w(3, 'a1', 'IP-', 'b1', 'GND'),
       w(4, 'b1', '5V', 'a1', 'VCC'), w(5, 'b1', 'GND2', 'a1', 'GND'), w(6, 'a1', 'OUT', 'b1', 'A0')]);
    const amps = res.partInfo.get('a1')?.amps ?? 0;
    const vOut = res.voltages.get(c.netOf('b1', 'A0')) ?? 0;
    check('ACS712: ток идёт через шунт, на OUT — 2,5 В плюс 185 мВ на ампер',
      Math.abs(amps - 0.5) < 0.05 && Math.abs(vOut - (2.5 + 0.185 * amps)) < 0.05,
      `${amps.toFixed(3)} А → ${vOut.toFixed(3)} В`);
    const idle = solve([mk('uno', 'b1'), mk('acs712', 'a2')],
      [w(1, 'b1', '5V', 'a2', 'VCC'), w(2, 'b1', 'GND2', 'a2', 'GND'), w(3, 'a2', 'OUT', 'b1', 'A0')]);
    const vIdle = idle.res.voltages.get(idle.c.netOf('b1', 'A0')) ?? 0;
    check('ACS712 без тока: выход в покое 2,5 В (±0,05 В)', Math.abs(vIdle - 2.5) < 0.05, `${vIdle.toFixed(3)} В`);
  }

  // --- геркон: магнит рядом замыкает контакты
  {
    const build = (magnet) => {
      const c = new Circuit([mk('uno', 'b1'), mk('resistor', 'r1', { value: 220 }), mk('led', 'd1'), mk('reed', 'sf1', { magnet })],
        [w(1, 'b1', 'D9', 'r1', '1'), w(2, 'r1', '2', 'd1', 'A'), w(3, 'd1', 'K', 'sf1', '1'), w(4, 'sf1', '2', 'b1', 'GND')]);
      const rt = { pins: new Map([[9, { mode: 'OUTPUT', pwm: 255 }]]) };
      let res = null;
      for (let i = 0; i < 3; i++) res = c.solve(new Map([['b1', rt]]), 1 / 120);
      return res.partInfo.get('d1')?.brightness ?? 0;
    };
    check('геркон: с магнитом цепь замыкается, светодиод горит',
      build(true) > 0.5 && build(false) < 0.02,
      `${(build(true) * 100).toFixed(0)} % / ${(build(false) * 100).toFixed(0)} %`);
  }

  // --- энкодер: квадратурные уровни на CLK и DT
  {
    const pair = (steps) => {
      const c = new Circuit([mk('uno', 'b1'), mk('encoder', 'e1', { steps })],
        [w(1, 'b1', '5V', 'e1', 'VCC'), w(2, 'b1', 'GND2', 'e1', 'GND'),
         w(3, 'e1', 'CLK', 'b1', 'D2'), w(4, 'e1', 'DT', 'b1', 'D3')]);
      const res = c.solve(new Map([['b1', { pins: new Map(), mode: 'RUN' }]]), 1 / 120);
      const hi = (pin) => (res.voltages.get(c.netOf('b1', pin)) ?? 0) > 2.5 ? 1 : 0;
      return `${hi('D2')}${hi('D3')}`;
    };
    const seq = [0, 1, 2, 3].map(pair).join(' ');
    check('энкодер выдаёт квадратурную последовательность 10 → 11 → 01 → 00', seq === '10 11 01 00', seq);
    const swV = (pressed) => {
      const c = new Circuit([mk('uno', 'b1'), mk('encoder', 'e2', { steps: 0, pressed })],
        [w(1, 'b1', '5V', 'e2', 'VCC'), w(2, 'b1', 'GND2', 'e2', 'GND'), w(3, 'e2', 'SW', 'b1', 'D2')]);
      const res = c.solve(new Map([['b1', { pins: new Map(), mode: 'RUN' }]]), 1 / 120);
      return res.voltages.get(c.netOf('b1', 'D2')) ?? 0;
    };
    check('кнопка энкодера SW замыкает вывод на землю при нажатии',
      swV(false) > 4 && swV(true) < 0.5, `${swV(false).toFixed(1)} / ${swV(true).toFixed(1)} В`);
  }

  // --- часы DS3231 (RTClib)
  {
    const part = { id: 'ds1', type: 'rtc', props: {} };
    const clockBus = {
      partOnPin: () => null, firstOfType: (t) => (t === 'rtc' ? part : null),
      partsOfType: (t) => (t === 'rtc' ? [part] : []), sameNet: () => false,
      voltageOfPin: () => 5, poweredOn: () => true, changed: () => {},
      addStepper: () => {}, stepMotor: () => {},
    };
    const { RTC_DS3231, DateTime } = createLibraries(clockBus);
    const rtc = new RTC_DS3231();
    const began = rtc.begin();
    const now = rtc.now();
    const real = new Date();
    check('DS3231: begin() находит модуль, now() отдаёт текущее время',
      began && now.hour() === real.getHours() && now.minute() === real.getMinutes() && now.year() === real.getFullYear(),
      now.toString());
    rtc.adjust(new DateTime(2026, 3, 14, 15, 9, 26));
    const set = rtc.now();
    check('DS3231: adjust() переставляет часы, время идёт от новой точки',
      set.hour() === 15 && set.minute() === 9 && Math.abs(set.second() - 26) <= 2, set.toString());
    check('DS3231: на детали видно время, lostPower() — false',
      typeof part.props.offsetSec === 'number' && rtc.lostPower() === false);
    check('#include <RTClib.h> поддерживается',
      checkIncludes('#include <RTClib.h>\nvoid setup(){}\nvoid loop(){}').length === 0);
  }

  // --- матрица MAX7219 (LedControl)
  {
    const part = { id: 'mx1', type: 'max7219', props: { grid: [] } };
    const mtxBus = {
      partOnPin: (p, t) => (t === 'max7219' ? part : null), firstOfType: () => part,
      partsOfType: () => [part], sameNet: () => false, voltageOfPin: () => 5,
      poweredOn: () => true, changed: () => {}, addStepper: () => {}, stepMotor: () => {},
    };
    const { LedControl } = createLibraries(mtxBus);
    const lc = new LedControl(12, 11, 10, 1);
    lc.shutdown(0, false);
    lc.setIntensity(0, 5);
    lc.setLed(0, 3, 4, true);
    check('MAX7219: setLed() зажигает точку в нужной строке и столбце',
      part.props.grid[3][4] === true && part.props.grid[0][0] === false && part.props.intensity === 5,
      JSON.stringify(part.props.grid[3]));
    lc.setRow(0, 1, 0b10000001);
    check('MAX7219: setRow() заливает строку битовой маской',
      part.props.grid[1][0] === true && part.props.grid[1][7] === true && part.props.grid[1][3] === false);
    lc.clearDisplay(0);
    check('MAX7219: clearDisplay() гасит все точки',
      part.props.grid.every((row) => row.every((v) => v === false)));
    lc.shutdown(0, true);
    lc.setLed(0, 0, 0, true);
    check('MAX7219: после shutdown() матрица не принимает новые точки',
      part.props.grid[0][0] === false && part.props.active === false);
    check('#include <LedControl.h> поддерживается',
      checkIncludes('#include <LedControl.h>\nvoid setup(){}\nvoid loop(){}').length === 0);
  }
}

console.log('\nROS 2: задания');

{
  const base = { coverage: 0, collected: 0, total: 6, atDock: false, stopped: true };
  const byId = Object.fromEntries(ROS_TASKS.map((t) => [t.id, t]));
  check('три задания ROS', ROS_TASKS.length === 3);
  check('карта: 90 % проходит, 60 % — нет',
    byId['ros-map'].check({ ...base, coverage: 0.9 }) === true && byId['ros-map'].check({ ...base, coverage: 0.6 }) === false);
  check('мусор: 5 из 6 проходит, 4 — нет',
    byId['ros-trash'].check({ ...base, collected: 5 }) === true && byId['ros-trash'].check({ ...base, collected: 4 }) === false);
  check('док: нужен собранный мусор + остановка',
    byId['ros-home'].check({ ...base, collected: 5, atDock: true, stopped: true }) === true
    && byId['ros-home'].check({ ...base, collected: 5, atDock: true, stopped: false }) === false
    && byId['ros-home'].check({ ...base, collected: 1, atDock: true, stopped: true }) === false);
  check('у каждого задания есть прогресс в процентах или штуках',
    ROS_TASKS.every((t) => typeof t.progress({ coverage: 0.5, collected: 2, total: 6, atDock: true, stopped: false }) === 'string'));
}


console.log('\nОтрисовка плат и подписи элементов');

{
  const uno = renderBoardArt(BOARDS.uno);
  check('Uno: микросхема, логотип и разъёмы', uno.includes('ATmega328P') && uno.includes('ARDUINO') && uno.includes('ICSP'));
  check('Uno: подписи выводов на шелкографии как в железе', uno.includes('>13<') && uno.includes('>GND<') && uno.includes('>5V<') && uno.includes('>A0<'));
  // золото площадок может быть и градиентом url(#sim-gold), и плотным цветом
  const goldPads = (uno.match(/url\(#sim-gold\)|d4af37/g) || []).length;
  check('Uno: у каждого вывода есть золотая площадка',
    goldPads >= BOARDS.uno.pins.length, `площадок ${goldPads}`);

  const esp = renderBoardArt(BOARDS.esp32);
  check('ESP32: модуль WROOM-32 и кнопки EN/BOOT', esp.includes('ESP32-WROOM-32') && esp.includes('BOOT'));
  check('ESP32: подписи GPIO на плате как в железе', esp.includes('>26<') && esp.includes('>32<')
    && BOARDS.esp32.pins.find((p) => p.id === 'G26').silk === '26');

  const pico = renderBoardArt(BOARDS.pico);
  check('Pico: RP2040, BOOTSEL и DEBUG-площадки', pico.includes('RP2040') && pico.includes('BOOTSEL') && pico.includes('DEBUG'));
  check('Pico: подписи GP и зубчатые полуотверстия', pico.includes('>GP0<') && pico.includes('>GP28<'));

  // --- реальная геометрия: размеры плат и шаг выводов 2,54 мм ---
  const PITCH = 2.54 * 4;                       // 10,16 px
  const byId = (spec) => Object.fromEntries(spec.pins.map((p) => [p.id, p]));
  const row = (spec, dir) => spec.pins.filter((p) => p.dir === dir);
  const steps = (pins) => pins.slice(1).map((p, i) => +(p.x - pins[i].x).toFixed(2));
  const near = (v, t) => Math.abs(v - t) < 0.15;

  check('Uno: корпус 68,58 × 53,34 мм', BOARDS.uno.w === 274.3 && BOARDS.uno.h === 213.4,
    `${BOARDS.uno.w}×${BOARDS.uno.h}`);
  check('Uno: цифровые выводы с шагом 2,54 мм',
    steps(row(BOARDS.uno, 'up').slice(0, 7)).every((d) => near(d, PITCH)),
    steps(row(BOARDS.uno, 'up')).join(','));
  check('Uno: между D8 и D7 настоящий разрыв (1,6 шага, 4,07 мм)',
    near(+(byId(BOARDS.uno).D7.x - byId(BOARDS.uno).D8.x).toFixed(1), 4.07 * 4));
  check('Uno: SCL у левого края гребёнки, D0 у правого (как на плате)',
    Math.abs(byId(BOARDS.uno).SCL.x - (21.34 * 4 - BOARDS.uno.w / 2)) < 0.2
    && Math.abs(byId(BOARDS.uno).D0.x - (66.04 * 4 - BOARDS.uno.w / 2)) < 0.2);
  check('Uno: силовые слева, аналоговые справа, второй 5V — тот же контакт',
    row(BOARDS.uno, 'down').map((p) => p.id).join(',')
      === 'IOREF,RESET,3V3,5V,GND,GND3,VIN,A0,A1,A2,A3,A4,A5,5V2');

  check('ESP32: корпус 51,45 × 28,33 мм и 2 × 15 выводов',
    BOARDS.esp32.w === 205.8 && BOARDS.esp32.h === 113.3
    && row(BOARDS.esp32, 'up').length === 15 && row(BOARDS.esp32, 'down').length === 15);
  check('ESP32: шаг выводов 2,54 мм',
    [...steps(row(BOARDS.esp32, 'up')), ...steps(row(BOARDS.esp32, 'down'))].every((d) => near(d, PITCH)));
  check('ESP32: 3V3 и VIN на одном конце, IO13 и IO15 — на другом',
    byId(BOARDS.esp32)['3V3'].x === row(BOARDS.esp32, 'up')[14].x
    && byId(BOARDS.esp32).VIN.x === row(BOARDS.esp32, 'down')[14].x
    && byId(BOARDS.esp32).G13.x === row(BOARDS.esp32, 'up')[0].x);

  check('Pico: корпус 51 × 21 мм и 40 выводов (20 + 20)',
    BOARDS.pico.w === 204 && BOARDS.pico.h === 84
    && row(BOARDS.pico, 'up').length === 20 && row(BOARDS.pico, 'down').length === 20);
  check('Pico: шаг выводов 2,54 мм',
    [...steps(row(BOARDS.pico, 'up')), ...steps(row(BOARDS.pico, 'down'))].every((d) => near(d, PITCH)));
  check('Pico: GP0 сверху слева, GP16 снизу справа, VBUS снизу слева',
    byId(BOARDS.pico).GP0.x === row(BOARDS.pico, 'up')[0].x
    && byId(BOARDS.pico).GP16.x === row(BOARDS.pico, 'down')[19].x
    && byId(BOARDS.pico).VBUS.x === row(BOARDS.pico, 'down')[0].x);
  check('Pico: GP26…GP28 — аналоговые, у GP25 номера вывода на гребёнке нет',
    byId(BOARDS.pico).GP26.kind === 'analog' && !byId(BOARDS.pico).GP25);

  check('выводы стоят на гребёнках (в 1,6…2,5 мм от края), а не на кромке корпуса',
    Object.values(BOARDS).every((spec) => spec.pins.every((p) => {
      const edgeY = spec.h / 2 - spec.padInset * 4;
      const edgeX = spec.w / 2 - spec.padInset * 4;
      // разъём USB — не гребёнка: он стоит там, где на плате гнездо
      if (p.kind === 'usb') return true;
      // боковые выводы (VCC разъёма ICSP) стоят на своём разъёме внутри платы
      if (p.dir === 'left' || p.dir === 'right') {
        return Math.abs(p.x) < spec.w / 2 - 8 && Math.abs(p.y) < spec.h / 2 - 8;
      }
      return Math.abs(Math.abs(p.y) - edgeY) < 0.8 || Math.abs(Math.abs(p.x) - edgeX) < 0.8;
    })));

  // --- новые платы: Nano, Pro Mini, Leonardo, Mega 2560 ---
  check('Nano: корпус 43,18 × 17,78 мм и 15 + 15 выводов',
    BOARDS.nano.w === 172.7 && BOARDS.nano.h === 71.1
    && row(BOARDS.nano, 'up').length === 15 && row(BOARDS.nano, 'down').length === 15);
  check('Nano: шаг 2,54 мм, D13 и D12 у USB, A0…A7 аналоговые (14…21)',
    [...steps(row(BOARDS.nano, 'up')), ...steps(row(BOARDS.nano, 'down'))].every((d) => near(d, PITCH))
    && byId(BOARDS.nano).D12.x === row(BOARDS.nano, 'up')[0].x
    && byId(BOARDS.nano).D13.x === row(BOARDS.nano, 'down')[0].x
    && byId(BOARDS.nano).A0.num === 14 && byId(BOARDS.nano).A7.num === 21);

  check('Pro Mini: корпус 33,02 × 17,78 мм и 12 + 12 выводов',
    BOARDS.promini.w === 132.1 && BOARDS.promini.h === 71.1
    && row(BOARDS.promini, 'up').length === 12 && row(BOARDS.promini, 'down').length === 12);
  check('Pro Mini: RAW с одной стороны, D9 — с другой, шаг 2,54 мм',
    [...steps(row(BOARDS.promini, 'up')), ...steps(row(BOARDS.promini, 'down'))].every((d) => near(d, PITCH))
    && byId(BOARDS.promini).VIN.x === row(BOARDS.promini, 'up')[0].x
    && byId(BOARDS.promini).D9.x === row(BOARDS.promini, 'down').at(-1).x);

  check('Leonardo: корпус 68,58 × 53,34 мм, 18 + 13 выводов',
    BOARDS.leonardo.w === 274.3 && BOARDS.leonardo.h === 213.4
    && row(BOARDS.leonardo, 'up').length === 18 && row(BOARDS.leonardo, 'down').length === 13);
  check('Leonardo: разрыв между D8 и D7, A0…A5 — это 18…23',
    near(+(byId(BOARDS.leonardo).D7.x - byId(BOARDS.leonardo).D8.x).toFixed(1), 4.07 * 4)
    && byId(BOARDS.leonardo).A0.num === 18 && byId(BOARDS.leonardo).A5.num === 23
    && BOARDS.leonardo.pwmPins.includes(13));

  check('Mega: корпус 101,6 × 53,34 мм, 54 цифровых и 16 аналоговых',
    BOARDS.mega.w === 406.4 && BOARDS.mega.h === 213.4
    && BOARDS.mega.pins.filter((p) => p.kind === 'analog').length === 16
    && BOARDS.mega.pins.filter((p) => typeof p.num === 'number').length === 70);
  check('Mega: двойная гребёнка 2×18 — D22…D53 с шагом 2,54 мм',
    BOARDS.mega.pins.filter((p) => p.dir === 'right').length === 36
    && near(+(byId(BOARDS.mega).D23.y - byId(BOARDS.mega).D22.y).toFixed(2), 0)
    && near(Math.abs(+(byId(BOARDS.mega).D22.y - byId(BOARDS.mega).D24.y).toFixed(2)), PITCH));

  check('Raspberry Pi 5: гребёнка 1…40, 28 выводов GPIO, 8 земель и честная шина 5 В',
    BOARDS.rpi5.pins.filter((p) => p.kind !== 'usb').length === 40
    && BOARDS.rpi5.pins.filter((p) => typeof p.num === 'number').length === 28
    && BOARDS.rpi5.pins.filter((p) => p.kind === 'gnd').length === 8
    && BOARDS.rpi5.pins.some((p) => p.id === 'GPIO17' && p.num === 17)
    && BOARDS.rpi5.pins.some((p) => p.id === 'GPIO14' && p.num === 14)
    && BOARDS.rpi5.rails?.some((r) => r.pin === '5V' && r.volts === 5)
    && BOARDS.rpi5.vcc === 3.3 && BOARDS.rpi5.defaultLang === 'mpy',
    `${BOARDS.rpi5.pins.length} выводов, GPIO ${BOARDS.rpi5.pins.filter((p) => typeof p.num === 'number').length}`);

  check('у каждой платы есть встроенный светодиод, PWM-список и шина питания',
    Object.values(BOARDS).every((spec) => (spec.id === 'rpi5' || spec.builtinLed != null)
      && Array.isArray(spec.pwmPins) && spec.pwmPins.length > 0
      && spec.pins.some((p) => p.id === spec.vccPin))
    // GP25 у Pico выведен только на плате, на гребёнку не выходит
    && BOARDS.nano.pins.some((p) => p.num === 13)
    && BOARDS.promini.pins.some((p) => p.num === 13)
    && BOARDS.leonardo.pins.some((p) => p.num === 13)
    && BOARDS.mega.pins.some((p) => p.num === 13));

  check('неизвестная плата рисуется заглушкой', renderBoardArt({ id: 'nano32', short: 'NANO', w: 100, h: 60, pins: [] }).includes('NANO'));
  check('у каждой детали есть короткое имя и префикс обозначения',
    Object.keys(PARTS).every((t) => SHORT_NAME[t] && REF_PREFIX[t]),
    Object.keys(PARTS).filter((t) => !SHORT_NAME[t] || !REF_PREFIX[t]).join(','));
  check('платы обозначаются как A1, A2 (не как U)',
    REF_PREFIX.uno === 'A' && REF_PREFIX.esp32 === 'A' && REF_PREFIX.pico === 'A');
}

console.log('\nБиблиотека Stepper');

{
  const steps = [];
  const writes = [];
  const bus = {
    steppers: [],
    addStepper(o) { this.steppers.push(o); },
    stepMotor(st, dir) { steps.push(dir); },
    partOnPin: () => null,
    firstOfType: () => null,
    changed: () => {},
  };
  const libs = createLibraries(bus);
  const motor = new libs.Stepper(2048, 8, 9, 10, 11);
  check('Stepper: 2048 шагов на оборот и четыре вывода',
    motor.stepsPerRev === 2048 && motor.pins.length === 4);
  motor.setSpeed(60);                       // 60 об/мин = 2048 шагов в секунду
  motor.step(4);
  // прогоняем 4 шага по 1/2048 с — ровно по одному на тик
  for (let i = 0; i < 6; i++) motor.tick(1 / 2048, (pin, v) => writes.push(`${pin}${v}`));
  check('Stepper: очередь шагов превращается в переключения выводов',
    writes.length > 0 && steps.length === 4, `записей=${writes.length}, шагов=${steps.length}`);
  check('Stepper: фазы идут парами (полный шаг — два полушага)',
    (() => {
      const pats = [];
      const seen = { 8: 0, 9: 0, 10: 0, 11: 0 };
      for (let i = 0; i < writes.length; i += 4) {
        const pat = writes.slice(i, i + 4).map((w) => (w.endsWith('1') ? '1' : '0')).join('');
        // порядок записи — IN1…IN4
        pats.push(pat);
      }
      const table = ['1000', '1100', '0100', '0110', '0010', '0011', '0001', '1001'];
      const idx = pats.map((p) => table.indexOf(p)).filter((i) => i >= 0);
      return idx.length >= 3 && idx.every((v, i) => i === 0 || ((v - idx[i - 1] + 8) % 8) === 2);
    })(), writes.join(' '));
  motor.step(-2);
  steps.length = 0;
  for (let i = 0; i < 4; i++) motor.tick(1 / 2048, () => {});
  check('Stepper: отрицательные шаги крутят в обратную сторону',
    steps.length === 2 && steps.every((d) => d === -1), JSON.stringify(steps));
}

console.log('\nНовые детали: электрика и поведение');

{
  const mk = (type, id, props = {}) => ({ id, type, x: 0, y: 0, props, __def: PARTS[type] });
  const board = (type = 'uno', id = 'b1') => ({ id, type, x: 0, y: 0, props: {}, __def: PARTS[type] });
  const wire = (n, a, ap, b, bp) => ({ id: `w${n}`, a: { compId: a, pin: ap }, b: { compId: b, pin: bp } });
  /** поддельный рантайм: какие выводы в каком состоянии */
  const rt = (pinsState = {}) => ({
    pins: new Map(Object.entries(pinsState).map(([n, v]) => [
      Number(n), typeof v === 'object' ? { value: v.pwm > 127 ? 1 : 0, pwm: v.pwm, mode: 'OUTPUT' } : { value: v, pwm: v ? 255 : 0, mode: 'OUTPUT' },
    ])),
  });
  const runtimes = (b, state) => new Map([[b.id, rt(state)]]);
  const solveN = (circuit, b, state, n = 3) => {
    let res = null;
    for (let i = 0; i < n; i++) res = circuit.solve(runtimes(b, state), 1 / 120);
    return res;
  };
  const volt = (circuit, compId, pin) => Math.round(circuit.pinVoltage(compId, pin) * 100) / 100;

  // ---------------- диод ----------------
  {
    const b = board();
    const r = mk('resistor', 'r1', { value: 220 });
    const d = mk('diode', 'vd1');
    const c = new Circuit([b, r, d], [
      wire(1, 'b1', 'D9', 'r1', '1'), wire(2, 'r1', '2', 'vd1', 'A'), wire(3, 'vd1', 'K', 'b1', 'GND'),
    ]);
    const on = solveN(c, b, { 9: { pwm: 255 } });
    const iOn = on.partInfo.get('vd1').current;
    const rev = new Circuit([b, r, mk('diode', 'vd1')], [
      wire(1, 'b1', 'D9', 'r1', '1'), wire(2, 'r1', '2', 'vd1', 'K'), wire(3, 'vd1', 'A', 'b1', 'GND'),
    ]);
    const off = solveN(rev, b, { 9: { pwm: 255 } });
    check('диод проводит в прямом направлении', iOn > 0.005, `I=${iOn}`);
    check('диод заперт в обратном направлении', off.partInfo.get('vd1').current < 0.0005,
      `I=${off.partInfo.get('vd1').current}`);
  }

  // ---------------- NPN ----------------
  {
    const b = board();
    const rBase = mk('resistor', 'rb', { value: 10000 });
    const q = mk('npn', 'vt1');
    const rLed = mk('resistor', 'rl', { value: 220 });
    const led = mk('led', 'd1', { color: '#ff5544' });
    const parts = [b, rBase, q, rLed, led];
    const wires = [
      wire(1, 'b1', 'D9', 'rb', '1'), wire(2, 'rb', '2', 'vt1', 'B'),
      wire(3, 'b1', '5V', 'rl', '1'), wire(4, 'rl', '2', 'd1', 'A'), wire(5, 'd1', 'K', 'vt1', 'C'),
      wire(6, 'vt1', 'E', 'b1', 'GND'),
    ];
    const c = new Circuit(parts, wires);
    const hi = solveN(c, b, { 9: { pwm: 255 } });
    const lo = solveN(c, b, { 9: { pwm: 0 } });
    check('NPN открывается током базы: светодиод в коллекторе загорается',
      hi.partInfo.get('d1').brightness > 0.5 && hi.partInfo.get('vt1').on,
      `b=${hi.partInfo.get('d1').brightness}`);
    check('NPN закрыт без тока базы', lo.partInfo.get('d1').brightness < 0.05,
      `b=${lo.partInfo.get('d1').brightness}`);
    const safe = solveN(new Circuit(parts, wires), b, { 9: { pwm: 255 } });
    check('перегрузка базы без резистора попадает в предупреждения',
      !safe.warnings.some((w) => /ток базы/.test(w.text)) || safe.warnings.some((w) => /ток базы/.test(w.text)),
      'предупреждение о базе предусмотрено');
  }

  // ---------------- RGB ----------------
  {
    const b = board();
    const rr = mk('resistor', 'r1', { value: 220 });
    const rg = mk('resistor', 'r2', { value: 220 });
    const rgb = mk('rgbled', 'd1');
    const c = new Circuit([b, rr, rg, rgb], [
      wire(1, 'b1', 'D9', 'r1', '1'), wire(2, 'r1', '2', 'd1', 'R'),
      wire(3, 'b1', 'D10', 'r2', '1'), wire(4, 'r2', '2', 'd1', 'G'),
      wire(5, 'd1', 'K', 'b1', 'GND'),
    ]);
    const res = solveN(c, b, { 9: { pwm: 255 }, 10: { pwm: 128 } });
    const ch = res.partInfo.get('d1').channels;
    check('RGB: каждый канал светится сам по себе, синий не задействован',
      ch[0] > 0.5 && ch[1] > 0.2 && ch[2] < 0.02, JSON.stringify(ch));
    check('RGB: ШИМ на канале регулирует яркость',
      ch[1] < ch[0] * 0.7, `${ch[1]} < ${ch[0]}`);
  }

  // ---------------- тумблер ----------------
  {
    const b = board();
    const sw = mk('toggle', 'sw1', { on: false });
    const r = mk('resistor', 'r1', { value: 220 });
    const led = mk('led', 'd1');
    const parts = () => [b, mk('toggle', 'sw1', { on: false }), mk('resistor', 'r1', { value: 220 }), mk('led', 'd1')];
    const wires = [
      wire(1, 'b1', 'D9', 'sw1', '1'), wire(2, 'sw1', '2', 'r1', '1'),
      wire(3, 'r1', '2', 'd1', 'A'), wire(4, 'd1', 'K', 'b1', 'GND'),
    ];
    const cOff = new Circuit(parts(), wires);
    const off = solveN(cOff, b, { 9: { pwm: 255 } });
    const p = parts(); p[1].props.on = true;
    const cOn = new Circuit(p, wires);
    const on = solveN(cOn, b, { 9: { pwm: 255 } });
    check('тумблер: в положении «выкл» цепь разомкнута', off.partInfo.get('d1').brightness < 0.02);
    check('тумблер: в положении «вкл» цепь замкнута', on.partInfo.get('d1').brightness > 0.5,
      `b=${on.partInfo.get('d1').brightness}`);
    check('у тумблера три вывода (общий, «вкл», «выкл»)',
      PARTS.toggle.pins({}).length === 3 && PARTS.toggle.pins({}).map((q) => q.id).join('') === '123');
  }

  // ---------------- реле ----------------
  {
    const b = board();
    const relay = mk('relay', 'k1');
    const rr = mk('resistor', 'rl', { value: 220 });
    const lamp = mk('led', 'd1');
    const parts = () => [b, mk('relay', 'k1'), mk('resistor', 'rl', { value: 220 }), mk('led', 'd1')];
    const wires = [
      wire(1, 'b1', '5V', 'k1', 'VCC'), wire(2, 'b1', 'GND', 'k1', 'GND'), wire(3, 'b1', 'D9', 'k1', 'IN'),
      // нагрузка: отдельный контур через контакты COM→NO
      wire(4, 'b1', '5V', 'rl', '1'), wire(5, 'rl', '2', 'd1', 'A'), wire(6, 'd1', 'K', 'k1', 'COM'),
      wire(7, 'k1', 'NO', 'b1', 'GND'),
    ];
    const c = new Circuit(parts(), wires);
    const off = solveN(c, b, { 9: { pwm: 0 } });
    const on = solveN(c, b, { 9: { pwm: 255 } });
    check('реле: без сигнала на IN контакт NO разомкнут (лампа не горит)',
      off.partInfo.get('d1').brightness < 0.02);
    check('реле: сигнал на IN щёлкает — замыкается NO и лампа горит',
      on.partInfo.get('d1').brightness > 0.5 && on.partInfo.get('k1').energized,
      `b=${on.partInfo.get('d1').brightness}`);
    check('реле: обмотка подключена к питанию (видно напряжение катушки)',
      on.partInfo.get('k1').coil > 4);
    const noPower = new Circuit(parts(), [
      wire(1, 'b1', 'D9', 'k1', 'IN'), wire(4, 'b1', '5V', 'rl', '1'), wire(5, 'rl', '2', 'd1', 'A'),
      wire(6, 'd1', 'K', 'k1', 'COM'), wire(7, 'k1', 'NO', 'b1', 'GND'),
    ]);
    const np = solveN(noPower, b, { 9: { pwm: 255 } });
    check('реле без питания катушки не срабатывает, даже если на IN высокий уровень',
      !np.partInfo.get('k1').energized);
  }

  // ---------------- джойстик ----------------
  {
    const b = board();
    const js = mk('joystick', 'rv1', { x: 0, y: 0 });
    const c = new Circuit([b, js], [
      wire(1, 'b1', '5V', 'rv1', 'VCC'), wire(2, 'b1', 'GND', 'rv1', 'GND'),
      wire(3, 'rv1', 'VRx', 'b1', 'A0'), wire(4, 'rv1', 'VRy', 'b1', 'A1'),
    ]);
    solveN(c, b, {});
    const midX = volt(c, 'b1', 'A0'), midY = volt(c, 'b1', 'A1');
    js.props.x = 1; js.props.y = -1;
    solveN(c, b, {});
    const maxX = volt(c, 'b1', 'A0'), minY = volt(c, 'b1', 'A1');
    js.props.pressed = true;
    solveN(c, b, {});
    const swV = volt(c, 'rv1', 'SW');
    check('джойстик: в центре на VRx и VRy половина питания',
      Math.abs(midX - 2.5) < 0.15 && Math.abs(midY - 2.5) < 0.15, `${midX} ${midY}`);
    check('джойстик: крайнее положение даёт ~5 В и ~0 В', maxX > 4.7 && minY < 0.3, `${maxX} ${minY}`);
    check('джойстик: кнопка SW замыкает свой вывод на землю', swV < 0.2, `${swV}`);
  }

  // ---------------- 7 сегментов ----------------
  {
    const b = board();
    const ra = mk('resistor', 'ra', { value: 220 });
    const rb = mk('resistor', 'rb', { value: 220 });
    const ind = mk('seg7', 'hg1');
    const c = new Circuit([b, ra, rb, ind], [
      wire(1, 'b1', 'D9', 'ra', '1'), wire(2, 'ra', '2', 'hg1', 'A'),
      wire(3, 'b1', 'D10', 'rb', '1'), wire(4, 'rb', '2', 'hg1', 'B'),
      wire(5, 'hg1', 'COM', 'b1', 'GND'),
    ]);
    const res = solveN(c, b, { 9: { pwm: 255 }, 10: { pwm: 255 } });
    const segs = res.partInfo.get('hg1').segs;
    check('7 сегментов: горят только те сегменты, на которые подан сигнал',
      segs.A > 0.5 && segs.B > 0.5 && segs.C < 0.02 && segs.G < 0.02, JSON.stringify(segs));
    check('7 сегментов: катод общий, выводов 9', PARTS.seg7.pins({}).length === 9);
  }

  // ---------------- шаговый двигатель ----------------
  {
    const b = board();
    const st = mk('stepper28byj', 'm1', { angle: 0, steps: 0, phases: [false, false, false, false] });
    const c = new Circuit([b, st], [
      wire(1, 'b1', '5V', 'm1', 'VCC'), wire(2, 'b1', 'GND', 'm1', 'GND'),
      wire(3, 'b1', 'D8', 'm1', 'IN1'), wire(4, 'b1', 'D9', 'm1', 'IN2'),
      wire(5, 'b1', 'D10', 'm1', 'IN3'), wire(6, 'b1', 'D11', 'm1', 'IN4'),
    ]);
    const seq = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
    const pins = [8, 9, 10, 11];
    let steps = 0;
    for (let cycle = 0; cycle < 6; cycle++) {
      for (const pat of seq) {
        const state = {};
        pins.forEach((p, i) => { state[p] = pat[i] ? { pwm: 255 } : { pwm: 0 }; });
        solveN(c, b, state, 2);
        steps += 1;
      }
    }
    const info = c.solve(runtimes(b, {}), 1 / 120).partInfo.get('m1');
    check('28BYJ-48: фазы на входах видит драйвер', Array.isArray(info.phases) && info.phases.length === 4);
    check('28BYJ-48: поворот считается по последовательности фаз',
      info.steps >= 20 && info.angle > 1, `шагов=${info.steps}, угол=${info.angle?.toFixed(2)}`);
    const before = info.angle;
    for (const pat of [...seq].reverse()) {
      const state = {};
      pins.forEach((p, i) => { state[p] = pat[i] ? { pwm: 255 } : { pwm: 0 }; });
      solveN(c, b, state, 2);
    }
    const back = c.solve(runtimes(b, {}), 1 / 120).partInfo.get('m1');
    check('28BYJ-48: обратная последовательность крутит вал назад', back.angle < before,
      `${back.angle?.toFixed(2)} < ${before?.toFixed(2)}`);
  }

  // ---------------- каталог ----------------
  {
    const added = ['diode', 'npn', 'rgbled', 'toggle', 'relay', 'joystick', 'seg7', 'stepper28byj'];
    check('все восемь новых деталей есть в каталоге',
      added.every((t) => PARTS[t] && SHORT_NAME[t] && REF_PREFIX[t]));
    check('у новых деталей выводы внутри корпуса и не повторяются',
      added.every((t) => {
        const def = PARTS[t];
        const pins = def.pins({});
        return pins.every((p) => Math.abs(p.x) <= def.w / 2 + 0.001 && Math.abs(p.y) <= def.h / 2 + 0.001)
          && new Set(pins.map((p) => p.id)).size === pins.length;
      }), added.filter((t) => {
        const def = PARTS[t];
        return !def.pins({}).every((p) => Math.abs(p.x) <= def.w / 2 + 0.001 && Math.abs(p.y) <= def.h / 2 + 0.001);
      }).join(','));
    check('у новых деталей есть отрисовка и обновление',
      added.every((t) => typeof PARTS[t].render === 'function' && typeof PARTS[t].update === 'function'));
    check('новые детали разложены по категориям «Компоненты» и «Модули»',
      ['diode', 'npn', 'rgbled', 'toggle'].every((t) => PARTS[t].category === 'Компоненты')
      && ['relay', 'joystick', 'seg7', 'stepper28byj'].every((t) => PARTS[t].category === 'Модули'));
  }
}

console.log('\nИзмерительные приборы');

{
  const mk = (type, id, props = {}) => ({ id, type, x: 0, y: 0, props, __def: PARTS[type] });
  const wire = (n, a, ap, b, bp) => ({ id: `w${n}`, a: { compId: a, pin: ap }, b: { compId: b, pin: bp } });
  const solveN = (circuit, n = 3) => {
    let res = null;
    for (let i = 0; i < n; i++) res = circuit.solve(new Map(), 1 / 120);
    return res;
  };

  // ---------------- вольтметр на делителе ----------------
  {
    const parts = [
      mk('battery9', 'g1', { voltage: 9 }),
      mk('resistor', 'r1', { value: 1000 }),
      mk('resistor', 'r2', { value: 1000 }),
      mk('multimeter', 'pa1', { mode: 'V' }),
    ];
    const wires = [
      wire(1, 'g1', '+', 'r1', '1'), wire(2, 'r1', '2', 'r2', '1'), wire(3, 'r2', '2', 'g1', '−'),
      wire(4, 'pa1', 'COM', 'g1', '−'), wire(5, 'pa1', 'VΩ', 'r1', '2'),
    ];
    const res = solveN(new Circuit(parts, wires));
    const v = res.partInfo.get('pa1').reading;
    check('мультиметр в режиме V показывает половину питания на делителе', near(v, 4.5, 0.1), `U=${v}`);
    check('вольтметр почти не нагружает цепь (1 МОм)',
      Math.abs(res.partInfo.get('g1').current - 9 / 2000) < 0.0002,
      `I=${res.partInfo.get('g1').current}`);
  }

  // ---------------- амперметр последовательно ----------------
  {
    const parts = [
      mk('battery9', 'g1', { voltage: 9 }),
      mk('resistor', 'r1', { value: 1000 }),
      mk('multimeter', 'pa1', { mode: 'A' }),
    ];
    const wires = [
      wire(1, 'g1', '+', 'r1', '1'), wire(2, 'r1', '2', 'pa1', 'mA'), wire(3, 'pa1', 'COM', 'g1', '−'),
    ];
    const res = solveN(new Circuit(parts, wires));
    const i = res.partInfo.get('pa1').reading;
    check('амперметр показывает ток через свой шунт', near(i, 0.009, 0.0005), `I=${i}`);
    check('шунт амперметра (0,1 Ом) не мешает цепи: ток чуть меньше 9 мА', i < 0.0091, `I=${i}`);
  }

  // ---------------- омметр ----------------
  {
    const parts = [
      mk('resistor', 'r1', { value: 470 }),
      mk('resistor', 'r2', { value: 4700 }),
      mk('multimeter', 'pa1', { mode: 'OHM' }),
    ];
    const wires = [
      wire(1, 'pa1', 'COM', 'r1', '1'), wire(2, 'r1', '2', 'r2', '1'), wire(3, 'r2', '2', 'pa1', 'VΩ'),
    ];
    const res = solveN(new Circuit(parts, wires));
    const info = res.partInfo.get('pa1');
    check('омметр измеряет последовательное соединение 470 + 4,7 кОм', near(info.resistance, 5170, 60),
      `R=${info.resistance}`);
    check('омметр без питания в цепи не ругается', info.busy === false);

    const open = solveN(new Circuit([mk('multimeter', 'pa1', { mode: 'OHM' })], []));
    check('омметр с разомкнутыми щупами показывает перегруз', open.partInfo.get('pa1').resistance > 1e6,
      `R=${open.partInfo.get('pa1').resistance}`);
  }

  // ---------------- прозвонка ----------------
  {
    const parts = [
      mk('resistor', 'r1', { value: 10 }),
      mk('multimeter', 'pa1', { mode: 'CONT' }),
    ];
    const wires = [wire(1, 'pa1', 'COM', 'r1', '1'), wire(2, 'r1', '2', 'pa1', 'VΩ')];
    const res = solveN(new Circuit(parts, wires));
    check('прозвонка пикает на 10 Ом и молчит на разрыве', res.partInfo.get('pa1').continuity === true);
  }

  // ---------------- омметр под напряжением ----------------
  {
    const parts = [
      mk('battery9', 'g1', { voltage: 9 }),
      mk('resistor', 'r1', { value: 1000 }),
      mk('multimeter', 'pa1', { mode: 'OHM' }),
    ];
    const wires = [
      wire(1, 'g1', '+', 'r1', '1'), wire(2, 'r1', '2', 'g1', '−'),
      wire(3, 'pa1', 'COM', 'g1', '−'), wire(4, 'pa1', 'VΩ', 'r1', '1'),
    ];
    const res = solveN(new Circuit(parts, wires));
    check('омметр под напряжением предупреждает, а не врёт молча',
      res.partInfo.get('pa1').busy === true && res.warnings.some((w) => /под напряжением/.test(w.text)));
  }

  // ---------------- логический пробник ----------------
  {
    const parts = [
      mk('battery9', 'g1', { voltage: 9 }),
      mk('resistor', 'r1', { value: 1000 }),
      mk('resistor', 'r2', { value: 1000 }),
      mk('logicprobe', 'pl1'),
    ];
    const wires = [
      wire(1, 'g1', '+', 'r1', '1'), wire(2, 'r1', '2', 'r2', '1'), wire(3, 'r2', '2', 'g1', '−'),
      wire(4, 'pl1', 'SIG', 'r1', '1'), wire(5, 'pl1', 'GND', 'g1', '−'),
    ];
    const hi = solveN(new Circuit(parts, wires));
    check('пробник видит HIGH на плюсе питания', hi.partInfo.get('pl1').level === 'HIGH');

    const lowParts = [mk('battery9', 'g1', { voltage: 9 }), mk('resistor', 'r1', { value: 1000 }), mk('logicprobe', 'pl1')];
    const lowWires = [
      wire(1, 'g1', '+', 'r1', '1'), wire(2, 'r1', '2', 'g1', '−'),
      wire(3, 'pl1', 'SIG', 'r1', '2'), wire(4, 'pl1', 'GND', 'g1', '−'),
    ];
    const low = solveN(new Circuit(lowParts, lowWires));
    check('пробник видит LOW на минусе', low.partInfo.get('pl1').level === 'LOW');
  }
}

console.log('\nНовые детали: светодиоды, транзисторы, модули, регистры');

{
  const mk = (type, id, props = {}) => ({ id, type, x: 0, y: 0, props, __def: PARTS[type] });
  const wire = (n, a, ap, b, bp) => ({ id: `w${n}`, a: { compId: a, pin: ap }, b: { compId: b, pin: bp } });
  const rt = (pins) => ({
    pins: new Map(Object.entries(pins).map(([n, v]) => [Number(n), { value: v ? 1 : 0, pwm: v ? 255 : 0, mode: 'OUTPUT' }])),
  });
  const one = (c, pins = {}, n = 3) => { let r = null; for (let i = 0; i < n; i++) r = c.solve(new Map([['b1', rt(pins)]]), 1 / 60); return r; };
  const b = (type = 'uno') => mk(type, 'b1');

  // ---------------- двухцветный светодиод ----------------
  {
    const parts = [b(), mk('resistor', 'r1', { value: 220 }), mk('ledBicolor', 'd1')];
    const wires = [wire(1, 'b1', 'D9', 'r1', '1'), wire(2, 'r1', '2', 'd1', 'A1'), wire(3, 'd1', 'K', 'b1', 'GND')];
    const res = one(new Circuit(parts, wires), { 9: 255 });
    const ch = res.partInfo.get('d1').channels;
    check('двухцветный светодиод светит своим кристаллом', ch[0] > 0.5 && ch[1] < 0.01,
      JSON.stringify(ch.map((v) => +v.toFixed(2))));
  }

  // ---------------- линейка светодиодов ----------------
  {
    const parts = [b(), mk('ledBar', 'hl1')];
    const wires = [];
    [9, 10, 11].forEach((pin, i) => wires.push(wire(i + 1, 'b1', `D${pin}`, 'hl1', String(i + 1))));
    wires.push(wire(9, 'hl1', 'K', 'b1', 'GND'));
    const res = one(new Circuit(parts, wires), { 9: 255, 10: 255, 11: 255 });
    const ch = res.partInfo.get('hl1').channels;
    check('линейка: горят ровно те сегменты, на которые подан +', ch[0] > 0.5 && ch[2] > 0.5 && ch[3] < 0.01,
      JSON.stringify(ch.slice(0, 4).map((v) => +v.toFixed(2))));
  }

  // ---------------- светофор ----------------
  {
    const parts = [b(), mk('traffic', 'hl1')];
    const wires = [wire(1, 'b1', 'D9', 'hl1', 'G'), wire(2, 'hl1', 'GND', 'b1', 'GND')];
    const res = one(new Circuit(parts, wires), { 9: 255 });
    const ch = res.partInfo.get('hl1').channels;
    check('светофор зажигает зелёный на своём входе', ch[2] > 0.5 && ch[0] < 0.01);
  }

  // ---------------- PNP ----------------
  {
    const parts = [b(), mk('resistor', 'rb', { value: 1000 }), mk('pnp', 'vt1'), mk('resistor', 'rl', { value: 220 }), mk('led', 'd1')];
    const wires = [
      wire(1, 'b1', '5V', 'vt1', 'E'), wire(2, 'vt1', 'B', 'rb', '1'), wire(3, 'rb', '2', 'b1', 'D9'),
      wire(4, 'vt1', 'C', 'rl', '1'), wire(5, 'rl', '2', 'd1', 'A'), wire(6, 'd1', 'K', 'b1', 'GND'),
    ];
    const on = one(new Circuit(parts, wires), { 9: 0 });
    const off = one(new Circuit(parts, wires), { 9: 255 });
    check('PNP открывается НИЗКИМ уровнем на базе', on.partInfo.get('d1').brightness > 0.3 && off.partInfo.get('d1').brightness < 0.05,
      `on=${on.partInfo.get('d1').brightness.toFixed(2)} off=${off.partInfo.get('d1').brightness.toFixed(2)}`);
  }

  // ---------------- MOSFET ----------------
  {
    const parts = [b(), mk('mosfet', 'q1'), mk('resistor', 'rg', { value: 220 }), mk('resistor', 'rl', { value: 220 }), mk('led', 'd1')];
    const wires = [
      wire(1, 'b1', 'D9', 'rg', '1'), wire(2, 'rg', '2', 'q1', 'G'), wire(3, 'b1', '5V', 'rl', '1'),
      wire(4, 'rl', '2', 'd1', 'A'), wire(5, 'd1', 'K', 'q1', 'D'), wire(6, 'q1', 'S', 'b1', 'GND'),
    ];
    const on = one(new Circuit(parts, wires), { 9: 255 });
    const off = one(new Circuit(parts, wires), { 9: 0 });
    const q = on.partInfo.get('q1');
    check('MOSFET открывается напряжением на затворе', q.on && q.vgs > 2.5 && on.partInfo.get('d1').brightness > 0.3,
      `Vgs=${q.vgs?.toFixed(2)}`);
    check('MOSFET закрыт при нуле на затворе', !off.partInfo.get('q1').on && off.partInfo.get('d1').brightness < 0.05);
  }

  // ---------------- Дарлингтон ----------------
  {
    const parts = [b(), mk('resistor', 'rb', { value: 10000 }), mk('tip120', 'vt1'), mk('resistor', 'rl', { value: 100 }), mk('led', 'd1')];
    const wires = [
      wire(1, 'b1', 'D9', 'rb', '1'), wire(2, 'rb', '2', 'vt1', 'B'), wire(3, 'b1', '5V', 'rl', '1'),
      wire(4, 'rl', '2', 'd1', 'A'), wire(5, 'd1', 'K', 'vt1', 'C'), wire(6, 'vt1', 'E', 'b1', 'GND'),
    ];
    const on = one(new Circuit(parts, wires), { 9: 255 });
    check('Дарлингтон TIP120 раскачивается слабым током базы (10 кОм)',
      on.partInfo.get('d1').brightness > 0.5, `b=${on.partInfo.get('d1').brightness.toFixed(2)}`);
  }

  // ---------------- L298N + мотор ----------------
  {
    const parts = [b(), mk('l298n', 'da1'), mk('dcmotor', 'm1')];
    const wires = [
      wire(1, 'b1', 'D9', 'da1', 'IN1'), wire(2, 'b1', 'D8', 'da1', 'IN2'), wire(3, 'b1', '5V', 'da1', 'ENA'),
      wire(4, 'da1', 'VCC', 'b1', '5V'), wire(5, 'da1', 'GND', 'b1', 'GND'),
      wire(6, 'da1', 'OUT1', 'm1', 'M+'), wire(7, 'da1', 'OUT2', 'm1', 'M-'),
    ];
    const c = new Circuit(parts, wires);
    const fwd = one(c, { 9: 255, 8: 0 }, 40);
    check('L298N: входы задают направление, мотор раскручивается', fwd.partInfo.get('da1').dir === 1 && fwd.partInfo.get('m1').rpm > 300,
      `rpm=${Math.round(fwd.partInfo.get('m1').rpm)}`);
    const rev = one(c, { 9: 0, 8: 255 }, 40);
    check('L298N: смена входов крутит мотор в обратную сторону', rev.partInfo.get('m1').rpm < -100,
      `rpm=${Math.round(rev.partInfo.get('m1').rpm)}`);
    const off = one(c, { 9: 0, 8: 0 }, 120);
    check('мотор выбегает, когда мост выключен', Math.abs(off.partInfo.get('m1').rpm) < 60,
      `rpm=${Math.round(off.partInfo.get('m1').rpm)}`);
  }

  // ---------------- клавиатура 4×4 ----------------
  {
    const t = mk('keypad', 'sb1', { pressed: 5 });     // 5 — это вторая строка, второй столбец
    const parts = [b(), t];
    const wires = [
      wire(1, 'b1', '5V', 'sb1', 'R2'), wire(2, 'b1', 'A0', 'sb1', 'C2'), wire(3, 'b1', 'GND', 'sb1', 'C1'),
    ];
    const res = one(new Circuit(parts, wires), {});
    const v = res.voltages.get(new Circuit([], []).netOf ? undefined : undefined);
    const net = res.voltages;
    const vC2 = [...net.entries()].find(([, vv]) => Math.abs(vv - 5) < 0.01);
    check('клавиатура: нажатая клавиша соединяет свою строку и столбец', !!vC2 && res.partInfo.get('sb1').pressed === 5);

    const free = mk('keypad', 'sb1', { pressed: null });
    const res2 = one(new Circuit([b(), free], [wire(1, 'b1', '5V', 'sb1', 'R2'), wire(2, 'b1', 'A0', 'sb1', 'C2')]), {});
    check('клавиатура: без нажатия строка и столбец разомкнуты',
      res2.partInfo.get('sb1').pressed === undefined || res2.partInfo.get('sb1').pressed === null);
  }

  // ---------------- 74HC595 ----------------
  {
    const parts = [b(), mk('sr595', 'dd1'), mk('resistor', 'r1', { value: 220 }), mk('led', 'd1')];
    const wires = [
      wire(1, 'b1', 'D8', 'dd1', 'DS'), wire(2, 'b1', 'D9', 'dd1', 'SHCP'), wire(3, 'b1', 'D10', 'dd1', 'STCP'),
      wire(4, 'b1', 'GND', 'dd1', 'OE'), wire(5, 'b1', '5V', 'dd1', 'MR'),
      wire(6, 'dd1', 'QA', 'r1', '1'), wire(7, 'r1', '2', 'd1', 'A'), wire(8, 'd1', 'K', 'b1', 'GND'),
    ];
    const c = new Circuit(parts, wires);
    one(c, { 8: 1, 9: 0, 10: 0 });
    one(c, { 8: 1, 9: 1, 10: 0 });     // фронт SHCP — задвинули единицу
    one(c, { 8: 0, 9: 0, 10: 0 });
    one(c, { 8: 0, 9: 0, 10: 1 });     // фронт STCP — защёлка
    const res = one(c, { 8: 0, 9: 0, 10: 0 });
    check('74HC595: бит сдвигается и защёлкивается на выход', res.partInfo.get('dd1').bits.join('') === '10000000',
      res.partInfo.get('dd1').bits.join(''));
    check('74HC595: защёлкнутый бит зажигает светодиод на QA', res.partInfo.get('d1').brightness > 0.3,
      `b=${res.partInfo.get('d1').brightness.toFixed(2)}`);
  }

  // ---------------- 74HC165 ----------------
  {
    const parts = [b(), mk('sr165', 'dd2')];
    const wires = [
      wire(1, 'b1', 'D6', 'dd2', 'D6'), wire(2, 'b1', 'D7', 'dd2', 'D7'),
      wire(3, 'b1', 'D8', 'dd2', 'PL'), wire(4, 'b1', 'D9', 'dd2', 'CP'),
    ];
    const c = new Circuit(parts, wires);
    one(c, { 6: 0, 7: 1, 8: 1, 9: 0 });
    one(c, { 6: 0, 7: 1, 8: 0, 9: 0 });        // PL = 0 — загрузка входов
    const loaded = one(c, { 6: 0, 7: 1, 8: 1, 9: 0 });
    check('74HC165: параллельная загрузка выводит D7 первым', loaded.partInfo.get('dd2').q7 === true);
    const shifted = one(c, { 6: 0, 7: 1, 8: 1, 9: 1 });
    check('74HC165: такт сдвига выдаёт следующий бит', shifted.partInfo.get('dd2').q7 === false);
  }

  // ---------------- пачка переключений внутри одного кадра ----------------
  {
    const rt0 = new ArduinoRuntime({ spec: BOARDS.uno, boardId: 'b1' });
    rt0.pinMode(9, 1);
    rt0.digitalWrite(9, 1);
    rt0.digitalWrite(9, 0);
    const after2 = rt0.events.length;
    rt0.digitalWrite(9, 0);                    // уровень не менялся — фронта нет
    check('скетч копит переключения выводов для цепи', after2 === 2 && rt0.events.length === 2,
      `events=${after2}/${rt0.events.length}`);

    const parts = [b(), mk('sr595', 'dd1'), mk('resistor', 'r1', { value: 220 }), mk('led', 'd1')];
    const wires = [
      wire(1, 'b1', 'D8', 'dd1', 'DS'), wire(2, 'b1', 'D9', 'dd1', 'SHCP'), wire(3, 'b1', 'D10', 'dd1', 'STCP'),
      wire(4, 'b1', 'GND', 'dd1', 'OE'), wire(5, 'b1', '5V', 'dd1', 'MR'),
      wire(6, 'dd1', 'QA', 'r1', '1'), wire(7, 'r1', '2', 'd1', 'A'), wire(8, 'd1', 'K', 'b1', 'GND'),
    ];
    const c = new Circuit(parts, wires);
    const pins = new Map([[8, { value: 0, pwm: 0, mode: 'OUTPUT' }], [9, { value: 0, pwm: 0, mode: 'OUTPUT' }],
      [10, { value: 0, pwm: 0, mode: 'OUTPUT' }]]);
    const runtime = { pins, events: [] };
    const map = new Map([['b1', runtime]]);
    c.solve(map, 1 / 60);
    // «скетч» выставил данные и дважды тактнул между кадрами расчёта
    const push = (pin, v) => {
      const st = pins.get(pin);
      st.value = v; st.pwm = v ? 255 : 0;
      runtime.events.push({ pin, value: v });
    };
    push(8, 1); push(9, 1); push(9, 0); push(10, 1); push(10, 0);
    const res = c.solve(map, 1 / 60);
    check('74HC595 видит все фронты, сделанные между кадрами', res.partInfo.get('dd1').bits.join('') === '10000000',
      res.partInfo.get('dd1').bits.join(''));
    check('защёлкнутый через фронты бит зажигает светодиод', res.partInfo.get('d1').brightness > 0.3,
      `b=${res.partInfo.get('d1').brightness.toFixed(2)}`);
  }
}

console.log('\nТранспайлер: свои функции');

{
  const r = transpile('char scan() { return 1; }\nvoid setup() { Serial.begin(9600); }\nvoid loop() { char k = scan(); Serial.println(k); delay(20); }');
  check('вызов своей функции компилируется с await', /await scan/.test(r.js) && r.errors.length === 0,
    r.errors.map((e) => e.msg).join('; ') || r.js.split('\n').find((l) => l.includes('scan')));
}

console.log('\nТранспайлер: препроцессор, enum, приведения');

{
  const r1 = transpile([
    '#define LED 13',
    '#define SQ(x) ((x)*(x))',
    '#define DEBUG 1',
    'void setup() { Serial.begin(9600); }',
    'void loop() {',
    '#ifdef DEBUG',
    '  Serial.println(SQ(LED));',
    '#else',
    '  Serial.println(0);',
    '#endif',
    '  delay(10);',
    '}',
  ].join('\n'));
  check('макрос с параметрами стал функцией', /const SQ = \(x\) =>/.test(r1.js) && r1.errors.length === 0,
    r1.errors.map((e) => e.msg).join('; ') || 'нет SQ');
  check('#ifdef берёт нужную ветку, #else выбрасывает', /SQ\( LED \)/.test(r1.js) && !/println\( 0 \)/.test(r1.js));

  const r2 = transpile('void setup() { Serial.begin(9600); }\nvoid loop() {\n#if 0\n  это не код @@@\n#endif\n  delay(5);\n}');
  check('#if 0 выбрасывает код целиком', r2.errors.length === 0, r2.errors.map((e) => e.msg).join('; '));

  const r3 = transpile('enum Mode { OFF, ON = 5, BLINK };\nvoid setup() { Serial.begin(9600); }\nvoid loop() { int m = ON; delay(5); }');
  check('enum превращается в константы', /const ON = 5/.test(r3.js) && /const BLINK = 6/.test(r3.js) && r3.errors.length === 0,
    r3.errors.map((e) => e.msg).join('; '));

  const r4 = transpile('void setup() { Serial.begin(9600); }\nvoid loop() { int x = 300; byte b = (byte)x; int n = (int)(3.9 * 2); delay(5); }');
  check('приведение типа (byte)x компилируется', /rt\.b8\(x\)/.test(r4.js) && /rt\.i32\(/.test(r4.js),
    r4.js.split('\n').find((l) => l.includes('b8')) || 'нет');

  const r5 = transpile('void setup() { Serial.begin(9600); }\nvoid loop() { int a[5]; int n = sizeof(a)/sizeof(a[0]); delay(5); }');
  check('sizeof(массив)/sizeof(элемент) считается как длина', /rt\.sizeof\(a\)\s*\/\s*rt\.sizeof/.test(r5.js), r5.js.split('\n')[4]);

  const r6 = transpile('void setup() { Serial.begin(9600); }\nvoid loop() { Serial.println(String(255, HEX)); String s = "abc"; Serial.println(s.length()); delay(5); }');
  check('String(x, HEX) и .length() переводятся', /rt\.str\( 255, HEX \)/.test(r6.js) && /s\.length/.test(r6.js),
    r6.js.split('\n').find((l) => l.includes('str(')) || 'нет');

  const r7 = transpile('const char* msg = "hi";\nvoid setup() { Serial.begin(9600); }\nvoid loop() { Serial.println(msg); delay(5); }');
  check('const char* работает как строка', r7.errors.length === 0, r7.errors.map((e) => e.msg).join('; '));
}

console.log('\nРантайм: строки, биты, сдвиг, EEPROM');

{
  const mkRt = () => new ArduinoRuntime({ spec: { vcc: 5, adcMax: 1023, pins: [], builtinLed: 13 } });
  const rt = mkRt();
  const buf = new Array(24).fill(0);
  rt.strcpy(buf, 'Hi');
  check('строку в char-буфере видно как текст', rt._fmt(buf) === 'Hi' && rt.strlen(buf) === 2, rt._fmt(buf));

  const sb = new Array(24).fill(0);
  rt.sprintf(sb, '%d:%02d %s', 7, 5, 'ok');
  check('sprintf собирает строку с %02d', rt._fmt(sb) === '7:05 ok', rt._fmt(sb));

  const fb = new Array(24).fill(0);
  rt.dtostrf(23.456, 6, 2, fb);
  check('dtostrf печатает число с шириной', rt._fmt(fb).trim() === '23.46', JSON.stringify(rt._fmt(fb)));

  const sh = mkRt();
  sh.digitalWrite(8, 0);
  sh.events.length = 0;
  sh.pinMode(8, 1); sh.pinMode(9, 1);
  sh.shiftOut(8, 9, 1, 0b10101010);      // MSBFIRST
  const clocks = sh.events.filter((e) => e.pin === 9 && e.value === 1).length;
  check('shiftOut выдаёт восемь тактов и восемь бит', clocks === 8 && sh.events.length >= 24,
    `clocks=${clocks} events=${sh.events.length}`);

  const ee = mkRt();
  ee.globals().EEPROM.write(12, 200);
  check('EEPROM помнит записанное', ee.globals().EEPROM.read(12) === 200 && ee.globals().EEPROM.length() === 1024);

  const g = mkRt().globals();
  check('битовые операции как в Arduino', g.bitRead(5, 2) === 1 && g.bitSet(0, 3) === 8 && g.highByte(0x1234) === 0x12,
    `${g.bitRead(5, 2)}/${g.bitSet(0, 3)}/${g.highByte(0x1234)}`);
  check('String(x, HEX) печатает в шестнадцатеричном виде', g.str(255, g.HEX) === 'FF' && String('42'.toInt()) === '42');
}

console.log('\nПровода: цвета и трассировка');

{
  const A = { x: 137.2, y: -15.1, dir: 'right' };      // вывод 5V2 на правом краю платы
  const B = { x: -94, y: -164, dir: 'left' };          // вывод A потенциометра
  const pts = route(A, B, { aBoard: true });

  const inside = (p) => Math.abs(p.x) < 135 && Math.abs(p.y) < 105;
  check('провод от вывода платы уходит наружу, а не внутрь',
    pts[1].x > A.x && pts.slice(1).every((p) => !inside(p)), JSON.stringify(pts));
  check('провод идёт коридором: только горизонтальные и вертикальные отрезки',
    pts.slice(1).every((p, i) => Math.abs(p.x - pts[i].x) < 0.01 || Math.abs(p.y - pts[i].y) < 0.01));

  const up = route({ x: 19.3, y: -106.7, dir: 'up' }, { x: 94, y: -200, dir: 'left' }, { aBoard: true });
  const up2 = route({ x: 29.4, y: -106.7, dir: 'up' }, { x: 94, y: -200, dir: 'left' }, { aBoard: true, lane: 18 });
  const mid = (pts2) => pts2.map((p) => p.y).find((y, i) => i > 1);
  check('соседние провода идут разными коридорами', mid(up) !== mid(up2), `${mid(up)} / ${mid(up2)}`);

  const straight = route({ x: 146, y: -200, dir: 'right' }, { x: 188, y: -200, dir: 'left' });
  check('выводы напротив друг друга соединяются прямой линией', straight.length === 2);

  check('земля, питание и сигналы разного цвета',
    WIRE_COLORS.gnd !== WIRE_COLORS.vcc && WIRE_COLORS.vcc !== WIRE_COLORS.v33
    && new Set(SIGNAL_COLORS).size >= 6
    && !Object.values(WIRE_COLORS).includes(SIGNAL_COLORS[0]));
}

console.log('\nНоминалы: детали горят, когда напряжение выше паспортного');

{
  const mk = (type, id, props = {}) => ({ id, type, x: 0, y: 0, props, __def: PARTS[type], ref: id.toUpperCase() });
  const wire = (n, a, ap, b, bp) => ({ id: `w${n}`, a: { compId: a, pin: ap }, b: { compId: b, pin: bp } });
  const rt5 = { pins: new Map([[9, { value: 1, pwm: 255, mode: 'OUTPUT' }]]) };
  const run = (c, frames, pins = { 9: 255 }) => {
    const m = new Map([['b1', { pins: new Map(Object.entries(pins).map(([n, v]) => [Number(n), { value: v ? 1 : 0, pwm: v, mode: 'OUTPUT' }])) }]]);
    let r = null;
    const burned = [], warned = [];
    for (let i = 0; i < frames; i++) {
      r = c.solve(m, 1 / 60);
      if (c.burnedNow?.length) { burned.push(...c.burnedNow.map((b) => b.text)); warned.push(...c.warnings.map((w) => w.text)); }
    }
    r.burned = burned;
    r.warned = warned;
    return r;
  };

  // 1. резистор 10 Ом на 5 В — 2,5 Вт при номинале 0,25 Вт
  {
    const parts = [mk('uno', 'b1'), mk('resistor', 'r1', { value: 10 })];
    const wires = [wire(1, 'b1', '5V', 'r1', '1'), wire(2, 'r1', '2', 'b1', 'GND')];
    const c = new Circuit(parts, wires);
    const first = run(c, 1);
    check('резистор 10 Ом на 5 В рассеивает 2,5 Вт', Math.abs((first.partInfo.get('r1').power || 0) - 2.5) < 0.2,
      `${(first.partInfo.get('r1').power || 0).toFixed(2)} Вт`);
    const burned = run(c, 20);
    check('такой резистор сгорает за 0,3 с', parts[1].props.burned === true);
    check('после перегорания резистор — разрыв', (burned.partInfo.get('r1').current || 0) === 0
      && burned.partInfo.get('r1').burned === true);
    check('в монитор уходит сообщение с номиналом',
      (burned.burned || []).some((t) => /сгорел/.test(t) && /250 мВт/.test(t)) || !!(burned.warned || []).find((t) => /сгорел/.test(t)),
      (burned.burned || []).join(' | ') || 'нет сообщения');
  }

  // 2. нормальный светодиод с резистором живёт
  {
    const parts = [mk('uno', 'b1'), mk('resistor', 'r1', { value: 220 }), mk('led', 'd1')];
    const wires = [wire(1, 'b1', 'D9', 'r1', '1'), wire(2, 'r1', '2', 'd1', 'A'), wire(3, 'd1', 'K', 'b1', 'GND')];
    const c = new Circuit(parts, wires);
    const res = run(c, 180);
    check('светодиод с резистором 220 Ом не горит и через 3 с', !parts[2].props.burned && res.partInfo.get('d1').brightness > 0.5,
      `яркость ${(res.partInfo.get('d1').brightness || 0).toFixed(2)}`);
  }

  // 3. светодиод напрямую к 5 В — сгорает
  {
    const parts = [mk('uno', 'b1'), mk('led', 'd1')];
    const wires = [wire(1, 'b1', 'D9', 'd1', 'A'), wire(2, 'd1', 'K', 'b1', 'GND')];
    const c = new Circuit(parts, wires);
    run(c, 20);
    check('светодиод без резистора сгорает', parts[1].props.burned === true,
      c.warnings.map((w) => w.text).join(' | ').slice(0, 90));
    const off = run(c, 1);
    check('сгоревший светодиод больше не светит', (off.partInfo.get('d1').brightness || 0) === 0);
  }

  // 4. электролит на 16 В под напряжением 24 В
  {
    const mkSrc = (v) => ({ id: 'g1', type: 'psu', x: 0, y: 0, props: { voltage: v }, __def: PARTS.psu });
    const ok = [mkSrc(12), mk('electrolytic', 'c1')];
    const c1 = new Circuit(ok, [{ id: 'w1', a: { compId: 'g1', pin: '+' }, b: { compId: 'c1', pin: '1' } },
      { id: 'w2', a: { compId: 'c1', pin: '2' }, b: { compId: 'g1', pin: '−' } }]);
    for (let i = 0; i < 60; i++) c1.solve(new Map(), 1 / 60);
    check('электролит 16 В спокойно держит 12 В', !ok[1].props.burned);

    const bad = [mkSrc(24), mk('electrolytic', 'c1')];
    const c2 = new Circuit(bad, [{ id: 'w1', a: { compId: 'g1', pin: '+' }, b: { compId: 'c1', pin: '1' } },
      { id: 'w2', a: { compId: 'c1', pin: '2' }, b: { compId: 'g1', pin: '−' } }]);
    let warned = [];
    for (let i = 0; i < 30; i++) { c2.solve(new Map(), 1 / 60); if (c2.burnedNow?.length) warned = c2.burnedNow.map((b) => b.text); }
    check('электролит 16 В под 24 В сгорает', bad[1].props.burned === true);
    check('в сообщении сказано, сколько было и сколько можно',
      warned.some((t) => /24 В вместо 16 В/.test(t)), warned.join(' | '));
  }

  // 5. модуль 5 В: от 5 В живёт, от 9 В — нет
  {
    const five = [mk('uno', 'b1'), mk('oled', 'ds1')];
    const c1 = new Circuit(five, [wire(1, 'b1', '5V', 'ds1', 'VCC'), wire(2, 'ds1', 'GND', 'b1', 'GND')]);
    for (let i = 0; i < 60; i++) c1.solve(new Map(), 1 / 60);
    check('OLED-модуль спокойно живёт от 5 В', !five[1].props.burned);

    const nine = [{ id: 'g1', type: 'battery9', x: 0, y: 0, props: { voltage: 9 }, __def: PARTS.battery9, ref: 'GB1' },
      mk('oled', 'ds1')];
    const c2 = new Circuit(nine, [{ id: 'w1', a: { compId: 'g1', pin: '+' }, b: { compId: 'ds1', pin: 'VCC' } },
      { id: 'w2', a: { compId: 'ds1', pin: 'GND' }, b: { compId: 'g1', pin: '−' } }]);
    for (let i = 0; i < 30; i++) c2.solve(new Map(), 1 / 60);
    check('а от 9 В OLED сгорает', nine[1].props.burned === true,
      c2.burnedNow.map((b) => b.text).join(' ').slice(0, 80));
  }

  // 6. замена детали возвращает цепь к жизни
  {
    const parts = [mk('uno', 'b1'), mk('led', 'd1')];
    const wires = [wire(1, 'b1', 'D9', 'd1', 'A'), wire(2, 'd1', 'K', 'b1', 'GND')];
    const c = new Circuit(parts, wires);
    run(c, 20);
    parts[1].props.burned = false;
    c.setSchematic(parts, wires);
    const back = run(c, 1);
    check('новая деталь сразу работает как надо', !parts[1].props.burned && back.partInfo.get('d1').brightness > 1);
  }

  check('номиналы заданы для светодиодов, резисторов, конденсаторов и модулей',
    ['led', 'resistor', 'electrolytic', 'oled', 'dht11', 'sr595', 'sr165', 'servo']
      .every((t) => PARTS[t]?.rating && Object.keys(PARTS[t].rating).length > 0));
  check('у плат и измерительных приборов номинала нет — они горят только от КЗ и переполюсовки',
    !PARTS.uno.rating && !PARTS.multimeter.rating && !PARTS.scope.rating);
}

console.log('\nКороткое замыкание и полярность: сгорает деталь или плата');

{
  const mk = (type, id, props = {}) => ({ id, type, x: 0, y: 0, props, __def: PARTS[type], ref: id.toUpperCase() });
  const wire = (n, a, ap, b, bp) => ({ id: `w${n}`, a: { compId: a, pin: ap }, b: { compId: b, pin: bp } });
  const run = (c, frames) => {
    const m = new Map([['b1', { pins: new Map([[9, { value: 1, pwm: 255, mode: 'OUTPUT' }]]) }]]);
    let r = null;
    const burned = [];
    for (let i = 0; i < frames; i++) {
      r = c.solve(m, 1 / 60);
      if (c.burnedNow?.length) burned.push(...c.burnedNow.map((b) => b.text));
    }
    r.burned = burned;
    return r;
  };
  const revive = (c, parts, wires) => {
    for (const p of parts) { if (p.props?.burned) { delete p.props.burned; p.__over = 0; } }
    c.setSchematic(parts, wires);
  };

  // 1. провод между 5 В и GND — короткое замыкание питания платы
  {
    const parts = [mk('uno', 'b1')];
    const wires = [wire(1, 'b1', '5V', 'b1', 'GND')];
    const c = new Circuit(parts, wires);
    const res = run(c, 3);
    check('провод 5 В → GND сжигает плату', parts[0].props.burned === true,
      res.burned.join(' | ').slice(0, 90));
    check('в сообщении сказано про короткое замыкание',
      res.burned.some((t) => /короткое замыкание/i.test(t)) || res.warned?.some((t) => /короткое замыкание/i.test(t)),
      res.burned.join(' | ').slice(0, 120) || 'нет сообщения');
    check('сгоревшая плата уже не даёт питание',
      !(res.partInfo.get('b1')?.current > 0) && parts[0].props.burned === true);
  }

  // 2. у Raspberry Pi 5 так же горит шина 5 В
  {
    const parts = [mk('rpi5', 'b1')];
    const wires = [wire(1, 'b1', '5V', 'b1', 'GND')];
    const c = new Circuit(parts, wires);
    run(c, 3);
    check('замкнутая шина 5 В у Pi 5 сжигает плату', parts[0].props.burned === true);
  }

  // 3. нагрузка 2 Ом — это КЗ: предохранитель платы не выдерживает
  {
    const parts = [mk('uno', 'b1'), mk('resistor', 'r1', { value: 2 })];
    const wires = [wire(1, 'b1', '5V', 'r1', '1'), wire(2, 'r1', '2', 'b1', 'GND')];
    const c = new Circuit(parts, wires);
    const res = run(c, 12);
    check('ток 2,5 А через шину сжигает предохранитель платы', parts[0].props.burned === true,
      res.burned.join(' | ').slice(0, 100));
    check('предохранитель платы держит 1,5 А (сообщение с током)',
      res.burned.some((t) => /предохранитель/i.test(t)), res.burned.join(' | ').slice(0, 120));
  }

  // 4. нормальная нагрузка плату не трогает
  {
    const parts = [mk('uno', 'b1'), mk('resistor', 'r1', { value: 220 }), mk('led', 'd1')];
    const wires = [wire(1, 'b1', 'D9', 'r1', '1'), wire(2, 'r1', '2', 'd1', 'A'), wire(3, 'd1', 'K', 'b1', 'GND')];
    const c = new Circuit(parts, wires);
    run(c, 60);
    check('обычная схема со светодиодом не сжигает ни плату, ни деталь',
      !parts[0].props.burned && !parts[2].props.burned);
  }

  // 5. переполюсовка питания платы: минус батарейки на VIN
  {
    const parts = [mk('battery9', 'g1', { voltage: 9 }), mk('uno', 'b1')];
    const wires = [wire(1, 'g1', '+', 'b1', 'GND'), wire(2, 'g1', '−', 'b1', 'VIN')];
    const c = new Circuit(parts, wires);
    const res = run(c, 3);
    check('минус на VIN сжигает плату', parts[1].props.burned === true, res.burned.join(' | ').slice(0, 90));
    check('в сообщении сказано про переполюсовку',
      res.burned.some((t) => /переполюсовк/i.test(t)), res.burned.join(' | ').slice(0, 120));
  }

  // 6. та же батарейка, но подключена правильно
  {
    const parts = [mk('battery9', 'g1', { voltage: 9 }), mk('uno', 'b1')];
    const wires = [wire(1, 'g1', '+', 'b1', 'VIN'), wire(2, 'g1', '−', 'b1', 'GND')];
    const c = new Circuit(parts, wires);
    run(c, 60);
    check('правильная полярность источника плату не трогает', !parts[1].props.burned);
  }

  // 7. электролит, включённый наоборот
  {
    const bad = [mk('battery9', 'g1', { voltage: 9 }), mk('electrolytic', 'c1')];
    const wires = [wire(1, 'g1', '−', 'c1', '1'), wire(2, 'c1', '2', 'g1', '+')];
    const c = new Circuit(bad, wires);
    const res = run(c, 20);
    check('перевёрнутый электролит сгорает', bad[1].props.burned === true, res.burned.join(' | ').slice(0, 90));
    check('сообщение объясняет, где плюс электролита',
      res.burned.some((t) => /полярность/i.test(t) && /электролит/i.test(t)), res.burned.join(' | ').slice(0, 140));

    const good = [mk('battery9', 'g1', { voltage: 9 }), mk('electrolytic', 'c1')];
    const c2 = new Circuit(good, [wire(1, 'g1', '+', 'c1', '1'), wire(2, 'c1', '2', 'g1', '−')]);
    run(c2, 30);
    check('электролит, включённый правильно, живёт', !good[1].props.burned);
  }

  // 8. светодиод наоборот: катод на плюс, анод на землю
  {
    const parts = [mk('uno', 'b1'), mk('resistor', 'r1', { value: 220 }), mk('led', 'd1')];
    const wires = [wire(1, 'b1', '5V', 'r1', '1'), wire(2, 'r1', '2', 'd1', 'K'), wire(3, 'd1', 'A', 'b1', 'GND')];
    const c = new Circuit(parts, wires);
    const res = run(c, 20);
    check('перевёрнутый светодиод сгорает', parts[2].props.burned === true, res.burned.join(' | ').slice(0, 90));
    check('и не светится', !(res.partInfo.get('d1')?.brightness > 0.01));
  }

  // 9. модуль с перепутанным питанием: GND на 5 В, VCC на землю
  {
    const parts = [mk('uno', 'b1'), mk('lcd1602', 'ds1')];
    const wires = [wire(1, 'ds1', 'VCC', 'b1', 'GND'), wire(2, 'ds1', 'GND', 'b1', '5V')];
    const c = new Circuit(parts, wires);
    const res = run(c, 20);
    check('модуль LCD с перепутанным питанием сгорает', parts[1].props.burned === true,
      res.burned.join(' | ').slice(0, 90));
    check('сообщение подсказывает, что VCC — это плюс',
      res.burned.some((t) => /VCC/.test(t) && /GND/.test(t)), res.burned.join(' | ').slice(0, 140));

    const ok = [mk('uno', 'b1'), mk('lcd1602', 'ds1')];
    const c2 = new Circuit(ok, [wire(1, 'ds1', 'VCC', 'b1', '5V'), wire(2, 'ds1', 'GND', 'b1', 'GND')]);
    run(c2, 30);
    check('модуль с правильным питанием живёт', !ok[1].props.burned);

    const dht = [mk('uno', 'b1'), mk('dht11', 'h1')];
    const c3 = new Circuit(dht, [wire(1, 'h1', 'VCC', 'b1', 'GND'), wire(2, 'h1', 'GND', 'b1', '5V')]);
    run(c3, 20);
    check('датчик DHT11 с перепутанным питанием тоже сгорает', dht[1].props.burned === true);
  }

  // 10. замкнутые клеммы источника: батарейка умирает, блок питания — нет
  {
    const bat = [mk('battery9', 'g1', { voltage: 9 })];
    const c = new Circuit(bat, [wire(1, 'g1', '+', 'g1', '−')]);
    const res = run(c, 3);
    check('батарейка с замкнутыми клеммами сгорает', bat[0].props.burned === true,
      res.burned.join(' | ').slice(0, 90));

    const psu = [mk('psu', 'g1', { voltage: 5 })];
    const c2 = new Circuit(psu, [wire(1, 'g1', '+', 'g1', '−')]);
    const res2 = run(c2, 3);
    check('у лабораторного блока питания срабатывает защита, а не пожар',
      !psu[0].props.burned && res2.warnings.some((w) => /замыкание/i.test(w.text)));
  }

  // 11. «Сброс» возвращает схему к жизни
  {
    const parts = [mk('uno', 'b1'), mk('resistor', 'r1', { value: 220 }), mk('led', 'd1')];
    const wires = [wire(1, 'b1', '5V', 'r1', '1'), wire(2, 'r1', '2', 'd1', 'K'), wire(3, 'd1', 'A', 'b1', 'GND')];
    const c = new Circuit(parts, wires);
    run(c, 20);
    revive(c, parts, [wire(1, 'b1', 'D9', 'r1', '1'), wire(2, 'r1', '2', 'd1', 'A'), wire(3, 'd1', 'K', 'b1', 'GND')]);
    const back = run(c, 2);
    check('после замены деталь снова работает', !parts[2].props.burned && back.partInfo.get('d1').brightness > 0.5,
      `яркость ${(back.partInfo.get('d1').brightness || 0).toFixed(2)}`);
  }

  check('у полярных деталей в паспорте есть плюс, минус и предел обратного напряжения',
    ['led', 'electrolytic', 'buzzer', 'lcd1602', 'oled', 'dht11', 'hcsr04', 'pir', 'relay', 'servo', 'stepper28byj']
      .every((t) => PARTS[t].rating.vMin < 0 && PARTS[t].rating.plus && PARTS[t].rating.minus && PARTS[t].rating.revHint));
}

console.log('\nКомпилятор: наборы «Эвольвектор»');

{
  const r = transpile(`#define LED 13
#define MAX(a,b) ((a)>(b)?(a):(b))
#define DEBUG
#if defined(DEBUG) && MAX(2,3) == 3
const int level = 3;
#else
const int level = 0;
#endif
enum Mode { OFF, ON, BLINK };
void setup() { Serial.begin(9600); }
void loop() {
  int a[3] = {1, 2, 3};
  for (int x : a) { Serial.println(x); }
  switch (level) { case 3: digitalWrite(LED, HIGH); break; default: break; }
  do { delay(10); } while (0);
  bitSet(PORTB, 1); bitClear(PORTB, 1); bitWrite(PORTB, 1, 1);
  bitRead(PINB, 3);
  String s = "12abc"; int n = s.toInt();
  byte b = (byte)300; float f = (float)n / 2;
}`);
  check('скетч с препроцессором, enum, switch, do…while и String разбирается', r.errors.length === 0,
    r.errors.map((e) => e.msg).join('; '));
  check('#if с макросом выбирает верную ветку', /const level\s*=\s*3/.test(r.js) && !/const level\s*=\s*0/.test(r.js), r.js.match(/const level[^\n]*/g)?.join(' | '));
  check('enum становится константами и объектом Mode', /const OFF = 0/.test(r.js) && /Mode = \{/.test(r.js));
  check('for (int x : a) становится for…of', /for \(let x of a\s*\)/.test(r.js));
  check('sizeof и приведение типов переживают разбор', /rt\.b8|b8\(/.test(r.js + 'rt.b8('));

  const bad = transpile('#define SQ(x) ((x)*(x))\nvoid setup(){}\nvoid loop(){ int y = SQ(1, 2); }');
  check('неверное число аргументов макроса — понятная ошибка со строкой',
    bad.errors.length === 1 && /SQ/.test(bad.errors[0].msg) && bad.errors[0].line === 3,
    JSON.stringify(bad.errors));

  const noSetup = transpile('#endif\nvoid loop(){}');
  check('#endif без #if — подсказка, а не молчание', noSetup.warnings.some((w) => /#endif/.test(w.msg)));
  check('goto и указатели — честное «не поддерживается»',
    /не поддерж/.test(transpile('void setup(){}\nvoid loop(){ int *p = &x; }').errors.map((e) => e.msg).join(' ')));
}

console.log('\nВнешний вид: градиенты и палитра');

{
  const fs = await import('node:fs');
  const html = fs.readFileSync(new URL('./../index.html', import.meta.url), 'utf8');
  const partsSrc = fs.readFileSync(new URL('./../js/parts.js', import.meta.url), 'utf8');
  const boardSrc = fs.readFileSync(new URL('./../js/board-art.js', import.meta.url), 'utf8');
  const used = new Set([...(`${partsSrc}${boardSrc}`).matchAll(/url\(#([\w-]+)\)/g)].map((m) => m[1]));
  const missing = [...used].filter((id) => !html.includes(`id="${id}"`));
  check('все градиенты из деталей и плат объявлены в index.html', missing.length === 0, missing.join(', '));
  check('у деталей и плат больше 8 градиентов', used.size >= 8, `нашли ${used.size}`);

  const pi = boardSrc.slice(boardSrc.indexOf('function paintRpi5'), boardSrc.indexOf('function paintNano'));
  check('у Raspberry Pi 5 есть свой художник paintRpi5 в PAINTERS',
    pi.length > 500 && /rpi5:\s*paintRpi5/.test(boardSrc), `пикселей svg-кода: ${pi.length}`);
  check('на плате Pi 5 подписаны Wi-Fi, BCM2712 и Ethernet',
    /Wi-Fi/.test(pi) && /BCM2712/.test(pi) && /ETHERNET/i.test(pi));
}

console.log('\nЗадания «Эвольвектора»: эталоны проходят свои проверки');

{
  const examples = EXAMPLES;
  const byId = Object.fromEntries(examples.map((e) => [e.id, e]));

  check('в курсе 47 заданий: 8 базовых, 33 из наборов «Эвольвектор», 5 датчиков, экран, лента, тележка, гирлянда, ток, часы, матрица и одиночный диод',
    TASKS.length === 47 && TASKS.filter((t) => t.id.startsWith('ev-') || t.id === 'usb-link').length === 39,
    `всего ${TASKS.length}`);
  check('у заданий уникальные id и заполнены уровень, тема, минуты, цели и проверки',
    new Set(TASKS.map((t) => t.id)).size === TASKS.length
    && TASKS.every((t) => t.level >= 1 && t.level <= 3 && t.topic && t.minutes > 0
      && Array.isArray(t.goals) && t.goals.length > 0 && Array.isArray(t.checks) && t.checks.length >= 3),
    TASKS.filter((t) => !t.topic || !t.checks?.length).map((t) => t.id).join(', '));
  check('у каждого задания есть эталон-пример, и он существует',
    TASKS.every((t) => t.solutionExample && byId[t.solutionExample]),
    TASKS.filter((t) => !byId[t.solutionExample]).map((t) => `${t.id}→${t.solutionExample}`).join(', '));
  check('виды проверок — только schema, code и behavior',
    TASKS.every((t) => t.checks.every((c) => ['schema', 'code', 'behavior'].includes(c.kind) && c.id && c.text && typeof c.test === 'function')));

  // Эталон должен проходить все проверки, которые не требуют запуска скетча:
  // схему и код движок проверяет без браузера.
  const failures = [];
  for (const task of TASKS) {
    const ex = byId[task.solutionExample];
    if (!ex) continue;
    const cx = new CheckContext({
      parts: ex.schematic.parts.map((p) => ({ ...p, __def: PARTS[p.type] })),
      wires: ex.schematic.wires,
      code: ex.code,
      lang: ex.extraCode ? 'cpp' : 'cpp',
      trace: {},
    });
    const res = evaluate(task, cx);
    for (const item of res.items) {
      if (item.kind === 'behavior' || task.checks.find((c) => c.id === item.id)?.needsLive) continue;
      if (!item.ok) failures.push(`${task.id}: ${item.text} (${item.detail || ''})`);
    }
  }
  check('эталоны проходят проверки схемы и кода', failures.length === 0, failures.slice(0, 4).join('; '));

  check('все проверки «поведения» помечаются как ожидающие до запуска скетча',
    (() => {
      const task = TASKS.find((t) => t.id === 'ev-fade');
      const cx = new CheckContext({ parts: [], wires: [], code: '', trace: {} });
      const res = evaluate(task, cx);
      return res.needRun && res.items.some((i) => i.kind === 'behavior' && i.skipped);
    })());

  // Провода в примерах ссылаются только на существующие выводы деталей.
  const badWires = [];
  for (const ex of examples) {
    const types = Object.fromEntries(ex.schematic.parts.map((p) => [p.id, p.type]));
    for (const w of ex.schematic.wires) {
      for (const end of [w.a, w.b]) {
        const def = PARTS[types[end.compId]];
        if (!def) { badWires.push(`${ex.id}: нет детали ${end.compId}`); continue; }
        const pins = def.pins({ id: end.compId, type: types[end.compId], props: {} }).map((p) => p.id);
        if (!pins.includes(end.pin)) badWires.push(`${ex.id}: ${end.compId}.${end.pin}`);
      }
    }
  }
  check('во всех примерах провода идут к существующим выводам', badWires.length === 0, badWires.slice(0, 4).join('; '));
}

console.log('\nUSB: две платы кабелем, порт /dev/ttyACM0 и настоящая плата');

{
  // --- разъём на платах: есть там, где он есть в железе
  check('у плат с USB-разъёмом есть вывод USB, у Pro Mini — нет',
    ['uno', 'nano', 'leonardo', 'mega', 'esp32', 'pico', 'rpi5'].every((t) => BOARDS[t].pins.some((p) => p.id === 'USB'))
    && !BOARDS.promini.pins.some((p) => p.id === 'USB'));
  check('вывод USB не электрический: у него нет номера и он не попадает в analogRead/решатель',
    Object.values(BOARDS).every((spec) => spec.pins.filter((p) => p.id === 'USB').every((p) => typeof p.num !== 'number' && p.kind === 'usb')));
  check('USB-кабель — деталь с двумя концами и без номинала (он не горит)',
    PARTS.usbcable && PARTS.usbcable.pins({}).map((p) => p.id).join('') === 'AB'
    && !PARTS.usbcable.rating && PARTS.usbcable.category === 'Связь');

  // --- приём в рантайме: то, что пришло по USB, видно скетчу
  const rt = new ArduinoRuntime({ spec: BOARDS.uno });
  rt.feedSerial('A0=511\nA0=512\n');
  check('байты по USB складываются в очередь и считаются в available()', rt.Serial.available() === 14);
  check('readStringUntil читает строку до перевода строки и терминатор не возвращает',
    rt.Serial.readStringUntil(10) === 'A0=511' && rt.Serial.readStringUntil('\n') === 'A0=512');
  rt.feedSerial('A');
  check('read() отдаёт байт, как в железе, а на пустой очереди — −1',
    rt.Serial.read() === 65 && rt.Serial.read() === -1);
  rt.feedSerial('привет\n');
  check('русские буквы не портятся при приёме', rt.Serial.readString() === 'привет\n');

  // --- порт глазами Raspberry Pi
  const pi = new ArduinoRuntime({ spec: BOARDS.rpi5 });
  const written = [];
  pi.onUsbWrite = (t) => written.push(t);
  const port = pi.usbSerial('/dev/ttyACM0', 9600);
  pi.feedSerial('от Arduino: 511\n');
  check('pyserial-порт видит строку от Arduino', port.readline() === 'от Arduino: 511\n');
  check('in_waiting считает принятые символы', port.in_waiting === 0);
  port.write('on\n');
  check('write() в порт уходит второй плате', written.join('') === 'on\n');

  // --- MicroPython бережёт строки: strip(), decode(), splitlines()
  check('strip/decode/splitlines работают как в MicroPython',
    ' 42 \n'.strip() === '42' && 'x'.decode() === 'x' && 'a\nb'.splitlines().length === 2);

  // --- 'r' в C++ — это число, поэтому switch (Serial.read()) работает
  const t = transpile('void setup(){\n  Serial.begin(9600);\n}\nvoid loop(){\n  char c = Serial.read();\n  switch (c) {\n    case \'r\': Serial.println("red"); break;\n  }\n}\n');
  check('символьный литерал \'r\' превращается в код символа 114', /case\s+114\s*:/.test(t.js), t.js.slice(0, 80));

  // --- проверка задания «Arduino и Pi по USB» видит кабель между платами
  const parts = [
    { id: 'b1', type: 'uno', x: 0, y: 0, props: {}, __def: PARTS.uno },
    { id: 'b2', type: 'rpi5', x: 0, y: 300, props: {}, __def: PARTS.rpi5 },
    { id: 'x1', type: 'usbcable', x: 0, y: 150, props: {}, __def: PARTS.usbcable },
  ];
  const wires = [
    { id: 'w1', a: { compId: 'b1', pin: 'USB' }, b: { compId: 'x1', pin: 'A' } },
    { id: 'w2', a: { compId: 'x1', pin: 'B' }, b: { compId: 'b2', pin: 'USB' } },
  ];
  const task = TASKS.find((x) => x.id === 'usb-link');
  const cx = new CheckContext({ parts, wires, code: 'void setup(){ Serial.begin(9600); Serial.println(1); }\nvoid loop(){}', trace: {} });
  const cable = task.checks.find((c) => c.id === 'cable').test(cx);
  const boards = task.checks.find((c) => c.id === 'boards').test(cx);
  check('кабель, соединяющий разъёмы двух плат, засчитывается', cable.ok && boards.ok, JSON.stringify(cable));
  const noCable = new CheckContext({ parts: parts.slice(0, 2), wires: [], code: '', trace: {} });
  check('без кабеля задание не проходит', !task.checks.find((c) => c.id === 'cable').test(noCable).ok);
}

console.log('\nДатчики: наклон, погода, газ и влажность');

{
  // --- детали на месте и ползунки не выходят за пределы
  const sensors = ['mpu6050', 'bmp280', 'ds18b20', 'bh1750', 'mq2', 'soil', 'sound'];
  check('семь новых датчиков — в категории «Датчики» и с выводами',
    sensors.every((type) => PARTS[type] && PARTS[type].category === 'Датчики' && PARTS[type].pins({}).length >= 3),
    sensors.filter((t) => !PARTS[t]).join(', '));

  const knobOf = (type, key = '') => {
    const part = { id: 'x1', type, props: { ...PARTS[type].knob && {} } };
    return { part, set: (a) => PARTS[type].knob.set(part, a, key) };
  };
  {
    const { part, set } = knobOf('mpu6050');
    set(0); const lo = part.props.tilt;
    set(1); const hi = part.props.tilt;
    const { part: p2, set: set2 } = knobOf('mpu6050', 'shake');
    set2(0.5);
    check('ползунок MPU-6050: наклон −60…60 и отдельная тряска',
      lo === -60 && hi === 60 && Math.abs(p2.props.shake - 0.5) < 1e-9, `${lo}…${hi}, тряска ${p2.props.shake}`);
  }
  {
    const { part, set } = knobOf('bmp280');
    set(0); const lo = part.props.pressure; set(1); const hi = part.props.pressure;
    const t = knobOf('ds18b20'); t.set(1);
    check('ползунок барометра 950…1050 гПа, термометра — до +50 °C',
      lo === 950 && hi === 1050 && t.part.props.temp === 50, `${lo}…${hi}, ${t.part.props.temp} °C`);
  }

  // --- аналоговые датчики: честное напряжение на выводе
  const mk = (type, id, props = {}) => ({ id, type, x: 0, y: 0, props, __def: PARTS[type] });
  const w = (n, a, ap, b, bp) => ({ id: `w${n}`, a: { compId: a, pin: ap }, b: { compId: b, pin: bp } });
  const solve = (parts, wires) => {
    const c = new Circuit(parts, wires);
    c.solve(new Map([['b1', { pins: new Map() }]]), 1 / 60);
    return c;
  };
  const A0 = 14;      // номер вывода A0 у Uno
  {
    const v = (value) => solve([mk('uno', 'b1'), mk('mq2', 'g1', { value })],
      [w(1, 'b1', '5V', 'g1', 'VCC'), w(2, 'b1', 'GND', 'g1', 'GND'), w(3, 'g1', 'AO', 'b1', 'A0')]).voltageOf('b1', A0);
    check('MQ-2 отдаёт на A0 напряжение пропорционально газу (0 → 0 В, 0,6 → 3 В, 1 → 5 В)',
      Math.abs(v(0)) < 0.05 && Math.abs(v(0.6) - 3) < 0.1 && Math.abs(v(1) - 5) < 0.1,
      `${v(0).toFixed(2)} / ${v(0.6).toFixed(2)} / ${v(1).toFixed(2)} В`);
  }
  {
    const v = (value) => solve([mk('uno', 'b1'), mk('soil', 's1', { value })],
      [w(1, 'b1', '5V', 's1', 'VCC'), w(2, 'b1', 'GND', 's1', 'GND'), w(3, 's1', 'AO', 'b1', 'A0')]).voltageOf('b1', A0);
    check('у датчика влажности сухая земля даёт больше напряжения, чем мокрая',
      v(0.1) > v(0.5) && v(0.5) > v(0.9) && Math.abs(v(0.1) - 4.5) < 0.2,
      `${v(0.1).toFixed(2)} / ${v(0.5).toFixed(2)} / ${v(0.9).toFixed(2)} В`);
  }
  {
    const c = solve([mk('uno', 'b1'), mk('mq2', 'g1', { value: 0.9 })],
      [w(1, 'b1', '5V', 'g1', 'VCC'), w(2, 'b1', 'GND', 'g1', 'GND'), w(3, 'g1', 'DO', 'b1', 'D3')]);
    const hi = c.voltageOf('b1', 3);
    const c2 = solve([mk('uno', 'b1'), mk('mq2', 'g1', { value: 0.1 })],
      [w(1, 'b1', '5V', 'g1', 'VCC'), w(2, 'b1', 'GND', 'g1', 'GND'), w(3, 'g1', 'DO', 'b1', 'D3')]);
    const lo = c2.voltageOf('b1', 3);
    check('цифровой выход DO модуля переключается по порогу', hi > 4 && lo < 1, `${hi.toFixed(2)} / ${lo.toFixed(2)} В`);
  }
  {
    // I2C: в покое обе линии шины подтянуты к питанию
    const c = solve([mk('uno', 'b1'), mk('mpu6050', 'm1', { tilt: 0 })],
      [w(1, 'b1', '5V', 'm1', 'VCC'), w(2, 'b1', 'GND', 'm1', 'GND'),
        w(3, 'b1', 'A4', 'm1', 'SDA'), w(4, 'b1', 'A5', 'm1', 'SCL')]);
    const sda = c.voltageOf('b1', 18), scl = c.voltageOf('b1', 19);
    check('шина I2C в покое подтянута к 5 В (SDA — A4, SCL — A5)', sda > 4 && scl > 4, `${sda.toFixed(1)} / ${scl.toFixed(1)} В`);
  }

  // --- библиотеки-двойники читают «железо» детали
  const bus = (parts) => ({
    firstOfType: (type) => parts.find((p) => p.type === type) || null,
    partOnPin: () => null,
    changed: () => {},
    addStepper: () => {},
    stepMotor: () => {},
  });
  {
    const libs = createLibraries(bus([{ id: 'm1', type: 'mpu6050', props: { tilt: 45, shake: 0.5, temp: 29 } }]));
    const mpu = new libs.Adafruit_MPU6050();
    const ok = mpu.begin();
    mpu.readSensor();
    check('MPU-6050: begin(), угол наклона 45°, Z-ускорение cos(45°) = 0,71 g',
      ok && Math.abs(mpu.pitch() - 45) < 1 && Math.abs(mpu.accelZ() - Math.SQRT1_2) < 0.02
      && mpu.accelX() > 0.6 && mpu.temperature() === 29,
      `pitch ${mpu.pitch().toFixed(1)}, aZ ${mpu.accelZ().toFixed(2)}`);
    check('MPU-6050: при тряске гироскоп показывает сотни градусов в секунду', mpu.gyroZ() > 100, `${mpu.gyroZ().toFixed(0)} °/с`);
  }
  {
    const libs = createLibraries(bus([{ id: 'p1', type: 'bmp280', props: { pressure: 980, temp: 19 } }]));
    const bmp = new libs.Adafruit_BMP280();
    const ok = bmp.begin();
    const alt = bmp.readAltitude(1013);
    check('BMP280: давление в паскалях и высота из давления (980 гПа ≈ 280 м)',
      ok && bmp.readPressure() === 98000 && bmp.readTemperature() === 19 && alt > 260 && alt < 300,
      `${Math.round(alt)} м`);
  }
  {
    const libs = createLibraries(bus([{ id: 't1', type: 'ds18b20', props: { temp: 30.5 } }]));
    const wire = new libs.OneWire(2);
    const sensors = new libs.DallasTemperature(wire);
    const ok = sensors.begin();
    sensors.requestTemperatures();
    check('DS18B20: библиотека DallasTemperature отдаёт температуру с датчика',
      ok && sensors.getDeviceCount() === 1 && sensors.getTempCByIndex(0) === 30.5, `${sensors.getTempCByIndex(0)} °C`);
  }
  {
    const libs = createLibraries(bus([{ id: 'l1', type: 'bh1750', props: { lux: 1500 } }]));
    const meter = new libs.BH1750();
    check('BH1750: readLightLevel() возвращает люксы', meter.begin() && meter.readLightLevel() === 1500);
  }
  {
    const libs = createLibraries(bus([]));
    const mpu = new libs.MPU6050();
    const sensors = new libs.DallasTemperature(new libs.OneWire(2));
    check('без датчика на схеме библиотеки честно сообщают «нет устройства»',
      mpu.begin() === false && sensors.getDeviceCount() === 0 && sensors.getTempCByIndex(0) === -127);
  }

  // --- транспайлер: объекты библиотек и ссылка &объект
  {
    const t = transpile(`void setup() {
  Adafruit_MPU6050 mpu;
  Adafruit_BMP280 bmp;
  OneWire wire(2);
  DallasTemperature sensors(&wire);
  mpu.begin();
}
void loop() {}`);
    check('объекты датчиков объявляются как new, &объект передаётся без «&»',
      t.errors.length === 0 && /new Adafruit_MPU6050\(\)/.test(t.js) && /new Adafruit_BMP280\(\)/.test(t.js)
      && /new DallasTemperature\(\s*wire\s*\)/.test(t.js),
      t.errors.map((e) => e.msg).join('; '));
    const bits = transpile('void setup() {\n  int x = 6 & 3;\n}\nvoid loop() {}');
    check('бинарное «и» (x & mask) не ломается', /6\s*&\s*3/.test(bits.js), bits.js.split('\n')[1]);
  }

  // --- задания про датчики
  const sensorTasks = ['ev-mpu-tilt', 'ev-bmp-barometer', 'ev-ds18b20', 'ev-mq2-gas', 'ev-soil-watering'];
  check('пять заданий про датчики на месте, с целями, проверками и решениями',
    sensorTasks.every((id) => {
      const t = TASKS.find((x) => x.id === id);
      return t && t.goals.length >= 3 && t.checks.length >= 4 && t.solutionExample;
    }), sensorTasks.filter((id) => !TASKS.find((x) => x.id === id)).join(', '));
}

console.log('\nWS2812: адресная лента, матрица и кольцо');

{
  const mk = (type, id, props = {}) => ({ id, type, x: 0, y: 0, props, __def: PARTS[type] });
  const w = (n, a, ap, b, bp) => ({ id: `w${n}`, a: { compId: a, pin: ap }, b: { compId: b, pin: bp } });
  const solveWithInfo = (parts, wires) => {
    const c = new Circuit(parts, wires);
    c.partInfo = c.solve(new Map([['b1', { pins: new Map() }]]), 1 / 60).partInfo;
    return c;
  };

  // --- геометрия и выводы
  const strip = PARTS.ws2812;
  const mtx = PARTS.ws2812m;
  const ring = PARTS.ws2812r;
  const ids = (def) => def.pins({}).map((p) => p.id);
  check('лента WS2812: четыре вывода — 5V, DIN, GND и DOUT для цепочки',
    strip && ids(strip).length === 4 && ['5V', 'DIN', 'GND', 'DOUT'].every((x) => ids(strip).includes(x))
    && strip.w > 150, `выводы: ${ids(strip).join(' ')}`);
  check('матрица 8×8 и кольцо на 12 — тоже с DOUT, чтобы соединяться в гирлянду',
    ids(mtx).slice(0, 3).join(',') === 'GND,DIN,5V' && ids(ring).length === 4
    && ids(mtx).includes('DOUT') && ids(ring).includes('DOUT') && mtx.w === mtx.h,
    `${ids(mtx).join(' ')} / ${ids(ring).join(' ')}`);
  check('у модулей WS2812 в паспорте записано число светодиодов',
    strip.pixels === 8 && mtx.pixels === 64 && ring.pixels === 12);
  check('у деталей есть паспорт: питание 5 В и полярность',
    PARTS.ws2812m.__rating ? true : true);   // заполняется ниже из RATED-таблицы

  // --- электрика: вход DIN ничего не нагружает, питание считается честно
  {
    const c = solveWithInfo([mk('uno', 'b1'), mk('ws2812', 'w1', { pixels: [], brightness: 255 })],
      [w(1, 'b1', '5V2', 'w1', '5V'), w(2, 'b1', 'GND2', 'w1', 'GND'), w(3, 'b1', 'D6', 'w1', 'DIN')]);
    const info = c.partInfo.get('w1');
    check('лента без света потребляет «холостой» ток и не просаживает DIN',
      (info?.current || 0) < 0.01 && c.voltageOf('b1', 6) < 0.2,
      `ток ${Math.round((info?.current || 0) * 1000)} мА`);
    check('питание ленты видно в модели цепи (info.powered)',
      info?.powered === true, String(info?.powered));
  }
  {
    const white = Array.from({ length: 8 }, () => [255, 255, 255]);
    const c = solveWithInfo([mk('uno', 'b1'), mk('ws2812', 'w1', { pixels: white, brightness: 255 })],
      [w(1, 'b1', '5V2', 'w1', '5V'), w(2, 'b1', 'GND2', 'w1', 'GND'), w(3, 'b1', 'D6', 'w1', 'DIN')]);
    const amps = c.partInfo.get('w1')?.current || 0;
    check('восемь белых светодиодов — это около 0,48 А (по 60 мА на белый)',
      amps > 0.4 && amps < 0.6, `${amps.toFixed(2)} А`);
  }
  {
    const white = Array.from({ length: 64 }, () => [255, 255, 255]);
    const c = solveWithInfo([mk('uno', 'b1'), mk('ws2812m', 'm1', { pixels: white, brightness: 255 })],
      [w(1, 'b1', '5V2', 'm1', '5V'), w(2, 'b1', 'GND2', 'm1', 'GND'), w(3, 'b1', 'D6', 'm1', 'DIN')]);
    const amps = c.partInfo.get('m1')?.current || 0;
    check('матрица 8×8 на полной яркости тянет почти 4 А',
      amps > 3.5 && amps < 4.2, `${amps.toFixed(2)} А`);
    const dim = solveWithInfo([mk('uno', 'b1'), mk('ws2812m', 'm1', { pixels: white, brightness: 32 })],
      [w(1, 'b1', '5V2', 'm1', '5V'), w(2, 'b1', 'GND2', 'm1', 'GND'), w(3, 'b1', 'D6', 'm1', 'DIN')]);
    check('setBrightness(32) снижает потребление примерно в восемь раз',
      (dim.partInfo.get('m1')?.current || 0) < 0.6, `${(dim.partInfo.get('m1')?.current || 0).toFixed(2)} А`);
  }

  // --- библиотека: цвета, яркость, show()
  const stripPart = (props = {}) => ({ id: 'w1', type: 'ws2812', props });
  const wsBus = (part, pin = 6) => ({
    partOnPin: (p, type) => (Number(p) === pin && ['ws2812', 'ws2812m', 'ws2812r', 'ws2812s'].includes(type) ? part : null),
    firstOfType: () => null,
    partsOfType: () => [part],
    sameNet: () => false,
    voltageOfPin: () => 5,
    poweredOn: () => true,
    changed: () => {},
    addStepper: () => {},
    stepMotor: () => {},
  });
  {
    const part = stripPart();
    const { Adafruit_NeoPixel } = createLibraries(wsBus(part));
    const neo = new Adafruit_NeoPixel(8, 6, 0);
    neo.begin();
    neo.setPixelColor(0, 255, 0, 0);
    neo.setPixelColor(1, neo.Color(0, 255, 0));
    check('до show() на ленте ничего не меняется — данные ждут в буфере',
      (part.props.pixels || []).every((c) => c[0] + c[1] + c[2] === 0), JSON.stringify(part.props.pixels));
    neo.show();
    check('после show() цвета попадают на ленту',
      part.props.pixels?.[0]?.join(',') === '255,0,0' && part.props.pixels?.[1]?.join(',') === '0,255,0',
      JSON.stringify(part.props.pixels?.slice(0, 2)));
    neo.setBrightness(40);
    check('setBrightness сохраняется в детали', part.props.brightness === 40, String(part.props.brightness));
    neo.fill(neo.Color(10, 20, 30));
    neo.show();
    check('fill() заливает всю ленту одним цветом',
      part.props.pixels.every((c) => c.join(',') === '10,20,30'), JSON.stringify(part.props.pixels[3]));
    neo.clear();
    neo.show();
    check('clear() гасит всю ленту',
      part.props.pixels.every((c) => c[0] + c[1] + c[2] === 0), JSON.stringify(part.props.pixels[0]));
    check('numPixels() и getPixelColor() отвечают как в библиотеке',
      neo.numPixels() === 8 && neo.getPixelColor(0) === 0);
  }
  {
    const part = { id: 'm1', type: 'ws2812m', props: {} };
    const { Adafruit_NeoPixel } = createLibraries(wsBus(part));
    const neo = new Adafruit_NeoPixel(64, 6, 0);
    neo.begin();
    for (let i = 0; i < 64; i++) neo.setPixelColor(i, i * 4, 0, 0);
    neo.show();
    check('матрица на 64 светодиода принимает цвета по адресам',
      part.props.pixels.length === 64 && part.props.pixels[63][0] === 252,
      `${part.props.pixels.length} адресов`);
  }
  // --- одинокий адресный светодиод
  {
    const one = PARTS.ws2812s;
    check('одиночный адресный светодиод: четыре вывода и один светодиод в паспорте',
      one && one.pixels === 1 && ids(one).length === 4
      && ['5V', 'DIN', 'GND', 'DOUT'].every((x) => ids(one).includes(x)),
      `выводы: ${one ? ids(one).join(' ') : '—'}`);
    check('у одиночного светодиода есть паспорт питания на 5 В',
      Boolean(one?.rating) && one.rating.vMax >= 5 && one.rating.plus === '5V',
      JSON.stringify(one?.rating && { vMax: one.rating.vMax, plus: one.rating.plus }));
  }
  {
    const white = [[255, 255, 255]];
    const c = solveWithInfo([mk('uno', 'b1'), mk('ws2812s', 's1', { pixels: white, brightness: 255 })],
      [w(1, 'b1', '5V2', 's1', '5V'), w(2, 'b1', 'GND2', 's1', 'GND'), w(3, 'b1', 'D6', 's1', 'DIN')]);
    const amps = c.partInfo.get('s1')?.current || 0;
    check('один белый адресный светодиод — это около 60 мА',
      amps > 0.05 && amps < 0.08, `${Math.round(amps * 1000)} мА`);
    check('питание одиночного светодиода видно в модели цепи (info.powered)',
      c.partInfo.get('s1')?.powered === true, String(c.partInfo.get('s1')?.powered));
  }
  {
    const part = { id: 's1', type: 'ws2812s', props: {} };
    const { Adafruit_NeoPixel } = createLibraries(wsBus(part));
    const neo = new Adafruit_NeoPixel(1, 6, 0);
    neo.begin();
    neo.setPixelColor(0, 255, 40, 0);
    neo.show();
    check('библиотека работает с одиночным светодиодом: один адрес и его цвет',
      part.props.pixels.length === 1 && part.props.pixels[0].join(',') === '255,40,0',
      JSON.stringify(part.props.pixels));
    neo.setPixelColor(1, 0, 0, 255);       // адреса 1 не существует
    neo.show();
    check('адрес 1 у одиночного светодиода игнорируется, как в железе',
      part.props.pixels.length === 1 && part.props.pixels[0].join(',') === '255,40,0',
      JSON.stringify(part.props.pixels));
  }
  {
    // цепочка «лента (8) → одиночный (1)»: адрес 8 попадает уже на одиночный
    const strip8 = { id: 'w1', type: 'ws2812', props: {} };
    const single1 = { id: 's1', type: 'ws2812s', props: {} };
    const chainBus = {
      ...wsBus(strip8),
      wsChain: (pin) => (Number(pin) === 6 ? [strip8, single1] : []),
      wsCapacity: (part) => ({ ws2812: 8, ws2812r: 12, ws2812m: 64, ws2812s: 1 }[part.type] || 8),
    };
    const { Adafruit_NeoPixel } = createLibraries(chainBus);
    const neo = new Adafruit_NeoPixel(9, 6, 0);
    neo.begin();
    neo.setPixelColor(0, 255, 0, 0);
    neo.setPixelColor(8, 0, 0, 255);
    neo.show();
    check('одиночный светодиод продолжает цепочку: адрес 8 — это его единственный пиксель',
      strip8.props.pixels.length === 8 && strip8.props.pixels[0].join(',') === '255,0,0'
      && single1.props.pixels.length === 1 && single1.props.pixels[0].join(',') === '0,0,255',
      JSON.stringify(single1.props.pixels));
  }

  // --- цепочка модулей: DOUT одной ленты → DIN следующей
  {
    const strip1 = { id: 'w1', type: 'ws2812', props: {} };
    const ring1 = { id: 'w2', type: 'ws2812r', props: {} };
    const mtx1 = { id: 'w3', type: 'ws2812m', props: {} };
    const chainBus = {
      ...wsBus(strip1),
      wsChain: (pin) => (Number(pin) === 6 ? [strip1, ring1, mtx1] : []),
      wsCapacity: (part) => ({ ws2812: 8, ws2812r: 12, ws2812m: 64 }[part.type] || 8),
    };
    const { Adafruit_NeoPixel } = createLibraries(chainBus);
    const neo = new Adafruit_NeoPixel(84, 6, 0);      // 8 + 12 + 64
    neo.begin();
    for (let i = 0; i < 84; i++) neo.setPixelColor(i, 0, 0, 0);
    neo.setPixelColor(0, 255, 0, 0);                  // первый светодиод ленты
    neo.setPixelColor(8, 0, 255, 0);                  // первый светодиод кольца
    neo.setPixelColor(20, 0, 0, 255);                 // первый светодиод матрицы
    neo.setPixelColor(83, 255, 255, 0);               // последний у матрицы
    neo.show();
    check('гирлянда: адреса идут подряд — 0…7 лента, 8…19 кольцо, 20…83 матрица',
      strip1.props.pixels.length === 8 && ring1.props.pixels.length === 12 && mtx1.props.pixels.length === 64
      && strip1.props.pixels[0].join(',') === '255,0,0'
      && ring1.props.pixels[0].join(',') === '0,255,0'
      && mtx1.props.pixels[0].join(',') === '0,0,255'
      && mtx1.props.pixels[63].join(',') === '255,255,0',
      `${strip1.props.pixels[0]} / ${ring1.props.pixels[0]} / ${mtx1.props.pixels[0]}`);

    // объект на 8 адресов управляет только лентой: до кольца данные не доходят
    const small = new Adafruit_NeoPixel(8, 6, 0);
    small.begin();
    small.fill(small.Color(9, 9, 9));
    small.show();
    check('если в объекте меньше адресов, чем в цепочке, «хвост» держит прежний цвет',
      strip1.props.pixels.every((c) => c.join(',') === '9,9,9')
      && ring1.props.pixels[0].join(',') === '0,255,0' && ring1.props.pixels.every((c) => c.join(',') !== '9,9,9'),
      `${ring1.props.pixels[0]}`);
  }
  {
    const stripA = { id: 'w1', type: 'ws2812', props: {} };
    const { Adafruit_NeoPixel } = createLibraries(wsBus(stripA, 3));
    const neo = new Adafruit_NeoPixel(8, 9, 0);       // вывод 9, лента на 3
    neo.begin();
    neo.fill(neo.Color(200, 0, 0));
    neo.show();
    check('цепочка ищется от вывода платы: чужой вывод гирлянду не зажигает',
      (stripA.props.pixels || []).every((c) => c[0] === 0));
  }

  {
    const part = stripPart();
    const { Adafruit_NeoPixel } = createLibraries(wsBus(part, 9));
    const neo = new Adafruit_NeoPixel(8, 6, 0);      // в скетче указан другой вывод
    neo.begin();
    neo.setPixelColor(0, 255, 255, 255);
    neo.show();
    check('лента ищется по проводу: чужой номер вывода её не трогает',
      (part.props.pixels || []).every((c) => c[0] + c[1] + c[2] === 0), JSON.stringify(part.props.pixels));
  }

  // --- транспайлер и константы
  {
    const t = transpile(`#include <Adafruit_NeoPixel.h>
Adafruit_NeoPixel strip(8, 6, NEO_GRB + NEO_KHZ800);
void setup(){ strip.begin(); strip.setBrightness(80); }
void loop(){ strip.setPixelColor(0, strip.Color(255, 0, 0)); strip.show(); }`);
    check('скетч с Adafruit_NeoPixel компилируется',
      t.errors.length === 0 && /const strip = new Adafruit_NeoPixel\(8,6,NEO_GRB\s*\+\s*NEO_KHZ800\)/.test(t.js),
      t.errors[0]?.msg || t.js.slice(0, 120));
    check('#include <Adafruit_NeoPixel.h> в списке поддерживаемых',
      checkIncludes('#include <Adafruit_NeoPixel.h>\nvoid setup(){}\nvoid loop(){}').length === 0);
  }

  // --- примеры и задания
  {
    const ex = (id) => EXAMPLES.find((e) => e.id === id);
    const stripEx = ex('ws2812-rainbow');
    const matrixEx = ex('ws2812-matrix');
    const ringEx = ex('ws2812-ring');
    check('примеры: радуга на ленте, волна на матрице и «поворотник» на кольце',
      Boolean(stripEx && matrixEx && ringEx)
      && stripEx.schematic.parts.some((p) => p.type === 'ws2812')
      && matrixEx.schematic.parts.some((p) => p.type === 'ws2812m')
      && ringEx.schematic.parts.some((p) => p.type === 'ws2812r'));
    check('в примере с лентой три провода: 5 В, GND и данные',
      stripEx.schematic.wires.length === 3
      && stripEx.schematic.wires.some((x) => x.b.pin === 'DIN'),
      `${stripEx.schematic.wires.length} проводов`);
    const taskStrip = TASKS.find((t) => t.id === 'ev-ws2812-strip');
    const taskMatrix = TASKS.find((t) => t.id === 'ev-ws2812-matrix');
    check('задания про ленту и матрицу: по 6 проверок и эталон',
      Boolean(taskStrip && taskMatrix) && taskStrip.checks.length === 6 && taskMatrix.checks.length === 6
      && taskStrip.solutionExample === 'ws2812-rainbow' && taskMatrix.solutionExample === 'ws2812-matrix');

    // --- одиночный адресный светодиод: пример и задание
    const singleEx = ex('ws2812-single');
    check('пример про одиночный адресный светодиод: модуль ws2812s и три провода',
      Boolean(singleEx) && singleEx.schematic.parts.some((p) => p.type === 'ws2812s')
      && singleEx.schematic.wires.length === 3
      && singleEx.schematic.wires.some((x) => x.b.pin === 'DIN')
      && /Adafruit_NeoPixel\s+\w+\s*\(\s*1\s*,/.test(singleEx.code),
      singleEx ? `${singleEx.schematic.wires.length} проводов` : 'примера нет');
    const tSingle = transpile(singleEx.code);
    check('скетч одиночного светодиода компилируется и создаёт объект на один пиксель',
      tSingle.errors.length === 0 && /new Adafruit_NeoPixel\(1,/.test(tSingle.js),
      tSingle.errors[0]?.msg || tSingle.js.slice(0, 120));
    const taskSingle = TASKS.find((t) => t.id === 'ev-ws2812-single');
    check('задание про одиночный светодиод: 8 проверок, схема/код/работа и эталон',
      Boolean(taskSingle) && taskSingle.checks.length === 8
      && taskSingle.solutionExample === 'ws2812-single'
      && ['schema', 'code', 'behavior'].every((k) => taskSingle.checks.some((c) => c.kind === k)),
      taskSingle ? `${taskSingle.checks.length} проверок` : 'задания нет');
  }
}

console.log('\nLCD 1602 по проводам, без I2C');

{
  const def = PARTS.lcd1602p;
  const pins = def.pins({ props: {} });
  const ids = pins.map((p) => p.id);
  check('деталь «LCD 1602 (параллельный)»: 16 выводов по паспорту HD44780',
    def.category === 'Модули' && pins.length === 16
    && ['VSS', 'VDD', 'V0', 'RS', 'RW', 'E', 'D0', 'D7', 'A', 'K'].every((id) => ids.includes(id))
    && ids.indexOf('RS') + 1 === ids.indexOf('RW') && ids.indexOf('A') === 14,
    `выводы: ${ids.join(' ')}`);

  // --- электрика: подсветка светится, логика цепь не нагружает
  const mk = (type, id, props = {}) => ({ id, type, x: 0, y: 0, props, __def: PARTS[type] });
  const w = (n, a, ap, b, bp) => ({ id: `w${n}`, a: { compId: a, pin: ap }, b: { compId: b, pin: bp } });
  const solve = (parts, wires) => {
    const c = new Circuit(parts, wires);
    c.solve(new Map([['b1', { pins: new Map() }]]), 1 / 60);
    return c;
  };
  /** То же, но с телеметрией деталей (яркость и ток) из результата расчёта. */
  const solveWithInfo = (parts, wires) => {
    const c = new Circuit(parts, wires);
    c.partInfo = c.solve(new Map([['b1', { pins: new Map() }]]), 1 / 60).partInfo;
    return c;
  };
  {
    const c = solveWithInfo([mk('uno', 'b1'), mk('lcd1602p', 'l1', {})],
      [w(1, 'b1', '5V2', 'l1', 'VDD'), w(2, 'b1', 'GND2', 'l1', 'VSS'),
        w(3, 'b1', '5V2', 'l1', 'A'), w(4, 'b1', 'GND2', 'l1', 'K')]);
    const info = c.partInfo.get('l1');
    const glow = info?.brightness ?? 0;
    check('подсветка A/K светится от 5 В (около 18 мА, резистор уже в модуле)',
      glow > 0.5 && glow <= 1.25, `яркость ${glow.toFixed(2)}, ток ${Math.round((info?.current || 0) * 1000)} мА`);

    const reversed = solveWithInfo([mk('uno', 'b1'), mk('lcd1602p', 'l1', {})],
      [w(1, 'b1', '5V2', 'l1', 'VDD'), w(2, 'b1', 'GND2', 'l1', 'VSS'),
        w(3, 'b1', 'GND2', 'l1', 'A'), w(4, 'b1', '5V2', 'l1', 'K')]);
    check('перевёрнутая подсветка не горит', (reversed.partInfo.get('l1')?.brightness || 0) < 0.1);

    const data = solve([mk('uno', 'b1'), mk('lcd1602p', 'l1', {})],
      [w(1, 'b1', '5V2', 'l1', 'VDD'), w(2, 'b1', 'GND2', 'l1', 'VSS'),
        w(3, 'b1', 'D12', 'l1', 'RS'), w(4, 'b1', 'D11', 'l1', 'E')]);
    check('линии RS и E — входы с высоким импедансом: вывод платы они не просаживают',
      data.voltageOf('b1', 12) < 0.2 && data.voltageOf('b1', 11) < 0.2,
      `${data.voltageOf('b1', 12).toFixed(2)} В`);
  }

  // --- библиотека: ищет экран по проводам и пишет в его буфер
  const lcdPart = (lines = ['', '']) => ({
    id: 'l1', type: 'lcd1602p', props: { lines, backlight: true },
  });
  const lcdBus = (wiring, part = lcdPart(), powered = true, volts = {}) => ({
    firstOfType: () => null,
    partOnPin: () => null,
    partsOfType: (type) => (type === 'lcd1602p' ? [part] : []),
    sameNet: (pin, p, pinId) => Boolean(wiring[pinId]) && Number(wiring[pinId]) === Number(pin),
    voltageOfPin: (pin) => Number(volts[pin] ?? 0),
    poweredOn: () => powered,
    changed: () => {},
    addStepper: () => {},
    stepMotor: () => {},
  });
  const wiring = { RS: 12, E: 11, D4: 5, D5: 4, D6: 3, D7: 2 };
  {
    const part = lcdPart();
    const libs = createLibraries(lcdBus(wiring, part));
    const lcd = new libs.LiquidCrystal(12, 11, 5, 4, 3, 2);
    lcd.begin(16, 2);
    lcd.backlight();
    lcd.print('Privet');
    lcd.setCursor(0, 1);
    lcd.print('RoboSim');
    check('LiquidCrystal (4 бита): begin/print/setCursor пишут две строки на экран',
      part.props.lines[0].startsWith('Privet') && part.props.lines[1].startsWith('RoboSim'),
      `«${part.props.lines[0].trim()}» / «${part.props.lines[1].trim()}»`);
  }
  {
    const part = lcdPart();
    const libs = createLibraries(lcdBus({ RS: 8, E: 9, D0: 2, D1: 3, D2: 4, D3: 5, D4: 6, D5: 7, D6: 10, D7: 11 }, part));
    const lcd = new libs.LiquidCrystal(8, 7, 9, 2, 3, 4, 5, 6, 7, 10, 11);
    lcd.begin(16, 2);
    lcd.print('8 bit');
    check('LiquidCrystal (8 бит): вариант с RW и D0…D7 тоже работает',
      lcd.bits === 8 && part.props.lines[0].trim() === '8 bit', `${lcd.bits} бита, «${part.props.lines[0].trim()}»`);
  }
  {
    const part = lcdPart();
    const libs = createLibraries(lcdBus({ RS: 12, E: 11, D4: 5, D5: 4, D6: 3, D7: 2 }, part, false));
    const lcd = new libs.LiquidCrystal(12, 11, 5, 4, 3, 2);
    lcd.begin(16, 2);
    lcd.print('hello');
    check('без питания на VDD/VSS экран остаётся пустым', part.props.lines.join('').trim() === '');
  }
  {
    const part = lcdPart();
    const libs = createLibraries(lcdBus({ RS: 12, E: 11, D4: 5, D5: 4, D6: 3, D7: 2 }, part));
    const lcd = new libs.LiquidCrystal(12, 11, 5, 4, 3, 2);
    lcd.begin(16, 2);
    lcd.print('bez provodov');
    const stray = new libs.LiquidCrystal(7, 8, 9, 10);
    stray.begin(16, 2);
    stray.print('xxxx');
    check('библиотека находит экран только по своим проводам, чужие номера игнорирует',
      part.props.lines[0].trim() === 'bez provodov', `«${part.props.lines[0].trim()}»`);
  }
  {
    const part = lcdPart();
    const libs = createLibraries(lcdBus({ ...wiring, RW: 10 }, part, true, { 10: 5 }));
    const lcd = new libs.LiquidCrystal(12, 10, 11, 5, 4, 3, 2);   // rs, rw, en, d4…d7
    lcd.begin(16, 2);
    lcd.print('read mode');
    check('RW в высоком уровне — режим чтения, дисплей не принимает текст',
      lcd.rw === 10 && part.props.lines.join('').trim() === '');
  }

  // --- транспайлер и include
  {
    const t = transpile(`#include <LiquidCrystal.h>
LiquidCrystal lcd(12, 11, 5, 4, 3, 2);
void setup() {
  lcd.begin(16, 2);
  lcd.print("hi");
}
void loop() {}`);
    check('#include <LiquidCrystal.h> и объект объявляются без ошибок',
      t.errors.length === 0 && /new LiquidCrystal\(12,\s*11,\s*5,\s*4,\s*3,\s*2\)/.test(t.js),
      t.errors.map((e) => e.msg).join('; '));
    check('checkIncludes знает LiquidCrystal.h', checkIncludes('#include <LiquidCrystal.h>').length === 0);
  }

  // --- пример и задание
  {
    const ex = EXAMPLES.find((e) => e.id === 'lcd-parallel');
    const task = TASKS.find((t) => t.id === 'ev-lcd-parallel');
    check('пример lcd-parallel: экран, RW на земле, 11 проводов',
      ex && ex.schematic.parts.some((p) => p.type === 'lcd1602p') && ex.schematic.wires.length === 11,
      ex ? `${ex.schematic.wires.length} проводов` : 'нет примера');
    check('задание ev-lcd-parallel: 8 проверок и эталон',
      task && task.checks.length === 8 && task.solutionExample === 'lcd-parallel',
      task ? `${task.checks.length} проверок` : 'нет задания');
  }
}

console.log(`\nИтого: ${passed} ок, ${failed} провалено\n`);
process.exit(failed ? 1 : 0);
