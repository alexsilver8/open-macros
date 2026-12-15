// The load cell (through a NAU7802 board) and the GM65 barcode scanner.
#pragma once
#include <Arduino.h>

class Hardware {
 public:
  bool begin();      // call after Wire.begin()
  void loop();       // keeps the weight fresh
  float grams() { return smoothed; }
  bool scaleOk = false;
  // Same reading for a moment, so a number can be trusted.
  bool steady();
  void tare();
  // Works out the calibration with a known weight on the scale, and saves it.
  void calibrate(float knownGrams);

  // A barcode once the scanner has read a whole one, otherwise "".
  String readBarcode();

 private:
  float smoothed = 0;
  float history[6] = {0};
  int historyAt = 0;
  unsigned long lastRead = 0;
  String buffer;
};

extern Hardware hardware;
