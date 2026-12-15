#include "hardware.h"
#include <Preferences.h>
#include <Wire.h>
#include <SparkFun_Qwiic_Scale_NAU7802_Arduino_Library.h>
#include "config.h"

Hardware hardware;
static NAU7802 loadCell;
static HardwareSerial scanner(1);
static Preferences saved;

bool Hardware::begin() {
  scanner.begin(9600, SERIAL_8N1, PIN_SCANNER_RX, PIN_SCANNER_TX);
  saved.begin("scale", false);
  scaleOk = loadCell.begin(Wire);
  if (!scaleOk) return false;
  loadCell.setSampleRate(NAU7802_SPS_40);
  loadCell.calibrateAFE();
  loadCell.setCalibrationFactor(saved.getFloat("factor", 100.0f));
  // Zeroes itself at start, so keep the scale empty while it starts.
  loadCell.calculateZeroOffset(32);
  return true;
}

void Hardware::loop() {
  if (!scaleOk || millis() - lastRead < 60 || !loadCell.available()) return;
  lastRead = millis();
  float now = loadCell.getWeight(true, 1);
  history[historyAt] = now;
  historyAt = (historyAt + 1) % 6;
  // Quick to follow a big change, smooth for small wobbles.
  smoothed = fabs(now - smoothed) > 20 ? now : smoothed * 0.7f + now * 0.3f;
  if (fabs(smoothed) < 0.5f) smoothed = 0;
}

bool Hardware::steady() {
  float low = history[0], high = history[0];
  for (float g : history) {
    low = min(low, g);
    high = max(high, g);
  }
  return high - low <= 2.0f;
}

void Hardware::tare() {
  if (scaleOk) loadCell.calculateZeroOffset(32);
}

void Hardware::calibrate(float knownGrams) {
  if (!scaleOk || knownGrams <= 0) return;
  loadCell.calculateCalibrationFactor(knownGrams, 32);
  saved.putFloat("factor", loadCell.getCalibrationFactor());
}

String Hardware::readBarcode() {
  while (scanner.available()) {
    char c = scanner.read();
    if (c == '\r' || c == '\n') {
      String code = buffer;
      buffer = "";
      if (code.length() >= 8) return code;
    } else if (isDigit(c) && buffer.length() < 20) {
      buffer += c;
    }
  }
  return "";
}
