#include "store.h"
#include <SD.h>
#include <SPI.h>
#include "config.h"

Store store;
static SPIClass sdSpi(FSPI);

static const char *MEALS[] = {"Breakfast", "Lunch", "Dinner", "Snack"};

// ---- Reading and writing JSON files ---------------------------------------------

static bool readJson(const char *path, JsonDocument &doc) {
  File file = SD.open(path, FILE_READ);
  if (!file) return false;
  DeserializationError error = deserializeJson(doc, file);
  file.close();
  return !error;
}

// Writes to a temporary file first, so a power cut never leaves half a file.
static bool writeJson(const char *path, JsonDocument &doc) {
  String temporary = String(path) + ".tmp";
  File file = SD.open(temporary, FILE_WRITE);
  if (!file) return false;
  serializeJson(doc, file);
  file.close();
  SD.remove(path);
  return SD.rename(temporary, path);
}

static void readMacros(JsonObjectConst in, Macros &out) {
  out.kcal = in["kcal"] | 0.0f;
  out.protein = in["protein"] | 0.0f;
  out.carbs = in["carbs"] | 0.0f;
  out.fat = in["fat"] | 0.0f;
}

static void writeMacros(JsonObject out, const Macros &in) {
  out["kcal"] = in.kcal;
  out["protein"] = in.protein;
  out["carbs"] = in.carbs;
  out["fat"] = in.fat;
}

// ---- Starting up -------------------------------------------------------------------------

bool Store::begin() {
  sdSpi.begin(PIN_SD_SCK, PIN_SD_MISO, PIN_SD_MOSI, PIN_SD_CS);
  cardOk = SD.begin(PIN_SD_CS, sdSpi);
  if (cardOk && !SD.exists("/log")) SD.mkdir("/log");
  loadConfig();
  loadItems();
  loadOutbox();
  loadToday();
  return cardOk;
}

void Store::loadConfig() {
  JsonDocument doc;
  readJson("/config.json", doc);
  config.wifiName = doc["wifi"]["name"] | "";
  config.wifiPassword = doc["wifi"]["password"] | "";
  config.token = doc["subscription"]["token"] | "";
  config.server = doc["subscription"]["server"] | DEFAULT_SERVER;
  config.timezone = doc["timezone"] | DEFAULT_TIMEZONE;
  config.dark = String(doc["theme"] | "light") == "dark";
  config.targets.kcal = doc["targets"]["kcal"] | 2200.0f;
  config.targets.protein = doc["targets"]["protein"] | 140.0f;
  config.targets.carbs = doc["targets"]["carbs"] | 250.0f;
  config.targets.fat = doc["targets"]["fat"] | 70.0f;
  if (cardOk && !SD.exists("/config.json")) saveConfig();  // leaves a file to fill in
}

void Store::saveConfig() {
  JsonDocument doc;
  doc["wifi"]["name"] = config.wifiName;
  doc["wifi"]["password"] = config.wifiPassword;
  doc["subscription"]["token"] = config.token;
  doc["subscription"]["server"] = config.server;
  doc["timezone"] = config.timezone;
  doc["theme"] = config.dark ? "dark" : "light";
  writeMacros(doc["targets"].to<JsonObject>(), config.targets);
  writeJson("/config.json", doc);
}

void Store::loadItems() {
  items.clear();
  JsonDocument doc;
  if (!readJson("/items.json", doc)) return;
  for (JsonObjectConst in : doc.as<JsonArrayConst>()) {
    Item item;
    item.id = in["id"] | "";
    item.name = in["name"] | "";
    item.pieces = String(in["unit"] | "g") == "piece";
    item.pieceName = in["pieceName"] | "";
    item.pieceGrams = in["pieceGrams"] | 0.0f;
    readMacros(in, item.per);
    for (JsonVariantConst code : in["barcodes"].as<JsonArrayConst>()) item.barcodes.push_back(code.as<String>());
    item.packSize = in["packSize"] | 0.0f;
    item.keepAtLeast = in["keepAtLeast"] | 1.0f;
    item.left = in["left"] | 0.0f;
    item.nextExpiry = in["nextExpiry"] | "";
    if (item.id.length() && item.name.length()) items.push_back(item);
  }
}

void Store::saveItems() {
  JsonDocument doc;
  JsonArray out = doc.to<JsonArray>();
  for (const Item &item : items) {
    JsonObject o = out.add<JsonObject>();
    o["id"] = item.id;
    o["name"] = item.name;
    o["unit"] = item.pieces ? "piece" : "g";
    o["pieceName"] = item.pieceName;
    o["pieceGrams"] = item.pieceGrams;
    writeMacros(o, item.per);
    JsonArray codes = o["barcodes"].to<JsonArray>();
    for (const String &code : item.barcodes) codes.add(code);
    o["packSize"] = item.packSize;
    o["keepAtLeast"] = item.keepAtLeast;
    o["left"] = item.left;
    o["nextExpiry"] = item.nextExpiry;
  }
  writeJson("/items.json", doc);
}

String Store::todayKey() const {
  time_t now = time(nullptr);
  if (now < 1700000000) return "undated";  // the clock isn't set yet
  struct tm local;
  localtime_r(&now, &local);
  char key[11];
  strftime(key, sizeof(key), "%Y-%m-%d", &local);
  return key;
}

void Store::loadToday() {
  today.clear();
  JsonDocument doc;
  String path = "/log/" + todayKey() + ".json";
  if (!readJson(path.c_str(), doc)) return;
  for (JsonObjectConst in : doc.as<JsonArrayConst>()) {
    Entry entry;
    entry.id = in["id"] | "";
    entry.cloudId = in["cloudId"] | "";
    entry.at = in["at"] | 0;
    entry.meal = in["meal"] | "Snack";
    entry.itemId = in["itemId"] | "";
    entry.name = in["name"] | "";
    entry.amount = in["amount"] | 0.0f;
    entry.pieces = in["pieces"] | false;
    entry.grams = in["grams"] | 0.0f;
    readMacros(in["eaten"], entry.eaten);
    entry.how = in["how"] | "";
    today.push_back(entry);
  }
}

void Store::saveToday() {
  JsonDocument doc;
  JsonArray out = doc.to<JsonArray>();
  for (const Entry &entry : today) {
    JsonObject o = out.add<JsonObject>();
    o["id"] = entry.id;
    o["cloudId"] = entry.cloudId;
    o["at"] = entry.at;
    o["meal"] = entry.meal;
    o["itemId"] = entry.itemId;
    o["name"] = entry.name;
    o["amount"] = entry.amount;
    o["pieces"] = entry.pieces;
    o["grams"] = entry.grams;
    writeMacros(o["eaten"].to<JsonObject>(), entry.eaten);
    o["how"] = entry.how;
  }
  String path = "/log/" + todayKey() + ".json";
  writeJson(path.c_str(), doc);
}

void Store::loadOutbox() {
  if (!readJson("/outbox.json", outbox) || !outbox.is<JsonArray>()) outbox.to<JsonArray>();
}

void Store::saveOutbox() { writeJson("/outbox.json", outbox); }

// Only a scale with a subscription sends its changes anywhere.
void Store::queue(JsonDocument &change) {
  if (!config.token.length()) return;
  outbox.as<JsonArray>().add(change.as<JsonObject>());
  saveOutbox();
}

String Store::newLocalId() {
  return "L" + String((uint32_t)time(nullptr), HEX) + String(esp_random() & 0xFFFF, HEX);
}

// ---- Looking things up ---------------------------------------------------------------------

Item *Store::byId(const String &id) {
  for (Item &item : items)
    if (item.id == id) return &item;
  return nullptr;
}

Item *Store::byBarcode(const String &barcode) {
  String code = barcode.length() == 12 ? "0" + barcode : barcode;  // UPC-A as EAN-13, like the app
  for (Item &item : items)
    for (const String &known : item.barcodes)
      if (known == code) return &item;
  return nullptr;
}

std::vector<Item *> Store::search(const String &query) {
  std::vector<Item *> found;
  String q = query;
  q.trim();
  q.toLowerCase();
  for (Item &item : items) {
    String name = item.name;
    name.toLowerCase();
    if (!q.length() || name.indexOf(q) >= 0) found.push_back(&item);
  }
  return found;
}

Macros Store::eatenToday() const {
  Macros total;
  for (const Entry &entry : today) {
    total.kcal += entry.eaten.kcal;
    total.protein += entry.eaten.protein;
    total.carbs += entry.eaten.carbs;
    total.fat += entry.eaten.fat;
  }
  return total;
}

float Store::amountFor(const Item &item, float grams) const {
  if (!item.pieces) return roundf(grams);
  if (item.pieceGrams <= 0) return 0;
  return roundf(grams / item.pieceGrams);
}

Macros Store::macrosFor(const Item &item, float amount) const {
  float factor = item.pieces ? amount : amount / 100.0f;
  Macros m;
  m.kcal = item.per.kcal * factor;
  m.protein = item.per.protein * factor;
  m.carbs = item.per.carbs * factor;
  m.fat = item.per.fat * factor;
  return m;
}

String Store::amountText(const Item &item, float amount) const {
  if (!item.pieces) {
    if (amount >= 1000) return String(amount / 1000.0f, 1) + " kg";
    return String((int)roundf(amount)) + " g";
  }
  int n = (int)roundf(amount);
  String name = item.pieceName.length() ? item.pieceName : "piece";
  return String(n) + " " + name + (n == 1 ? "" : "s");
}

// ---- Changes ------------------------------------------------------------------------------

Entry &Store::logUse(Item &item, float grams, const String &meal, const String &how, const String &barcode) {
  Entry entry;
  entry.id = newLocalId();
  entry.at = time(nullptr);
  entry.meal = meal;
  entry.itemId = item.id;
  entry.name = item.name;
  entry.pieces = item.pieces;
  entry.grams = roundf(grams);
  entry.amount = amountFor(item, grams);
  entry.eaten = macrosFor(item, entry.amount);
  entry.how = item.pieces ? "counted " + String((int)entry.amount) : how;
  item.left = max(0.0f, item.left - entry.amount);
  today.push_back(entry);
  saveToday();
  saveItems();

  JsonDocument change;
  change["action"] = "use";
  change["grams"] = entry.grams;
  change["localEntryId"] = entry.id;
  if (barcode.length()) change["barcode"] = barcode;
  else change["foodId"] = item.id;
  queue(change);
  return today.back();
}

float Store::refill(Item &item, float grams, const String &barcode) {
  float added = item.packSize > 0 ? item.packSize : amountFor(item, grams);
  item.left += added;
  saveItems();
  JsonDocument change;
  change["action"] = "refill";
  change["grams"] = roundf(grams);
  if (barcode.length()) change["barcode"] = barcode;
  else change["foodId"] = item.id;
  queue(change);
  return added;
}

Item &Store::addItem(const String &name, bool pieces, float pieceGrams, const String &barcode, const Macros &per) {
  Item item;
  item.id = newLocalId();
  item.name = name;
  item.pieces = pieces;
  item.pieceGrams = pieces ? (pieceGrams > 0 ? pieceGrams : 60) : 0;
  item.pieceName = pieces ? name : "";
  item.pieceName.toLowerCase();
  item.per = per;
  if (barcode.length()) item.barcodes.push_back(barcode.length() == 12 ? "0" + barcode : barcode);
  items.push_back(item);
  saveItems();

  JsonDocument change;
  change["action"] = "add";
  change["localId"] = item.id;
  change["name"] = name;
  if (barcode.length()) change["barcode"] = barcode;
  if (pieces) {
    change["unit"] = "piece";
    change["pieceGrams"] = item.pieceGrams;
  }
  queue(change);
  return items.back();
}

void Store::linkBarcode(Item &item, const String &barcode) {
  String code = barcode.length() == 12 ? "0" + barcode : barcode;
  for (const String &known : item.barcodes)
    if (known == code) return;
  item.barcodes.push_back(code);
  saveItems();
  JsonDocument change;
  change["action"] = "link";
  change["barcode"] = code;
  change["foodId"] = item.id;
  queue(change);
}

bool Store::undoLast(String &message) {
  if (today.empty()) {
    message = "Nothing to undo";
    return false;
  }
  Entry entry = today.back();
  today.pop_back();
  Item *item = byId(entry.itemId);
  if (item) {
    item->left += entry.amount;
    saveItems();
  }
  saveToday();

  // Still waiting to be sent? Then just don't send it.
  JsonArray waiting = outbox.as<JsonArray>();
  for (size_t i = 0; i < waiting.size(); i++) {
    if (String(waiting[i]["localEntryId"] | "") == entry.id) {
      waiting.remove(i);
      saveOutbox();
      message = "Removed " + entry.name;
      return true;
    }
  }
  if (entry.cloudId.length()) {
    JsonDocument change;
    change["action"] = "undo";
    change["entryId"] = entry.cloudId;
    queue(change);
  }
  message = "Removed " + entry.name;
  return true;
}

// ---- From the cloud ---------------------------------------------------------------------------

// The cloud's view wins, once everything this scale changed has been sent.
// Meals aren't kept in the app, so they're kept from this scale's log, or
// worked out from the time of day.
void Store::replaceFromCloud(JsonObject snapshot) {
  if (!snapshot["targets"].isNull()) readMacros(snapshot["targets"], config.targets);

  items.clear();
  for (JsonObjectConst in : snapshot["items"].as<JsonArrayConst>()) {
    Item item;
    item.id = in["id"] | "";
    item.name = in["name"] | "";
    item.pieces = String(in["unit"] | "g") == "piece";
    item.pieceName = in["pieceName"] | "";
    item.pieceGrams = in["pieceGrams"] | 0.0f;
    readMacros(in, item.per);
    for (JsonVariantConst code : in["barcodes"].as<JsonArrayConst>()) item.barcodes.push_back(code.as<String>());
    item.packSize = in["packSize"] | 0.0f;
    item.keepAtLeast = in["keepAtLeast"] | 1.0f;
    item.left = in["left"] | 0.0f;
    item.nextExpiry = in["nextExpiry"] | "";
    items.push_back(item);
  }
  saveItems();

  std::vector<Entry> mine = today;
  today.clear();
  for (JsonObjectConst in : snapshot["entries"].as<JsonArrayConst>()) {
    Entry entry;
    entry.cloudId = in["id"] | "";
    entry.id = entry.cloudId;
    entry.name = in["name"] | "";
    struct tm parsed = {};
    String at = in["eatenAt"] | "";
    if (strptime(at.c_str(), "%Y-%m-%dT%H:%M:%S", &parsed)) {
      // eatenAt is UTC: turn it into a time_t without the local time zone.
      char *saved = getenv("TZ");
      String keep = saved ? saved : "";
      setenv("TZ", "UTC0", 1);
      tzset();
      entry.at = mktime(&parsed);
      setenv("TZ", keep.c_str(), 1);
      tzset();
    }
    entry.how = "from the app";
    for (JsonObjectConst part : in["items"].as<JsonArrayConst>()) {
      float amount = part["amount"] | 0.0f;
      bool pieces = String(part["unit"] | "g") == "piece";
      float factor = pieces ? amount : amount / 100.0f;
      entry.amount += amount;
      entry.pieces = pieces;
      entry.itemId = part["foodId"] | "";
      entry.eaten.kcal += (part["per"]["kcal"] | 0.0f) * factor;
      entry.eaten.protein += (part["per"]["protein"] | 0.0f) * factor;
      entry.eaten.carbs += (part["per"]["carbs"] | 0.0f) * factor;
      entry.eaten.fat += (part["per"]["fat"] | 0.0f) * factor;
    }
    entry.grams = entry.pieces ? 0 : entry.amount;
    entry.meal = "";
    for (const Entry &old : mine) {
      if (old.cloudId == entry.cloudId) {
        entry.meal = old.meal;
        entry.how = old.how;
        entry.id = old.id;
      }
    }
    if (!entry.meal.length()) {
      struct tm local;
      localtime_r(&entry.at, &local);
      int hour = local.tm_hour;
      entry.meal = hour < 11 ? MEALS[0] : hour < 16 ? MEALS[1] : hour < 21 ? MEALS[2] : MEALS[3];
    }
    today.push_back(entry);
  }
  saveToday();
}
