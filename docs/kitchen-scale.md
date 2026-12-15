# Kitchen scale

A 7" touchscreen food tracker for the kitchen counter. Put food on it, tap the item (or scan its barcode), take what you need, and it logs the calories and takes it out of your pantry.

**One device, two ways to use it:**

- **On its own.** Everything lives on the microSD card: your items, what's left of each, and the food log. You use it all from the touchscreen.
- **With the app.** Add a token from open-macros (Settings > Kitchen scale) and it also syncs with the app: items, stock and the log go both ways, and expiry dates come from the app.

The firmware is in [`firmware/pantry-scale`](../firmware/pantry-scale).

## Parts

| Part | Notes |
| --- | --- |
| ESP32-8048S070C | 7" 800 × 480 capacitive touchscreen with an ESP32-S3, 8 MB PSRAM and a microSD slot. The 5" ESP32-8048S050C works too (see below). |
| 5 kg load cell | the usual bar type, with a top plate and a base |
| SparkFun Qwiic Scale (NAU7802) | reads the load cell over I2C |
| GM65 barcode scanner | set to serial (UART) output |
| microSD card | any size, FAT32 |

## Wiring

The screen board uses almost every pin, so everything shares what's left. The touch chip and the scale board share one I2C bus.

| From | To on the screen board |
| --- | --- |
| NAU7802 SDA | P3 IO19 |
| NAU7802 SCL | P3 IO20 |
| NAU7802 3.3V / GND | P5 3.3V / GND |
| GM65 TX | P4 IO18 |
| GM65 RX | P4 IO17 (optional) |
| GM65 5V / GND | P1 5V / GND |
| Load cell red / black / white / green | NAU7802 E+ / E- / A- / A+ |

Both boards have the same headers, so the wiring is the same for 5" and 7". Don't do the "touch interrupt" hardware mod some guides mention: it uses IO18, which the scanner needs.

## Build and flash

1. Install the Arduino IDE, then the **esp32** boards package by Espressif.
2. Install these libraries: **lvgl** 9.2, **LovyanGFX**, **ArduinoJson** 7, **SparkFun Qwiic Scale NAU7802**.
3. Copy `firmware/pantry-scale/lv_conf.h` into your Arduino `libraries` folder, next to the `lvgl` folder.
4. Open `firmware/pantry-scale/pantry-scale.ino`. Pick the board **ESP32S3 Dev Module**, with **PSRAM: OPI PSRAM**, **Flash Size: 16MB** and **Partition Scheme: 16M Flash (3MB APP/9.9MB FATFS)**.
5. Using the 5" board? Change `#define BOARD BOARD_7_INCH` to `BOARD_5_INCH` in `config.h`.
6. Upload.

## Set it up

1. Put the microSD card in and turn the scale on. It creates `config.json` on the card.
2. Take the card out and fill in `config.json` on your computer:

```json
{
  "wifi": { "name": "Home Wi-Fi", "password": "..." },
  "subscription": { "token": "", "server": "https://open-macros.vercel.app/api/scale" },
  "timezone": "GMT0IST,M3.5.0/1,M10.5.0",
  "theme": "light",
  "targets": { "kcal": 2200, "protein": 150, "carbs": 220, "fat": 70 }
}
```

- Wi-Fi sets the clock and looks up new barcodes in Open Food Facts. Leave it empty to run fully offline.
- To sync with the app, open open-macros, go to **Settings > Kitchen scale**, tap **Connect a scale** and paste the token here. Leave it empty to keep the scale on its own.
- `theme` is `light` or `dark`.

3. Calibrate once. Open the Serial Monitor at 115200 baud with nothing on the scale and send `tare`. Put something you know the weight of on it (a 500 g pack) and send `cal 500`. Send `weight` to check.

## Using it

- **Use:** tap an item or scan it, take what you need off the scale, pick the meal and tap **Log**. "You took" is the most that was on the scale minus what's on it now.
- **Refill:** tap **Refill instead** (or **Pantry > Refill an item**), put the new pack on and tap **Add to pantry**. It adds the item's pack size, or the weight if there is none.
- **Eggs and other pieces** are counted by weight (one egg is about 60 g).
- **A new barcode:** tap the item it is (another brand of rice is still rice) and it's remembered, or tap **+ Add** to make a new item. With Wi-Fi the name and macros are filled in from Open Food Facts.
- **Food log** shows today by meal, with **Undo last entry**.
- **Pantry** shows what's running low, what's expiring soon, and what's left of everything.

## Another screen

The 5" and 7" boards are built in: pick one with `BOARD` in `config.h`. The screens are drawn for 800 × 480 and scale to fit, so for another ESP32-S3 RGB panel, add its pins to `display.h` and set `SCREEN_W` / `SCREEN_H` in `config.h`.

## Troubleshooting

- **The scanner beeps but nothing happens.** It may be in USB keyboard mode. Scan the "serial output" (UART/TTL) setup barcode in the GM65 manual.
- **"Scale not found".** Check the NAU7802 wires on P3 and P5.
- **"No SD card".** Use a FAT32 card and push it all the way in. Nothing is saved without one.
- **Changes waiting.** The scale keeps them on the card and sends them when Wi-Fi is back. If the token was removed in the app, add a new one to `config.json`.
- **Weights drift.** Make sure nothing touches the top plate, then `tare` and calibrate again.

## Security note

`config.json` holds your Wi-Fi password and scale token, so keep the card at home and never commit it. The token only lets the scale read your items and log food for your account, and you can remove it in Settings at any time. To keep the code simple, the scale doesn't check the server's certificate, so only use it on your own home Wi-Fi.
