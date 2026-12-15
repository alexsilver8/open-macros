// The screens, built with LVGL to match the approved design (pantry-scale-ui):
// Today, Weigh, Add an item, Food log and Pantry, in light or dark.
#pragma once
#include <Arduino.h>

namespace ui {

enum class Screen { Today, Log, Pantry, Weigh, Add };

void begin();
// Call every loop: live weight, the status pill, and redraws after a sync.
void tick();
// A barcode came from the scanner.
void scanned(const String &barcode);

void show(Screen screen);

}  // namespace ui
