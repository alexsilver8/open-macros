// open-macros kitchen scale.
//
// Refill: press Refill, scan the pack, put it on the scale. It's added to stock.
// Use:    press Use, scan it, leave it on the scale. Take what you need, put it
//         back, press Use again. The grams taken come off stock and are logged.
//
// Wiring and setup: docs/kitchen-scale.md in this repo.
//
// Libraries (Arduino IDE > Tools > Manage Libraries):
//   HX711 by Bogdan Necula, ArduinoJson by Benoit Blanchon,
//   Adafruit SSD1306 and Adafruit GFX (only if you fit the screen).

#include <Arduino.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <HX711.h>
#include "secrets.h"

// ---- Settings you may change ---------------------------------------------

// Set to 0 if you don't fit the little OLED screen. Messages still go to Serial.
#define USE_SCREEN 1

// Grams per raw reading. Find yours: type "cal 500" in Serial Monitor with
// something that weighs 500 g on the scale, then paste the number it prints here.
float calibrationFactor = 420.0;

// ---- Pins -------------------------------------------------------------------

const int PIN_HX711_DOUT = 4;
const int PIN_HX711_SCK = 5;
const int PIN_SCANNER_RX = 16;  // ESP32 receives here, from the scanner's TX
const int PIN_SCANNER_TX = 17;  // ESP32 sends here, to the scanner's RX
const int PIN_BUTTON_USE = 25;
const int PIN_BUTTON_REFILL = 26;
const int PIN_LED = 2;          // the blue LED on most ESP32 boards

#if USE_SCREEN
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
Adafruit_SSD1306 screen(128, 64, &Wire, -1);
#endif

HX711 loadCell;
HardwareSerial scanner(2);

enum Mode { IDLE, REFILL_SCAN, USE_SCAN, USE_TAKING };
Mode mode = IDLE;
String barcode = "";
float gramsBefore = 0;
unsigned long modeStartedAt = 0;
const unsigned long TIMEOUT_MS = 2UL * 60UL * 1000UL;

// ---- Screen -----------------------------------------------------------------

void show(const String &line1, const String &line2 = "", const String &line3 = "") {
  Serial.println("[" + line1 + "] " + line2 + " " + line3);
#if USE_SCREEN
  screen.clearDisplay();
  screen.setTextColor(SSD1306_WHITE);
  screen.setTextSize(2);
  screen.setCursor(0, 0);
  screen.println(line1);
  screen.setTextSize(1);
  screen.setCursor(0, 26);
  screen.println(line2);
  screen.setCursor(0, 44);
  screen.println(line3);
  screen.display();
#endif
}

void blink(int times) {
  for (int i = 0; i < times; i++) {
    digitalWrite(PIN_LED, HIGH);
    delay(120);
    digitalWrite(PIN_LED, LOW);
    delay(120);
  }
}

// ---- Weighing ---------------------------------------------------------------

// Waits until two readings in a row agree to within 2 g, so a wobbling
// jar doesn't give a wrong number. Gives up after 8 seconds.
float stableGrams() {
  float last = loadCell.get_units(8);
  unsigned long start = millis();
  while (millis() - start < 8000) {
    float now = loadCell.get_units(8);
    if (fabs(now - last) <= 2.0) return now;
    last = now;
  }
  return last;
}

// ---- Buttons ----------------------------------------------------------------

// True once per press. Buttons connect the pin to GND.
bool pressed(int pin) {
  static bool wasDown[40] = {false};
  bool down = digitalRead(pin) == LOW;
  bool fired = down && !wasDown[pin];
  wasDown[pin] = down;
  if (fired) delay(30);  // debounce
  return fired;
}

// ---- Scanner ----------------------------------------------------------------

// Returns a barcode once the scanner sends a whole line, otherwise "".
String readScanner() {
  static String buffer = "";
  while (scanner.available()) {
    char c = scanner.read();
    if (c == '\r' || c == '\n') {
      String code = buffer;
      buffer = "";
      code.trim();
      if (code.length() >= 8) return code;
    } else if (isDigit(c)) {
      buffer += c;
    }
  }
  return "";
}

// ---- Wi-Fi and the app --------------------------------------------------------

void connectWifi() {
  if (WiFi.status() == WL_CONNECTED) return;
  show("Wi-Fi", "Connecting to", WIFI_SSID);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < 20000) delay(250);
}

// Sends one event to the app and shows its answer.
void send(const char *action, const String &code, float grams) {
  connectWifi();
  if (WiFi.status() != WL_CONNECTED) {
    show("No Wi-Fi", "Nothing was saved.", "Try again.");
    blink(3);
    return;
  }
  show("Saving...", code, String((int)round(grams)) + " g");

  WiFiClientSecure client;
  client.setInsecure();  // skips checking the server's certificate; see docs
  HTTPClient http;
  http.setTimeout(15000);
  http.begin(client, SCALE_SERVER);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("Authorization", String("Bearer ") + SCALE_TOKEN);

  JsonDocument body;
  body["action"] = action;
  body["barcode"] = code;
  body["grams"] = round(grams);
  String json;
  serializeJson(body, json);

  int status = http.POST(json);
  String answer = http.getString();
  http.end();

  JsonDocument reply;
  if (status <= 0 || deserializeJson(reply, answer)) {
    show("Not saved", "Couldn't reach app", "Error " + String(status));
    blink(3);
    return;
  }
  bool ok = reply["ok"] | false;
  String message = reply["message"] | "No answer";
  String food = reply["food"] | "";
  show(ok ? "Done" : "Not saved", message, food.substring(0, 21));
  blink(ok ? 1 : 3);
}

// ---- Calibration (Serial Monitor) -------------------------------------------

// "tare" zeroes the empty scale. "cal 500" works out the factor using a 500 g weight.
void handleSerial() {
  if (!Serial.available()) return;
  String line = Serial.readStringUntil('\n');
  line.trim();
  if (line == "tare") {
    loadCell.tare(20);
    Serial.println("Tared. Scale reads 0 g now.");
  } else if (line.startsWith("cal ")) {
    float known = line.substring(4).toFloat();
    if (known <= 0) return;
    float raw = loadCell.get_value(20);
    calibrationFactor = raw / known;
    loadCell.set_scale(calibrationFactor);
    Serial.printf("calibrationFactor = %.2f  <- paste this into the sketch\n", calibrationFactor);
  } else if (line == "weight") {
    Serial.printf("%.1f g\n", loadCell.get_units(10));
  }
}

// ---- Main -------------------------------------------------------------------

void enter(Mode next) {
  mode = next;
  modeStartedAt = millis();
  switch (mode) {
    case IDLE:        show("Ready", "Press Use or Refill"); break;
    case REFILL_SCAN: show("Refill", "Scan the new pack"); break;
    case USE_SCAN:    show("Use", "Scan the food,", "leave it on the scale"); break;
    case USE_TAKING:  show("Take some", "Put it back on,", "then press Use"); break;
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_BUTTON_USE, INPUT_PULLUP);
  pinMode(PIN_BUTTON_REFILL, INPUT_PULLUP);
  pinMode(PIN_LED, OUTPUT);
  scanner.begin(9600, SERIAL_8N1, PIN_SCANNER_RX, PIN_SCANNER_TX);

#if USE_SCREEN
  if (!screen.begin(SSD1306_SWITCHCAPVCC, 0x3C)) Serial.println("Screen not found");
#endif

  show("Starting", "Keep the scale empty");
  loadCell.begin(PIN_HX711_DOUT, PIN_HX711_SCK);
  loadCell.set_scale(calibrationFactor);
  loadCell.tare(20);

  connectWifi();
  enter(IDLE);
}

void loop() {
  handleSerial();
  bool usePressed = pressed(PIN_BUTTON_USE);
  bool refillPressed = pressed(PIN_BUTTON_REFILL);
  String code = readScanner();

  if (mode != IDLE && millis() - modeStartedAt > TIMEOUT_MS) {
    show("Cancelled", "Took too long");
    delay(1500);
    enter(IDLE);
    return;
  }

  switch (mode) {
    case IDLE:
      if (usePressed) enter(USE_SCAN);
      else if (refillPressed) enter(REFILL_SCAN);
      else if (code.length()) show("Ready", "Press Use or Refill", "before scanning");
      break;

    case REFILL_SCAN:
      if (usePressed || refillPressed) { enter(IDLE); break; }  // either button cancels
      if (code.length()) {
        show("Refill", code, "Weighing...");
        delay(1500);  // time to set it down
        send("refill", code, stableGrams());
        delay(3000);
        enter(IDLE);
      }
      break;

    case USE_SCAN:
      if (usePressed || refillPressed) { enter(IDLE); break; }
      if (code.length()) {
        barcode = code;
        show("Use", code, "Weighing...");
        delay(1500);
        gramsBefore = stableGrams();
        enter(USE_TAKING);
      }
      break;

    case USE_TAKING:
      if (refillPressed) { enter(IDLE); break; }  // Refill cancels
      if (usePressed) {
        show("Use", barcode, "Weighing...");
        float taken = gramsBefore - stableGrams();
        if (taken < 1) {
          show("Nothing taken", "Weight didn't drop");
          blink(3);
        } else {
          send("use", barcode, taken);
        }
        delay(3000);
        enter(IDLE);
      }
      break;
  }
}
