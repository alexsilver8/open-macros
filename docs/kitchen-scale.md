# Kitchen scale

> This is the first version: a small screen, two buttons and a scanner. A version with a bigger touchscreen, item tiles (fruit, veg and your own items) and adding items on the scale is being designed. The app and server side of it are ready already.

A small box on the kitchen counter: a scale with a barcode scanner and two buttons.

- **Refill:** press Refill, scan the new pack, put it on the scale. It's added to your stock.
- **Use:** press Use, scan the food and leave it on the scale. Take what you need, put the rest back, press Use again. The grams you took come off your stock and are logged to today's diary.

The phone app keeps working as before. The scale only knows foods you've already added in the app, so scan a new product with your phone once first.

## Parts

| Part | Notes |
| --- | --- |
| ESP32 dev board | Any "ESP32 DevKit" with a USB port |
| 5 kg load cell with HX711 board | Usually sold together |
| GM65 barcode scanner module | Comes with a cable |
| 2 push buttons | Use and Refill |
| 0.96" OLED screen, SSD1306, I2C | Optional, but you'll want it to see messages |
| Breadboard and jumper wires | |
| Two flat boards | The load cell is screwed between them: one is the base, one is the plate you put food on |
| USB cable and phone charger | Powers the ESP32 |

## Wiring

**Load cell to HX711** (wire colours are the usual ones; check your cell's label)

| Load cell wire | HX711 pin |
| --- | --- |
| Red | E+ |
| Black | E- |
| White | A- |
| Green | A+ |

**HX711 to ESP32**

| HX711 | ESP32 |
| --- | --- |
| VCC | 3V3 |
| GND | GND |
| DT | GPIO 4 |
| SCK | GPIO 5 |

**GM65 scanner to ESP32**

| GM65 | ESP32 |
| --- | --- |
| VCC | 5V (called VIN on some boards) |
| GND | GND |
| TX | GPIO 16 |
| RX | GPIO 17 |

**Buttons:** each one has two legs. One leg to GND, the other to the pin.

| Button | ESP32 |
| --- | --- |
| Use | GPIO 25 |
| Refill | GPIO 26 |

**OLED screen (optional)**

| OLED | ESP32 |
| --- | --- |
| VCC | 3V3 |
| GND | GND |
| SDA | GPIO 21 |
| SCL | GPIO 22 |

No screen? Open `pantry-scale.ino` and change `#define USE_SCREEN 1` to `0`.

## Set it up

1. **Arduino IDE.** Install it from arduino.cc. In Settings, add this to "Additional boards manager URLs":
   `https://raw.githubusercontent.com/espressif/arduino-esp32/gh-pages/package_esp32_index.json`
   Then in Boards Manager, install **esp32 by Espressif**.
2. **Libraries.** In Library Manager, install **HX711** (by Bogdan Necula), **ArduinoJson**, **Adafruit SSD1306** and **Adafruit GFX**.
3. **Get a token.** In the app, open Settings › Kitchen scale › **Connect a scale**. Copy the token.
4. **Fill in your details.** In `firmware/pantry-scale`, copy `secrets.example.h` to `secrets.h`. Put in your Wi-Fi name, password and the token. `secrets.h` never goes to GitHub.
5. **Upload.** Open `firmware/pantry-scale/pantry-scale.ino`, pick your board (ESP32 Dev Module) and port, and press Upload. Keep the scale empty while it starts: it zeroes itself.
6. **Calibrate once.** Open Serial Monitor at 115200. Put something you know the weight of on the scale (a 500 g bag of pasta works). Type `cal 500` and press Enter. Copy the number it prints into `calibrationFactor` near the top of the sketch and upload again.

Serial Monitor also understands `tare` (zero the empty scale) and `weight` (print what's on it).

## How it counts

- **Refill** adds one pack. If the food has a pack size in the app (it's filled in from the barcode when it can be), that's what's added. If not, it adds what the scale weighed, which includes the packaging.
- **Use** logs the weight that went down between your two presses, at the food's calories per 100 g. It comes off the pack that expires first, the same as logging in the app. Delete the entry in the app and the stock goes back.
- Foods counted in pieces, like eggs, are counted by weight. Set **What does one weigh?** on the food in the app (eggs are set to 60 g).
- Another brand of something you have, like rice or pasta, counts as the same item once you've told the app which item it is. The app asks the first time you scan it.
- If something goes wrong, the screen says so and nothing is saved. Press either button to cancel at any time; it also gives up after two minutes.

## Troubleshooting

- **The scanner beeps but nothing happens.** It may be set to USB keyboard mode. Scan the "serial output" (UART/TTL) setup barcode in the GM65 manual.
- **"Scale not connected".** The token is wrong or the scale was removed in Settings. Connect it again and update `secrets.h`.
- **"New barcode".** Scan that product with your phone once. The app asks which item it is, or adds it as a new one.
- **Weights drift.** Make sure nothing touches the top plate, and calibrate again.

## Security note

The token only lets the scale add stock and log food for your account. You can remove a scale in Settings at any time. To keep the code simple, the scale doesn't check the server's certificate, so only use it on your own home Wi-Fi.
