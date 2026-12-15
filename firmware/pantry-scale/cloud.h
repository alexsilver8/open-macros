// Wi-Fi, the clock, Open Food Facts, and (with a subscription) syncing with the app.
#pragma once
#include <Arduino.h>
#include "store.h"

class Cloud {
 public:
  void begin();
  // Call often. Reconnects, and with a subscription sends changes and fetches
  // the app's view every minute, or soon after something changed.
  void loop();
  void syncSoon() { nextSync = 0; }

  bool wifiOk();
  bool subscribed() { return store.config.token.length() > 0; }
  // A short line for the status pill: "Synced", "3 changes waiting", "No Wi-Fi".
  String status();

  // Looks a barcode up in Open Food Facts, which needs only Wi-Fi.
  bool lookUp(const String &barcode, String &name, Macros &per);

  // Set when the app's view has just been loaded, so the screens can redraw.
  bool changed = false;

 private:
  unsigned long nextSync = 0;
  unsigned long lastWifiTry = 0;
  String lastError;
  bool sendOutbox();
  bool fetchSnapshot();
};

extern Cloud cloud;
