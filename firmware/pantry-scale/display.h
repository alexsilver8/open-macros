// The screen (5" ESP32-8048S050C or 7" ESP32-8048S070C, picked in config.h) and its GT911 touch chip.
// For another panel, change this file and SCREEN_W / SCREEN_H in config.h: the screens scale to fit.
#pragma once
#include <Arduino.h>
#include <Wire.h>
#define LGFX_USE_V1
#include <LovyanGFX.hpp>
#include <lgfx/v1/platforms/esp32s3/Panel_RGB.hpp>
#include <lgfx/v1/platforms/esp32s3/Bus_RGB.hpp>
#include "config.h"

class Display : public lgfx::LGFX_Device {
  lgfx::Bus_RGB bus;
  lgfx::Panel_RGB panel;
  lgfx::Light_PWM light;

 public:
  Display() {
    {
      auto cfg = panel.config();
      cfg.memory_width = SCREEN_W;
      cfg.memory_height = SCREEN_H;
      cfg.panel_width = SCREEN_W;
      cfg.panel_height = SCREEN_H;
      panel.config(cfg);
    }
    {
      auto cfg = panel.config_detail();
      cfg.use_psram = 1;
      panel.config_detail(cfg);
    }
    {
      auto cfg = bus.config();
      cfg.panel = &panel;
#if BOARD == BOARD_7_INCH
      // ESP32-8048S070C (7")
      cfg.pin_d0 = GPIO_NUM_15;   // blue
      cfg.pin_d1 = GPIO_NUM_7;
      cfg.pin_d2 = GPIO_NUM_6;
      cfg.pin_d3 = GPIO_NUM_5;
      cfg.pin_d4 = GPIO_NUM_4;
      cfg.pin_d5 = GPIO_NUM_9;    // green
      cfg.pin_d6 = GPIO_NUM_46;
      cfg.pin_d7 = GPIO_NUM_3;
      cfg.pin_d8 = GPIO_NUM_8;
      cfg.pin_d9 = GPIO_NUM_16;
      cfg.pin_d10 = GPIO_NUM_1;
      cfg.pin_d11 = GPIO_NUM_14;  // red
      cfg.pin_d12 = GPIO_NUM_21;
      cfg.pin_d13 = GPIO_NUM_47;
      cfg.pin_d14 = GPIO_NUM_48;
      cfg.pin_d15 = GPIO_NUM_45;
      cfg.pin_henable = GPIO_NUM_41;
      cfg.pin_vsync = GPIO_NUM_40;
      cfg.pin_hsync = GPIO_NUM_39;
      cfg.pin_pclk = GPIO_NUM_42;
      cfg.freq_write = 12500000;
      cfg.hsync_front_porch = 210;
      cfg.hsync_pulse_width = 30;
      cfg.hsync_back_porch = 16;
      cfg.vsync_front_porch = 22;
      cfg.vsync_pulse_width = 13;
      cfg.vsync_back_porch = 10;
#else
      // ESP32-8048S050C (5")
      cfg.pin_d0 = GPIO_NUM_8;    // blue
      cfg.pin_d1 = GPIO_NUM_3;
      cfg.pin_d2 = GPIO_NUM_46;
      cfg.pin_d3 = GPIO_NUM_9;
      cfg.pin_d4 = GPIO_NUM_1;
      cfg.pin_d5 = GPIO_NUM_5;    // green
      cfg.pin_d6 = GPIO_NUM_6;
      cfg.pin_d7 = GPIO_NUM_7;
      cfg.pin_d8 = GPIO_NUM_15;
      cfg.pin_d9 = GPIO_NUM_16;
      cfg.pin_d10 = GPIO_NUM_4;
      cfg.pin_d11 = GPIO_NUM_45;  // red
      cfg.pin_d12 = GPIO_NUM_48;
      cfg.pin_d13 = GPIO_NUM_47;
      cfg.pin_d14 = GPIO_NUM_21;
      cfg.pin_d15 = GPIO_NUM_14;
      cfg.pin_henable = GPIO_NUM_40;
      cfg.pin_vsync = GPIO_NUM_41;
      cfg.pin_hsync = GPIO_NUM_39;
      cfg.pin_pclk = GPIO_NUM_42;
      cfg.freq_write = 16000000;
      cfg.hsync_front_porch = 8;
      cfg.hsync_pulse_width = 4;
      cfg.hsync_back_porch = 8;
      cfg.vsync_front_porch = 8;
      cfg.vsync_pulse_width = 4;
      cfg.vsync_back_porch = 8;
#endif
      // Both boards: pins and timings from their published definitions.
      cfg.hsync_polarity = 0;
      cfg.vsync_polarity = 0;
      cfg.pclk_active_neg = 1;
      cfg.pclk_idle_high = 0;
      bus.config(cfg);
    }
    panel.setBus(&bus);
    {
      auto cfg = light.config();
      cfg.pin_bl = GPIO_NUM_2;
      light.config(cfg);
    }
    panel.light(&light);
    setPanel(&panel);
  }
};

// GT911 touch, read over the shared I2C bus (Wire), so the load-cell board can use it too.
class Touch {
 public:
  bool begin() {
    pinMode(PIN_TOUCH_RESET, OUTPUT);
    digitalWrite(PIN_TOUCH_RESET, LOW);
    delay(10);
    digitalWrite(PIN_TOUCH_RESET, HIGH);
    delay(60);
    for (uint8_t candidate : {0x5D, 0x14}) {
      Wire.beginTransmission(candidate);
      if (Wire.endTransmission() == 0) {
        address = candidate;
        return true;
      }
    }
    return false;
  }

  // True while a finger is down, with where it is.
  bool read(int &x, int &y) {
    if (!address) return false;
    uint8_t status = 0;
    if (!readRegister(0x814E, &status, 1)) return false;
    if (!(status & 0x80)) return lastDown && (x = lastX, y = lastY, true);
    uint8_t count = status & 0x0F;
    bool down = false;
    if (count > 0) {
      uint8_t point[8];
      if (readRegister(0x8150, point, 4)) {
        lastX = point[0] | (point[1] << 8);
        lastY = point[2] | (point[3] << 8);
        down = true;
      }
    }
    writeRegister(0x814E, 0);
    lastDown = down;
    x = lastX;
    y = lastY;
    return down;
  }

 private:
  uint8_t address = 0;
  bool lastDown = false;
  int lastX = 0, lastY = 0;

  bool readRegister(uint16_t reg, uint8_t *out, size_t length) {
    Wire.beginTransmission(address);
    Wire.write(reg >> 8);
    Wire.write(reg & 0xFF);
    if (Wire.endTransmission(false) != 0) return false;
    if (Wire.requestFrom(address, (uint8_t)length) != length) return false;
    for (size_t i = 0; i < length; i++) out[i] = Wire.read();
    return true;
  }

  void writeRegister(uint16_t reg, uint8_t value) {
    Wire.beginTransmission(address);
    Wire.write(reg >> 8);
    Wire.write(reg & 0xFF);
    Wire.write(value);
    Wire.endTransmission();
  }
};
