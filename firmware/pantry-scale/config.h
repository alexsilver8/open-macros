// Pins and settings for the open-macros kitchen scale.
// Which screen board. Both are ESP32-S3, 800 x 480, capacitive touch, with the same
// free pins, so only the panel settings in display.h change.
#define BOARD_5_INCH 5   // ESP32-8048S050C
#define BOARD_7_INCH 7   // ESP32-8048S070C
#ifndef BOARD
#define BOARD BOARD_7_INCH
#endif
#pragma once

// I2C bus shared by the touchscreen (GT911) and the load-cell board (NAU7802).
// The load-cell board plugs into P3: IO19 is SDA, IO20 is SCL.
// The touch chip's INT pin is not connected on either board (it is polled), so IO18 is free.
const int PIN_I2C_SDA = 19;
const int PIN_I2C_SCL = 20;
const int PIN_TOUCH_RESET = 38;

// GM65 barcode scanner on P4 (or P5): its TX goes to IO18. IO17 goes to its RX (not used yet).
const int PIN_SCANNER_RX = 18;
const int PIN_SCANNER_TX = 17;

// The microSD card slot.
const int PIN_SD_CS = 10;
const int PIN_SD_MOSI = 11;
const int PIN_SD_SCK = 12;
const int PIN_SD_MISO = 13;

const int SCREEN_W = 800;
const int SCREEN_H = 480;

// Where /api/scale lives, when a subscription token is set.
#define DEFAULT_SERVER "https://open-macros.vercel.app/api/scale"
// Ireland, with summer time. Change it in config.json on the SD card.
#define DEFAULT_TIMEZONE "GMT0IST,M3.5.0/1,M10.5.0"
