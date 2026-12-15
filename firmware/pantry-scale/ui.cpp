#include "ui.h"
#include <lvgl.h>
#include <time.h>
#include <vector>
#include "cloud.h"
#include "config.h"
#include "hardware.h"
#include "store.h"

namespace ui {

// ---- Look -------------------------------------------------------------------------------------

struct Theme {
  lv_color_t ground, card, soft, line, text, muted, brand, add;
  lv_color_t kcal, protein, carbs, fat, warn, danger;
};

static Theme light() {
  return {lv_color_hex(0xF2F2F7), lv_color_hex(0xFFFFFF), lv_color_hex(0xEEEEF2), lv_color_hex(0xE2E2E7),
          lv_color_hex(0x1D1D1F), lv_color_hex(0x6E6E73), lv_color_hex(0x7C3AED), lv_color_hex(0x0F766E),
          lv_color_hex(0x7C3AED), lv_color_hex(0xE11D48), lv_color_hex(0xB45309), lv_color_hex(0x0F766E),
          lv_color_hex(0xB45309), lv_color_hex(0xE11D48)};
}

static Theme dark() {
  return {lv_color_hex(0x161618), lv_color_hex(0x232325), lv_color_hex(0x2C2C2E), lv_color_hex(0x3A3A3C),
          lv_color_hex(0xF5F5F7), lv_color_hex(0x98989D), lv_color_hex(0x7C3AED), lv_color_hex(0x3CC4A6),
          lv_color_hex(0xA78BFA), lv_color_hex(0xFB7185), lv_color_hex(0xF2B65A), lv_color_hex(0x3CC4A6),
          lv_color_hex(0xF2B65A), lv_color_hex(0xFB7185)};
}

static Theme T;

// ---- What's on screen ----------------------------------------------------------------------------

static Screen current = Screen::Today;
static bool refillMode = false;    // "Refill an item" from Pantry
static String newBarcode;          // a scanned barcode that no item has yet
static String searchText;

// Weigh screen
static String weighItemId;
static String weighBarcode;        // set when the item was scanned
static float heaviest = 0;         // the most that's been on the scale since the screen opened
static String meal = "Breakfast";
static lv_obj_t *tookLabel, *tookUnit, *leftBar, *leftLabel, *primaryButton, *primaryLabel;
static lv_obj_t *macroValue[4];

// Add screen
static lv_obj_t *nameArea, *macroArea[4], *keyboard;
static bool addPieces = false;
static Macros offPer;
static bool offFound = false;

// Today screen
static lv_obj_t *statusLabel;
static lv_obj_t *tileGrid;
static lv_obj_t *toast;
static unsigned long toastUntil = 0;

// Item ids for tile callbacks, kept alive while the screen is up.
static std::vector<String> tileIds;

static const char *MEALS[] = {"Breakfast", "Lunch", "Dinner", "Snack"};

// ---- Any screen size ----------------------------------------------------------------------------------
// The layout is drawn for 800 x 480 and scaled to fit the real screen (config.h), centred,
// so a bigger or smaller panel only needs its size and driver changed.

static float K = 1;               // screen size / design size
static int left = 16, top = 16;   // where the design starts on the real screen

static int s(int v) { return (int)lroundf(v * K); }
static int32_t sz(int32_t v) { return LV_COORD_IS_SPEC(v) ? v : s(v); }
static void pos(lv_obj_t *o, int x, int y) { lv_obj_set_pos(o, s(x), s(y)); }
static void resize(lv_obj_t *o, int32_t w, int32_t h) { lv_obj_set_size(o, sz(w), sz(h)); }
static void align(lv_obj_t *o, lv_align_t a, int x, int y) { lv_obj_align(o, a, s(x), s(y)); }
static void alignTo(lv_obj_t *o, lv_obj_t *base, lv_align_t a, int x, int y) { lv_obj_align_to(o, base, a, s(x), s(y)); }

// The nearest built-in font to the design size, after scaling.
static const lv_font_t *font(int designSize) {
  static const lv_font_t *fonts[] = {&lv_font_montserrat_12, &lv_font_montserrat_14, &lv_font_montserrat_16,
                                     &lv_font_montserrat_20, &lv_font_montserrat_24, &lv_font_montserrat_28,
                                     &lv_font_montserrat_32, &lv_font_montserrat_40, &lv_font_montserrat_48};
  static const int sizes[] = {12, 14, 16, 20, 24, 28, 32, 40, 48};
  float want = designSize * K;
  int best = 0;
  for (int i = 1; i < 9; i++)
    if (fabsf(sizes[i] - want) < fabsf(sizes[best] - want)) best = i;
  return fonts[best];
}

// ---- Small helpers ---------------------------------------------------------------------------------

static lv_obj_t *box(lv_obj_t *parent, int x, int y, int w, int h, lv_color_t colour, int radius = 20) {
  lv_obj_t *o = lv_obj_create(parent);
  pos(o, x, y);
  resize(o, w, h);
  lv_obj_set_style_bg_color(o, colour, 0);
  lv_obj_set_style_bg_opa(o, LV_OPA_COVER, 0);
  lv_obj_set_style_border_width(o, 0, 0);
  lv_obj_set_style_radius(o, radius == LV_RADIUS_CIRCLE ? radius : s(radius), 0);
  lv_obj_set_style_pad_all(o, 0, 0);
  lv_obj_remove_flag(o, LV_OBJ_FLAG_SCROLLABLE);
  return o;
}

static lv_obj_t *text(lv_obj_t *parent, const String &s, const lv_font_t *font, lv_color_t colour) {
  lv_obj_t *l = lv_label_create(parent);
  lv_label_set_text(l, s.c_str());
  lv_obj_set_style_text_font(l, font, 0);
  lv_obj_set_style_text_color(l, colour, 0);
  return l;
}

static lv_obj_t *pill(lv_obj_t *parent, int x, int y, int w, int h, const String &label, lv_color_t bg,
                      lv_color_t fg, lv_event_cb_t onTap, void *data = nullptr) {
  lv_obj_t *b = lv_button_create(parent);
  pos(b, x, y);
  resize(b, w, h);
  lv_obj_set_style_bg_color(b, bg, 0);
  lv_obj_set_style_radius(b, LV_RADIUS_CIRCLE, 0);
  lv_obj_set_style_shadow_width(b, 0, 0);
  if (onTap) lv_obj_add_event_cb(b, onTap, LV_EVENT_CLICKED, data);
  lv_obj_t *l = text(b, label, font(16), fg);
  lv_obj_set_style_text_align(l, LV_TEXT_ALIGN_CENTER, 0);
  lv_obj_center(l);
  return b;
}

// A round food icon: a coloured circle with the first letter, coloured like the design's icons.
static lv_obj_t *icon(lv_obj_t *parent, const String &name, int size) {
  static const struct {
    const char *word;
    uint32_t colour;
  } known[] = {{"apple", 0xE11D48}, {"tomato", 0xE11D48}, {"berr", 0xE11D48}, {"banana", 0xB45309},
               {"pasta", 0xB45309}, {"oat", 0x8A6D3B},    {"bread", 0x8A6D3B}, {"rice", 0x6E6E73},
               {"egg", 0xB45309},   {"carrot", 0xEA580C}, {"chicken", 0xB45309}, {"broccoli", 0x0F766E},
               {"spinach", 0x0F766E}, {"avocado", 0x0F766E}, {"milk", 0x2563EB}, {"yog", 0x2563EB}};
  String lower = name;
  lower.toLowerCase();
  lv_color_t colour = T.muted;
  for (auto &k : known)
    if (lower.indexOf(k.word) >= 0) colour = lv_color_hex(k.colour);
  lv_obj_t *c = box(parent, 0, 0, size, size, colour, LV_RADIUS_CIRCLE);
  lv_obj_set_style_bg_opa(c, LV_OPA_20, 0);
  String letter = name.length() ? name.substring(0, 1) : "?";
  letter.toUpperCase();
  lv_obj_t *l = text(c, letter, size >= 36 ? font(20) : font(16), colour);
  lv_obj_center(l);
  return c;
}

static String kcalText(float kcal) {
  int n = (int)roundf(kcal);
  if (n >= 1000) return String(n / 1000) + "," + (n % 1000 < 100 ? (n % 1000 < 10 ? "00" : "0") : "") + String(n % 1000);
  return String(n);
}

static String dateText() {
  time_t now = time(nullptr);
  if (now < 1700000000) return "Clock not set";
  struct tm local;
  localtime_r(&now, &local);
  char out[20];
  strftime(out, sizeof(out), "%a %e %b", &local);
  return out;
}

static String timeText(time_t at) {
  if (at < 1700000000) return "";
  struct tm local;
  localtime_r(&at, &local);
  char out[6];
  strftime(out, sizeof(out), "%H:%M", &local);
  return out;
}

static String mealNow() {
  time_t now = time(nullptr);
  struct tm local;
  localtime_r(&now, &local);
  int h = now < 1700000000 ? 12 : local.tm_hour;
  return h < 11 ? "Breakfast" : h < 16 ? "Lunch" : h < 21 ? "Dinner" : "Snack";
}

void say(const String &message) {
  if (toast) lv_obj_delete(toast);
  toast = box(lv_layer_top(), 0, 0, 10, 48, T.text, LV_RADIUS_CIRCLE);
  resize(toast, LV_SIZE_CONTENT, 48);
  lv_obj_set_style_pad_hor(toast, s(24), 0);
  lv_obj_t *l = text(toast, message, font(16), T.card);
  lv_obj_center(l);
  align(toast, LV_ALIGN_BOTTOM_MID, 0, -24);
  toastUntil = millis() + 2500;
}

// ---- The bar at the top -------------------------------------------------------------------------------

static void onTab(lv_event_t *e) { show((Screen)(intptr_t)lv_event_get_user_data(e)); }

static void onAdd(lv_event_t *) {
  newBarcode = "";
  show(Screen::Add);
}

static void topBar(lv_obj_t *root, const String &title, const String &sub, Screen tab) {
  text(root, title, font(28), T.text);
  lv_obj_t *s = text(root, sub, font(14), T.muted);
  pos(s, 0, 34);

  lv_obj_t *tabs = box(root, 312, 0, 248, 48, T.card, LV_RADIUS_CIRCLE);
  lv_obj_set_style_border_width(tabs, 1, 0);
  lv_obj_set_style_border_color(tabs, T.line, 0);
  const char *names[] = {"Today", "Log", "Pantry"};
  Screen screens[] = {Screen::Today, Screen::Log, Screen::Pantry};
  for (int i = 0; i < 3; i++) {
    bool on = screens[i] == tab;
    pill(tabs, 4 + i * 80, 4, 80, 38, names[i], on ? T.soft : T.card, on ? T.text : T.muted, onTab,
         (void *)(intptr_t)screens[i]);
  }
  pill(root, 720, 0, 48, 48, LV_SYMBOL_PLUS, T.card, T.brand, onAdd);
}

static void onBack(lv_event_t *) {
  refillMode = false;
  newBarcode = "";
  show(Screen::Today);
}

static void backBar(lv_obj_t *root, const String &title, const String &sub) {
  pill(root, 0, 0, 48, 48, LV_SYMBOL_LEFT, T.card, T.text, onBack);
  lv_obj_t *t = text(root, title, font(28), T.text);
  pos(t, 60, 0);
  lv_obj_t *s = text(root, sub, font(14), T.muted);
  pos(s, 60, 34);
}

// ---- Today --------------------------------------------------------------------------------------------

static void openWeigh(const String &id, const String &barcode);

static void onTile(lv_event_t *e) {
  size_t i = (size_t)(intptr_t)lv_event_get_user_data(e);
  if (i >= tileIds.size()) return;
  Item *item = store.byId(tileIds[i]);
  if (!item) return;
  // A new barcode: this tap says which item it is, and it's remembered.
  if (newBarcode.length()) {
    store.linkBarcode(*item, newBarcode);
    cloud.syncSoon();
    say("Linked to " + item->name);
    String code = newBarcode;
    newBarcode = "";
    openWeigh(item->id, code);
    return;
  }
  openWeigh(item->id, "");
}

static void onSearch(lv_event_t *e) {
  searchText = lv_textarea_get_text((lv_obj_t *)lv_event_get_target(e));
  show(Screen::Today);
}

static void fillTiles() {
  lv_obj_clean(tileGrid);
  tileIds.clear();
  for (Item *item : store.search(searchText)) {
    size_t index = tileIds.size();
    tileIds.push_back(item->id);
    lv_obj_t *tile = lv_button_create(tileGrid);
    resize(tile, 110, 92);
    lv_obj_set_style_bg_color(tile, T.card, 0);
    lv_obj_set_style_radius(tile, s(20), 0);
    lv_obj_set_style_shadow_width(tile, 0, 0);
    lv_obj_set_style_border_width(tile, 1, 0);
    lv_obj_set_style_border_color(tile, T.line, 0);
    lv_obj_set_style_pad_all(tile, s(10), 0);
    lv_obj_add_event_cb(tile, onTile, LV_EVENT_CLICKED, (void *)(intptr_t)index);
    lv_obj_t *ic = icon(tile, item->name, 28);
    pos(ic, 0, 0);
    lv_obj_t *n = text(tile, item->name, font(14), T.text);
    lv_label_set_long_mode(n, LV_LABEL_LONG_DOT);
    lv_obj_set_width(n, 90);
    pos(n, 0, 36);
    String sub = item->left > 0 ? store.amountText(*item, item->left) + " left" : "";
    lv_obj_t *s = text(tile, sub, font(14), T.muted);
    pos(s, 0, 54);
  }
  // "+ Add" is always last.
  lv_obj_t *add = lv_button_create(tileGrid);
  resize(add, 110, 92);
  lv_obj_set_style_bg_color(add, T.add, 0);
  lv_obj_set_style_bg_opa(add, LV_OPA_20, 0);
  lv_obj_set_style_radius(add, s(20), 0);
  lv_obj_set_style_shadow_width(add, 0, 0);
  lv_obj_add_event_cb(add, onAdd, LV_EVENT_CLICKED, nullptr);
  lv_obj_t *l = text(add, LV_SYMBOL_PLUS " Add", font(16), T.add);
  lv_obj_center(l);
}

static lv_obj_t *ring(lv_obj_t *parent, int size, int width, float part, lv_color_t colour) {
  lv_obj_t *arc = lv_arc_create(parent);
  resize(arc, size, size);
  lv_arc_set_bg_angles(arc, 0, 360);
  lv_arc_set_rotation(arc, 270);
  lv_arc_set_range(arc, 0, 1000);
  lv_arc_set_value(arc, (int)(min(part, 1.0f) * 1000));
  lv_obj_remove_style(arc, nullptr, LV_PART_KNOB);
  lv_obj_remove_flag(arc, LV_OBJ_FLAG_CLICKABLE);
  lv_obj_set_style_arc_width(arc, s(width), LV_PART_MAIN);
  lv_obj_set_style_arc_width(arc, s(width), LV_PART_INDICATOR);
  lv_obj_set_style_arc_color(arc, T.soft, LV_PART_MAIN);
  lv_obj_set_style_arc_color(arc, colour, LV_PART_INDICATOR);
  lv_obj_set_style_arc_rounded(arc, true, LV_PART_INDICATOR);
  return arc;
}

static void buildToday(lv_obj_t *root) {
  topBar(root, "Today", dateText(), Screen::Today);

  Macros eaten = store.eatenToday();
  Macros goal = store.config.targets;
  lv_obj_t *left = box(root, 0, 64, 290, 392, T.card);

  int size = 150, cx = 16, cy = 16;
  lv_color_t colours[] = {T.kcal, T.protein, T.carbs, T.fat};
  float parts[] = {goal.kcal > 0 ? eaten.kcal / goal.kcal : 0, goal.protein > 0 ? eaten.protein / goal.protein : 0,
                   goal.carbs > 0 ? eaten.carbs / goal.carbs : 0, goal.fat > 0 ? eaten.fat / goal.fat : 0};
  for (int i = 0; i < 4; i++) {
    int s = size - i * 28;
    lv_obj_t *r = ring(left, s, 11, parts[i], colours[i]);
    pos(r, cx + i * 14, cy + i * 14);
  }
  lv_obj_t *l1 = text(left, "Left today", font(14), T.muted);
  pos(l1, 180, 40);
  lv_obj_t *big = text(left, kcalText(max(0.0f, goal.kcal - eaten.kcal)), font(28), T.text);
  pos(big, 180, 60);
  lv_obj_t *of = text(left, "of " + kcalText(goal.kcal) + " kcal", font(14), T.muted);
  pos(of, 180, 96);

  const char *names[] = {"Calories", "Protein", "Carbs", "Fat"};
  String values[] = {kcalText(eaten.kcal) + " kcal",
                     String((int)eaten.protein) + " / " + String((int)goal.protein) + " g",
                     String((int)eaten.carbs) + " / " + String((int)goal.carbs) + " g",
                     String((int)eaten.fat) + " / " + String((int)goal.fat) + " g"};
  for (int i = 0; i < 4; i++) {
    int y = 186 + i * 34;
    lv_obj_t *dot = box(left, 20, y + 5, 10, 10, colours[i], 5);
    (void)dot;
    lv_obj_t *n = text(left, names[i], font(16), T.text);
    pos(n, 40, y);
    lv_obj_t *v = text(left, values[i], font(16), T.muted);
    align(v, LV_ALIGN_TOP_RIGHT, -18, y);
  }

  lv_obj_t *status = box(left, 16, 328, 258, 48, T.soft, LV_RADIUS_CIRCLE);
  lv_obj_t *dot = box(status, 16, 19, 10, 10, hardware.scaleOk ? T.fat : T.danger, 5);
  (void)dot;
  statusLabel = text(status, "", font(14), T.text);
  pos(statusLabel, 36, 15);

  // The right side: a banner when something needs a tap, the search box and the tiles.
  String heading = refillMode ? "Refill: tap or scan the item"
                   : newBarcode.length() ? "New barcode: tap the item it is, or + Add"
                                         : "Your items";
  lv_obj_t *h = text(root, heading, font(16), refillMode || newBarcode.length() ? T.brand : T.text);
  pos(h, 306, 78);

  lv_obj_t *search = lv_textarea_create(root);
  pos(search, 566, 64);
  resize(search, 202, 44);
  lv_textarea_set_one_line(search, true);
  lv_textarea_set_placeholder_text(search, LV_SYMBOL_EYE_OPEN " Search");
  lv_textarea_set_text(search, searchText.c_str());
  lv_obj_set_style_radius(search, LV_RADIUS_CIRCLE, 0);
  lv_obj_set_style_bg_color(search, T.card, 0);
  lv_obj_set_style_border_color(search, T.line, 0);
  lv_obj_set_style_text_color(search, T.text, 0);
  lv_obj_add_event_cb(search, [](lv_event_t *e) {
    lv_obj_t *area = (lv_obj_t *)lv_event_get_target(e);
    if (!keyboard) {
      keyboard = lv_keyboard_create(lv_layer_top());
      lv_obj_set_size(keyboard, SCREEN_W, SCREEN_H * 45 / 100);
      align(keyboard, LV_ALIGN_BOTTOM_MID, 0, 0);
      lv_keyboard_set_textarea(keyboard, area);
      lv_obj_add_event_cb(keyboard, [](lv_event_t *ev) {
        lv_event_code_t code = lv_event_get_code(ev);
        if (code == LV_EVENT_READY || code == LV_EVENT_CANCEL) {
          lv_obj_delete(keyboard);
          keyboard = nullptr;
        }
      }, LV_EVENT_ALL, nullptr);
    }
  }, LV_EVENT_FOCUSED, nullptr);
  lv_obj_add_event_cb(search, [](lv_event_t *e) {
    searchText = lv_textarea_get_text((lv_obj_t *)lv_event_get_target(e));
    fillTiles();
  }, LV_EVENT_VALUE_CHANGED, nullptr);
  (void)onSearch;

  tileGrid = lv_obj_create(root);
  pos(tileGrid, 306, 120);
  resize(tileGrid, 462, 336);
  lv_obj_set_style_bg_opa(tileGrid, LV_OPA_TRANSP, 0);
  lv_obj_set_style_border_width(tileGrid, 0, 0);
  lv_obj_set_style_pad_all(tileGrid, 0, 0);
  lv_obj_set_style_pad_row(tileGrid, s(12), 0);
  lv_obj_set_style_pad_column(tileGrid, s(6), 0);
  lv_obj_set_flex_flow(tileGrid, LV_FLEX_FLOW_ROW_WRAP);
  fillTiles();
}

// ---- Weigh ---------------------------------------------------------------------------------------------

static void openWeigh(const String &id, const String &barcode) {
  weighItemId = id;
  weighBarcode = barcode;
  heaviest = hardware.grams();
  meal = mealNow();
  show(Screen::Weigh);
}

static float took() { return max(0.0f, heaviest - hardware.grams()); }

static void onLog(lv_event_t *) {
  Item *item = store.byId(weighItemId);
  if (!item) return show(Screen::Today);
  if (refillMode) {
    float added = store.refill(*item, hardware.grams(), weighBarcode);
    cloud.syncSoon();
    refillMode = false;
    say("Added " + store.amountText(*item, added) + " of " + item->name);
    return show(Screen::Pantry);
  }
  float grams = took();
  if (store.amountFor(*item, grams) < 1) return say("Take some off the scale first");
  Entry &entry = store.logUse(*item, grams, meal, weighBarcode.length() ? "scanned" : "weighed", weighBarcode);
  cloud.syncSoon();
  say("Logged " + store.amountText(*item, entry.amount) + " " + item->name);
  show(Screen::Today);
}

static void onSwap(lv_event_t *) {
  refillMode = !refillMode;
  show(Screen::Weigh);
}

static void onMeal(lv_event_t *e) {
  meal = MEALS[(intptr_t)lv_event_get_user_data(e)];
  show(Screen::Weigh);
}

static void onWrongItem(lv_event_t *) {
  weighBarcode = "";
  show(Screen::Today);
}

static void buildWeigh(lv_obj_t *root) {
  Item *item = store.byId(weighItemId);
  if (!item) return buildToday(root);
  String how = weighBarcode.length() ? "Scanned" : "Picked";
  if (item->packSize > 0) how += " · " + store.amountText(*item, item->packSize) + " pack";
  backBar(root, item->name, how);
  if (weighBarcode.length()) pill(root, 620, 0, 148, 48, "Wrong item?", T.card, T.brand, onWrongItem);

  lv_obj_t *card = box(root, 0, 64, 484, 392, T.card);
  lv_obj_t *head = text(card, refillMode ? "On the scale" : "You took", font(16), T.muted);
  pos(head, 24, 22);
  tookLabel = text(card, "0", font(48), T.text);
  pos(tookLabel, 24, 50);
  tookUnit = text(card, "g", font(28), T.muted);
  pos(tookUnit, 160, 66);

  leftBar = lv_bar_create(card);
  pos(leftBar, 24, 140);
  resize(leftBar, 300, 8);
  lv_obj_set_style_bg_color(leftBar, T.soft, LV_PART_MAIN);
  lv_obj_set_style_bg_color(leftBar, T.brand, LV_PART_INDICATOR);
  lv_bar_set_range(leftBar, 0, 1000);
  leftLabel = text(card, "", font(14), T.muted);
  pos(leftLabel, 336, 134);

  const char *names[] = {"kcal", "protein", "carbs", "fat"};
  lv_color_t colours[] = {T.text, T.protein, T.carbs, T.fat};
  for (int i = 0; i < 4; i++) {
    lv_obj_t *b = box(card, 24 + i * 112, 300, 104, 68, T.soft, 16);
    macroValue[i] = text(b, "0", font(20), colours[i]);
    pos(macroValue[i], 12, 10);
    lv_obj_t *n = text(b, names[i], font(14), T.muted);
    pos(n, 12, 40);
  }

  lv_obj_t *m = text(root, "Meal", font(14), T.muted);
  pos(m, 500, 74);
  lv_obj_t *meals = box(root, 496, 98, 272, 48, T.soft, LV_RADIUS_CIRCLE);
  for (int i = 0; i < 4; i++) {
    bool on = meal == MEALS[i];
    pill(meals, 3 + i * 67, 4, 66, 40, String(MEALS[i]).substring(0, i == 0 ? 5 : 6), on ? T.card : T.soft,
         on ? T.text : T.muted, onMeal, (void *)(intptr_t)i);
  }

  primaryButton = pill(root, 496, 330, 272, 64, "", T.brand, lv_color_white(), onLog);
  primaryLabel = lv_obj_get_child(primaryButton, 0);
  pill(root, 496, 404, 272, 52, refillMode ? "Log instead" : "Refill instead", T.card, T.text, onSwap);
}

// Keeps the Weigh screen in step with the scale.
static void updateWeigh() {
  Item *item = store.byId(weighItemId);
  if (!item) return;
  float now = hardware.grams();
  heaviest = max(heaviest, now);
  float grams = refillMode ? now : took();
  float amount = store.amountFor(*item, grams);
  if (item->pieces) {
    lv_label_set_text_fmt(tookLabel, "%d", (int)amount);
    lv_label_set_text(tookUnit, (item->pieceName.length() ? item->pieceName : String("pieces")).c_str());
  } else {
    lv_label_set_text_fmt(tookLabel, "%d", (int)amount);
    lv_label_set_text(tookUnit, "g");
  }
  alignTo(tookUnit, tookLabel, LV_ALIGN_OUT_RIGHT_BOTTOM, 8, -8);

  float left = max(0.0f, item->left - (refillMode ? 0 : amount));
  if (item->packSize > 0) {
    lv_bar_set_value(leftBar, (int)(min(1.0f, left / item->packSize) * 1000), LV_ANIM_OFF);
    lv_label_set_text((leftLabel), (store.amountText(*item, left) + " left of " + store.amountText(*item, item->packSize)).c_str());
  } else {
    lv_bar_set_value(leftBar, left > 0 ? 1000 : 0, LV_ANIM_OFF);
    lv_label_set_text(leftLabel, (store.amountText(*item, left) + " left").c_str());
  }

  Macros m = store.macrosFor(*item, refillMode ? 0 : amount);
  lv_label_set_text_fmt(macroValue[0], "%d", (int)roundf(m.kcal));
  lv_label_set_text_fmt(macroValue[1], "%d g", (int)roundf(m.protein));
  lv_label_set_text_fmt(macroValue[2], "%d g", (int)roundf(m.carbs));
  lv_label_set_text_fmt(macroValue[3], "%d g", (int)roundf(m.fat));

  String label = refillMode ? "Add to pantry" : "Log " + store.amountText(*item, amount) + "\nto " + meal;
  if (!refillMode) label.toLowerCase(), label.setCharAt(0, 'L');
  lv_label_set_text(primaryLabel, label.c_str());
}

// ---- Add an item -----------------------------------------------------------------------------------------

static void onCountBy(lv_event_t *e) {
  addPieces = (intptr_t)lv_event_get_user_data(e) == 1;
  // Keep what's been typed.
  String typed = lv_textarea_get_text(nameArea);
  show(Screen::Add);
  lv_textarea_set_text(nameArea, typed.c_str());
}

static void onSave(lv_event_t *) {
  String name = lv_textarea_get_text(nameArea);
  name.trim();
  if (!name.length()) return say("Type a name");
  Macros per;
  float *fields[] = {&per.kcal, &per.protein, &per.carbs, &per.fat};
  for (int i = 0; i < 4; i++) *fields[i] = String(lv_textarea_get_text(macroArea[i])).toFloat();
  Item &item = store.addItem(name, addPieces, 0, newBarcode, per);
  cloud.syncSoon();
  say("Added " + name);
  String code = newBarcode;
  newBarcode = "";
  openWeigh(item.id, code);
}

static void focusKeyboard(lv_event_t *e) {
  lv_obj_t *area = (lv_obj_t *)lv_event_get_target(e);
  lv_keyboard_set_textarea(keyboard, area);
  bool number = (intptr_t)lv_event_get_user_data(e) == 1;
  lv_keyboard_set_mode(keyboard, number ? LV_KEYBOARD_MODE_NUMBER : LV_KEYBOARD_MODE_TEXT_LOWER);
}

static void buildAdd(lv_obj_t *root) {
  backBar(root, "Add an item", store.config.token.length() ? "Saved on this scale and in the app" : "Saved on this scale");
  pill(root, 668, 0, 100, 48, "Save", T.brand, lv_color_white(), onSave);

  lv_obj_t *card = box(root, 0, 60, 378, 124, T.card);
  lv_obj_t *n = text(card, "Name", font(16), T.muted);
  pos(n, 16, 20);
  nameArea = lv_textarea_create(card);
  pos(nameArea, 110, 8);
  resize(nameArea, 252, 46);
  lv_textarea_set_one_line(nameArea, true);
  lv_obj_set_style_radius(nameArea, LV_RADIUS_CIRCLE, 0);
  lv_obj_set_style_border_color(nameArea, T.brand, 0);
  lv_obj_set_style_border_width(nameArea, 2, 0);
  lv_obj_set_style_bg_color(nameArea, T.soft, 0);
  lv_obj_set_style_text_color(nameArea, T.text, 0);
  lv_obj_add_event_cb(nameArea, focusKeyboard, LV_EVENT_FOCUSED, (void *)0);
  lv_obj_t *c = text(card, "Count by", font(16), T.muted);
  pos(c, 16, 80);
  lv_obj_t *seg = box(card, 110, 68, 252, 44, T.soft, LV_RADIUS_CIRCLE);
  pill(seg, 3, 3, 122, 38, "Weight", addPieces ? T.soft : T.card, addPieces ? T.muted : T.text, onCountBy, (void *)0);
  pill(seg, 127, 3, 122, 38, "Pieces", addPieces ? T.card : T.soft, addPieces ? T.text : T.muted, onCountBy, (void *)1);

  lv_obj_t *info = box(root, 390, 60, 378, 124, T.card);
  String head = offFound ? "Barcode linked · Open Food Facts" : newBarcode.length() ? "New barcode " + newBarcode : "Per 100 g, from the label";
  if (addPieces) head = "Per piece, from the label";
  lv_obj_t *h = text(info, head, font(14), offFound ? T.fat : T.muted);
  pos(h, 16, 12);
  const char *names[] = {"kcal", "protein", "carbs", "fat"};
  float values[] = {offPer.kcal, offPer.protein, offPer.carbs, offPer.fat};
  for (int i = 0; i < 4; i++) {
    macroArea[i] = lv_textarea_create(info);
    pos(macroArea[i], 12 + i * 90, 40);
    resize(macroArea[i], 82, 44);
    lv_textarea_set_one_line(macroArea[i], true);
    lv_textarea_set_accepted_chars(macroArea[i], "0123456789.");
    lv_obj_set_style_radius(macroArea[i], s(14), 0);
    lv_obj_set_style_bg_color(macroArea[i], T.soft, 0);
    lv_obj_set_style_border_width(macroArea[i], 0, 0);
    lv_obj_set_style_text_color(macroArea[i], T.text, 0);
    if (values[i] > 0) lv_textarea_set_text(macroArea[i], String(values[i], values[i] < 10 ? 1 : 0).c_str());
    lv_obj_add_event_cb(macroArea[i], focusKeyboard, LV_EVENT_FOCUSED, (void *)1);
    lv_obj_t *l = text(info, names[i], font(14), T.muted);
    pos(l, 22 + i * 90, 90);
  }

  keyboard = lv_keyboard_create(root);
  lv_obj_set_size(keyboard, SCREEN_W, SCREEN_H - s(200) - top);
  lv_obj_set_pos(keyboard, -left, s(200));
  lv_obj_set_style_bg_color(keyboard, T.ground, 0);
  lv_keyboard_set_textarea(keyboard, nameArea);
  lv_obj_add_event_cb(keyboard, [](lv_event_t *e) {
    if (lv_event_get_code(e) == LV_EVENT_READY) onSave(e);
  }, LV_EVENT_READY, nullptr);
  lv_obj_add_state(nameArea, LV_STATE_FOCUSED);
}

// ---- Food log ------------------------------------------------------------------------------------------------

static void onUndo(lv_event_t *) {
  String message;
  store.undoLast(message);
  cloud.syncSoon();
  say(message);
  show(Screen::Log);
}

static void buildLog(lv_obj_t *root) {
  topBar(root, "Food log", dateText(), Screen::Log);
  lv_obj_t *list = box(root, 0, 64, 522, 392, T.card);
  lv_obj_add_flag(list, LV_OBJ_FLAG_SCROLLABLE);
  lv_obj_set_style_pad_all(list, s(16), 0);
  lv_obj_set_flex_flow(list, LV_FLEX_FLOW_COLUMN);
  lv_obj_set_style_pad_row(list, s(6), 0);
  if (store.today.empty()) {
    text(list, "Nothing logged yet today. Tap an item on Today, or scan one.", font(16), T.muted);
  }
  for (const char *m : MEALS) {
    bool any = false;
    for (const Entry &entry : store.today) {
      if (entry.meal != m) continue;
      if (!any) {
        lv_obj_t *h = text(list, m, font(14), T.muted);
        lv_obj_set_style_pad_top(h, s(8), 0);
        any = true;
      }
      lv_obj_t *row = box(list, 0, 0, 488, 44, T.card, 0);
      lv_obj_set_style_border_side(row, LV_BORDER_SIDE_BOTTOM, 0);
      lv_obj_set_style_border_width(row, 1, 0);
      lv_obj_set_style_border_color(row, T.line, 0);
      lv_obj_t *t = text(row, timeText(entry.at), font(14), T.muted);
      align(t, LV_ALIGN_LEFT_MID, 0, 0);
      lv_obj_t *ic = icon(row, entry.name, 28);
      align(ic, LV_ALIGN_LEFT_MID, 50, 0);
      lv_obj_t *n = text(row, entry.name, font(16), T.text);
      lv_label_set_long_mode(n, LV_LABEL_LONG_DOT);
      lv_obj_set_width(n, 170);
      align(n, LV_ALIGN_LEFT_MID, 90, -8);
      lv_obj_t *how = text(row, entry.how, font(14), T.muted);
      align(how, LV_ALIGN_LEFT_MID, 90, 12);
      String amount = entry.pieces ? String((int)entry.amount) + " pcs" : String((int)entry.amount) + " g";
      lv_obj_t *g = text(row, amount, font(16), T.muted);
      align(g, LV_ALIGN_RIGHT_MID, -90, 0);
      lv_obj_t *k = text(row, kcalText(entry.eaten.kcal) + " kcal", font(16), T.text);
      align(k, LV_ALIGN_RIGHT_MID, 0, 0);
    }
  }

  Macros eaten = store.eatenToday();
  Macros goal = store.config.targets;
  lv_obj_t *sum = box(root, 536, 64, 232, 156, T.card);
  lv_obj_t *a = text(sum, "Eaten today", font(14), T.muted);
  pos(a, 16, 14);
  lv_obj_t *b = text(sum, kcalText(eaten.kcal), font(28), T.text);
  pos(b, 16, 34);
  lv_obj_t *c = text(sum, "of " + kcalText(goal.kcal) + " kcal", font(14), T.muted);
  pos(c, 16, 70);
  lv_obj_t *bar = lv_bar_create(sum);
  pos(bar, 16, 96);
  resize(bar, 200, 6);
  lv_bar_set_range(bar, 0, 1000);
  lv_bar_set_value(bar, goal.kcal > 0 ? (int)(min(1.0f, eaten.kcal / goal.kcal) * 1000) : 0, LV_ANIM_OFF);
  lv_obj_set_style_bg_color(bar, T.soft, LV_PART_MAIN);
  lv_obj_set_style_bg_color(bar, T.kcal, LV_PART_INDICATOR);
  lv_obj_t *p = text(sum, "P " + String((int)eaten.protein) + " g", font(14), T.protein);
  pos(p, 16, 118);
  lv_obj_t *cc = text(sum, "C " + String((int)eaten.carbs) + " g", font(14), T.carbs);
  pos(cc, 86, 118);
  lv_obj_t *f = text(sum, "F " + String((int)eaten.fat) + " g", font(14), T.fat);
  pos(f, 158, 118);

  pill(root, 536, 232, 232, 52, "Undo last entry", T.card, T.text, onUndo);
  pill(root, 536, 400, 232, 56, "Log more food", T.brand, lv_color_white(), onTab, (void *)(intptr_t)Screen::Today);
}

// ---- Pantry --------------------------------------------------------------------------------------------------

static int daysUntil(const String &day) {
  struct tm when = {};
  if (!strptime(day.c_str(), "%Y-%m-%d", &when)) return 9999;
  time_t then = mktime(&when);
  time_t now = time(nullptr);
  return (int)floor(difftime(then, now) / 86400.0) + 1;
}

static bool runningLow(const Item &item) {
  float wanted = item.packSize > 0 ? item.packSize * item.keepAtLeast : item.keepAtLeast;
  return item.keepAtLeast > 0 && item.left < wanted && (item.left > 0 || item.packSize > 0);
}

static void onRefillAnItem(lv_event_t *) {
  refillMode = true;
  show(Screen::Today);
}

static void buildPantry(lv_obj_t *root) {
  topBar(root, "Pantry", String(store.items.size()) + " items", Screen::Pantry);

  lv_obj_t *low = box(root, 0, 64, 246, 130, T.card);
  lv_obj_set_style_pad_all(low, s(16), 0);
  lv_obj_set_flex_flow(low, LV_FLEX_FLOW_COLUMN);
  lv_obj_set_style_pad_row(low, s(6), 0);
  text(low, "Running low", font(16), T.warn);
  int shown = 0;
  for (const Item &item : store.items)
    if (runningLow(item) && shown++ < 3) text(low, item.name + " · " + store.amountText(item, item.left), font(14), T.text);
  if (!shown) text(low, "Nothing", font(14), T.muted);

  lv_obj_t *soon = box(root, 0, 206, 246, 130, T.card);
  lv_obj_set_style_pad_all(soon, s(16), 0);
  lv_obj_set_flex_flow(soon, LV_FLEX_FLOW_COLUMN);
  lv_obj_set_style_pad_row(soon, s(6), 0);
  text(soon, "Expiring soon", font(16), T.danger);
  shown = 0;
  for (const Item &item : store.items) {
    if (!item.nextExpiry.length()) continue;
    int days = daysUntil(item.nextExpiry);
    if (days > 3 || shown++ >= 3) continue;
    String when = days < 0 ? "expired" : days == 0 ? "today" : days == 1 ? "tomorrow" : "in " + String(days) + " days";
    text(soon, item.name + " · " + when, font(14), T.text);
  }
  if (!shown) text(soon, store.config.token.length() ? "Nothing" : "Expiry dates come from the app", font(14), T.muted);

  pill(root, 0, 400, 246, 56, "Refill an item", T.brand, lv_color_white(), onRefillAnItem);

  lv_obj_t *list = box(root, 258, 64, 510, 392, T.card);
  lv_obj_add_flag(list, LV_OBJ_FLAG_SCROLLABLE);
  lv_obj_set_style_pad_all(list, s(12), 0);
  lv_obj_set_flex_flow(list, LV_FLEX_FLOW_COLUMN);
  for (const Item &item : store.items) {
    lv_obj_t *row = box(list, 0, 0, 482, 52, T.card, 0);
    lv_obj_set_style_border_side(row, LV_BORDER_SIDE_BOTTOM, 0);
    lv_obj_set_style_border_width(row, 1, 0);
    lv_obj_set_style_border_color(row, T.line, 0);
    lv_obj_t *ic = icon(row, item.name, 32);
    align(ic, LV_ALIGN_LEFT_MID, 4, 0);
    lv_obj_t *n = text(row, item.name, font(16), T.text);
    lv_label_set_long_mode(n, LV_LABEL_LONG_DOT);
    lv_obj_set_width(n, 190);
    align(n, LV_ALIGN_LEFT_MID, 48, 0);
    lv_obj_t *bar = lv_bar_create(row);
    resize(bar, 120, 6);
    align(bar, LV_ALIGN_RIGHT_MID, -100, 0);
    lv_bar_set_range(bar, 0, 1000);
    float part = item.packSize > 0 ? min(1.0f, item.left / item.packSize) : (item.left > 0 ? 1.0f : 0.0f);
    lv_bar_set_value(bar, (int)(part * 1000), LV_ANIM_OFF);
    lv_obj_set_style_bg_color(bar, T.soft, LV_PART_MAIN);
    lv_obj_set_style_bg_color(bar, runningLow(item) ? T.warn : T.brand, LV_PART_INDICATOR);
    lv_obj_t *l = text(row, store.amountText(item, item.left), font(14), T.muted);
    align(l, LV_ALIGN_RIGHT_MID, -4, 0);
  }
}

// ---- Navigation ------------------------------------------------------------------------------------------------

void show(Screen screen) {
  current = screen;
  if (keyboard && lv_obj_get_parent(keyboard) == lv_layer_top()) lv_obj_delete(keyboard);
  keyboard = nullptr;
  statusLabel = nullptr;
  lv_obj_t *root = lv_screen_active();
  lv_obj_clean(root);
  lv_obj_set_style_bg_color(root, T.ground, 0);
  left = (SCREEN_W - s(800)) / 2 + s(16);
  top = (SCREEN_H - s(480)) / 2 + s(16);
  lv_obj_set_style_pad_left(root, left, 0);
  lv_obj_set_style_pad_right(root, left, 0);
  lv_obj_set_style_pad_top(root, top, 0);
  lv_obj_set_style_pad_bottom(root, top, 0);
  lv_obj_remove_flag(root, LV_OBJ_FLAG_SCROLLABLE);
  switch (screen) {
    case Screen::Today: buildToday(root); break;
    case Screen::Weigh: buildWeigh(root); updateWeigh(); break;
    case Screen::Add: buildAdd(root); break;
    case Screen::Log: buildLog(root); break;
    case Screen::Pantry: buildPantry(root); break;
  }
}

void begin() {
  K = min(SCREEN_W / 800.0f, SCREEN_H / 480.0f);
  T = store.config.dark ? dark() : light();
  show(Screen::Today);
  if (!store.cardOk) say("No SD card: nothing will be saved");
  else if (!hardware.scaleOk) say("Scale not found: check the load-cell board");
}

void scanned(const String &barcode) {
  if (current == Screen::Add || current == Screen::Weigh) return;
  if (Item *item = store.byBarcode(barcode)) return openWeigh(item->id, barcode);
  // Not known yet: tap the item it is, or add it. Fill in the Add screen from Open Food Facts.
  newBarcode = barcode;
  offFound = cloud.lookUp(barcode, searchText, offPer);
  String suggested = searchText;
  searchText = "";
  if (store.items.empty()) {
    show(Screen::Add);
    lv_textarea_set_text(nameArea, suggested.c_str());
  } else {
    show(Screen::Today);
    say(offFound ? "New: " + suggested + ". Tap the item it is, or + Add" : "New barcode. Tap the item it is, or + Add");
  }
}

void tick() {
  static unsigned long nextStatus = 0, nextWeigh = 0;
  if (toast && millis() > toastUntil) {
    lv_obj_delete(toast);
    toast = nullptr;
  }
  if (current == Screen::Weigh && millis() > nextWeigh) {
    nextWeigh = millis() + 150;
    updateWeigh();
  }
  if (current == Screen::Today && statusLabel && millis() > nextStatus) {
    nextStatus = millis() + 1000;
    String line = hardware.scaleOk ? (hardware.grams() > 1 ? String((int)hardware.grams()) + " g on the scale" : "Scale ready")
                                   : "Scale not found";
    lv_label_set_text(statusLabel, (line + " · " + cloud.status()).c_str());
  }
  // The app's view just came in: redraw, unless someone is mid-way through something.
  if (cloud.changed && (current == Screen::Today || current == Screen::Log || current == Screen::Pantry) && !keyboard) {
    cloud.changed = false;
    show(current);
  }
}

}  // namespace ui
