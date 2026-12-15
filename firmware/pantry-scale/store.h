// Everything the scale knows, kept on its microSD card.
//
// Every scale works on its own: items, stock and the food log live in JSON
// files on the card. With a subscription, Cloud (cloud.h) also sends each
// change to the open-macros app and brings back what the phone changed.
//
// Files on the card:
//   /config.json        Wi-Fi, subscription token, time zone, theme, targets
//   /items.json         your items, with what's left of each
//   /log/2026-12-15.json one file per day of logged food
//   /outbox.json        changes waiting to go to the cloud
#pragma once
#include <Arduino.h>
#include <ArduinoJson.h>
#include <vector>

struct Macros {
  float kcal = 0, protein = 0, carbs = 0, fat = 0;
};

struct Item {
  String id;               // a cloud id, or "L..." for one made on this scale
  String name;
  bool pieces = false;     // counted in pieces, like eggs
  String pieceName;        // "egg"
  float pieceGrams = 0;    // what one weighs, so the scale can count them
  Macros per;              // per 100 g, or per piece
  std::vector<String> barcodes;
  float packSize = 0;      // grams or pieces in one pack; 0 when unknown
  float keepAtLeast = 1;   // packs to keep at home
  float left = 0;          // grams or pieces in the pantry
  String nextExpiry;       // YYYY-MM-DD, from the cloud
};

struct Entry {
  String id;        // "L..." on this scale
  String cloudId;   // the entry in the app, once synced
  time_t at = 0;
  String meal;      // Breakfast, Lunch, Dinner, Snack
  String itemId;
  String name;
  float amount = 0; // grams or pieces
  bool pieces = false;
  float grams = 0;  // what the scale weighed
  Macros eaten;
  String how;       // "weighed", "scanned", "counted 2"
};

struct Config {
  String wifiName, wifiPassword;
  String token;     // the subscription: empty means this scale is local only
  String server;
  String timezone;
  bool dark = false;
  Macros targets;
};

class Store {
 public:
  Config config;
  std::vector<Item> items;     // most used first
  std::vector<Entry> today;    // oldest first
  bool cardOk = false;

  bool begin();
  void saveConfig();

  Item *byId(const String &id);
  Item *byBarcode(const String &barcode);
  std::vector<Item *> search(const String &query);

  // What's been eaten today, added up.
  Macros eatenToday() const;

  // Logs what was taken off the scale and takes it out of the pantry.
  Entry &logUse(Item &item, float grams, const String &meal, const String &how, const String &barcode);
  // Adds a pack: the item's pack size, or what the scale weighed.
  float refill(Item &item, float grams, const String &barcode);
  // A new item, named on the scale.
  Item &addItem(const String &name, bool pieces, float pieceGrams, const String &barcode, const Macros &per);
  // Another brand of an item you have.
  void linkBarcode(Item &item, const String &barcode);
  // Takes back the newest entry and puts its stock back. False when there is none.
  bool undoLast(String &message);

  // Turns grams on the scale into the item's unit (pieces are rounded).
  float amountFor(const Item &item, float grams) const;
  Macros macrosFor(const Item &item, float amount) const;
  String amountText(const Item &item, float amount) const;

  // The day's file is picked by the clock, so call this when the date changes.
  void loadToday();
  String todayKey() const;

  // For Cloud.
  JsonDocument outbox;
  void saveOutbox();
  void queue(JsonDocument &change);
  void replaceFromCloud(JsonObject snapshot);
  void saveItems();
  void saveToday();

 private:
  void loadItems();
  void loadConfig();
  void loadOutbox();
  String newLocalId();
};

extern Store store;
