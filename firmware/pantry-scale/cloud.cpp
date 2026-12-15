#include "cloud.h"
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>

Cloud cloud;

static const unsigned long SYNC_EVERY_MS = 60UL * 1000UL;

void Cloud::begin() {
  WiFi.mode(WIFI_STA);
  if (store.config.wifiName.length()) WiFi.begin(store.config.wifiName.c_str(), store.config.wifiPassword.c_str());
  lastWifiTry = millis();
  // The clock comes from the internet. Without Wi-Fi the log is kept as "undated".
  configTzTime(store.config.timezone.c_str(), "pool.ntp.org", "time.google.com");
}

bool Cloud::wifiOk() { return WiFi.status() == WL_CONNECTED; }

String Cloud::status() {
  if (!store.config.wifiName.length()) return "Local only";
  if (!wifiOk()) return "No Wi-Fi";
  if (!subscribed()) return "Saved on this scale";
  size_t waiting = store.outbox.as<JsonArray>().size();
  if (waiting) return String(waiting) + (waiting == 1 ? " change" : " changes") + " to sync";
  if (lastError.length()) return lastError;
  return "Synced with the app";
}

void Cloud::loop() {
  if (store.config.wifiName.length() && !wifiOk() && millis() - lastWifiTry > 30000) {
    WiFi.reconnect();
    lastWifiTry = millis();
  }
  if (!subscribed() || !wifiOk() || millis() < nextSync) return;
  nextSync = millis() + SYNC_EVERY_MS;
  // Only take the app's view once everything from here has been sent,
  // or changes made on the scale would seem to disappear.
  if (sendOutbox()) fetchSnapshot();
}

// Sends one request to /api/scale. Returns the HTTP status, and the answer in `reply`.
static int callApp(const char *method, const String &query, const String &body, JsonDocument &reply) {
  WiFiClientSecure client;
  client.setInsecure();  // skips checking the server's certificate; see docs
  HTTPClient http;
  http.setTimeout(15000);
  http.begin(client, store.config.server + query);
  http.addHeader("Authorization", "Bearer " + store.config.token);
  int code;
  if (strcmp(method, "GET") == 0) {
    code = http.GET();
  } else {
    http.addHeader("Content-Type", "application/json");
    code = http.POST(body);
  }
  if (code > 0) {
    String text = http.getString();
    if (deserializeJson(reply, text)) code = -2;
  }
  http.end();
  return code;
}

// Sends waiting changes in order. Items made on the scale get their app id on the
// way, and later changes are pointed at it. True when nothing is left to send.
bool Cloud::sendOutbox() {
  JsonArray waiting = store.outbox.as<JsonArray>();
  while (waiting.size() > 0) {
    JsonObject change = waiting[0];
    String body;
    serializeJson(change, body);
    JsonDocument reply;
    int code = callApp("POST", "", body, reply);
    if (code <= 0 || code >= 500 || code == 401) {
      lastError = code == 401 ? "Subscription not connected" : "Sync waiting";
      return false;  // try again later
    }
    String action = change["action"] | "";
    if (reply["ok"] | false) {
      if (action == "add") {
        String localId = change["localId"] | "";
        String cloudId = reply["id"] | "";
        for (size_t i = 1; i < waiting.size(); i++)
          if (String(waiting[i]["foodId"] | "") == localId) waiting[i]["foodId"] = cloudId;
        if (Item *item = store.byId(localId)) item->id = cloudId;
        for (Entry &entry : store.today)
          if (entry.itemId == localId) entry.itemId = cloudId;
      }
      if (action == "use") {
        String localEntryId = change["localEntryId"] | "";
        for (Entry &entry : store.today)
          if (entry.id == localEntryId) entry.cloudId = reply["entryId"] | "";
        store.saveToday();
      }
    } else {
      // The app said no (such as a barcode it doesn't know). Sending it again won't help.
      Serial.println("Sync skipped " + body + ": " + String(reply["message"] | ""));
    }
    waiting.remove(0);
    store.saveOutbox();
  }
  lastError = "";
  return true;
}

bool Cloud::fetchSnapshot() {
  time_t now = time(nullptr);
  if (now < 1700000000) return false;
  struct tm local;
  localtime_r(&now, &local);
  local.tm_hour = local.tm_min = local.tm_sec = 0;
  time_t midnight = mktime(&local);
  struct tm utc;
  gmtime_r(&midnight, &utc);
  char since[25];
  strftime(since, sizeof(since), "%Y-%m-%dT%H:%M:%SZ", &utc);

  JsonDocument reply;
  int code = callApp("GET", String("?since=") + since, "", reply);
  if (code != 200 || !(reply["ok"] | false)) {
    lastError = code == 401 ? "Subscription not connected" : "Couldn't reach the app";
    return false;
  }
  store.replaceFromCloud(reply.as<JsonObject>());
  changed = true;
  lastError = "";
  return true;
}

bool Cloud::lookUp(const String &barcode, String &name, Macros &per) {
  if (!wifiOk()) return false;
  WiFiClientSecure client;
  client.setInsecure();
  HTTPClient http;
  http.setTimeout(10000);
  http.begin(client, "https://world.openfoodfacts.org/api/v2/product/" + barcode +
                         ".json?fields=product_name,brands,nutriments");
  http.setUserAgent("open-macros-scale/1.0 (https://github.com/alexsilver8/open-macros)");
  int code = http.GET();
  if (code != 200) {
    http.end();
    return false;
  }
  JsonDocument filter;
  filter["status"] = true;
  filter["product"]["product_name"] = true;
  filter["product"]["nutriments"]["energy-kcal_100g"] = true;
  filter["product"]["nutriments"]["proteins_100g"] = true;
  filter["product"]["nutriments"]["carbohydrates_100g"] = true;
  filter["product"]["nutriments"]["fat_100g"] = true;
  JsonDocument doc;
  DeserializationError error = deserializeJson(doc, http.getStream(), DeserializationOption::Filter(filter));
  http.end();
  if (error || (doc["status"] | 0) != 1) return false;
  name = doc["product"]["product_name"] | "";
  JsonObject n = doc["product"]["nutriments"];
  per.kcal = n["energy-kcal_100g"] | 0.0f;
  per.protein = n["proteins_100g"] | 0.0f;
  per.carbs = n["carbohydrates_100g"] | 0.0f;
  per.fat = n["fat_100g"] | 0.0f;
  return name.length() > 0;
}
