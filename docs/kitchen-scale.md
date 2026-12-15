# Kitchen scale

A small box on the kitchen counter: a scale with a touchscreen and a barcode scanner.

- **Refill:** tap Refill, scan the pack or tap the item on screen, and put it on the scale. It's added to your stock.
- **Use:** tap Use, scan it or tap it, and leave it on the scale. Take what you need, put the rest back, and tap Done. What you took comes off your stock and is logged to today's diary.

The phone app keeps working as before.

## What it knows

- **Packets with a barcode.** Scan them. The first time you scan a new barcode with your phone, the app asks **Which item is this?** Pick "Rice" and that brand counts as Rice from then on, for the phone and the scale. Or tap **It's a new item**.
- **Fruit, veg and other loose food.** There's no barcode, so pick it on the screen. In the app, open the food and tick **Show on the kitchen scale**. The list on the scale shows the items you log most at the top, and you scroll for the rest.
- **Your own stickers.** For loose food you keep in a jar, you can print a barcode sticker and link it to the item, the same way as another brand. Use codes starting with 2 (for example `2000000000015`): shops keep that range for their own labels, so it won't clash with a real product.
- **Eggs and other pieces.** Foods counted in pieces are counted by weight. Set **What does one weigh?** on the food (eggs are set to 60 g). Taking 125 g of eggs logs 2 eggs.

## How it counts

- **Refill** adds one pack. If the food has a pack size, that's what's added. If not, it adds what the scale weighed, which includes the packaging.
- **Use** logs the weight that went down between Use and Done, at the food's calories. It comes off the pack that expires first, the same as logging in the app. Delete the entry in the app and the stock goes back.
- If something goes wrong, the screen says so and nothing is saved. Tap Cancel at any time; it also gives up after two minutes.

## Parts

| Part | Notes |
| --- | --- |
| ESP32-2432S028R ("Cheap Yellow Display") | An ESP32 with a 2.8" touchscreen built in |
| 5 kg load cell with HX711 board | Usually sold together |
| GM65 barcode scanner module | Comes with a cable |
| Jumper wires | The board comes with small JST plugs for its connectors |
| Two flat boards | The load cell is screwed between them: one is the base, one is the plate you put food on |
| USB cable and phone charger | Powers everything |

Physical Use and Refill buttons are optional. The board only has one spare pin left (GPIO 26, on the speaker connector), so the buttons are on the screen by default. To add one, set `PIN_BUTTON_USE` or `PIN_BUTTON_REFILL` near the top of the sketch.

## Wiring

The board has small connectors on its edges, labelled P1, P3 and CN1.

**Load cell to HX711** (wire colours are the usual ones; check your cell's label)

| Load cell wire | HX711 pin |
| --- | --- |
| Red | E+ |
| Black | E- |
| White | A- |
| Green | A+ |

**HX711 to the board**

| HX711 | Board |
| --- | --- |
| VCC | 3.3V (CN1) |
| GND | GND (CN1) |
| DT | GPIO 35 (P3) |
| SCK | GPIO 22 (P3 or CN1) |

**GM65 scanner to the board**

| GM65 | Board |
| --- | --- |
| VCC | VIN, which is 5V (P1) |
| GND | GND (P1) |
| TX | GPIO 27 (CN1) |
| RX | not needed |

## Set it up

1. **Arduino IDE.** Install it from arduino.cc. In Settings, add this to "Additional boards manager URLs":
   `https://raw.githubusercontent.com/espressif/arduino-esp32/gh-pages/package_esp32_index.json`
   Then in Boards Manager, install **esp32 by Espressif**.
2. **Libraries.** In Library Manager, install **LovyanGFX**, **HX711** (by Bogdan Necula) and **ArduinoJson**.
3. **Get a token.** In the app, open Settings › Kitchen scale › **Connect a scale**. Copy the token.
4. **Fill in your details.** In `firmware/pantry-scale`, copy `secrets.example.h` to `secrets.h`. Put in your Wi-Fi name, password and the token. `secrets.h` never goes to GitHub.
5. **Upload.** Open `firmware/pantry-scale/pantry-scale.ino`, pick **ESP32 Dev Module** and your port, and press Upload. Keep the scale empty while it starts: it zeroes itself.
6. **Calibrate once.** Open Serial Monitor at 115200. Put something you know the weight of on the scale (a 500 g bag of pasta works). Type `cal 500` and press Enter. It's saved on the board, so there's nothing to upload again.
7. **If taps land in the wrong place,** type `touch` in Serial Monitor and tap the corners it shows. That's saved too.

Serial Monitor also understands `tare` (zero the empty scale) and `weight` (print what's on it).

## Troubleshooting

- **The scanner beeps but nothing happens.** It may be set to USB keyboard mode. Scan the "serial output" (UART/TTL) setup barcode in the GM65 manual.
- **The screen stays white or looks wrong.** Some newer boards have a different screen chip. Tell Claude which board you have and the code can be changed.
- **"Scale not connected".** The token is wrong or the scale was removed in Settings. Connect it again and update `secrets.h`.
- **"Add it in the app first".** Scan that product with your phone once.
- **"Set its weight in app".** It's counted in pieces. Set what one weighs on the food.
- **Weights drift.** Make sure nothing touches the top plate, and calibrate again.

## Security note

The token only lets the scale see the items you ticked, add stock and log food for your account. You can remove a scale in Settings at any time. To keep the code simple, the scale doesn't check the server's certificate, so only use it on your own home Wi-Fi.
