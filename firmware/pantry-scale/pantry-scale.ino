// open-macros kitchen scale: a touchscreen food tracker that weighs and scans.
//
// Works on its own with a microSD card. With a subscription token in
// config.json it also syncs with the open-macros app. See docs/kitchen-scale.md.
//
// Board-specific parts live in config.h (pins, screen size) and display.h
// (panel and touch driver). The screens scale to any size.
#include <Wire.h>
#include <lvgl.h>
#include "config.h"
#include "display.h"
#include "store.h"
#include "cloud.h"
#include "hardware.h"
#include "ui.h"

static Display lcd;
static Touch touch;

// LVGL draws a band of the screen at a time into this buffer (in PSRAM).
static const int BAND_LINES = 40;
static uint8_t *drawBuffer;

static void flush(lv_display_t *display, const lv_area_t *area, uint8_t *pixels) {
  int w = area->x2 - area->x1 + 1;
  int h = area->y2 - area->y1 + 1;
  lcd.pushImage(area->x1, area->y1, w, h, (lgfx::rgb565_t *)pixels);
  lv_display_flush_ready(display);
}

static void readTouch(lv_indev_t *, lv_indev_data_t *data) {
  int x, y;
  if (touch.read(x, y)) {
    data->point.x = x;
    data->point.y = y;
    data->state = LV_INDEV_STATE_PRESSED;
  } else {
    data->state = LV_INDEV_STATE_RELEASED;
  }
}

// Serial commands for setting up the scale: "tare", "cal 500", "weight".
static void serialCommands() {
  if (!Serial.available()) return;
  String line = Serial.readStringUntil('\n');
  line.trim();
  if (line == "tare") {
    hardware.tare();
    Serial.println("Zeroed");
  } else if (line.startsWith("cal ")) {
    float known = line.substring(4).toFloat();
    if (known <= 0) return (void)Serial.println("Use: cal 500 (with 500 g on the scale)");
    hardware.calibrate(known);
    Serial.printf("Calibrated: now %.1f g\n", hardware.grams());
  } else if (line == "weight") {
    Serial.printf("%.1f g\n", hardware.grams());
  } else if (line.length()) {
    Serial.println("Commands: tare, cal <grams>, weight");
  }
}

void setup() {
  Serial.begin(115200);
  Wire.begin(PIN_I2C_SDA, PIN_I2C_SCL, 400000);

  lcd.init();
  lcd.setBrightness(255);
  lcd.fillScreen(TFT_WHITE);
  touch.begin();

  lv_init();
  lv_tick_set_cb([]() -> uint32_t { return millis(); });
  lv_display_t *display = lv_display_create(SCREEN_W, SCREEN_H);
  size_t bytes = SCREEN_W * BAND_LINES * 2;
  drawBuffer = (uint8_t *)heap_caps_malloc(bytes, MALLOC_CAP_SPIRAM);
  if (!drawBuffer) drawBuffer = (uint8_t *)malloc(bytes);
  lv_display_set_buffers(display, drawBuffer, nullptr, bytes, LV_DISPLAY_RENDER_MODE_PARTIAL);
  lv_display_set_flush_cb(display, flush);
  lv_indev_t *pointer = lv_indev_create();
  lv_indev_set_type(pointer, LV_INDEV_TYPE_POINTER);
  lv_indev_set_read_cb(pointer, readTouch);

  store.begin();
  hardware.begin();
  cloud.begin();
  ui::begin();
}

void loop() {
  lv_timer_handler();
  hardware.loop();
  String barcode = hardware.readBarcode();
  if (barcode.length()) ui::scanned(barcode);
  cloud.loop();
  ui::tick();
  serialCommands();
  delay(5);
}
