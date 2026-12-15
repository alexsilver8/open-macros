// open-macros kitchen scale, on a "Cheap Yellow Display" (ESP32-2432S028R):
// an ESP32 with a 2.8" touchscreen, plus a load cell and a GM65 barcode scanner.
//
// Refill: tap Refill, scan the pack or pick it from the list, put it on the scale.
// Use:    tap Use, scan it or pick it, leave it on the scale. Take what you need,
//         put the rest back, tap Done. What you took comes off stock and is logged.
//
// Wiring and setup: docs/kitchen-scale.md in this repo.
//
// Libraries (Arduino IDE > Tools > Manage Libraries):
//   LovyanGFX by lovyan03, HX711 by Bogdan Necula, ArduinoJson by Benoit Blanchon.

#include <Arduino.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <Preferences.h>
#include <ArduinoJson.h>
#include <HX711.h>
#include <LovyanGFX.hpp>
#include "secrets.h"

// ---- Pins (the Cheap Yellow Display's spare connectors) ----------------------

const int PIN_HX711_DOUT = 35;  // P3 connector, input only, which is fine for DOUT
const int PIN_HX711_SCK = 22;   // P3 or CN1 connector
const int PIN_SCANNER_RX = 27;  // CN1 connector, from the scanner's TX

// Optional physical buttons, as well as the ones on screen. -1 means none.
// Each button connects its pin to GND. This board has few spare pins:
// GPIO 26 (the speaker connector) is the one left over.
const int PIN_BUTTON_USE = -1;
const int PIN_BUTTON_REFILL = -1;

// ---- The screen ----------------------------------------------------------------

class Display : public lgfx::LGFX_Device {
  lgfx::Panel_ILI9341 panel;
  lgfx::Bus_SPI bus;
  lgfx::Light_PWM light;
  lgfx::Touch_XPT2046 touch;

 public:
  Display() {
    {
      auto cfg = bus.config();
      cfg.spi_host = HSPI_HOST;
      cfg.spi_mode = 0;
      cfg.freq_write = 40000000;
      cfg.freq_read = 16000000;
      cfg.pin_sclk = 14;
      cfg.pin_mosi = 13;
      cfg.pin_miso = 12;
      cfg.pin_dc = 2;
      bus.config(cfg);
      panel.setBus(&bus);
    }
    {
      auto cfg = panel.config();
      cfg.pin_cs = 15;
      cfg.pin_rst = -1;
      cfg.panel_width = 240;
      cfg.panel_height = 320;
      cfg.bus_shared = false;
      panel.config(cfg);
    }
    {
      auto cfg = light.config();
      cfg.pin_bl = 21;
      cfg.pwm_channel = 7;
      light.config(cfg);
      panel.setLight(&light);
    }
    {
      auto cfg = touch.config();
      cfg.x_min = 300;
      cfg.x_max = 3900;
      cfg.y_min = 200;
      cfg.y_max = 3700;
      cfg.pin_int = 36;
      cfg.bus_shared = false;
      cfg.spi_host = VSPI_HOST;
      cfg.freq = 1000000;
      cfg.pin_sclk = 25;
      cfg.pin_mosi = 32;
      cfg.pin_miso = 39;
      cfg.pin_cs = 33;
      touch.config(cfg);
      panel.setTouch(&touch);
    }
    setPanel(&panel);
  }
};

Display screen;
HX711 loadCell;
HardwareSerial scanner(2);
Preferences settings;

const uint16_t BRAND = 0x781F;   // purple, like the app
const uint16_t CARD = 0x2124;
const uint16_t MUTED = 0x9CF3;
const uint16_t DANGER = 0xF186;

// ---- Items from the app ----------------------------------------------------------

struct Item {
  String id;
  String name;
};
const int MAX_ITEMS = 60;
Item items[MAX_ITEMS];
int itemCount = 0;
unsigned long itemsFetchedAt = 0;
int listTop = 0;  // first item shown in the list

// ---- What the scale is doing --------------------------------------------------------

enum Mode { IDLE, PICK, TAKING, RESULT };
Mode mode = IDLE;
bool refilling = false;          // false: Use, true: Refill
String chosenBarcode = "";       // set when scanned
String chosenId = "";            // set when picked from the list
String chosenName = "";
float gramsBefore = 0;
unsigned long modeStartedAt = 0;
const unsigned long TIMEOUT_MS = 2UL * 60UL * 1000UL;
float shownGrams = -9999;

// ---- Drawing -------------------------------------------------------------------------

struct Box {
  int x, y, w, h;
  bool contains(int px, int py) const { return px >= x && px < x + w && py >= y && py < y + h; }
};

const Box USE_BUTTON = {10, 160, 145, 70};
const Box REFILL_BUTTON = {165, 160, 145, 70};
const Box CANCEL_BUTTON = {10, 196, 100, 38};
const Box DONE_BUTTON = {165, 160, 145, 70};
const Box UP_BUTTON = {270, 40, 44, 70};
const Box DOWN_BUTTON = {270, 116, 44, 70};
const int LIST_X = 6, LIST_Y = 40, ROW_H = 37, ROWS = 4, LIST_W = 258;

void button(const Box &b, const char *label, uint16_t fill, uint16_t text = TFT_WHITE) {
  screen.fillRoundRect(b.x, b.y, b.w, b.h, 12, fill);
  screen.setTextColor(text);
  screen.setTextDatum(middle_center);
  screen.setFont(&fonts::FreeSansBold12pt7b);
  screen.drawString(label, b.x + b.w / 2, b.y + b.h / 2);
}

void title(const String &text, const String &sub = "") {
  screen.fillScreen(TFT_BLACK);
  screen.setTextDatum(top_left);
  screen.setTextColor(TFT_WHITE);
  screen.setFont(&fonts::FreeSansBold12pt7b);
  screen.drawString(text, 10, 8);
  if (sub.length()) {
    screen.setTextColor(MUTED);
    screen.setFont(&fonts::FreeSans9pt7b);
    screen.drawString(sub, 10, 36);
  }
}

// The live weight, in big numbers. Only redrawn when it changes.
void drawWeight(float grams) {
  int rounded = (int)round(grams);
  if (rounded == (int)round(shownGrams)) return;
  shownGrams = grams;
  screen.fillRect(0, 60, 320, 90, TFT_BLACK);
  screen.setTextDatum(middle_center);
  screen.setTextColor(TFT_WHITE);
  screen.setFont(&fonts::FreeSansBold24pt7b);
  screen.drawString(String(rounded) + " g", 160, 105);
}

void drawList() {
  screen.fillRect(0, LIST_Y, 268, ROWS * ROW_H, TFT_BLACK);
  screen.setFont(&fonts::FreeSans12pt7b);
  screen.setTextDatum(middle_left);
  if (itemCount == 0) {
    screen.setTextColor(MUTED);
    screen.setFont(&fonts::FreeSans9pt7b);
    screen.drawString("No items yet. In the app, tick", LIST_X + 4, LIST_Y + 20);
    screen.drawString("\"Show on the kitchen scale\".", LIST_X + 4, LIST_Y + 42);
    return;
  }
  for (int row = 0; row < ROWS && listTop + row < itemCount; row++) {
    int y = LIST_Y + row * ROW_H;
    screen.fillRoundRect(LIST_X, y + 2, LIST_W, ROW_H - 4, 8, CARD);
    screen.setTextColor(TFT_WHITE);
    String name = items[listTop + row].name;
    if (name.length() > 20) name = name.substring(0, 19) + "...";
    screen.drawString(name, LIST_X + 10, y + ROW_H / 2);
  }
}

void showPick() {
  title(refilling ? "Refill" : "Use", "Scan the barcode, or pick an item");
  drawList();
  button(UP_BUTTON, "^", CARD);
  button(DOWN_BUTTON, "v", CARD);
  button(CANCEL_BUTTON, "Cancel", CARD);
}

void showIdle() {
  title("Ready", "Tap Use or Refill");
  shownGrams = -9999;
  button(USE_BUTTON, "Use", BRAND);
  button(REFILL_BUTTON, "Refill", CARD);
}

void showTaking() {
  title("Take some", chosenName + ": put the rest back, tap Done");
  shownGrams = -9999;
  button(CANCEL_BUTTON, "Cancel", CARD);
  button(DONE_BUTTON, "Done", BRAND);
}

void showMessage(const String &head, const String &line, bool ok) {
  screen.fillScreen(TFT_BLACK);
  screen.setTextDatum(middle_center);
  screen.setTextColor(ok ? TFT_WHITE : DANGER);
  screen.setFont(&fonts::FreeSansBold18pt7b);
  screen.drawString(head, 160, 90);
  screen.setTextColor(TFT_WHITE);
  screen.setFont(&fonts::FreeSans12pt7b);
  screen.drawString(line, 160, 140);
  Serial.println(head + ": " + line);
}

// ---- Weighing ----------------------------------------------------------------------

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

// ---- Touch -------------------------------------------------------------------------

// True once per tap, with where it was.
bool tapped(int &x, int &y) {
  static bool wasDown = false;
  lgfx::touch_point_t point;
  bool down = screen.getTouch(&point) > 0;
  bool fired = down && !wasDown;
  wasDown = down;
  if (fired) {
    x = point.x;
    y = point.y;
  }
  return fired;
}

// True once per press of a physical button, if there is one on that pin.
bool pressed(int pin) {
  if (pin < 0) return false;
  static bool wasDown[40] = {false};
  bool down = digitalRead(pin) == LOW;
  bool fired = down && !wasDown[pin];
  wasDown[pin] = down;
  if (fired) delay(30);  // debounce
  return fired;
}

// ---- Scanner -----------------------------------------------------------------------

// Returns a barcode once the scanner sends a whole line, otherwise "".
String readScanner() {
  static String buffer = "";
  while (scanner.available()) {
    char c = scanner.read();
    if (c == '\r' || c == '\n') {
      String code = buffer;
      buffer = "";
      if (code.length() >= 8) return code;
    } else if (isDigit(c)) {
      buffer += c;
    }
  }
  return "";
}

// ---- Wi-Fi and the app -------------------------------------------------------------

bool connectWifi() {
  if (WiFi.status() == WL_CONNECTED) return true;
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  unsigned long start = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - start < 20000) delay(250);
  return WiFi.status() == WL_CONNECTED;
}

// Sends a request to /api/scale. Returns the HTTP status, and the answer in `reply`.
int callApp(const char *method, const String &body, JsonDocument &reply) {
  if (!connectWifi()) return -1;
  WiFiClientSecure client;
  client.setInsecure();  // skips checking the server's certificate; see docs
  HTTPClient http;
  http.setTimeout(15000);
  http.begin(client, SCALE_SERVER);
  http.addHeader("Authorization", String("Bearer ") + SCALE_TOKEN);
  int status;
  if (strcmp(method, "GET") == 0) {
    status = http.GET();
  } else {
    http.addHeader("Content-Type", "application/json");
    status = http.POST(body);
  }
  String answer = status > 0 ? http.getString() : "";
  http.end();
  if (status > 0 && deserializeJson(reply, answer)) return -2;
  return status;
}

// Gets the list of items to pick from. Keeps the old list if it can't.
void fetchItems() {
  JsonDocument reply;
  if (callApp("GET", "", reply) != 200) return;
  itemCount = 0;
  for (JsonObject item : reply["items"].as<JsonArray>()) {
    if (itemCount >= MAX_ITEMS) break;
    items[itemCount].id = item["id"].as<String>();
    items[itemCount].name = item["name"].as<String>();
    itemCount++;
  }
  itemsFetchedAt = millis();
  listTop = 0;
}

// Sends a Use or Refill and shows the answer.
void send(float grams) {
  showMessage("Saving...", chosenName, true);
  JsonDocument body;
  body["action"] = refilling ? "refill" : "use";
  if (chosenId.length()) body["foodId"] = chosenId;
  else body["barcode"] = chosenBarcode;
  body["grams"] = round(grams);
  String json;
  serializeJson(body, json);

  JsonDocument reply;
  int status = callApp("POST", json, reply);
  if (status == -1) return showMessage("No Wi-Fi", "Nothing was saved", false);
  if (status <= 0) return showMessage("Not saved", "Couldn't reach the app", false);
  bool ok = reply["ok"] | false;
  String message = reply["message"] | "No answer";
  showMessage(ok ? "Done" : "Not saved", message, ok);
}

// ---- Settings over Serial Monitor -----------------------------------------------------

// "tare" zeroes the empty scale. "cal 500" works out the factor using a 500 g weight.
// "touch" calibrates the touchscreen. "weight" prints what's on the scale.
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
    float factor = loadCell.get_value(20) / known;
    loadCell.set_scale(factor);
    settings.putFloat("factor", factor);
    Serial.printf("Saved. Factor %.2f\n", factor);
  } else if (line == "touch") {
    uint16_t cal[8];
    screen.fillScreen(TFT_BLACK);
    screen.calibrateTouch(cal, TFT_WHITE, TFT_BLACK, 20);
    settings.putBytes("touch", cal, sizeof(cal));
    Serial.println("Touch saved.");
    showIdle();
  } else if (line == "weight") {
    Serial.printf("%.1f g\n", loadCell.get_units(10));
  }
}

// ---- Main ------------------------------------------------------------------------------

void enter(Mode next) {
  mode = next;
  modeStartedAt = millis();
  if (mode == IDLE) showIdle();
  if (mode == PICK) {
    if (millis() - itemsFetchedAt > 5UL * 60UL * 1000UL || itemCount == 0) fetchItems();
    showPick();
  }
  if (mode == TAKING) showTaking();
}

// Called once the item is known, by scanning or picking.
void chosen() {
  showMessage("Weighing...", chosenName, true);
  delay(1500);  // time to set it down
  if (refilling) {
    send(stableGrams());
    enter(RESULT);
  } else {
    gramsBefore = stableGrams();
    enter(TAKING);
  }
}

void setup() {
  Serial.begin(115200);
  settings.begin("scale", false);
  screen.init();
  screen.setRotation(1);  // landscape, USB port on the right
  screen.setBrightness(200);
  uint16_t cal[8];
  if (settings.getBytes("touch", cal, sizeof(cal)) == sizeof(cal)) screen.setTouchCalibrate(cal);

  showMessage("Starting", "Keep the scale empty", true);
  if (PIN_BUTTON_USE >= 0) pinMode(PIN_BUTTON_USE, INPUT_PULLUP);
  if (PIN_BUTTON_REFILL >= 0) pinMode(PIN_BUTTON_REFILL, INPUT_PULLUP);
  scanner.begin(9600, SERIAL_8N1, PIN_SCANNER_RX, -1);
  loadCell.begin(PIN_HX711_DOUT, PIN_HX711_SCK);
  loadCell.set_scale(settings.getFloat("factor", 420.0));
  loadCell.tare(20);

  showMessage("Wi-Fi", WIFI_SSID, true);
  connectWifi();
  fetchItems();
  enter(IDLE);
}

void loop() {
  handleSerial();
  int x = 0, y = 0;
  bool tap = tapped(x, y);
  String code = readScanner();
  bool usePressed = pressed(PIN_BUTTON_USE);
  bool refillPressed = pressed(PIN_BUTTON_REFILL);

  if (mode != IDLE && millis() - modeStartedAt > TIMEOUT_MS) {
    showMessage("Cancelled", "Took too long", false);
    delay(1500);
    enter(IDLE);
    return;
  }

  switch (mode) {
    case IDLE:
      drawWeight(loadCell.get_units(2));
      if (usePressed || (tap && USE_BUTTON.contains(x, y))) { refilling = false; enter(PICK); }
      else if (refillPressed || (tap && REFILL_BUTTON.contains(x, y))) { refilling = true; enter(PICK); }
      break;

    case PICK:
      if (code.length()) {
        chosenBarcode = code;
        chosenId = "";
        chosenName = code;
        chosen();
        break;
      }
      if (usePressed || refillPressed) { enter(IDLE); break; }  // a physical button cancels
      if (!tap) break;
      if (CANCEL_BUTTON.contains(x, y)) { enter(IDLE); break; }
      if (UP_BUTTON.contains(x, y)) { listTop = max(0, listTop - ROWS); drawList(); break; }
      if (DOWN_BUTTON.contains(x, y)) {
        if (listTop + ROWS < itemCount) listTop += ROWS;
        drawList();
        break;
      }
      if (x >= LIST_X && x < LIST_X + LIST_W && y >= LIST_Y && y < LIST_Y + ROWS * ROW_H) {
        int index = listTop + (y - LIST_Y) / ROW_H;
        if (index < itemCount) {
          chosenBarcode = "";
          chosenId = items[index].id;
          chosenName = items[index].name;
          chosen();
        }
      }
      break;

    case TAKING:
      drawWeight(loadCell.get_units(2));
      if (refillPressed || (tap && CANCEL_BUTTON.contains(x, y))) { enter(IDLE); break; }
      if (usePressed || (tap && DONE_BUTTON.contains(x, y))) {
        showMessage("Weighing...", chosenName, true);
        float taken = gramsBefore - stableGrams();
        if (taken < 1) showMessage("Nothing taken", "The weight didn't drop", false);
        else send(taken);
        enter(RESULT);
      }
      break;

    case RESULT:
      // The answer stays up for 3 seconds, or until you tap.
      if (tap || millis() - modeStartedAt > 3000) enter(IDLE);
      break;
  }
}
