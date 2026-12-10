// parser.js
// Reads text that the user pastes (an order email, a shipping text message, or a
// bare tracking number) and finds the tracking numbers, the carrier of each
// number, the store, the expected delivery date, and any tracking link.
// The functions here do not touch the page, so tests/run_tests.sh can run them
// outside the browser. app.js calls parseOrderText().

// Carriers that the app links to. Each link opens the carrier's own public
// tracking page. "other" uses 17TRACK, which finds the carrier from the number.
const CARRIERS = {
  ups:    { name: "UPS",    link: (n) => "https://www.ups.com/track?tracknum=" + n },
  usps:   { name: "USPS",   link: (n) => "https://tools.usps.com/go/TrackConfirmAction?tLabels=" + n },
  fedex:  { name: "FedEx",  link: (n) => "https://www.fedex.com/fedextrack/?trknbr=" + n },
  dhl:    { name: "DHL",    link: (n) => "https://www.dhl.com/us-en/home/tracking/tracking-express.html?submit=1&tracking-id=" + n },
  amazon: { name: "Amazon", link: (n) => "https://track.amazon.com/tracking/" + n },
  other:  { name: "Other",  link: (n) => "https://t.17track.net/en#nums=" + n },
};

// Tracking number shapes, most specific first. When two patterns match the same
// stretch of text, the earlier pattern wins. FedEx and DHL numbers are plain
// digit strings that look like order numbers and phone numbers, so they count
// only when the text names that carrier. Carriers often print numbers in groups
// separated by single spaces, so the UPS, USPS and FedEx patterns allow them.
const TRACKING_PATTERNS = [
  { carrier: "ups",    regex: /\b1Z(?: ?[0-9A-Z]){16}\b/g },
  { carrier: "amazon", regex: /\bTBA\d{12}\b/g },
  { carrier: "usps",   regex: /\b9[1-5](?: ?\d){20}\b/g },   // 22 digits
  { carrier: "usps",   regex: /\b[A-Z]{2}\d{9}US\b/g },       // international mail
  { carrier: "fedex",  regex: /\b\d{4} ?\d{4} ?\d{4}(?: ?\d{3})?\b/g, needsWord: /fedex/i },
  { carrier: "dhl",    regex: /\b\d{10}\b/g,                  needsWord: /\bdhl\b/i },
];

// A number right after a "tracking" label, for carriers without a pattern above
// (OnTrac, LaserShip, regional carriers). It must hold a digit, so that a word
// like "information" in "Tracking information" does not count.
const LABELED_NUMBER = /tracking\s*(?:number|no\.?|#|id)?\s*[:#]?\s*([A-Z0-9]{8,35})\b/gi;

// Stores that the app names on sight. ordersPage is the store's order-history
// page. The Track button opens it when a package has no tracking number, which
// is common for Amazon: its emails link to Amazon's own tracking page.
// Names match only with their usual capitals or in all capitals, so that "gap"
// or "target" as plain words do not count.
const STORES = [
  { name: "Amazon",  ordersPage: "https://www.amazon.com/gp/css/order-history" },
  { name: "Target",  ordersPage: "https://www.target.com/orders" },
  { name: "Walmart", ordersPage: "https://www.walmart.com/orders" },
  { name: "Etsy",    ordersPage: "https://www.etsy.com/your/purchases" },
  { name: "eBay",    ordersPage: "https://www.ebay.com/mye/myebay/purchase" },
  { name: "Best Buy" }, { name: "Chewy" }, { name: "Costco" }, { name: "Gap" },
  { name: "H&M" }, { name: "Home Depot" }, { name: "IKEA" }, { name: "Kohl's" },
  { name: "Lowe's" }, { name: "Macy's" }, { name: "Nike" }, { name: "Nordstrom" },
  { name: "Old Navy" }, { name: "Sephora" }, { name: "Shein" }, { name: "Temu" },
  { name: "Ulta" }, { name: "Wayfair" }, { name: "Zara" },
];

// ---- Tracking numbers ----

function findTrackingNumbers(text) {
  const found = [];   // { number, carrier, start, end }

  function add(rawNumber, carrier, start) {
    const end = start + rawNumber.length;
    const number = rawNumber.replace(/\s/g, "").toUpperCase();
    const overlaps = found.some((f) => start < f.end && end > f.start);
    const repeated = found.some((f) => f.number === number);   // same number twice in one email
    if (!overlaps && !repeated) found.push({ number, carrier, start, end });
  }

  for (const pattern of TRACKING_PATTERNS) {
    if (pattern.needsWord && !pattern.needsWord.test(text)) continue;
    for (const match of text.matchAll(pattern.regex)) add(match[0], pattern.carrier, match.index);
  }

  for (const match of text.matchAll(LABELED_NUMBER)) {
    const number = match[1];
    if (/\d/.test(number)) add(number, "other", match.index + match[0].lastIndexOf(number));
  }

  // A paste that is only one number (she copied just the tracking number).
  const whole = text.trim();
  if (/^[A-Z0-9 ]{8,40}$/i.test(whole) && /\d/.test(whole)) add(whole, "other", text.indexOf(whole));

  found.sort((a, b) => a.start - b.start);   // keep the order of the pasted text
  return found.map((f) => ({ number: f.number, carrier: f.carrier }));
}

// ---- Store ----

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// The store whose name appears first in the text, or null.
function findStore(text) {
  let best = null;
  let bestPosition = Infinity;
  for (const store of STORES) {
    const spellings = [store.name, store.name.replace("'", "")];
    for (const spelling of spellings) {
      const regex = new RegExp("\\b(?:" + escapeRegex(spelling) + "|" + escapeRegex(spelling.toUpperCase()) + ")\\b");
      const match = regex.exec(text);
      if (match && match.index < bestPosition) {
        best = store;
        bestPosition = match.index;
      }
    }
  }
  return best;
}

// The store entry with this name (any capitals), or null. app.js uses it to find
// the orders page of a saved package.
function storeByName(name) {
  const wanted = (name || "").trim().toLowerCase();
  return STORES.find((s) => s.name.toLowerCase() === wanted) || null;
}

// ---- Tracking link ----

// The first web address in the text that contains "track", or "".
// Text copied from an email usually loses the links behind buttons, so this
// finds a link only when the address itself is in the text.
function findTrackingUrl(text) {
  for (const match of text.matchAll(/https?:\/\/[^\s<>"')\]]+/g)) {
    if (/track/i.test(match[0])) return match[0];
  }
  return "";
}

// ---- Expected delivery date ----

const MONTH_NAMES = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const MONTH_DATE   = new RegExp("\\b(" + MONTH_NAMES + ")\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(\\d{4}))?", "gi");
const NUMERIC_DATE = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/g;   // US order: month/day
const RELATIVE_DAY = /\b(today|tomorrow)\b/gi;
// A weekday name counts only when no date follows it, as in "Arriving Friday".
// In "Wed, Dec 16" the date that follows is more exact.
const WEEKDAY = new RegExp(
  "\\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tues?|wed|thu(?:rs?)?|fri|sat)\\b" +
  "(?!\\.?,?\\s+(?:(?:" + MONTH_NAMES + ")\\b|\\d{1,2}\\/))", "gi");
const WEEKDAY_NUMBER = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
const MONTH_NUMBER = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

// Words that come before a delivery date in order and shipping messages.
const DELIVERY_WORDS = /arriv|deliver|expected|estimated|get it|\beta\b/gi;
// How far after a delivery word to look for its date, in characters.
const DATE_SEARCH_LENGTH = 80;

function toISODate(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate());
}

// A Date for year-month-day, or null if the day does not exist (like 2/30).
function makeDate(year, month, day) {
  const date = new Date(year, month - 1, day);
  return date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}

// Month and day with no year: this year, unless that date is more than 60 days
// ago, in which case next year. "Arriving Jan 3", read on Dec 10, means next January.
function dateWithoutYear(month, day, today) {
  const date = makeDate(today.getFullYear(), month, day);
  if (!date) return null;
  const sixtyDaysAgo = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 60);
  return date < sixtyDaysAgo ? makeDate(today.getFullYear() + 1, month, day) : date;
}

function fullYear(yearText) {
  return yearText.length === 2 ? 2000 + Number(yearText) : Number(yearText);
}

// Every date expression in a piece of text, as { position, date }.
function datesIn(text, today) {
  const dates = [];
  for (const m of text.matchAll(MONTH_DATE)) {
    const month = MONTH_NUMBER[m[1].slice(0, 3).toLowerCase()];
    const day = Number(m[2]);
    const date = m[3] ? makeDate(Number(m[3]), month, day) : dateWithoutYear(month, day, today);
    if (date) dates.push({ position: m.index, date });
  }
  for (const m of text.matchAll(NUMERIC_DATE)) {
    const month = Number(m[1]);
    const day = Number(m[2]);
    const date = m[3] ? makeDate(fullYear(m[3]), month, day) : dateWithoutYear(month, day, today);
    if (date) dates.push({ position: m.index, date });
  }
  for (const m of text.matchAll(RELATIVE_DAY)) {
    const offset = m[1].toLowerCase() === "tomorrow" ? 1 : 0;
    dates.push({ position: m.index, date: new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset) });
  }
  for (const m of text.matchAll(WEEKDAY)) {
    // The next such weekday, counting today.
    const target = WEEKDAY_NUMBER[m[1].slice(0, 3).toLowerCase()];
    const daysAhead = (target - today.getDay() + 7) % 7;
    dates.push({ position: m.index, date: new Date(today.getFullYear(), today.getMonth(), today.getDate() + daysAhead) });
  }
  return dates;
}

// The first date after the first delivery word that has one, as "YYYY-MM-DD", or "".
function findExpectedDate(text, today) {
  for (const word of text.matchAll(DELIVERY_WORDS)) {
    const nearby = text.slice(word.index, word.index + DATE_SEARCH_LENGTH);
    const dates = datesIn(nearby, today);
    if (dates.length > 0) {
      dates.sort((a, b) => a.position - b.position);
      return toISODate(dates[0].date);
    }
  }
  return "";
}

// ---- All together ----

function parseOrderText(text, today = new Date()) {
  const midnightToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return {
    trackingNumbers: findTrackingNumbers(text),          // [{ number, carrier }]
    store: findStore(text),                              // a STORES entry, or null
    expectedDate: findExpectedDate(text, midnightToday), // "YYYY-MM-DD", or ""
    trackingUrl: findTrackingUrl(text),                  // a web address, or ""
  };
}
