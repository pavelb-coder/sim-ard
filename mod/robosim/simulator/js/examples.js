/**
 * examples.js — готовые примеры: скетч + схема (+ какие каналы включить
 * на осциллографе). Координаты подобраны так, чтобы провода не лезли
 * сквозь плату без нужды: цифровые выводы сверху, питание — с двух сторон.
 */

const board = (type = 'uno', x = 0, y = 0, id = 'b1') => ({ id, type, x, y, props: {} });
const wire = (ac, ap, bc, bp) => ({ a: { compId: ac, pin: ap }, b: { compId: bc, pin: bp } });

export const EXAMPLES = [
  {
    id: 'blink',
    name: 'Blink — встроенный светодиод D13',
    autorun: true,
    schematic: { parts: [board()], wires: [] },
    code: `// Мигаем встроенным светодиодом на D13 — подключать ничего не нужно.
// Следите за платой: рядом с выводом 13 загорится "L".

void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(9600);
  Serial.println("Blink: поехали!");
}

void loop() {
  digitalWrite(LED_BUILTIN, HIGH);
  delay(500);
  digitalWrite(LED_BUILTIN, LOW);
  delay(500);
}
`,
  },

  {
    id: 'led',
    name: 'Светодиод + резистор на D9',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'l1', type: 'led', x: 0, y: -190, props: { color: '#ff5544' } },
        { id: 'r1', type: 'resistor', x: 110, y: -190, props: { value: 220 } },
      ],
      wires: [wire('b1', 'D9', 'l1', 'A'), wire('l1', 'K', 'r1', '1'), wire('r1', '2', 'b1', 'GND2')],
    },
    code: `// Светодиод на D9 через резистор 220 Ом.

const int LED = 9;

void setup() {
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
  Serial.println("Три коротких, один длинный");
}

void loop() {
  for (int i = 0; i < 3; i++) {
    digitalWrite(LED, HIGH);
    delay(250);
    digitalWrite(LED, LOW);
    delay(250);
  }
  digitalWrite(LED, HIGH);
  delay(1200);
  digitalWrite(LED, LOW);
  delay(1200);
}
`,
  },

  {
    id: 'button',
    name: 'Кнопка с подтяжкой → светодиод',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'sw1', type: 'button', x: -40, y: -160, props: {} },
        { id: 'l1', type: 'led', x: 150, y: -190, props: { color: '#7ef29d' } },
        { id: 'r1', type: 'resistor', x: 250, y: -190, props: { value: 220 } },
      ],
      wires: [
        wire('b1', 'D2', 'sw1', '1'), wire('sw1', '2', 'b1', 'GND2'),
        wire('b1', 'D9', 'l1', 'A'), wire('l1', 'K', 'r1', '1'), wire('r1', '2', 'b1', 'GND2'),
      ],
    },
    code: `// Кнопка между D2 и землёй, внутри включена подтяжка к 5 В.
// Нажмите кнопку мышью — светодиод на D9 загорится.

const int BUTTON = 2;
const int LED = 9;

void setup() {
  pinMode(BUTTON, INPUT_PULLUP);
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
  Serial.println("Нажмите кнопку на схеме");
}

void loop() {
  bool pressed = digitalRead(BUTTON) == LOW;
  digitalWrite(LED, pressed ? HIGH : LOW);
  if (pressed) {
    Serial.println("нажата");
    delay(200);
  }
  delay(50);
}
`,
  },

  {
    id: 'pot',
    name: 'Потенциометр → яркость (ШИМ)',
    autorun: true,
    scope: ['A0', 'D9'],
    timeDiv: 0.005,
    schematic: {
      parts: [
        board(),
        { id: 'rv1', type: 'pot', x: -60, y: -170, props: { value: 0.5, ohms: 10000 } },
        { id: 'l1', type: 'led', x: 120, y: -200, props: { color: '#ffd166' } },
        { id: 'r1', type: 'resistor', x: 220, y: -200, props: { value: 220 } },
      ],
      wires: [
        wire('b1', '5V2', 'rv1', 'A'), wire('b1', 'GND2', 'rv1', 'B'), wire('rv1', 'W', 'b1', 'A0'),
        wire('b1', 'D9', 'l1', 'A'), wire('l1', 'K', 'r1', '1'), wire('r1', '2', 'b1', 'GND2'),
      ],
    },
    code: `// Крутите ручку потенциометра — меняется яркость светодиода.
// Включите осциллограф (кнопка в шапке схемы) и поставьте развёртку 2 мс/дел:
// на D9 видно настоящий ШИМ.

void setup() {
  pinMode(9, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int value = analogRead(A0);
  int level = map(value, 0, 1023, 0, 255);
  analogWrite(9, level);

  Serial.print("A0 = ");
  Serial.print(value);
  Serial.print("  ->  ШИМ ");
  Serial.println(level);

  delay(300);
}
`,
  },

  {
    id: 'rc',
    name: 'RC-цепь: заряд конденсатора (осциллограф)',
    autorun: true,
    scope: ['A0'],
    timeDiv: 0.5,
    schematic: {
      parts: [
        board(),
        { id: 'r1', type: 'resistor', x: 24, y: -150, props: { value: 10000 } },
        { id: 'c1', type: 'electrolytic', x: 140, y: -150, props: { farads: 0.0001 } },
      ],
      wires: [
        wire('b1', 'D9', 'r1', '1'),
        wire('r1', '2', 'c1', '1'),
        wire('c1', '1', 'b1', 'A0'),
        wire('c1', '2', 'b1', 'GND2'),
      ],
    },
    code: `// Классика: R = 10 кОм, C = 100 мкФ. Постоянная времени τ = R·C = 1 с.
// D9 заряжает конденсатор 3 секунды, потом разряжает. Смотрите осциллограф
// на канале A0: кривая заряда — это и есть экспонента.

void setup() {
  pinMode(9, OUTPUT);
  pinMode(A0, INPUT);
  Serial.begin(9600);
  Serial.println("Заряд/разряд RC-цепи");
}

void loop() {
  digitalWrite(9, HIGH);
  Serial.print("заряд, напряжение: ");
  delay(1000);
  Serial.println(analogRead(A0));

  delay(2000);

  digitalWrite(9, LOW);
  Serial.print("разряд, напряжение: ");
  delay(1000);
  Serial.println(analogRead(A0));

  delay(2000);
}
`,
  },

  {
    id: 'servo',
    name: 'Сервопривод: библиотека Servo',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'srv', type: 'servo', x: 170, y: -190, props: { angle: 90 } },
      ],
      wires: [
        wire('b1', 'D9', 'srv', 'PWM'),
        wire('b1', '5V2', 'srv', 'VCC'),
        wire('b1', 'GND2', 'srv', 'GND'),
      ],
    },
    code: `// Подключение библиотеки по имени работает как в Arduino IDE.
// Вал сервопривода на схеме будет поворачиваться.

#include <Servo.h>

Servo myservo;

void setup() {
  myservo.attach(9);
  Serial.begin(9600);
  Serial.println("Серво: 0 → 180 → 0");
}

void loop() {
  for (int angle = 0; angle <= 180; angle += 10) {
    myservo.write(angle);
    delay(80);
  }
  for (int angle = 180; angle >= 0; angle -= 10) {
    myservo.write(angle);
    delay(80);
  }
  Serial.println("полный оборот");
}
`,
  },

  {
    id: 'lcd',
    name: 'LCD 1602 по I2C',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'lcd', type: 'lcd1602', x: 0, y: 250, props: {} },
      ],
      wires: [
        wire('b1', 'GND2', 'lcd', 'GND'), wire('b1', '5V2', 'lcd', 'VCC'),
        wire('b1', 'A4', 'lcd', 'SDA'), wire('b1', 'A5', 'lcd', 'SCL'),
      ],
    },
    code: `// LCD 1602 через I2C-переходник: две строки по 16 символов.

#include <Wire.h>
#include <LiquidCrystal_I2C.h>

LiquidCrystal_I2C lcd(0x27, 16, 2);

void setup() {
  lcd.init();
  lcd.backlight();
  lcd.setCursor(0, 0);
  lcd.print("RoboSim LCD");
  Serial.begin(9600);
}

void loop() {
  lcd.setCursor(0, 1);
  lcd.print("t = ");
  lcd.print(millis() / 1000);
  lcd.print(" s    ");
  delay(500);
}
`,
  },

  {
    id: 'lcd-parallel',
    name: 'LCD 1602 без I2C (4 бита)',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'lcd', type: 'lcd1602p', x: 0, y: 250, props: {} },
      ],
      wires: [
        // питание и «земля» — выводы 1, 2, 15, 16
        wire('b1', 'GND2', 'lcd', 'VSS'), wire('b1', '5V2', 'lcd', 'VDD'),
        wire('b1', '5V2', 'lcd', 'A'), wire('b1', 'GND2', 'lcd', 'K'),
        // режим записи: RW (вывод 5) сажаем на землю
        wire('b1', 'GND2', 'lcd', 'RW'),
        // управление и четыре линии данных — как в учебных наборах
        wire('b1', 'D12', 'lcd', 'RS'), wire('b1', 'D11', 'lcd', 'E'),
        wire('b1', 'D5', 'lcd', 'D4'), wire('b1', 'D4', 'lcd', 'D5'),
        wire('b1', 'D3', 'lcd', 'D6'), wire('b1', 'D2', 'lcd', 'D7'),
      ],
    },
    code: `// LCD 1602 без I2C-переходника: RS, E и четыре линии данных.
// Выводы: RS — D12, E — D11, D4…D7 — D5, D4, D3, D2, RW — на землю.

#include <LiquidCrystal.h>

LiquidCrystal lcd(12, 11, 5, 4, 3, 2);

void setup() {
  lcd.begin(16, 2);
  lcd.backlight();
  lcd.setCursor(0, 0);
  lcd.print("RoboSim 1602");
  lcd.setCursor(0, 1);
  lcd.print("bez I2C");
  Serial.begin(9600);
  Serial.println("Экран подключён по четырём проводам данных");
}

void loop() {
  // вторая строка — счётчик секунд; хвост затираем пробелами,
  // чтобы на экране не оставались старые цифры
  lcd.setCursor(0, 1);
  lcd.print("sek: ");
  lcd.print(millis() / 1000);
  lcd.print("    ");
  delay(500);
}
`,
  },

  {
    id: 'oled',
    name: 'OLED 128×64 (SSD1306)',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'oled', type: 'oled', x: 0, y: 260, props: {} },
      ],
      wires: [
        wire('b1', 'GND2', 'oled', 'GND'), wire('b1', '5V2', 'oled', 'VCC'),
        wire('b1', 'A4', 'oled', 'SDA'), wire('b1', 'A5', 'oled', 'SCL'),
      ],
    },
    code: `// OLED на SSD1306: текстовый API Adafruit (графика — заглушки).

#include <Adafruit_SSD1306.h>

Adafruit_SSD1306 display(128, 64);

void setup() {
  display.begin();
  display.clearDisplay();
  display.setTextSize(1);
  display.setCursor(0, 0);
  display.print("RoboSim");
  display.setCursor(0, 16);
  display.print("OLED работает");
  display.display();
  Serial.begin(9600);
}

void loop() {
  display.setCursor(0, 40);
  display.print("uptime: ");
  display.print(millis() / 1000);
  display.print(" s   ");
  display.display();
  delay(500);
}
`,
  },

  {
    id: 'dht',
    name: 'Датчик DHT11: температура и влажность',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'dht', type: 'dht11', x: 140, y: -160, props: { temp: 24, hum: 45 } },
      ],
      wires: [
        wire('b1', '5V2', 'dht', 'VCC'),
        wire('b1', 'D2', 'dht', 'DATA'),
        wire('b1', 'GND2', 'dht', 'GND'),
      ],
    },
    code: `// DHT11: значения заданы у детали (24 °C и 45 %) — двойной клик меняет их.
// (Протокол не эмулируется побитово: библиотека берёт значения у детали.)

#include <DHT.h>
DHT dht(2);

void setup() {
  Serial.begin(9600);
  dht.begin();
  Serial.println("DHT11 запущен");
}

void loop() {
  float t = dht.readTemperature();
  float h = dht.readHumidity();
  Serial.print("T = ");
  Serial.print(t);
  Serial.print(" C,  H = ");
  Serial.print(h);
  Serial.println(" %");
  delay(1000);
}
`,
  },

  {
    id: 'sonar',
    name: 'Дальномер HC-SR04 (pulseIn)',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'sr', type: 'hcsr04', x: 160, y: -170, props: { distance: 50 } },
      ],
      wires: [
        wire('b1', '5V2', 'sr', 'VCC'),
        wire('b1', 'D7', 'sr', 'TRIG'),
        wire('b1', 'D8', 'sr', 'ECHO'),
        wire('b1', 'GND2', 'sr', 'GND'),
      ],
    },
    code: `// HC-SR04: pulseIn возвращает длительность эха (58 мкс на сантиметр).
// Тяните дальномер по вертикали — расстояние меняется.

const int TRIG = 7;
const int ECHO = 8;

void setup() {
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
  Serial.begin(9600);
}

void loop() {
  digitalWrite(TRIG, HIGH);
  delay(10);
  digitalWrite(TRIG, LOW);

  long us = pulseIn(ECHO, HIGH);
  long cm = us / 58;

  Serial.print("эхо ");
  Serial.print(us);
  Serial.print(" мкс -> ");
  Serial.print(cm);
  Serial.println(" см");
  delay(500);
}
`,
  },

  {
    id: 'danger',
    name: 'Авария: светодиод без резистора',
    autorun: true,
    schematic: {
      parts: [board(), { id: 'l1', type: 'led', x: 30, y: -190, props: { color: '#ff5544' } }],
      wires: [wire('b1', 'D9', 'l1', 'A'), wire('l1', 'K', 'b1', 'GND2')],
    },
    code: `// Так делать нельзя: светодиод подключён напрямую к выводу.
// Симулятор посчитает реальный ток и покажет аварию внизу экрана.

void setup() {
  pinMode(9, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  digitalWrite(9, HIGH);
  delay(1500);
  digitalWrite(9, LOW);
  delay(800);
}
`,
  },

  {
    id: 'esp32',
    name: 'ESP32: логика 3,3 В и АЦП 12 бит',
    autorun: true,
    boardId: 'b1',
    scope: ['A0'],
    schematic: {
      parts: [
        board('esp32'),
        { id: 'rv1', type: 'pot', x: -80, y: -185, props: { value: 0.5, ohms: 10000 } },
        { id: 'l1', type: 'led', x: 150, y: -200, props: { color: '#7ec8ff' } },
        { id: 'r1', type: 'resistor', x: 250, y: -200, props: { value: 220 } },
      ],
      wires: [
        wire('b1', '3V3', 'rv1', 'A'), wire('b1', 'GND', 'rv1', 'B'), wire('rv1', 'W', 'b1', 'G32'),
        wire('b1', 'G4', 'l1', 'A'), wire('l1', 'K', 'r1', '1'), wire('r1', '2', 'b1', 'GND'),
      ],
    },
    code: `// ESP32: питание 3,3 В, АЦП от 0 до 4095, встроенный светодиод на GPIO2.
// Порт Serial работает через USB-UART, как на плате.

void setup() {
  Serial.begin(115200);
  pinMode(2, OUTPUT);
  pinMode(4, OUTPUT);
  Serial.println("ESP32 запущен");
}

void loop() {
  int raw = analogRead(32);          // 0…4095, а не 0…1023
  int level = map(raw, 0, 4095, 0, 255);
  analogWrite(4, level);

  digitalWrite(2, raw > 2048 ? HIGH : LOW);

  Serial.print("GPIO32 = ");
  Serial.print(raw);
  Serial.print("  ->  LED ");
  Serial.println(level);
  delay(300);
}
`,
  },

  {
    id: 'pico',
    name: 'Pico + MicroPython: мигание',
    autorun: true,
    boardId: 'b1',
    schematic: { parts: [board('pico')], wires: [] },
    code: `# Raspberry Pi Pico, MicroPython.
# Встроенный светодиод — GP25.

from machine import Pin
import time

led = Pin(25, Pin.OUT)
counter = 0

while True:
    led.value(1)
    counter += 1
    print("мигание", counter)
    time.sleep(0.4)
    led.value(0)
    time.sleep(0.4)
`,
  },

  {
    id: 'pico-pwm',
    name: 'Pico + MicroPython: ШИМ и АЦП',
    autorun: true,
    boardId: 'b1',
    scope: ['A0', '11'],
    timeDiv: 0.005,
    schematic: {
      parts: [
        board('pico'),
        { id: 'rv1', type: 'pot', x: -80, y: -190, props: { value: 0.5, ohms: 10000 } },
        { id: 'l1', type: 'led', x: 150, y: -200, props: { color: '#ffd166' } },
        { id: 'r1', type: 'resistor', x: 250, y: -200, props: { value: 220 } },
      ],
      wires: [
        wire('b1', '3V3', 'rv1', 'A'), wire('b1', 'GND', 'rv1', 'B'), wire('rv1', 'W', 'b1', 'GP26'),
        wire('b1', 'GP11', 'l1', 'A'), wire('l1', 'K', 'r1', '1'), wire('r1', '2', 'b1', 'GND'),
      ],
    },
    code: `# MicroPython: ADC читает 0…65535, ШИМ задаётся через duty_u16.

from machine import Pin, ADC, PWM
import time

pot = ADC(Pin(26))
led = PWM(Pin(11))

while True:
    raw = pot.read_u16()
    led.duty_u16(raw)
    print("ADC", raw, "-> duty", raw)
    time.sleep(0.3)
`,
  },

  {
    id: 'two-boards',
    name: 'Две платы на одной схеме',
    autorun: true,
    schematic: {
      parts: [
        board('uno', 0, -110, 'b1'),
        board('esp32', 0, 150, 'b2'),
      ],
      wires: [],
    },
    code: `// У каждой платы свой скетч. Переключайтесь вкладками над редактором.
// Земли плат считаются общими (в железе их всегда соединяют проводом).

void setup() {
  pinMode(LED_BUILTIN, OUTPUT);   // на Uno это D13
  Serial.begin(9600);
  Serial.println("Uno на связи");
}

void loop() {
  digitalWrite(LED_BUILTIN, HIGH);
  delay(300);
  digitalWrite(LED_BUILTIN, LOW);
  delay(300);
}
`,
    extraCode: {
      b2: `// Второй скетч — для ESP32 (встроенный светодиод GPIO2).

void setup() {
  pinMode(2, OUTPUT);
  Serial.begin(115200);
  Serial.println("ESP32 на связи");
}

void loop() {
  digitalWrite(2, HIGH);
  delay(700);
  digitalWrite(2, LOW);
  delay(700);
}
`,
    },
  },

  {
    id: 'rgb',
    name: 'RGB-светодиод: три цвета',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'r1', type: 'resistor', x: -190, y: -180, props: { value: 220 } },
        { id: 'r2', type: 'resistor', x: -60, y: -180, props: { value: 220 } },
        { id: 'r3', type: 'resistor', x: 70, y: -180, props: { value: 220 } },
        { id: 'd1', type: 'rgbled', x: 240, y: -160, props: {} },
      ],
      wires: [
        wire('b1', 'D9', 'r1', '1'), wire('r1', '2', 'd1', 'R'),
        wire('b1', 'D10', 'r2', '1'), wire('r2', '2', 'd1', 'G'),
        wire('b1', 'D11', 'r3', '1'), wire('r3', '2', 'd1', 'B'),
        wire('d1', 'K', 'b1', 'GND'),
      ],
    },
    code: `// В одном корпусе три кристалла: красный, зелёный, синий.
// У каждого свой резистор — иначе кристалл сгорит.
// analogWrite даёт плавные переходы цвета.

void setup() {
  pinMode(9, OUTPUT); pinMode(10, OUTPUT); pinMode(11, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  analogWrite(9, 255); analogWrite(10, 0); analogWrite(11, 0);
  delay(400);
  analogWrite(9, 0); analogWrite(10, 255); analogWrite(11, 0);
  delay(400);
  analogWrite(9, 0); analogWrite(10, 0); analogWrite(11, 255);
  delay(400);
  // жёлтый = красный + зелёный, белый = все три
  analogWrite(9, 255); analogWrite(10, 200); analogWrite(11, 0);
  delay(400);
  analogWrite(9, 255); analogWrite(10, 255); analogWrite(11, 255);
  delay(600);
}
`,
  },

  {
    id: 'relay',
    name: 'Реле: щелчок и лампа через контакты',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'k1', type: 'relay', x: 120, y: -150, props: {} },
        { id: 'r1', type: 'resistor', x: 200, y: 60, props: { value: 220 } },
        { id: 'l1', type: 'led', x: 320, y: 60, props: { color: '#ffd166' } },
        { id: 'sw1', type: 'toggle', x: -120, y: 60, props: { on: true } },
      ],
      wires: [
        wire('b1', '5V2', 'k1', 'VCC'), wire('b1', 'GND2', 'k1', 'GND'), wire('b1', 'D9', 'k1', 'IN'),
        // силовая часть: питание → тумблер → лампа → COM…NO → земля
        wire('b1', '5V', 'sw1', '1'), wire('sw1', '2', 'r1', '1'), wire('r1', '2', 'l1', 'A'),
        wire('l1', 'K', 'k1', 'COM'), wire('k1', 'NO', 'b1', 'GND'),
      ],
    },
    code: `// Реле — электромагнитный ключ. Катушка и контакты развязаны:
// скетч управляет только катушкой (IN), а лампа живёт в своей цепи.
// Пока лампа включена — слышно «щёлк» и видно, как двигается якорь.

void setup() {
  pinMode(9, OUTPUT);
  Serial.begin(9600);
  Serial.println("Реле: раз в секунду");
}

void loop() {
  digitalWrite(9, HIGH);     // катушка под током → COM соединился с NO
  Serial.println("щёлк: лампа горит");
  delay(1000);
  digitalWrite(9, LOW);      // катушка обесточена → COM вернулся на NC
  Serial.println("отпустило: лампа погасла");
  delay(1000);
}
`,
  },

  {
    id: 'joystick',
    name: 'Джойстик: X, Y и кнопка',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'rv1', type: 'joystick', x: 140, y: -170, props: { x: 0, y: 0 } },
        { id: 'r1', type: 'resistor', x: -190, y: 80, props: { value: 220 } },
        { id: 'l1', type: 'led', x: -60, y: 80, props: { color: '#7ef29d' } },
      ],
      wires: [
        wire('b1', '5V2', 'rv1', 'VCC'), wire('b1', 'GND2', 'rv1', 'GND'),
        wire('rv1', 'VRx', 'b1', 'A0'), wire('rv1', 'VRy', 'b1', 'A1'),
        wire('rv1', 'SW', 'b1', 'D2'),
        wire('b1', 'D9', 'r1', '1'), wire('r1', '2', 'l1', 'A'), wire('l1', 'K', 'b1', 'GND'),
      ],
    },
    code: `// Модуль джойстика — это два потенциометра и кнопка.
// Потяните ручку на схеме: VRx и VRy поедут к 0 или 1023.
// Нажмите на ручку — замкнётся SW (нужен INPUT_PULLUP).

void setup() {
  Serial.begin(9600);
  pinMode(2, INPUT_PULLUP);
  pinMode(9, OUTPUT);
}

void loop() {
  int x = analogRead(A0);
  int y = analogRead(A1);
  bool sw = digitalRead(2) == LOW;

  Serial.print("X "); Serial.print(x);
  Serial.print("  Y "); Serial.print(y);
  Serial.print(sw ? "  кнопка" : "");
  Serial.println();

  digitalWrite(9, sw ? HIGH : LOW);
  delay(150);
}
`,
  },

  {
    id: 'seg7',
    name: 'Индикатор 7 сегментов: цифры',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'r1', type: 'resistor', x: -300, y: -200, props: { value: 220 } },
        { id: 'r2', type: 'resistor', x: -200, y: -200, props: { value: 220 } },
        { id: 'r3', type: 'resistor', x: -100, y: -200, props: { value: 220 } },
        { id: 'r4', type: 'resistor', x: 0, y: -200, props: { value: 220 } },
        { id: 'r5', type: 'resistor', x: 100, y: -200, props: { value: 220 } },
        { id: 'r6', type: 'resistor', x: 200, y: -200, props: { value: 220 } },
        { id: 'r7', type: 'resistor', x: 300, y: -200, props: { value: 220 } },
        { id: 'hg1', type: 'seg7', x: 60, y: 250, props: {} },
      ],
      wires: [
        wire('b1', 'D2', 'r1', '1'), wire('r1', '2', 'hg1', 'A'),
        wire('b1', 'D3', 'r2', '1'), wire('r2', '2', 'hg1', 'B'),
        wire('b1', 'D4', 'r3', '1'), wire('r3', '2', 'hg1', 'C'),
        wire('b1', 'D5', 'r4', '1'), wire('r4', '2', 'hg1', 'D'),
        wire('b1', 'D6', 'r5', '1'), wire('r5', '2', 'hg1', 'E'),
        wire('b1', 'D7', 'r6', '1'), wire('r6', '2', 'hg1', 'F'),
        wire('b1', 'D8', 'r7', '1'), wire('r7', '2', 'hg1', 'G'),
        wire('hg1', 'COM', 'b1', 'GND'),
      ],
    },
    code: `// У каждого сегмента свой вывод и свой резистор.
// Порядок сегментов:  A B C D E F G  →  D2…D8.

const int seg[7] = {2, 3, 4, 5, 6, 7, 8};

// какие сегменты горят для цифры 0…9
const byte digit[10][7] = {
  {1,1,1,1,1,1,0}, {0,1,1,0,0,0,0}, {1,1,0,1,1,0,1}, {1,1,1,1,0,0,1},
  {0,1,1,0,0,1,1}, {1,0,1,1,0,1,1}, {1,0,1,1,1,1,1}, {1,1,1,0,0,0,0},
  {1,1,1,1,1,1,1}, {1,1,1,1,0,1,1},
};

void setup() {
  for (int i = 0; i < 7; i++) pinMode(seg[i], OUTPUT);
  Serial.begin(9600);
}

void show(int n) {
  for (int i = 0; i < 7; i++) digitalWrite(seg[i], digit[n][i]);
}

void loop() {
  for (int n = 0; n <= 9; n++) {
    show(n);
    Serial.print("цифра ");
    Serial.println(n);
    delay(700);
  }
}
`,
  },

  {
    id: 'stepper',
    name: 'Шаговый 28BYJ-48 + ULN2003',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'm1', type: 'stepper28byj', x: 150, y: -160, props: { angle: 0, steps: 0, phases: [false, false, false, false] } },
      ],
      wires: [
        wire('b1', '5V2', 'm1', 'VCC'), wire('b1', 'GND2', 'm1', 'GND'),
        wire('b1', 'D8', 'm1', 'IN1'), wire('b1', 'D9', 'm1', 'IN2'),
        wire('b1', 'D10', 'm1', 'IN3'), wire('b1', 'D11', 'm1', 'IN4'),
      ],
    },
    code: `// Драйвер ULN2003 усиливает выводы платы до тока катушек.
// Библиотека Stepper сама выдаёт последовательность фаз на IN1…IN4 —
// на схеме по очереди загорятся четыре светодиода, а вал повернётся.

#include <Stepper.h>

const int stepsPerRev = 2048;          // у 28BYJ-48 редуктор 1:64
Stepper motor(stepsPerRev, 8, 9, 10, 11);

void setup() {
  motor.setSpeed(8);                   // оборотов в минуту
  Serial.begin(9600);
  Serial.println("Шаговик: вперёд и назад");
}

void loop() {
  motor.step(512);                     // четверть оборота вперёд
  delay(400);
  motor.step(-512);                    // и назад
  delay(400);
}
`,
  },

  {
    id: 'power',
    name: 'Питание без платы: батарейка, резистор, светодиод',
    autorun: true,
    schematic: {
      parts: [
        { id: 'g1', type: 'battery9', x: -120, y: 20, props: { voltage: 9 } },
        { id: 'r1', type: 'resistor', x: 30, y: -80, props: { value: 470 } },
        { id: 'l1', type: 'led', x: 170, y: -80, props: { color: '#7ef29d' } },
        { id: 'o1', type: 'scope', x: 60, y: 140, props: {} },
      ],
      wires: [
        wire('g1', '+', 'r1', '1'), wire('r1', '2', 'l1', 'A'), wire('l1', 'K', 'g1', '−'),
        wire('o1', 'CH1', 'r1', '2'), wire('o1', 'GND', 'g1', '−'),
      ],
    },
    code: `// Схема вообще без платы: только источник питания и детали.
// Щупы осциллографа стоят на выводе резистора и на «минусе» батарейки —
// на его экране видно около 2 В: 9 В минус падение на резисторе.
//
// Плату сюда можно и не ставить: нажмите «Запустить» — цепь посчитается.

void setup() {}
void loop() {}
`,
  },

  {
    id: 'scope-pwm',
    name: 'Осциллограф: ШИМ на D9 и щупы',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'r1', type: 'resistor', x: 0, y: -200, props: { value: 220 } },
        { id: 'l1', type: 'led', x: 130, y: -200, props: { color: '#ff5544' } },
        { id: 'o1', type: 'scope', x: 40, y: 250, props: {} },
      ],
      wires: [
        wire('b1', 'D9', 'r1', '1'), wire('r1', '2', 'l1', 'A'), wire('l1', 'K', 'b1', 'GND2'),
        wire('o1', 'CH1', 'b1', 'D9'), wire('o1', 'CH2', 'l1', 'A'), wire('o1', 'GND', 'b1', 'GND2'),
      ],
    },
    scope: ['D9', 'A0'],
    code: `// Осциллограф — такая же деталь, как резистор: у него два щупа и земля.
// CH1 стоит прямо на выводе D9, CH2 — после резистора, на аноде светодиода.
// На экране прибора видно прямоугольник, а плата плавно меняет яркость.

void setup() {
  pinMode(9, OUTPUT);
  Serial.begin(9600);
  Serial.println("Осциллограф на D9");
}

void loop() {
  for (int v = 0; v <= 255; v += 5) {
    analogWrite(9, v);
    delay(30);
  }
  for (int v = 255; v >= 0; v -= 5) {
    analogWrite(9, v);
    delay(30);
  }
}
`,
  },
  {
    id: 'multimeter',
    name: 'Мультиметр: вольтметр, амперметр, омметр',
    autorun: true,
    schematic: {
      parts: [
        { id: 'g1', type: 'battery9', x: -210, y: 10, props: { voltage: 9 } },
        { id: 'r1', type: 'resistor', x: -30, y: -130, props: { value: 1000 } },
        { id: 'r2', type: 'resistor', x: 140, y: -130, props: { value: 1000 } },
        { id: 'pa1', type: 'multimeter', x: -40, y: 190, props: { mode: 'V' } },
        { id: 'pl1', type: 'logicprobe', x: 210, y: 190, props: {} },
      ],
      wires: [
        wire('g1', '+', 'r1', '1'), wire('r1', '2', 'r2', '1'), wire('r2', '2', 'g1', '−'),
        wire('pa1', 'COM', 'g1', '−'), wire('pa1', 'VΩ', 'r1', '2'),
        wire('pl1', 'SIG', 'r1', '2'), wire('pl1', 'GND', 'g1', '−'),
      ],
    },
    code: `// Мультиметр — настоящий прибор, а не картинка: у него три гнезда.
// Щупы стоят на середине делителя (1000 + 1000 Ом от 9 В), поэтому
// на экране 4.50 В — ровно половина питания.
//
// Клик по диску переключает режим:
//   V DC — вольтметр (вход 1 МОм);
//   A DC — амперметр, включается в разрыв (шунт 0,1 Ом);
//   Ω   — омметр, сам подаёт испытательный ток 20 мкА;
//   ПИК — прозвонка: пикает, если сопротивление меньше 30 Ом.
//
// Рядом логический пробник: он смотрит уровень на том же проводе.
// Он умеет различать HIGH, LOW и импульсы (ШИМ) — и не нагружает цепь.
`,
  },

  {
    id: 'probe',
    name: 'Пробник и мультиметр на выводах платы',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'r1', type: 'resistor', x: 0, y: -200, props: { value: 220 } },
        { id: 'l1', type: 'led', x: 130, y: -200, props: { color: '#ff5544' } },
        { id: 'pl1', type: 'logicprobe', x: 320, y: -190, props: {} },
        { id: 'pa1', type: 'multimeter', x: 140, y: 210, props: { mode: 'V' } },
      ],
      wires: [
        wire('b1', 'D9', 'r1', '1'), wire('r1', '2', 'l1', 'A'), wire('l1', 'K', 'b1', 'GND2'),
        wire('pl1', 'SIG', 'b1', 'D9'), wire('pl1', 'GND', 'b1', 'GND2'),
        wire('pa1', 'COM', 'b1', 'GND2'), wire('pa1', 'VΩ', 'l1', 'A'),
      ],
    },
    code: `// Плата плавно меняет скважность на D9.
// Пробник на выводе D9 показывает «ИМП» и частоту, а мультиметр после
// резистора — среднее напряжение на аноде светодиода (оно ползёт вверх
// и вниз вместе с яркостью). Так и в железе: стрелочный прибор врёт,
// цифровой показывает среднее, а пробник ловит импульсы.

void setup() {
  pinMode(9, OUTPUT);
  Serial.begin(9600);
  Serial.println("Пробник на D9");
}

void loop() {
  for (int v = 0; v <= 255; v += 5) {
    analogWrite(9, v);
    delay(40);
  }
  for (int v = 255; v >= 0; v -= 5) {
    analogWrite(9, v);
    delay(40);
  }
}
`,
  },
  {
    id: 'shift595',
    name: '74HC595: бегущий огонь на четырёх светодиодах',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'dd1', type: 'sr595', x: -30, y: 205, props: {} },
        { id: 'r1', type: 'resistor', x: 150, y: -215, props: { value: 220 } },
        { id: 'r2', type: 'resistor', x: 150, y: -165, props: { value: 220 } },
        { id: 'r3', type: 'resistor', x: 150, y: -115, props: { value: 220 } },
        { id: 'r4', type: 'resistor', x: 150, y: -65, props: { value: 220 } },
        { id: 'l1', type: 'led', x: 260, y: -215, props: { color: '#ff5544' } },
        { id: 'l2', type: 'led', x: 260, y: -165, props: { color: '#ffd166' } },
        { id: 'l3', type: 'led', x: 260, y: -115, props: { color: '#3fd07a' } },
        { id: 'l4', type: 'led', x: 260, y: -65, props: { color: '#5ad2ff' } },
      ],
      wires: [
        wire('b1', '5V', 'dd1', 'MR'), wire('b1', 'GND', 'dd1', 'OE'),
        wire('b1', 'D8', 'dd1', 'DS'), wire('b1', 'D9', 'dd1', 'SHCP'), wire('b1', 'D10', 'dd1', 'STCP'),
        wire('dd1', 'QA', 'r1', '1'), wire('r1', '2', 'l1', 'A'), wire('l1', 'K', 'b1', 'GND2'),
        wire('dd1', 'QB', 'r2', '1'), wire('r2', '2', 'l2', 'A'), wire('l2', 'K', 'b1', 'GND2'),
        wire('dd1', 'QC', 'r3', '1'), wire('r3', '2', 'l3', 'A'), wire('l3', 'K', 'b1', 'GND2'),
        wire('dd1', 'QD', 'r4', '1'), wire('r4', '2', 'l4', 'A'), wire('l4', 'K', 'b1', 'GND2'),
      ],
    },
    code: `// Один сдвиговый регистр вместо четырёх выводов: три провода
// (данные, такт, защёлка) зажигают сколько угодно светодиодов.
// Бит, выведенный первым, за восемь тактов доберётся до QH,
// поэтому старший бит отправляем первым — как shiftOut(MSBFIRST).

const int DS = 8;      // данные
const int SH = 9;      // такт сдвига
const int ST = 10;     // защёлка

void sendByte(byte value) {
  for (int i = 7; i >= 0; i--) {
    digitalWrite(DS, (value >> i) & 1);    // старший бит — первым
    digitalWrite(SH, HIGH);
    digitalWrite(SH, LOW);
  }
  digitalWrite(ST, HIGH);                  // переписали защёлку
  digitalWrite(ST, LOW);
}

void setup() {
  pinMode(DS, OUTPUT);
  pinMode(SH, OUTPUT);
  pinMode(ST, OUTPUT);
  Serial.begin(9600);
  Serial.println("74HC595: бегущий огонь");
}

void loop() {
  for (int i = 0; i < 4; i++) {
    sendByte(1 << i);
    delay(180);
  }
}
`,
  },

  {
    id: 'motor',
    name: 'L298N и мотор: вперёд, назад, стоп',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'da1', type: 'l298n', x: -60, y: 185, props: {} },
        { id: 'm1', type: 'dcmotor', x: 205, y: 190, props: {} },
      ],
      wires: [
        wire('b1', 'D9', 'da1', 'IN1'), wire('b1', 'D8', 'da1', 'IN2'),
        wire('b1', '5V', 'da1', 'ENA'), wire('b1', '5V', 'da1', 'VCC'), wire('b1', 'GND2', 'da1', 'GND'),
        wire('da1', 'OUT1', 'm1', 'M+'), wire('da1', 'OUT2', 'm1', 'M-'),
      ],
    },
    code: `// L298N — это H-мост: два входа задают полярность на выходе,
// ENA — разрешение. Внутри моста падает около 1,8 В, поэтому
// мотор получает не все 5 В, и обороты чуть ниже.
//
// Смотрите на мотор: он не «переключается», а честно раскручивается
// и выбегает — у него есть инерция, как у настоящего.

const int IN1 = 9;
const int IN2 = 8;

void setup() {
  pinMode(IN1, OUTPUT);
  pinMode(IN2, OUTPUT);
  Serial.begin(9600);
  Serial.println("L298N: вперёд-назад");
}

void loop() {
  digitalWrite(IN1, HIGH); digitalWrite(IN2, LOW);    // вперёд
  delay(2500);
  digitalWrite(IN1, LOW);  digitalWrite(IN2, LOW);    // выбег
  delay(1200);
  digitalWrite(IN1, LOW);  digitalWrite(IN2, HIGH);   // назад
  delay(2500);
  digitalWrite(IN1, LOW);  digitalWrite(IN2, LOW);
  delay(1200);
}
`,
  },

  {
    id: 'keypad',
    name: 'Клавиатура 4×4 и светофор',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'sb1', type: 'keypad', x: 300, y: 20, props: { pressed: null } },
        { id: 'hl1', type: 'traffic', x: -260, y: 240, props: {} },
      ],
      wires: [
        wire('b1', 'D2', 'sb1', 'R1'), wire('b1', 'D3', 'sb1', 'R2'),
        wire('b1', 'D4', 'sb1', 'R3'), wire('b1', 'D5', 'sb1', 'R4'),
        wire('b1', 'D6', 'sb1', 'C1'), wire('b1', 'D7', 'sb1', 'C2'),
        wire('b1', 'D10', 'sb1', 'C3'), wire('b1', 'D11', 'sb1', 'C4'),
        wire('b1', 'D12', 'hl1', 'R'), wire('b1', 'D13', 'hl1', 'Y'),
        wire('b1', 'A0', 'hl1', 'G'), wire('b1', 'GND', 'hl1', 'GND'),
      ],
    },
    code: `// Клавиатура — это матрица 4×4: чтобы узнать, какая клавиша нажата,
// строки по очереди «прижимаем» к земле и читаем столбцы.
// Нажмите на клавишу мышью — скетч напечатает её в мониторе порта.
// Цифры зажигают красный, * и # — жёлтый, A…D — зелёный.

const int rows[4] = {2, 3, 4, 5};
const int cols[4] = {6, 7, 10, 11};
const char keys[4][4] = {
  {'1', '2', '3', 'A'},
  {'4', '5', '6', 'B'},
  {'7', '8', '9', 'C'},
  {'*', '0', '#', 'D'}
};
char lastKey = 0;

void setup() {
  for (int i = 0; i < 4; i++) {
    pinMode(rows[i], OUTPUT);
    digitalWrite(rows[i], HIGH);
    pinMode(cols[i], INPUT_PULLUP);
  }
  pinMode(12, OUTPUT);
  pinMode(13, OUTPUT);
  pinMode(A0, OUTPUT);
  Serial.begin(9600);
  Serial.println("Нажмите клавишу на схеме");
}

char scan() {
  char found = 0;
  for (int r = 0; r < 4; r++) {
    digitalWrite(rows[r], LOW);
    for (int c = 0; c < 4; c++) {
      if (digitalRead(cols[c]) == LOW) found = keys[r][c];
    }
    digitalWrite(rows[r], HIGH);
  }
  return found;
}

void loop() {
  char k = scan();
  if (k != lastKey) {
    digitalWrite(12, LOW);
    digitalWrite(13, LOW);
    digitalWrite(A0, LOW);
    if (k) {
      Serial.print("Клавиша: ");
      Serial.println(k);
      bool digit = (k >= '0' && k <= '9');
      digitalWrite(12, digit ? HIGH : LOW);
      digitalWrite(13, (k == '*' || k == '#') ? HIGH : LOW);
      digitalWrite(A0, (k >= 'A' && k <= 'D') ? HIGH : LOW);
    }
    lastKey = k;
  }
  delay(30);
}
`
  },
  {
    id: 'overvolt',
    name: 'Перегрузка: 9 В на модуль, рассчитанный на 5 В',
    autorun: true,
    schematic: {
      parts: [
        { id: 'g1', type: 'battery9', x: -140, y: 40, props: { voltage: 9 } },
        { id: 'd1', type: 'dht11', x: 60, y: -30, props: {} },
        { id: 'o1', type: 'multimeter', x: 60, y: 110, props: {} },
      ],
      wires: [
        wire('g1', '+', 'd1', 'VCC'), wire('d1', 'GND', 'g1', '−'),
        wire('o1', 'VΩ', 'd1', 'VCC'), wire('o1', 'COM', 'g1', '−'),
      ],
    },
    code: `// Напряжение выше паспортного — деталь сгорает.
// У DHT11 предел 5,5 В, а мы подали 9 В от батарейки.
// Смотрите монитор порта: симулятор посчитает, когда деталь перегреется,
// и заменит её кнопкой «Сброс».

void setup() {
  Serial.begin(9600);
  Serial.println("9 В на модуль 5 В — так делать нельзя");
}

void loop() {
  delay(1000);
}
`,
  },
  {
    id: 'short',
    name: 'Авария: короткое замыкание — провод 5 В на GND',
    autorun: true,
    schematic: {
      parts: [board()],
      wires: [wire('b1', '5V', 'b1', 'GND')],
    },
    code: `// Классическая авария на макетке: провод из шины 5 В прямо в землю.
// Току некуда деваться, кроме как идти через предохранитель платы.
// Симулятор проверит монтаж и сожжёт плату за 0,15 с — в мониторе порта
// будет написано, что случилось. Кнопка «Сброс» поставит новую плату.
//
// Другие аварии, которые ловит симулятор:
//   • перевёрнутый электролит — «бах» (плюс должен быть на выводе «+»);
//   • модуль с перепутанным питанием (VCC на землю, GND на 5 В);
//   • плюс источника на VIN, а минус на GND — переполюсовка питания.

void setup() {
  Serial.begin(9600);
  Serial.println(\"5 В на земле — короткое замыкание\");
}

void loop() {
  delay(1000);
}
`,
  },

  {
    id: 'usb-uno-pi',
    name: 'USB: Arduino и Raspberry Pi 5 обмениваются данными',
    autorun: true,
    schematic: {
      parts: [
        board('uno', 10, -160, 'b1'),
        { id: 'rv1', type: 'pot', x: -230, y: 40, props: {} },
        board('rpi5', 10, 200, 'b2'),
        { id: 'x1', type: 'usbcable', x: 160, y: 20, props: {} },
      ],
      wires: [
        wire('b1', 'USB', 'x1', 'A'),
        wire('x1', 'B', 'b2', 'USB'),
        wire('rv1', 'W', 'b1', 'A0'),
        wire('rv1', 'A', 'b1', '5V'),
        wire('rv1', 'B', 'b1', 'GND'),
      ],
    },
    code: `// Arduino меряет напряжение на A0 и отправляет его в USB.
// Всё, что уходит в Serial, на второй плате выглядит как данные,
// которые пришли с /dev/ttyACM0 — как у настоящей Arduino.

void setup() {
  Serial.begin(9600);
  Serial.println("Uno готова, шлю показания A0");
}

void loop() {
  int v = analogRead(A0);
  Serial.print("A0=");
  Serial.println(v);
  delay(500);
}
`,
    extraCode: {
      b2: `# Raspberry Pi 5 читает Arduino, воткнутую в USB-порт.
# На настоящей малине Arduino появится как /dev/ttyACM0 (или ttyUSB0).
import serial, time

port = serial.Serial('/dev/ttyACM0', 9600)

while True:
    line = port.readline()
    if line:
        print("от Arduino:", line.strip())
    time.sleep(0.2)
`,
    },
  },

  {
    id: 'rpi5-led',
    name: 'Raspberry Pi 5: светодиод на GPIO14',
    autorun: true,
    schematic: {
      parts: [
        board('rpi5', 0, 0, 'b1'),
        { id: 'r1', type: 'resistor', x: -10, y: 190, props: { value: 220 } },
        { id: 'd1', type: 'led', x: 130, y: 190, props: { color: '#3fd07a' } },
      ],
      wires: [
        wire('b1', 'GPIO14', 'r1', '1'),
        wire('r1', '2', 'd1', 'A'),
        wire('d1', 'K', 'b1', 'GND'),
      ],
    },
    code: `# Raspberry Pi 5: мигаем светодиодом на GPIO14 — это 8-й контакт гребёнки (TXD).
# Логика у Pi 3,3 В, с вывода можно взять не больше 16 мА, поэтому резистор 220 Ом.
# Всё как на настоящей плате: MicroPython, модуль machine, time.sleep.

from machine import Pin
import time

led = Pin(14, Pin.OUT)
count = 0

while True:
    led.value(1)
    time.sleep(0.4)
    led.value(0)
    time.sleep(0.4)
    count += 1
    if count % 5 == 0:
        print("миганий:", count)
`,
  },
  {
    id: 'two-leds',
    name: 'Два светодиода мигают по очереди',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'r1', type: 'resistor', x: -150, y: -180, props: { value: 220 } },
        { id: 'r2', type: 'resistor', x: 40, y: -180, props: { value: 220 } },
        { id: 'l1', type: 'led', x: -150, y: -70, props: { color: '#ff5544' } },
        { id: 'l2', type: 'led', x: 40, y: -70, props: { color: '#3fd07a' } },
      ],
      wires: [
        wire('b1', 'D9', 'r1', '1'), wire('r1', '2', 'l1', 'A'), wire('l1', 'K', 'b1', 'GND2'),
        wire('b1', 'D10', 'r2', '1'), wire('r2', '2', 'l2', 'A'), wire('l2', 'K', 'b1', 'GND'),
      ],
    },
    code: `// Два светодиода на D9 и D10 мигают по очереди — «перекрёсток».
// Каждому светодиоду нужен свой резистор: 220 Ом.

void setup() {
  pinMode(9, OUTPUT);
  pinMode(10, OUTPUT);
}

void loop() {
  digitalWrite(9, HIGH);
  digitalWrite(10, LOW);
  delay(400);

  digitalWrite(9, LOW);
  digitalWrite(10, HIGH);
  delay(400);
}
`,
  },

  {
    id: 'button-toggle',
    name: 'Кнопка-переключатель: нажал — включил',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'sw1', type: 'button', x: -170, y: -170, props: {} },
        { id: 'r1', type: 'resistor', x: -40, y: -170, props: { value: 220 } },
        { id: 'l1', type: 'led', x: -40, y: -70, props: { color: '#3fd07a' } },
      ],
      wires: [
        wire('b1', 'D2', 'sw1', '1'), wire('sw1', '2', 'b1', 'GND2'),
        wire('b1', 'D9', 'r1', '1'), wire('r1', '2', 'l1', 'A'), wire('l1', 'K', 'b1', 'GND2'),
      ],
    },
    code: `// Одно нажатие включает светодиод, второе — выключает.
// Состояние храним в переменной, а «дребезг» гасим паузой 30 мс.

int state = HIGH;      // с чего начинаем
int last = HIGH;       // что было на выводе в прошлый раз

void setup() {
  pinMode(2, INPUT_PULLUP);
  pinMode(9, OUTPUT);
  digitalWrite(9, state);
  Serial.begin(9600);
  Serial.println("нажмите кнопку");
}

void loop() {
  int now = digitalRead(2);
  if (last == HIGH && now == LOW) {      // поймали момент нажатия
    state = !state;
    digitalWrite(9, state);
    Serial.println(state ? "включено" : "выключено");
  }
  last = now;
  delay(30);
}
`,
  },

  {
    id: 'fade',
    name: 'ШИМ: плавное затухание светодиода',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'r1', type: 'resistor', x: 30, y: -180, props: { value: 220 } },
        { id: 'l1', type: 'led', x: 30, y: -70, props: { color: '#ffd23f' } },
      ],
      wires: [wire('b1', 'D9', 'r1', '1'), wire('r1', '2', 'l1', 'A'), wire('l1', 'K', 'b1', 'GND2')],
    },
    code: `// ШИМ (analogWrite) — это быстрое включение-выключение вывода.
// Меняем скважность от 0 до 255 и обратно: светодиод «дышит».

int brightness = 0;
int step = 5;

void setup() {
  pinMode(9, OUTPUT);
}

void loop() {
  analogWrite(9, brightness);
  brightness = brightness + step;
  if (brightness >= 255) step = -5;
  if (brightness <= 0) step = 5;
  delay(20);
}
`,
  },

  {
    id: 'ldr-nightlight',
    name: 'Фоторезистор: ночник включается в темноте',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'ldr1', type: 'ldr', x: -200, y: -180, props: { light: 0.3 } },
        { id: 'r1', type: 'resistor', x: -200, y: -60, props: { value: 10000 } },
        { id: 'r2', type: 'resistor', x: 60, y: -180, props: { value: 220 } },
        { id: 'l1', type: 'led', x: 60, y: -70, props: { color: '#ffd23f' } },
      ],
      wires: [
        wire('b1', '5V2', 'ldr1', '1'), wire('ldr1', '2', 'b1', 'A0'), wire('b1', 'A0', 'r1', '1'),
        wire('r1', '2', 'b1', 'GND2'),
        wire('b1', 'D9', 'r2', '1'), wire('r2', '2', 'l1', 'A'), wire('l1', 'K', 'b1', 'GND'),
      ],
    },
    code: `// Делитель напряжения: фоторезистор сверху, резистор 10 кОм снизу.
// Чем темнее — тем больше сопротивление фоторезистора и меньше напряжение на A0.

void setup() {
  pinMode(9, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  int light = analogRead(A0);          // 0 — темно, 1023 — ярко
  int level = map(light, 0, 1023, 255, 0);   // в темноте светим сильнее
  analogWrite(9, constrain(level, 0, 255));
  Serial.print("свет=");
  Serial.println(light);
  delay(300);
}
`,
  },

  {
    id: 'buzzer-button',
    name: 'Зуммер: пищалка по кнопке',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'sw1', type: 'button', x: -190, y: -170, props: {} },
        { id: 'bz1', type: 'buzzer', x: 90, y: -150, props: {} },
      ],
      wires: [
        wire('b1', 'D2', 'sw1', '1'), wire('sw1', '2', 'b1', 'GND2'),
        wire('b1', 'D8', 'bz1', '1'), wire('bz1', '2', 'b1', 'GND'),
      ],
    },
    code: `// Пока кнопка нажата — зуммер пищит на 880 Гц (нота «ля» второй октавы).
// tone() работает на любом цифровом выводе.

void setup() {
  pinMode(2, INPUT_PULLUP);
  pinMode(8, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  if (digitalRead(2) == LOW) {
    tone(8, 880);
    Serial.println("пищим");
  } else {
    noTone(8);
  }
  delay(100);
}
`,
  },

  {
    id: 'transistor-motor',
    name: 'Транзистор-ключ: кнопка управляет моторчиком',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'sw1', type: 'button', x: -210, y: -170, props: {} },
        { id: 'r1', type: 'resistor', x: 40, y: -150, props: { value: 1000 } },
        { id: 'vt1', type: 'npn', x: 40, y: 20, props: {} },
        { id: 'm1', type: 'dcmotor', x: -150, y: 60, props: {} },
      ],
      wires: [
        wire('b1', 'D2', 'sw1', '1'), wire('sw1', '2', 'b1', 'GND2'),
        wire('b1', 'D9', 'r1', '1'), wire('r1', '2', 'vt1', 'B'),
        wire('vt1', 'E', 'b1', 'GND2'),
        wire('b1', '5V2', 'm1', 'M+'), wire('m1', 'M-', 'vt1', 'C'),
      ],
    },
    code: `// Моторчик нельзя подключать к выводу напрямую: он берёт больше 100 мА.
// Вывод управляет базой транзистора, а ток мотора идёт от 5 В через ключ.

void setup() {
  pinMode(2, INPUT_PULLUP);
  pinMode(9, OUTPUT);
  Serial.begin(9600);
}

void loop() {
  bool pressed = digitalRead(2) == LOW;
  digitalWrite(9, pressed ? HIGH : LOW);
  if (pressed) Serial.println("мотор крутится");
  delay(200);
}
`,
  },

  {
    id: 'for-loop',
    name: 'Цикл for: бегущий огонь на трёх светодиодах',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'r1', type: 'resistor', x: -170, y: -180, props: { value: 220 } },
        { id: 'r2', type: 'resistor', x: -40, y: -180, props: { value: 220 } },
        { id: 'r3', type: 'resistor', x: 90, y: -180, props: { value: 220 } },
        { id: 'l1', type: 'led', x: -170, y: -70, props: { color: '#ff5544' } },
        { id: 'l2', type: 'led', x: -40, y: -70, props: { color: '#ffd23f' } },
        { id: 'l3', type: 'led', x: 90, y: -70, props: { color: '#3fd07a' } },
      ],
      wires: [
        wire('b1', 'D9', 'r1', '1'), wire('r1', '2', 'l1', 'A'), wire('l1', 'K', 'b1', 'GND2'),
        wire('b1', 'D10', 'r2', '1'), wire('r2', '2', 'l2', 'A'), wire('l2', 'K', 'b1', 'GND2'),
        wire('b1', 'D11', 'r3', '1'), wire('r3', '2', 'l3', 'A'), wire('l3', 'K', 'b1', 'GND2'),
      ],
    },
    code: `// Массив выводов + цикл for: три строки кода вместо девяти.
// Так делают бегущий огонь, гирлянды и светодиодные матрицы.

const int PINS[] = {9, 10, 11};
const int COUNT = 3;

void setup() {
  for (int i = 0; i < COUNT; i++) {
    pinMode(PINS[i], OUTPUT);
  }
  Serial.begin(9600);
  Serial.println("бегущий огонь");
}

void loop() {
  for (int i = 0; i < COUNT; i++) {
    digitalWrite(PINS[i], HIGH);
    delay(150);
    digitalWrite(PINS[i], LOW);
  }
}
`,
  },

  {
    id: 'array-pattern',
    name: 'Массив и биты: узор из трёх светодиодов',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'r1', type: 'resistor', x: -170, y: -180, props: { value: 220 } },
        { id: 'r2', type: 'resistor', x: -40, y: -180, props: { value: 220 } },
        { id: 'r3', type: 'resistor', x: 90, y: -180, props: { value: 220 } },
        { id: 'l1', type: 'led', x: -170, y: -70, props: { color: '#ff5544' } },
        { id: 'l2', type: 'led', x: -40, y: -70, props: { color: '#ffd23f' } },
        { id: 'l3', type: 'led', x: 90, y: -70, props: { color: '#3fd07a' } },
      ],
      wires: [
        wire('b1', 'D9', 'r1', '1'), wire('r1', '2', 'l1', 'A'), wire('l1', 'K', 'b1', 'GND2'),
        wire('b1', 'D10', 'r2', '1'), wire('r2', '2', 'l2', 'A'), wire('l2', 'K', 'b1', 'GND2'),
        wire('b1', 'D11', 'r3', '1'), wire('r3', '2', 'l3', 'A'), wire('l3', 'K', 'b1', 'GND2'),
      ],
    },
    code: `// Узор храним числом: каждый бит — свой светодиод.
// 0b001 — горит первый, 0b010 — второй, 0b111 — все три.

const int PINS[] = {9, 10, 11};
const int COUNT = 3;
const int PATTERN[] = {0b001, 0b010, 0b100, 0b111, 0b000};
const int STEPS = 5;

void setup() {
  for (int i = 0; i < COUNT; i++) pinMode(PINS[i], OUTPUT);
  Serial.begin(9600);
}

void loop() {
  for (int s = 0; s < STEPS; s++) {
    for (int i = 0; i < COUNT; i++) {
      int bit = (PATTERN[s] >> i) & 1;
      digitalWrite(PINS[i], bit);
    }
    Serial.println(PATTERN[s]);
    delay(300);
  }
}
`,
  },

  {
    id: 'functions',
    name: 'Своя функция: blinkPin()',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'r1', type: 'resistor', x: -150, y: -180, props: { value: 220 } },
        { id: 'r2', type: 'resistor', x: 40, y: -180, props: { value: 220 } },
        { id: 'l1', type: 'led', x: -150, y: -70, props: { color: '#ff5544' } },
        { id: 'l2', type: 'led', x: 40, y: -70, props: { color: '#3fd07a' } },
      ],
      wires: [
        wire('b1', 'D9', 'r1', '1'), wire('r1', '2', 'l1', 'A'), wire('l1', 'K', 'b1', 'GND2'),
        wire('b1', 'D10', 'r2', '1'), wire('r2', '2', 'l2', 'A'), wire('l2', 'K', 'b1', 'GND'),
      ],
    },
    code: `// Своя функция прячет повторяющийся код. blinkPin(9, 100) — быстро,
// blinkPin(10, 600) — медленно. Один и тот же код, разные параметры.

void blinkPin(int pin, int ms) {
  digitalWrite(pin, HIGH);
  delay(ms);
  digitalWrite(pin, LOW);
  delay(ms);
}

void setup() {
  pinMode(9, OUTPUT);
  pinMode(10, OUTPUT);
  Serial.begin(9600);
  Serial.println("два ритма");
}

void loop() {
  blinkPin(9, 100);
  blinkPin(10, 600);
}
`,
  },

  {
    id: 'switch-menu',
    name: 'switch/case: команды из монитора порта',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'r1', type: 'resistor', x: -170, y: -180, props: { value: 220 } },
        { id: 'r2', type: 'resistor', x: -40, y: -180, props: { value: 220 } },
        { id: 'r3', type: 'resistor', x: 90, y: -180, props: { value: 220 } },
        { id: 'd1', type: 'rgbled', x: 10, y: -60, props: {} },
      ],
      wires: [
        wire('b1', 'D9', 'r1', '1'), wire('r1', '2', 'd1', 'R'),
        wire('b1', 'D10', 'r2', '1'), wire('r2', '2', 'd1', 'G'),
        wire('b1', 'D11', 'r3', '1'), wire('r3', '2', 'd1', 'B'),
        wire('d1', 'K', 'b1', 'GND2'),
      ],
    },
    code: `// Напишите в монитор порта одну букву и нажмите Enter:
//   r — красный, g — зелёный, b — синий, x — погасить.

void setup() {
  pinMode(9, OUTPUT);
  pinMode(10, OUTPUT);
  pinMode(11, OUTPUT);
  Serial.begin(9600);
  Serial.println("r/g/b — цвет, x — погасить");
}

void loop() {
  if (Serial.available() == 0) return;
  char c = Serial.read();
  if (c == '\\n' || c == '\\r') return;      // перевод строки — не команда
  switch (c) {
    case 'r':
      digitalWrite(9, HIGH); digitalWrite(10, LOW); digitalWrite(11, LOW);
      Serial.println("красный");
      break;
    case 'g':
      digitalWrite(9, LOW); digitalWrite(10, HIGH); digitalWrite(11, LOW);
      Serial.println("зелёный");
      break;
    case 'b':
      digitalWrite(9, LOW); digitalWrite(10, LOW); digitalWrite(11, HIGH);
      Serial.println("синий");
      break;
    case 'x':
      digitalWrite(9, LOW); digitalWrite(10, LOW); digitalWrite(11, LOW);
      Serial.println("погашено");
      break;
    default:
      Serial.println("не понимаю: r, g, b или x");
  }
  delay(20);
}
`,
  },

  {
    id: 'serial-echo',
    name: 'Serial: эхо — плата повторяет введённое',
    autorun: true,
    schematic: { parts: [board()], wires: [] },
    code: `// Что бы вы ни написали в монитор порта, плата повторит это с приставкой.
// readStringUntil ждёт перевод строки — так удобнее, чем читать по байту.

void setup() {
  Serial.begin(9600);
  Serial.println("напишите что-нибудь — я повторю");
}

void loop() {
  if (Serial.available() > 0) {
    String line = Serial.readStringUntil('\\n');
    Serial.println("эхо: " + line);
  }
  delay(20);
}
`,
  },

  {
    id: 'string-cmd',
    name: 'String: разбор команды «LED 9 1»',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'r1', type: 'resistor', x: -150, y: -180, props: { value: 220 } },
        { id: 'r2', type: 'resistor', x: 40, y: -180, props: { value: 220 } },
        { id: 'l1', type: 'led', x: -150, y: -70, props: { color: '#ff5544' } },
        { id: 'l2', type: 'led', x: 40, y: -70, props: { color: '#3fd07a' } },
      ],
      wires: [
        wire('b1', 'D9', 'r1', '1'), wire('r1', '2', 'l1', 'A'), wire('l1', 'K', 'b1', 'GND2'),
        wire('b1', 'D10', 'r2', '1'), wire('r2', '2', 'l2', 'A'), wire('l2', 'K', 'b1', 'GND'),
      ],
    },
    code: `// Команда из трёх частей: «LED 9 1» — включить светодиод на D9.
// String умеет substring, indexOf и toInt — этого хватает для разбора.

void setup() {
  Serial.begin(9600);
  pinMode(9, OUTPUT);
  pinMode(10, OUTPUT);
  Serial.println("формат команды: LED 9 1");
}

void loop() {
  if (Serial.available() == 0) return;
  String cmd = Serial.readStringUntil('\\n');
  int p1 = cmd.indexOf(' ');
  int p2 = cmd.indexOf(' ', p1 + 1);
  if (p1 < 0 || p2 < 0) {
    Serial.println("формат: LED 9 1");
    return;
  }
  String what = cmd.substring(0, p1);
  int pin = cmd.substring(p1 + 1, p2).toInt();
  int level = cmd.substring(p2 + 1).toInt();
  if (what == "LED") {
    pinMode(pin, OUTPUT);
    digitalWrite(pin, level);
    Serial.print("вывод ");
    Serial.print(pin);
    Serial.println(level ? " включён" : " выключен");
  } else {
    Serial.println("не знаю такой команды");
  }
}
`,
  },

  {
    id: 'random-dice',
    name: 'Случайные числа: электронный кубик',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'r1', type: 'resistor', x: -170, y: -180, props: { value: 220 } },
        { id: 'r2', type: 'resistor', x: -110, y: -180, props: { value: 220 } },
        { id: 'r3', type: 'resistor', x: -50, y: -180, props: { value: 220 } },
        { id: 'r4', type: 'resistor', x: 10, y: -180, props: { value: 220 } },
        { id: 'r5', type: 'resistor', x: 70, y: -180, props: { value: 220 } },
        { id: 'r6', type: 'resistor', x: 130, y: -180, props: { value: 220 } },
        { id: 'r7', type: 'resistor', x: 190, y: -180, props: { value: 220 } },
        { id: 'hg1', type: 'seg7', x: 10, y: 60, props: {} },
      ],
      wires: [
        wire('b1', 'D2', 'r1', '1'), wire('r1', '2', 'hg1', 'A'),
        wire('b1', 'D3', 'r2', '1'), wire('r2', '2', 'hg1', 'B'),
        wire('b1', 'D4', 'r3', '1'), wire('r3', '2', 'hg1', 'C'),
        wire('b1', 'D5', 'r4', '1'), wire('r4', '2', 'hg1', 'D'),
        wire('b1', 'D6', 'r5', '1'), wire('r5', '2', 'hg1', 'E'),
        wire('b1', 'D7', 'r6', '1'), wire('r6', '2', 'hg1', 'F'),
        wire('b1', 'D8', 'r7', '1'), wire('r7', '2', 'hg1', 'G'),
        wire('hg1', 'COM', 'b1', 'GND2'),
      ],
    },
    code: `// Кубик: random(1, 7) даёт 1…6. Семь сегментов — семь бит маски:
// старший бит — сегмент A, младший — G.

const int SEG[] = {2, 3, 4, 5, 6, 7, 8};
const int DIGITS[] = {0b1111110, 0b0110000, 0b1101101, 0b1111001,
                      0b0110011, 0b1011011, 0b1011111, 0b1110000,
                      0b1111111, 0b1111011};

void showDigit(int d) {
  for (int i = 0; i < 7; i++) {
    digitalWrite(SEG[i], (DIGITS[d] >> (6 - i)) & 1);
  }
}

void setup() {
  for (int i = 0; i < 7; i++) pinMode(SEG[i], OUTPUT);
  randomSeed(analogRead(A0));
  Serial.begin(9600);
  Serial.println("бросаем кубик");
}

void loop() {
  int d = random(1, 7);
  showDigit(d);
  Serial.print("выпало ");
  Serial.println(d);
  delay(700);
}
`,
  },

  {
    id: 'millis-blink',
    name: 'millis() вместо delay: мигаем, не тормозя программу',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'r1', type: 'resistor', x: 40, y: -180, props: { value: 220 } },
        { id: 'l1', type: 'led', x: 40, y: -70, props: { color: '#ff5544' } },
      ],
      wires: [wire('b1', 'D9', 'r1', '1'), wire('r1', '2', 'l1', 'A'), wire('l1', 'K', 'b1', 'GND2')],
    },
    code: `// delay() останавливает всю программу. millis() считает миллисекунды
// с запуска и позволяет делать несколько дел «одновременно».

const int LED = 9;
unsigned long previous = 0;
bool on = false;

void setup() {
  pinMode(LED, OUTPUT);
  pinMode(2, INPUT_PULLUP);
  Serial.begin(9600);
  Serial.println("мигаем без delay");
}

void loop() {
  unsigned long now = millis();
  if (now - previous >= 500) {
    previous = now;
    on = !on;
    digitalWrite(LED, on);
    Serial.print("миг, светодиод ");
    Serial.println(on ? "горит" : "погас");
  }
}
`,
  },

  {
    id: 'servo-pot',
    name: 'Серво по потенциометру: руль на A0',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'rv1', type: 'pot', x: -200, y: -120, props: { value: 0.5 } },
        { id: 'srv', type: 'servo', x: 120, y: -140, props: {} },
      ],
      wires: [
        wire('b1', '5V2', 'rv1', 'A'), wire('b1', 'GND2', 'rv1', 'B'), wire('rv1', 'W', 'b1', 'A0'),
        wire('b1', 'D9', 'srv', 'PWM'), wire('b1', '5V2', 'srv', 'VCC'), wire('b1', 'GND2', 'srv', 'GND'),
      ],
    },
    code: `// Потенциометр задаёт угол: analogRead даёт 0…1023, а серво понимает 0…180°.
// map() пересчитывает одно в другое.

#include <Servo.h>

Servo srv;

void setup() {
  srv.attach(9);
  Serial.begin(9600);
}

void loop() {
  int raw = analogRead(A0);
  int angle = map(raw, 0, 1023, 0, 180);
  srv.write(angle);
  Serial.println(angle);
  delay(120);
}
`,
  },


  // ------------------------------------------- датчики для метеостанции ----
  {
    id: 'mpu-tilt',
    name: 'MPU-6050: наклон и гироскоп',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'mpu', type: 'mpu6050', x: 210, y: -170, props: { tilt: 0 } },
      ],
      wires: [
        wire('b1', '5V2', 'mpu', 'VCC'), wire('b1', 'GND2', 'mpu', 'GND'),
        wire('b1', 'A4', 'mpu', 'SDA'), wire('b1', 'A5', 'mpu', 'SCL'),
      ],
    },
    code: `// MPU-6050 — акселерометр, гироскоп и термометр на одной шине I2C.
// Два ползунка под датчиком: «наклон» — гравитация по осям, «тряска» — гироскоп.

#include <Wire.h>
#include <Adafruit_MPU6050.h>

Adafruit_MPU6050 mpu;

void setup() {
  Serial.begin(9600);
  Wire.begin();
  if (!mpu.begin()) {
    Serial.println("MPU-6050 не найден: SDA на A4, SCL на A5, питание 5 В");
  } else {
    Serial.println("MPU-6050 на связи");
  }
}

void loop() {
  mpu.readSensor();
  Serial.print("наклон ");
  Serial.print(round(mpu.pitch()));
  Serial.print(" град | aZ ");
  Serial.print(mpu.accelZ());
  Serial.print(" g | гироскоп Z ");
  Serial.print(round(mpu.gyroZ()));
  Serial.println(" град/с");
  delay(400);
}
`,
  },

  {
    id: 'bmp-altimeter',
    name: 'BMP280: барометр, давление и высота',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'bmp', type: 'bmp280', x: 210, y: -170, props: { pressure: 1013, temp: 24 } },
        { id: 'lcd', type: 'lcd1602', x: 0, y: 250, props: {} },
      ],
      wires: [
        wire('b1', '5V2', 'bmp', 'VCC'), wire('b1', 'GND2', 'bmp', 'GND'),
        wire('b1', 'A4', 'bmp', 'SDA'), wire('b1', 'A5', 'bmp', 'SCL'),
        wire('b1', '5V2', 'lcd', 'VCC'), wire('b1', 'GND2', 'lcd', 'GND'),
        wire('b1', 'A4', 'lcd', 'SDA'), wire('b1', 'A5', 'lcd', 'SCL'),
      ],
    },
    code: `// Два устройства на одной шине I2C: барометр BMP280 и экран LCD 1602.
// Поднимайте давление ползунком под датчиком — высота считается по формуле.

#include <Wire.h>
#include <Adafruit_BMP280.h>
#include <LiquidCrystal_I2C.h>

Adafruit_BMP280 bmp;
LiquidCrystal_I2C lcd(0x27, 16, 2);

void setup() {
  Serial.begin(9600);
  Wire.begin();
  lcd.init();
  lcd.backlight();
  if (!bmp.begin()) Serial.println("BMP280 не найден");
  Serial.println("Барометр BMP280: ползунок меняет давление");
}

void loop() {
  int hPa = round(bmp.readPressure() / 100);
  int alt = round(bmp.readAltitude(1013));     // высота относительно давления на уровне моря
  lcd.clear();
  lcd.setCursor(0, 0);
  lcd.print("P ");
  lcd.print(hPa);
  lcd.print(" hPa");
  lcd.setCursor(0, 1);
  lcd.print("T ");
  lcd.print(round(bmp.readTemperature()));
  lcd.print(" C");
  Serial.print(hPa);
  Serial.print(" гПа, ");
  Serial.print(round(bmp.readTemperature()));
  Serial.print(" C, высота ");
  Serial.print(alt);
  Serial.println(" м");
  delay(500);
}
`,
  },

  {
    id: 'ds18b20-thermo',
    name: 'DS18B20: термометр на 1-Wire',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 't1', type: 'ds18b20', x: 180, y: -180, props: { temp: 24 } },
        { id: 'l1', type: 'led', x: -70, y: -190, props: { color: '#ff5544' } },
        { id: 'r1', type: 'resistor', x: -170, y: -190, props: { value: 220 } },
      ],
      wires: [
        wire('b1', '5V2', 't1', 'VCC'), wire('b1', 'GND2', 't1', 'GND'), wire('b1', 'D2', 't1', 'DATA'),
        wire('b1', 'D9', 'l1', 'A'), wire('l1', 'K', 'r1', '1'), wire('r1', '2', 'b1', 'GND2'),
      ],
    },
    code: `// DS18B20 — цифровой термометр: данные идут по одному проводу (1-Wire).
// Двигайте ползунок под датчиком: выше 25 °C загорается светодиод.

#include <OneWire.h>
#include <DallasTemperature.h>

OneWire wire(2);                       // шина 1-Wire на D2
DallasTemperature sensors(&wire);

const int LED = 9;

void setup() {
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
  sensors.begin();
  Serial.print("Датчиков на шине: ");
  Serial.println(sensors.getDeviceCount());
}

void loop() {
  sensors.requestTemperatures();
  float t = sensors.getTempCByIndex(0);
  Serial.print("T = ");
  Serial.print(t);
  Serial.println(" C");
  if (t > 25) digitalWrite(LED, HIGH);
  else digitalWrite(LED, LOW);
  delay(500);
}
`,
  },

  {
    id: 'bh1750-lux',
    name: 'BH1750: люксметр на OLED',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'lx', type: 'bh1750', x: 200, y: -175, props: { lux: 300 } },
        { id: 'oled', type: 'oled', x: 0, y: 230, props: {} },
      ],
      wires: [
        wire('b1', '5V2', 'lx', 'VCC'), wire('b1', 'GND2', 'lx', 'GND'),
        wire('b1', 'A4', 'lx', 'SDA'), wire('b1', 'A5', 'lx', 'SCL'),
        wire('b1', '5V2', 'oled', 'VCC'), wire('b1', 'GND2', 'oled', 'GND'),
        wire('b1', 'A4', 'oled', 'SDA'), wire('b1', 'A5', 'oled', 'SCL'),
      ],
    },
    code: `// BH1750 меряет освещённость в люксах. Утром в классе — 300 лк,
// у окна — 1000, на улице в пасмурный день — 5000.
// Ползунок под датчиком меняет свет.

#include <Wire.h>
#include <BH1750.h>
#include <Adafruit_SSD1306.h>

BH1750 lightMeter;
Adafruit_SSD1306 display(128, 64);

void setup() {
  Serial.begin(9600);
  Wire.begin();
  lightMeter.begin();
  display.begin();
  display.clearDisplay();
  display.display();
  Serial.println("Люксметр BH1750 запущен");
}

void loop() {
  int lux = round(lightMeter.readLightLevel());
  display.clearDisplay();
  display.setTextSize(1);
  display.setCursor(0, 0);
  display.print("Освещённость:");
  display.setTextSize(2);
  display.setCursor(0, 16);
  display.print(lux);
  display.print(" lx");
  display.display();
  Serial.print("свет ");
  Serial.print(lux);
  Serial.print(" лк | ");
  if (lux < 100) Serial.println("темно");
  else if (lux < 1000) Serial.println("норма");
  else Serial.println("ярко");
  delay(500);
}
`,
  },

  {
    id: 'mq2-gas',
    name: 'MQ-2: датчик газа и дыма',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'gas', type: 'mq2', x: 190, y: -175, props: { value: 0 } },
        { id: 'bz1', type: 'buzzer', x: -150, y: -170, props: {} },
        { id: 'l1', type: 'led', x: -40, y: -190, props: { color: '#ff5544' } },
        { id: 'r1', type: 'resistor', x: -110, y: -240, props: { value: 220 } },
      ],
      wires: [
        wire('b1', '5V2', 'gas', 'VCC'), wire('b1', 'GND2', 'gas', 'GND'),
        wire('b1', 'A0', 'gas', 'AO'), wire('b1', 'D3', 'gas', 'DO'),
        wire('b1', 'D8', 'bz1', '1'), wire('bz1', '2', 'b1', 'GND2'),
        wire('b1', 'D9', 'l1', 'A'), wire('l1', 'K', 'r1', '1'), wire('r1', '2', 'b1', 'GND2'),
      ],
    },
    code: `// MQ-2 чувствует дым, метан, пропан и водород. Модуль отдаёт и аналоговый
// уровень (AO), и готовый «есть газ» (DO) — его и читаем.
// Ползунок под датчиком «пускает газ».

const int GAS_AO = A0;
const int GAS_DO = 3;
const int BUZZER = 8;
const int LED = 9;

void setup() {
  pinMode(GAS_DO, INPUT);
  pinMode(BUZZER, OUTPUT);
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
  Serial.println("Газоанализатор MQ-2 включён");
}

void loop() {
  int level = analogRead(GAS_AO);
  Serial.print("уровень газа ");
  Serial.print(level);
  if (digitalRead(GAS_DO) == HIGH) {
    Serial.println(" — ГАЗ! сирена");
    digitalWrite(LED, HIGH);
    tone(BUZZER, 1200);
  } else {
    Serial.println(" — чисто");
    digitalWrite(LED, LOW);
    noTone(BUZZER);
  }
  delay(300);
}
`,
  },

  {
    id: 'soil-watering',
    name: 'Влажность почвы: пора поливать',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'sm', type: 'soil', x: 190, y: -185, props: { value: 0.4 } },
        { id: 'l1', type: 'led', x: -60, y: -190, props: { color: '#ffd166' } },
        { id: 'r1', type: 'resistor', x: -160, y: -190, props: { value: 220 } },
      ],
      wires: [
        wire('b1', '5V2', 'sm', 'VCC'), wire('b1', 'GND2', 'sm', 'GND'), wire('b1', 'A0', 'sm', 'AO'),
        wire('b1', 'D9', 'l1', 'A'), wire('l1', 'K', 'r1', '1'), wire('r1', '2', 'b1', 'GND2'),
      ],
    },
    code: `// Датчик влажности почвы — это два щупа и делитель напряжения.
// Сухая земля даёт на AO почти всё питание, мокрая — заметно меньше.
// Ползунок под датчиком: влево — сухо, вправо — полили.

const int SOIL = A0;
const int LED = 9;
const int DRY = 700;          // порог «пора поливать»

void setup() {
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
  Serial.println("Следим за влажностью почвы");
}

void loop() {
  int raw = analogRead(SOIL);
  int percent = map(raw, 1023, 300, 0, 100);    // 1023 — сухо, 300 — мокро
  percent = constrain(percent, 0, 100);
  Serial.print("влажность ");
  Serial.print(percent);
  Serial.print(" %, датчик ");
  Serial.print(raw);
  if (raw > DRY) {
    Serial.println(" — СУХО, включите полив");
    digitalWrite(LED, HIGH);
  } else {
    Serial.println(" — норма");
    digitalWrite(LED, LOW);
  }
  delay(400);
}
`,
  },

  {
    id: 'sound-clap',
    name: 'Датчик звука: хлопок зажигает свет',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'mic', type: 'sound', x: 190, y: -170, props: { value: 0.1 } },
        { id: 'l1', type: 'led', x: -60, y: -190, props: { color: '#7ec8ff' } },
        { id: 'r1', type: 'resistor', x: -160, y: -190, props: { value: 220 } },
      ],
      wires: [
        wire('b1', '5V2', 'mic', 'VCC'), wire('b1', 'GND2', 'mic', 'GND'),
        wire('b1', 'A0', 'mic', 'AO'), wire('b1', 'D2', 'mic', 'DO'),
        wire('b1', 'D9', 'l1', 'A'), wire('l1', 'K', 'r1', '1'), wire('r1', '2', 'b1', 'GND2'),
      ],
    },
    code: `// У микрофона два выхода: AO — громкость, DO — «громче порога».
// Хлопните: ползунок под датчиком резко уходит вправо.

const int MIC_AO = A0;
const int MIC_DO = 2;
const int LED = 9;

int quiet = 0;                 // тихий фон, который измеряем в setup

void setup() {
  pinMode(MIC_DO, INPUT);
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
  quiet = analogRead(MIC_AO);
  Serial.print("Фон: ");
  Serial.println(quiet);
}

void loop() {
  int loud = analogRead(MIC_AO);
  int delta = loud - quiet;
  Serial.print("громкость ");
  Serial.print(loud);
  Serial.print(", выше фона на ");
  Serial.print(delta);
  if (digitalRead(MIC_DO) == HIGH) {
    digitalWrite(LED, HIGH);
    Serial.println(" — хлопок!");
  } else {
    digitalWrite(LED, LOW);
    Serial.println("");
  }
  delay(250);
}
`,
  },

  {
    id: 'ws2812-rainbow',
    name: 'Лента WS2812: радуга по адресам',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'ws', type: 'ws2812', x: 0, y: 250, props: {} },
      ],
      wires: [
        wire('b1', '5V2', 'ws', '5V'), wire('b1', 'GND2', 'ws', 'GND'),
        wire('b1', 'D6', 'ws', 'DIN'),
      ],
    },
    code: `// Адресная лента WS2812B: с платы идёт ОДИН провод данных,
// а цвет у каждого светодиода свой — он задаётся по номеру.
// Питание: 5 В и GND. Вход DIN — на цифровой вывод D6.

#include <Adafruit_NeoPixel.h>

#define LEDS 8
#define PIN 6

Adafruit_NeoPixel strip(LEDS, PIN, NEO_GRB + NEO_KHZ800);

int step = 0;

void setup() {
  strip.begin();
  strip.setBrightness(120);     // 0…255 — общая яркость ленты
  strip.show();                 // без show() на ленте ничего не меняется
  Serial.begin(9600);
  Serial.println("Лента на 8 светодиодов готова");
}

void loop() {
  for (int i = 0; i < LEDS; i++) {
    int hue = (i * 24 + step) % 192;      // у соседей разный оттенок
    strip.setPixelColor(i, hueColor(hue));
  }
  strip.show();
  step = (step + 6) % 192;
  delay(60);
}

// Плавный переход красный → зелёный → синий → красный
int hueColor(int h) {
  if (h < 64) return strip.Color(255 - h * 4, h * 4, 0);
  if (h < 128) return strip.Color(0, 255 - (h - 64) * 4, (h - 64) * 4);
  return strip.Color((h - 128) * 4, 0, 255 - (h - 128) * 4);
}
`,
  },

  {
    id: 'ws2812-matrix',
    name: 'Матрица WS2812 8×8: бегущая волна',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'mx', type: 'ws2812m', x: 0, y: 260, props: {} },
      ],
      wires: [
        wire('b1', '5V2', 'mx', '5V'), wire('b1', 'GND2', 'mx', 'GND'),
        wire('b1', 'D6', 'mx', 'DIN'),
      ],
    },
    code: `// Матрица WS2812 8×8 — это 64 адресных светодиода в одной цепочке.
// Номер светодиода считается так: номер = строка * 8 + столбец.
// Внимание: 64 светодиода на полной яркости — это почти 4 А,
// поэтому яркость держим небольшой, а лучше питать матрицу отдельно.

#include <Adafruit_NeoPixel.h>

Adafruit_NeoPixel matrix(64, 6, NEO_GRB + NEO_KHZ800);

int step = 0;

void setup() {
  matrix.begin();
  matrix.setBrightness(90);
  matrix.show();
  Serial.begin(9600);
  Serial.println("Матрица 8x8: 64 светодиода");
}

void loop() {
  for (int row = 0; row < 8; row++) {
    for (int col = 0; col < 8; col++) {
      // фаза волны: у каждой диагонали своя, поэтому по матрице бежит «горб»
      int phase = (row * 2 + col * 2 + step) % 24;
      int level = phase < 12 ? phase : 24 - phase;      // 0…12
      int v = level * 21;                               // 0…252
      matrix.setPixelColor(row * 8 + col, matrix.Color(v, v / 2, 255 - v));
    }
  }
  matrix.show();
  step = (step + 2) % 24;
  delay(70);
}
`,
  },

  {
    id: 'ws2812-ring',
    name: 'Кольцо WS2812: «поворотник»',
    autorun: true,
    schematic: {
      parts: [
        board(),
        { id: 'rg', type: 'ws2812r', x: 0, y: 250, props: {} },
      ],
      wires: [
        wire('b1', '5V2', 'rg', '5V'), wire('b1', 'GND2', 'rg', 'GND'),
        wire('b1', 'D5', 'rg', 'DIN'),
      ],
    },
    code: `// Кольцо из 12 адресных светодиодов. По кольцу бежит «поворотник»:
// три светодиода подряд горят ярко, остальные — притушены.

#include <Adafruit_NeoPixel.h>

Adafruit_NeoPixel ring(12, 5, NEO_GRB + NEO_KHZ800);

int head = 0;

void setup() {
  ring.begin();
  ring.setBrightness(110);
  ring.show();
  Serial.begin(9600);
  Serial.println("Кольцо на 12 светодиодов готово");
}

void loop() {
  for (int i = 0; i < 12; i++) {
    int dist = (i - head + 12) % 12;      // насколько светодиод позади «головы»
    if (dist == 0) ring.setPixelColor(i, ring.Color(255, 120, 0));
    else if (dist == 1) ring.setPixelColor(i, ring.Color(150, 60, 0));
    else if (dist == 2) ring.setPixelColor(i, ring.Color(60, 24, 0));
    else ring.setPixelColor(i, ring.Color(0, 0, 0));
  }
  ring.show();
  head = (head + 1) % 12;
  delay(120);
}
`,
  },

  {
    id: 'ws2812-garland',
    name: 'Гирлянда: лента + кольцо + матрица на одном выводе',
    autorun: true,
    schematic: {
      parts: [
        { id: 'b1', type: 'uno', x: 0, y: 0, props: {} },
        { id: 'w1', type: 'ws2812', x: -150, y: 210, props: {} },
        { id: 'w2', type: 'ws2812r', x: 150, y: 230, props: {} },
        { id: 'w3', type: 'ws2812m', x: 0, y: 460, props: {} },
      ],
      wires: [
        { a: { compId: 'b1', pin: '5V' }, b: { compId: 'w1', pin: '5V' } },
        { a: { compId: 'b1', pin: 'GND2' }, b: { compId: 'w1', pin: 'GND' } },
        { a: { compId: 'b1', pin: 'D6' }, b: { compId: 'w1', pin: 'DIN' } },
        // данные идут от модуля к модулю: DOUT → DIN следующего
        { a: { compId: 'w1', pin: 'DOUT' }, b: { compId: 'w2', pin: 'DIN' } },
        { a: { compId: 'b1', pin: '5V' }, b: { compId: 'w2', pin: '5V' } },
        { a: { compId: 'b1', pin: 'GND2' }, b: { compId: 'w2', pin: 'GND' } },
        { a: { compId: 'w2', pin: 'DOUT' }, b: { compId: 'w3', pin: 'DIN' } },
        { a: { compId: 'b1', pin: '5V' }, b: { compId: 'w3', pin: '5V' } },
        { a: { compId: 'b1', pin: 'GND2' }, b: { compId: 'w3', pin: 'GND' } },
      ],
    },
    code: `// Гирлянда из трёх модулей на одном выводе.
// Провод данных всего один: он входит в DIN ленты, выходит из её DOUT и идёт
// на DIN кольца, а оттуда — на DIN матрицы. Для скетча это одна длинная лента:
// адреса идут подряд — 0…7 лента, 8…19 кольцо, 20…83 матрица, всего 84.

#include <Adafruit_NeoPixel.h>

const int LED_PIN = 6;
const int LEDS = 8 + 12 + 64;     // 84 адреса на три модуля

Adafruit_NeoPixel garland(LEDS, LED_PIN, NEO_GRB + NEO_KHZ800);

// Цвет по кругу: 0 — красный, 85 — зелёный, 170 — синий, 255 — снова красный
uint32_t wheel(byte pos) {
  if (pos < 85)  return garland.Color(255 - pos * 3, pos * 3, 0);
  if (pos < 170) { pos -= 85;  return garland.Color(0, 255 - pos * 3, pos * 3); }
  pos -= 170;    return garland.Color(pos * 3, 0, 255 - pos * 3);
}

void setup() {
  garland.begin();
  garland.setBrightness(60);      // 84 белых светодиода — это 5 А, так что не на полную
  garland.show();
  Serial.begin(9600);
  Serial.print("Светодиодов в гирлянде: ");
  Serial.println(garland.numPixels());
}

void loop() {
  for (int step = 0; step < 256; step += 4) {
    for (int i = 0; i < LEDS; i++) {
      garland.setPixelColor(i, wheel((i * 3 + step) & 255));
    }
    garland.show();
    delay(40);
  }
}
`,
  },

  {
    id: 'ws2812-single',
    name: 'Один адресный светодиод: цвет по кругу',
    autorun: true,
    schematic: {
      parts: [
        { id: 'b1', type: 'uno', x: 0, y: 0, props: {} },
        { id: 'w1', type: 'ws2812s', x: 0, y: 210, props: {} },
      ],
      wires: [
        { a: { compId: 'b1', pin: '5V' }, b: { compId: 'w1', pin: '5V' } },
        { a: { compId: 'b1', pin: 'GND2' }, b: { compId: 'w1', pin: 'GND' } },
        { a: { compId: 'b1', pin: 'D6' }, b: { compId: 'w1', pin: 'DIN' } },
      ],
    },
    code: `// Один адресный светодиод WS2812B.
// Внутри корпуса стоит микросхема-драйвер, поэтому скетч такой же, как для
// ленты, только светодиод в объекте один и адрес у него единственный — 0.
// Данные идут по одному проводу: с вывода D6 на DIN светодиода.

#include <Adafruit_NeoPixel.h>

const int LED_PIN = 6;

Adafruit_NeoPixel pixel(1, LED_PIN, NEO_GRB + NEO_KHZ800);

void setup() {
  Serial.begin(9600);
  pixel.begin();
  pixel.setBrightness(150);        // один белый светодиод — это 60 мА, этого хватает
  pixel.show();
  Serial.println("Один адресный светодиод готов");
}

void loop() {
  pixel.setPixelColor(0, pixel.Color(255, 0, 0));
  pixel.show();
  Serial.println("красный");
  delay(600);

  pixel.setPixelColor(0, pixel.Color(255, 140, 0));
  pixel.show();
  Serial.println("оранжевый");
  delay(600);

  pixel.setPixelColor(0, pixel.Color(0, 255, 60));
  pixel.show();
  Serial.println("зелёный");
  delay(600);

  pixel.setPixelColor(0, pixel.Color(0, 60, 255));
  pixel.show();
  Serial.println("синий");
  delay(600);
}
`,
  },

  {
    id: 'linecar-line',
    name: 'Робот-тележка «Эвольвектор»: езда по линии',
    autorun: true,
    schematic: {
      parts: [
      { id: 'b1', type: 'uno', x: 0, y: 0, props: {} },
      { id: 'da1', type: 'l298n', x: 90, y: 235, props: {} },
      { id: 'rb1', type: 'linecar', x: -40, y: 600, props: {} },
    ],
      wires: [
      { a: { compId: 'b1', pin: '5V' }, b: { compId: 'da1', pin: 'VCC' } },
      { a: { compId: 'b1', pin: 'GND2' }, b: { compId: 'da1', pin: 'GND' } },
      // ENA/ENB — на выводы ШИМ: скважность задаёт мощность мотора
      { a: { compId: 'b1', pin: 'D5' }, b: { compId: 'da1', pin: 'ENA' } },
      { a: { compId: 'b1', pin: 'D10' }, b: { compId: 'da1', pin: 'ENB' } },
      { a: { compId: 'b1', pin: 'D6' }, b: { compId: 'da1', pin: 'IN1' } },
      { a: { compId: 'b1', pin: 'D7' }, b: { compId: 'da1', pin: 'IN2' } },
      { a: { compId: 'b1', pin: 'D8' }, b: { compId: 'da1', pin: 'IN3' } },
      { a: { compId: 'b1', pin: 'D9' }, b: { compId: 'da1', pin: 'IN4' } },
      // питание тележки и датчики линии
      { a: { compId: 'b1', pin: '5V' }, b: { compId: 'rb1', pin: '5V' } },
      { a: { compId: 'b1', pin: 'GND2' }, b: { compId: 'rb1', pin: 'GND' } },
      { a: { compId: 'b1', pin: 'D2' }, b: { compId: 'rb1', pin: 'SL' } },
      { a: { compId: 'b1', pin: 'D3' }, b: { compId: 'rb1', pin: 'SR' } },
      // обмотки моторов: канал A — левое колесо, канал B — правое
      { a: { compId: 'da1', pin: 'OUT1' }, b: { compId: 'rb1', pin: 'M1+' } },
      { a: { compId: 'da1', pin: 'OUT2' }, b: { compId: 'rb1', pin: 'M1-' } },
      { a: { compId: 'da1', pin: 'OUT3' }, b: { compId: 'rb1', pin: 'M2+' } },
      { a: { compId: 'da1', pin: 'OUT4' }, b: { compId: 'rb1', pin: 'M2-' } },
    ],
    },
    code: `// Робот-тележка «Эвольвектор»: езда по линии.
// Поле с чёрной линией нарисовано вместе с тележкой; датчики линии — это два
// TCRT5000 спереди: над белым полем выход HIGH, над чёрной полосой — LOW.
// Моторы подключены через драйвер L298N (два канала: A — левое колесо, B — правое).

const int SL = 2;           // датчик линии слева
const int SR = 3;           // датчик линии справа
const int ENA = 5, IN1 = 6, IN2 = 7;   // канал A — левое колесо
const int IN3 = 8, IN4 = 9, ENB = 10;  // канал B — правое колесо
const int SPEED = 200;      // 0…255 — насколько быстро едем

void setup() {
  pinMode(SL, INPUT);
  pinMode(SR, INPUT);
  pinMode(ENA, OUTPUT); pinMode(ENB, OUTPUT);
  pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT);
  Serial.begin(9600);
  Serial.println("Тележка на старте: ищу линию");
}

// left и right — от −255 до 255: знак задаёт направление, число — скорость
void motors(int left, int right) {
  digitalWrite(IN1, left > 0 ? HIGH : LOW);
  digitalWrite(IN2, left > 0 ? LOW : HIGH);
  analogWrite(ENA, abs(left));
  digitalWrite(IN3, right > 0 ? HIGH : LOW);
  digitalWrite(IN4, right > 0 ? LOW : HIGH);
  analogWrite(ENB, abs(right));
}

void loop() {
  bool l = digitalRead(SL) == LOW;    // под левым датчиком чёрная полоса
  bool r = digitalRead(SR) == LOW;

  if (l && r) {
    motors(SPEED, SPEED);             // линия под обоими — едем прямо
  } else if (l) {
    motors(0, SPEED);                 // полоса ушла влево — подтормаживаем левое колесо
  } else if (r) {
    motors(SPEED, 0);                 // полоса справа — подтормаживаем правое
  } else {
    motors(SPEED, 0);                 // оба на белом — доворачиваем и ищем линию
  }
  delay(5);
}
`,
  },

  {
    id: 'linecar-pwm',
    name: 'Робот-тележка «Эвольвектор»: плавная езда на ШИМ',
    autorun: true,
    schematic: {
      parts: [
      { id: 'b1', type: 'uno', x: 0, y: 0, props: {} },
      { id: 'da1', type: 'l298n', x: 90, y: 235, props: {} },
      { id: 'rb1', type: 'linecar', x: -40, y: 600, props: {} },
    ],
      wires: [
      { a: { compId: 'b1', pin: '5V' }, b: { compId: 'da1', pin: 'VCC' } },
      { a: { compId: 'b1', pin: 'GND2' }, b: { compId: 'da1', pin: 'GND' } },
      // ENA/ENB — на выводы ШИМ: скважность задаёт мощность мотора
      { a: { compId: 'b1', pin: 'D5' }, b: { compId: 'da1', pin: 'ENA' } },
      { a: { compId: 'b1', pin: 'D10' }, b: { compId: 'da1', pin: 'ENB' } },
      { a: { compId: 'b1', pin: 'D6' }, b: { compId: 'da1', pin: 'IN1' } },
      { a: { compId: 'b1', pin: 'D7' }, b: { compId: 'da1', pin: 'IN2' } },
      { a: { compId: 'b1', pin: 'D8' }, b: { compId: 'da1', pin: 'IN3' } },
      { a: { compId: 'b1', pin: 'D9' }, b: { compId: 'da1', pin: 'IN4' } },
      // питание тележки и датчики линии
      { a: { compId: 'b1', pin: '5V' }, b: { compId: 'rb1', pin: '5V' } },
      { a: { compId: 'b1', pin: 'GND2' }, b: { compId: 'rb1', pin: 'GND' } },
      { a: { compId: 'b1', pin: 'D2' }, b: { compId: 'rb1', pin: 'SL' } },
      { a: { compId: 'b1', pin: 'D3' }, b: { compId: 'rb1', pin: 'SR' } },
      // обмотки моторов: канал A — левое колесо, канал B — правое
      { a: { compId: 'da1', pin: 'OUT1' }, b: { compId: 'rb1', pin: 'M1+' } },
      { a: { compId: 'da1', pin: 'OUT2' }, b: { compId: 'rb1', pin: 'M1-' } },
      { a: { compId: 'da1', pin: 'OUT3' }, b: { compId: 'rb1', pin: 'M2+' } },
      { a: { compId: 'da1', pin: 'OUT4' }, b: { compId: 'rb1', pin: 'M2-' } },
    ],
    },

    code: `// Робот-тележка «Эвольвектор»: плавная езда на ШИМ.
// Драйвер L298N умеет не только «полный ход / стоп»: выводы ENA и ENB включают
// ШИМ, и скважность задаёт мощность на моторе. Скорость становится управляемой,
// а подруливание — мягким: тележка не дёргается на каждом повороте.

const int SL = 2, SR = 3;                 // датчики линии
const int ENA = 5, IN1 = 6, IN2 = 7;      // канал A — левое колесо
const int IN3 = 8, IN4 = 9, ENB = 10;     // канал B — правое колесо
const int SPEED = 130;                     // 0…255: примерно половина мощности
const int SLOW = 60;                       // «подтормаживание» внутреннего колеса

void setup() {
  pinMode(SL, INPUT);
  pinMode(SR, INPUT);
  pinMode(ENA, OUTPUT); pinMode(ENB, OUTPUT);
  pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT);
  Serial.begin(9600);
  Serial.println("Плавный ход: ШИМ 130 из 255");
}

void motors(int left, int right) {
  digitalWrite(IN1, left > 0 ? HIGH : LOW);
  digitalWrite(IN2, left > 0 ? LOW : HIGH);
  analogWrite(ENA, abs(left));
  digitalWrite(IN3, right > 0 ? HIGH : LOW);
  digitalWrite(IN4, right > 0 ? LOW : HIGH);
  analogWrite(ENB, abs(right));
}

void loop() {
  bool l = digitalRead(SL) == LOW;
  bool r = digitalRead(SR) == LOW;

  if (l && r) {
    motors(SPEED, SPEED);        // полоса под обоими датчиками
  } else if (l) {
    motors(SLOW, SPEED);         // полоса слева: внутреннее колесо медленнее
  } else if (r) {
    motors(SPEED, SLOW);         // полоса справа
  } else {
    motors(SPEED, 0);            // потеряли линию — доворачиваем на месте
  }
  delay(5);
}
`,
  },

  {
    id: 'linecar-laps',
    name: 'Робот-тележка «Эвольвектор»: круг и остановка на старте',
    autorun: true,
    schematic: {
      parts: [
      { id: 'b1', type: 'uno', x: 0, y: 0, props: {} },
      { id: 'da1', type: 'l298n', x: 90, y: 235, props: {} },
      { id: 'rb1', type: 'linecar', x: -40, y: 600, props: {} },
    ],
      wires: [
      { a: { compId: 'b1', pin: '5V' }, b: { compId: 'da1', pin: 'VCC' } },
      { a: { compId: 'b1', pin: 'GND2' }, b: { compId: 'da1', pin: 'GND' } },
      // ENA/ENB — на выводы ШИМ: скважность задаёт мощность мотора
      { a: { compId: 'b1', pin: 'D5' }, b: { compId: 'da1', pin: 'ENA' } },
      { a: { compId: 'b1', pin: 'D10' }, b: { compId: 'da1', pin: 'ENB' } },
      { a: { compId: 'b1', pin: 'D6' }, b: { compId: 'da1', pin: 'IN1' } },
      { a: { compId: 'b1', pin: 'D7' }, b: { compId: 'da1', pin: 'IN2' } },
      { a: { compId: 'b1', pin: 'D8' }, b: { compId: 'da1', pin: 'IN3' } },
      { a: { compId: 'b1', pin: 'D9' }, b: { compId: 'da1', pin: 'IN4' } },
      // питание тележки и датчики линии
      { a: { compId: 'b1', pin: '5V' }, b: { compId: 'rb1', pin: '5V' } },
      { a: { compId: 'b1', pin: 'GND2' }, b: { compId: 'rb1', pin: 'GND' } },
      { a: { compId: 'b1', pin: 'D2' }, b: { compId: 'rb1', pin: 'SL' } },
      { a: { compId: 'b1', pin: 'D3' }, b: { compId: 'rb1', pin: 'SR' } },
      // обмотки моторов: канал A — левое колесо, канал B — правое
      { a: { compId: 'da1', pin: 'OUT1' }, b: { compId: 'rb1', pin: 'M1+' } },
      { a: { compId: 'da1', pin: 'OUT2' }, b: { compId: 'rb1', pin: 'M1-' } },
      { a: { compId: 'da1', pin: 'OUT3' }, b: { compId: 'rb1', pin: 'M2+' } },
      { a: { compId: 'da1', pin: 'OUT4' }, b: { compId: 'rb1', pin: 'M2-' } },
    ],
    },

    code: `// Робот-тележка «Эвольвектор»: круг и остановка на старте.
// Одометра у тележки нет, поэтому круг отмеряем по времени: секундомером
// измеряем, сколько идёт один круг (у нас ~16 с при полной мощности),
// и останавливаем моторы, когда время вышло.
// Попробуйте измерить своё время круга и подставить его в LAP_MS.

const int SL = 2, SR = 3;
const int ENA = 5, IN1 = 6, IN2 = 7;
const int IN3 = 8, IN4 = 9, ENB = 10;
const int SPEED = 255;
const unsigned long LAP_MS = 15800;   // время одного круга, мс
const int LAPS = 1;                   // сколько кругов проехать

unsigned long t0 = 0;

void setup() {
  pinMode(SL, INPUT);
  pinMode(SR, INPUT);
  pinMode(ENA, OUTPUT); pinMode(ENB, OUTPUT);
  pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT);
  Serial.begin(9600);
  Serial.print("Едем ");
  Serial.print(LAPS);
  Serial.println(" круга");
}

void motors(int left, int right) {
  digitalWrite(IN1, left > 0 ? HIGH : LOW);
  digitalWrite(IN2, left > 0 ? LOW : HIGH);
  analogWrite(ENA, abs(left));
  digitalWrite(IN3, right > 0 ? HIGH : LOW);
  digitalWrite(IN4, right > 0 ? LOW : HIGH);
  analogWrite(ENB, abs(right));
}

void loop() {
  if (t0 == 0) t0 = millis();

  // круги кончились — стоп и ждём (моторы обесточены)
  if (millis() - t0 > LAP_MS * LAPS) {
    motors(0, 0);
    return;
  }

  bool l = digitalRead(SL) == LOW;
  bool r = digitalRead(SR) == LOW;

  if (l && r) {
    motors(SPEED, SPEED);
  } else if (l) {
    motors(0, SPEED);
  } else if (r) {
    motors(SPEED, 0);
  } else {
    motors(SPEED, 0);
  }
  delay(5);
}
`,
  },

  {
    id: 'acs712-ammeter',
    name: 'Амперметр на ACS712: ток через нагрузку',
    autorun: true,
    schematic: {
      parts: [
        { id: 'b1', type: 'uno', x: 0, y: 0, props: {} },
        { id: 'rv1', type: 'pot', x: -150, y: 210, props: { value: 0.5, ohms: 22 } },
        { id: 'acs1', type: 'acs712', x: 120, y: 210, props: {} },
      ],
      wires: [
        { a: { compId: 'b1', pin: '5V' }, b: { compId: 'rv1', pin: 'A' } },
        { a: { compId: 'rv1', pin: 'W' }, b: { compId: 'acs1', pin: 'IP+' } },
        { a: { compId: 'acs1', pin: 'IP-' }, b: { compId: 'b1', pin: 'GND2' } },
        { a: { compId: 'b1', pin: '5V' }, b: { compId: 'acs1', pin: 'VCC' } },
        { a: { compId: 'b1', pin: 'GND2' }, b: { compId: 'acs1', pin: 'GND' } },
        { a: { compId: 'acs1', pin: 'OUT' }, b: { compId: 'b1', pin: 'A0' } },
      ],
    },
    code: `// Амперметр на датчике тока ACS712.
// Датчик стоит в разрыв провода: ток нагрузки идёт через его шунт (1,2 мОм),
// а на выводе OUT появляется напряжение 2,5 В + 185 мВ на каждый ампер.
// Крутите потенциометр — ток меняется, показания растут.

const int ACS = A0;              // OUT датчика → A0
const float MV_PER_A = 0.185;    // 185 мВ на ампер — паспорт ACS712-5A

void setup() {
  Serial.begin(9600);
  Serial.println("Амперметр ACS712 готов");
}

void loop() {
  int raw = analogRead(ACS);                 // 0…1023
  float volts = raw * 5.0 / 1023.0;
  float amps = (volts - 2.5) / MV_PER_A;     // 2,5 В — это ноль ампер

  Serial.print("U = ");
  Serial.print(volts, 3);
  Serial.print(" В,  I = ");
  Serial.print(amps, 3);
  Serial.println(" А");
  delay(500);
}
`,
  },

  {
    id: 'rtc-clock',
    name: 'Часы на OLED с DS3231',
    autorun: true,
    schematic: {
      parts: [
        { id: 'b1', type: 'uno', x: 0, y: 0, props: {} },
        { id: 'ds1', type: 'rtc', x: -150, y: 220, props: {} },
        { id: 'oled1', type: 'oled', x: 120, y: 220, props: {} },
      ],
      wires: [
        { a: { compId: 'b1', pin: '5V' }, b: { compId: 'ds1', pin: 'VCC' } },
        { a: { compId: 'b1', pin: 'GND2' }, b: { compId: 'ds1', pin: 'GND' } },
        { a: { compId: 'b1', pin: 'A4' }, b: { compId: 'ds1', pin: 'SDA' } },
        { a: { compId: 'b1', pin: 'A5' }, b: { compId: 'ds1', pin: 'SCL' } },
        { a: { compId: 'b1', pin: '5V' }, b: { compId: 'oled1', pin: 'VCC' } },
        { a: { compId: 'b1', pin: 'GND2' }, b: { compId: 'oled1', pin: 'GND' } },
        { a: { compId: 'b1', pin: 'A4' }, b: { compId: 'oled1', pin: 'SDA' } },
        { a: { compId: 'b1', pin: 'A5' }, b: { compId: 'oled1', pin: 'SCL' } },
      ],
    },
    code: `// Часы на OLED: время берём у модуля DS3231 по шине I²C.
// У модуля своя батарейка CR2032, поэтому часы идут, даже когда плата выключена.

#include <Wire.h>
#include <RTClib.h>
#include <Adafruit_SSD1306.h>

RTC_DS3231 rtc;
Adafruit_SSD1306 screen(128, 64, &Wire, -1);

void setup() {
  Serial.begin(9600);
  screen.begin(SSD1306_SWITCHCAPVCC, 0x3C);
  screen.clearDisplay();

  if (!rtc.begin()) {
    Serial.println("Модуль часов не найден");
    return;
  }
  if (rtc.lostPower()) {                 // села батарейка — часы сбились
    rtc.adjust(DateTime(2026, 11, 12, 9, 0, 0));
  }
  Serial.println("Часы DS3231 на связи");
}

void loop() {
  DateTime now = rtc.now();

  screen.clearDisplay();
  screen.setTextSize(2);
  screen.setCursor(10, 8);
  screen.print(now.hour());
  screen.print(":");
  if (now.minute() < 10) screen.print("0");
  screen.print(now.minute());
  screen.print(":");
  if (now.second() < 10) screen.print("0");
  screen.print(now.second());
  screen.setTextSize(1);
  screen.setCursor(10, 40);
  screen.print(now.day());
  screen.print(".");
  screen.print(now.month());
  screen.print(".");
  screen.print(now.year());
  screen.display();

  delay(200);
}
`,
  },

  {
    id: 'max7219-face',
    name: 'Матрица MAX7219: смайлик и бегущая рамка',
    autorun: true,
    schematic: {
      parts: [
        { id: 'b1', type: 'uno', x: 0, y: 0, props: {} },
        { id: 'mx1', type: 'max7219', x: 0, y: 230, props: {} },
      ],
      wires: [
        { a: { compId: 'b1', pin: '5V' }, b: { compId: 'mx1', pin: 'VCC' } },
        { a: { compId: 'b1', pin: 'GND2' }, b: { compId: 'mx1', pin: 'GND' } },
        { a: { compId: 'b1', pin: 'D12' }, b: { compId: 'mx1', pin: 'DIN' } },
        { a: { compId: 'b1', pin: 'D11' }, b: { compId: 'mx1', pin: 'CLK' } },
        { a: { compId: 'b1', pin: 'D10' }, b: { compId: 'mx1', pin: 'CS' } },
      ],
    },
    code: `// Матрица 8×8 на MAX7219: библиотека LedControl.
// Драйвер сам переключает 64 светодиода, поэтому от платы нужны всего три
// провода (DIN, CLK, CS) плюс питание.

#include <LedControl.h>

// LedControl(DIN, CLK, CS, сколько матриц в цепочке)
LedControl matrix(12, 11, 10, 1);

void setup() {
  matrix.shutdown(0, false);     // вывести драйвер из спящего режима
  matrix.setIntensity(0, 6);     // яркость 0…15
  matrix.clearDisplay(0);
  Serial.begin(9600);
  Serial.println("Матрица MAX7219 готова");
}

// Смайлик: рамка из точек и улыбка
void face() {
  matrix.clearDisplay(0);
  for (int i = 1; i <= 6; i++) {
    matrix.setLed(0, 0, i, true);
    matrix.setLed(0, 7, i, true);
    matrix.setLed(0, i, 0, true);
    matrix.setLed(0, i, 7, true);
  }
  matrix.setLed(0, 2, 2, true);   // глаза
  matrix.setLed(0, 2, 5, true);
  matrix.setLed(0, 4, 1, true);   // улыбка
  matrix.setLed(0, 5, 2, true);
  matrix.setLed(0, 5, 3, true);
  matrix.setLed(0, 5, 4, true);
  matrix.setLed(0, 5, 5, true);
  matrix.setLed(0, 4, 6, true);
}

void loop() {
  face();
  delay(1200);

  // бегущая рамка: строка битов сдвигается на один столбец
  for (int shift = 0; shift < 8; shift++) {
    matrix.clearDisplay(0);
    for (int row = 0; row < 8; row++) {
      matrix.setRow(0, row, (0b00011000 << shift) & 0b11111111 | (0b00011000 >> (8 - shift)));
    }
    delay(180);
  }
}
`,
  },

  {
    id: 'reed-alarm',
    name: 'Охрана: геркон, зуммер и светодиод',
    autorun: true,
    schematic: {
      parts: [
        { id: 'b1', type: 'uno', x: 0, y: 0, props: {} },
        { id: 'sf1', type: 'reed', x: -150, y: 220, props: { magnet: true } },
        { id: 'r1', type: 'resistor', x: 100, y: 330, props: { value: 220 } },
        { id: 'd1', type: 'led', x: 190, y: 330, props: { color: '#ff5544' } },
        { id: 'bz1', type: 'buzzer', x: 130, y: 210, props: {} },
      ],
      wires: [
        { a: { compId: 'b1', pin: '5V' }, b: { compId: 'sf1', pin: '1' } },
        { a: { compId: 'sf1', pin: '2' }, b: { compId: 'b1', pin: 'D2' } },
        { a: { compId: 'b1', pin: 'D8' }, b: { compId: 'bz1', pin: '1' } },
        { a: { compId: 'bz1', pin: '2' }, b: { compId: 'b1', pin: 'GND2' } },
        { a: { compId: 'b1', pin: 'D9' }, b: { compId: 'r1', pin: '1' } },
        { a: { compId: 'r1', pin: '2' }, b: { compId: 'd1', pin: 'A' } },
        { a: { compId: 'd1', pin: 'K' }, b: { compId: 'b1', pin: 'GND2' } },
      ],
    },
    code: `// Охрана на герконе.
// Геркон — это два контакта в стеклянной колбе: пока магнит рядом (дверь закрыта),
// контакты замкнуты и на выводе D2 высокий уровень. Убрали магнит — контакты
// разомкнулись, подтяжка INPUT_PULLUP вернула на выводе низкий уровень,
// и включается сигнализация: пищит зуммер, горит светодиод.
// Кликните по геркону на схеме, чтобы «убрать магнит».

const int REED = 2;      // геркон между 5 В и D2 (внутренняя подтяжка)
const int BUZZER = 8;
const int LED = 9;

bool alarm = false;

void setup() {
  pinMode(REED, INPUT_PULLUP);
  pinMode(BUZZER, OUTPUT);
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
  Serial.println("Охрана включена");
}

void loop() {
  bool closed = digitalRead(REED) == HIGH;  // магнит рядом — контакты замкнуты

  if (!closed && !alarm) {
    alarm = true;
    Serial.println("Тревога: дверь открыта!");
  }
  if (closed && alarm) {
    alarm = false;
    Serial.println("Дверь закрыта, охрана на месте");
  }

  digitalWrite(LED, alarm ? HIGH : LOW);
  if (alarm) {
    tone(BUZZER, 880);
  } else {
    noTone(BUZZER);
  }
  delay(50);
}
`,
  },

  {
    id: 'encoder-menu',
    name: 'Энкодер KY-040: счёт шагов и кнопка',
    autorun: true,
    schematic: {
      parts: [
        { id: 'b1', type: 'uno', x: 0, y: 0, props: {} },
        { id: 'enc1', type: 'encoder', x: -60, y: 230, props: {} },
        { id: 'led1', type: 'led', x: 150, y: 230, props: { color: '#28d17c' } },
        { id: 'r1', type: 'resistor', x: 150, y: 320, props: { value: 220 } },
      ],
      wires: [
        { a: { compId: 'b1', pin: '5V' }, b: { compId: 'enc1', pin: 'VCC' } },
        { a: { compId: 'b1', pin: 'GND2' }, b: { compId: 'enc1', pin: 'GND' } },
        { a: { compId: 'b1', pin: 'D2' }, b: { compId: 'enc1', pin: 'CLK' } },
        { a: { compId: 'b1', pin: 'D3' }, b: { compId: 'enc1', pin: 'DT' } },
        { a: { compId: 'b1', pin: 'D4' }, b: { compId: 'enc1', pin: 'SW' } },
        { a: { compId: 'b1', pin: 'D9' }, b: { compId: 'r1', pin: '1' } },
        { a: { compId: 'r1', pin: '2' }, b: { compId: 'led1', pin: 'A' } },
        { a: { compId: 'led1', pin: 'K' }, b: { compId: 'b1', pin: 'GND2' } },
      ],
    },
    code: `// Энкодер KY-040: два выхода CLK и DT переключаются по очереди —
// по тому, какая из них «догнала» другую, видно направление поворота.
// Потяните ручку энкодера на схеме влево-вправо: счётчик будет расти и падать.

const int CLK = 2;
const int DT = 3;
const int SW = 4;
const int LED = 9;

int lastClk = HIGH;
int counter = 0;

void setup() {
  pinMode(CLK, INPUT);
  pinMode(DT, INPUT);
  pinMode(SW, INPUT_PULLUP);
  pinMode(LED, OUTPUT);
  Serial.begin(9600);
  Serial.println("Энкодер готов: крутите ручку");
}

void loop() {
  int clk = digitalRead(CLK);

  if (clk != lastClk && clk == LOW) {       // щелчок энкодера
    if (digitalRead(DT) != clk) {
      counter++;                            // поворот по часовой
    } else {
      counter--;                            // против часовой
    }
    Serial.print("шаг = ");
    Serial.println(counter);
  }
  lastClk = clk;

  if (digitalRead(SW) == LOW) {             // нажали на ручку
    counter = 0;
    Serial.println("сброс");
  }

  analogWrite(LED, abs(counter) * 8 % 255);
  delay(2);
}
`,
  },

];

/** Стартовый скетч для платы, добавленной из палитры. */
export function defaultCodeFor(type, lang) {
  if (type === 'pico') {
    return lang === 'cpp'
      ? `// Pico на C++: светодиод на GP25.\n\nvoid setup() {\n  pinMode(LED_BUILTIN, OUTPUT);\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  digitalWrite(LED_BUILTIN, HIGH);\n  delay(500);\n  digitalWrite(LED_BUILTIN, LOW);\n  delay(500);\n}\n`
      : `# Pico на MicroPython: светодиод на GP25.\n\nfrom machine import Pin\nimport time\n\nled = Pin(25, Pin.OUT)\n\nwhile True:\n    led.toggle()\n    time.sleep(0.5)\n`;
  }
  if (type === 'rpi5') {
    return `# Raspberry Pi 5: светодиод на GPIO17 (физический вывод 11).
# У Pi логика 3,3 В, а на GPIO можно вешать до 16 мА — резистор обязателен.

from machine import Pin
import time

led = Pin(14, Pin.OUT)

while True:
    led.value(1)
    time.sleep(0.5)
    led.value(0)
    time.sleep(0.5)
`;
  }
  if (type === 'esp32') {
    return `// ESP32: встроенный светодиод на GPIO2, логика 3,3 В.\n\nvoid setup() {\n  pinMode(2, OUTPUT);\n  Serial.begin(115200);\n  Serial.println("ESP32 запущен");\n}\n\nvoid loop() {\n  digitalWrite(2, HIGH);\n  delay(500);\n  digitalWrite(2, LOW);\n  delay(500);\n}\n`;
  }
  return `// Blink — мигание встроенным светодиодом.\n\nvoid setup() {\n  pinMode(LED_BUILTIN, OUTPUT);\n  Serial.begin(9600);\n  Serial.println("Blink started!");\n}\n\nvoid loop() {\n  digitalWrite(LED_BUILTIN, HIGH);\n  delay(500);\n  digitalWrite(LED_BUILTIN, LOW);\n  delay(500);\n}\n`;
}
