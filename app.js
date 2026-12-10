// app.js
// The package list page. It shows each package with its status and a Track
// button, adds packages from pasted text via parser.js, and saves the list in
// the phone's browser storage (localStorage). Nothing leaves the phone.
//
// A saved package looks like this:
//   { id, name, store, trackingNumber, carrier, expectedDate ("YYYY-MM-DD" or ""),
//     trackingUrl, delivered (true/false), deliveredOn, addedOn }

const STORAGE_KEY = "packageTracker.packages.v1";

let packages = loadPackages();
let editingId = null;   // id of the package in the form, or null when adding new ones

// ---- Saving and loading ----

function loadPackages() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch (error) {
    return [];
  }
}

function savePackages() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(packages));
}

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// ---- Small helpers ----

function $(id) {
  return document.getElementById(id);
}

// Makes an element. Strings go in as text, never as HTML, because the pasted
// text can contain anything. Null children are left out.
function el(tag, attributes, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes || {})) {
    if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else if (key === "class") node.className = value;
    else node.setAttribute(key, value);
  }
  for (const child of children) {
    if (child !== null && child !== undefined) node.append(child);
  }
  return node;
}

function todayISO() {
  return toISODate(new Date());   // toISODate is in parser.js
}

// Days from today to a "YYYY-MM-DD" date: 0 is today, -1 is yesterday.
// Uses UTC days so that a daylight-saving change does not shift the count.
function daysFromToday(isoDate) {
  const [year, month, day] = isoDate.split("-").map(Number);
  const now = new Date();
  const target = Date.UTC(year, month - 1, day);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / 86400000);
}

// "2026-12-12" -> "Sat, Dec 12"
function formatDate(isoDate) {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

let toastTimer = null;
function showToast(message) {
  $("toast").textContent = message;
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $("toast").hidden = true; }, 3500);
}

function showView(id) {
  for (const view of ["list-view", "paste-view", "form-view"]) $(view).hidden = view !== id;
  window.scrollTo(0, 0);
}

// ---- What a package shows ----

// The page that the Track button opens: the carrier's page for the tracking
// number, else a tracking link from the pasted text, else the store's orders page.
function trackLink(pkg) {
  if (pkg.trackingNumber) {
    const carrier = CARRIERS[pkg.carrier] || CARRIERS.other;
    return carrier.link(encodeURIComponent(pkg.trackingNumber));
  }
  if (pkg.trackingUrl) return pkg.trackingUrl;
  const store = storeByName(pkg.store);
  return store && store.ordersPage ? store.ordersPage : "";
}

function trackButtonLabel(pkg) {
  if (pkg.trackingNumber || pkg.trackingUrl) return "Track";
  return pkg.store + " orders";
}

// The status line. "kind" picks its color in styles.css.
function statusOf(pkg) {
  if (pkg.delivered) return { text: "Delivered " + formatDate(pkg.deliveredOn), kind: "delivered" };
  if (pkg.expectedDate) {
    const days = daysFromToday(pkg.expectedDate);
    if (days < 0) return { text: "Was due " + formatDate(pkg.expectedDate) + ". Check on it.", kind: "late" };
    if (days === 0) return { text: "Arriving today", kind: "today" };
    if (days === 1) return { text: "Arriving tomorrow", kind: "" };
    return { text: "Arriving " + formatDate(pkg.expectedDate), kind: "" };
  }
  if (pkg.trackingNumber) return { text: "On the way", kind: "" };
  return { text: "Ordered. No tracking number yet.", kind: "" };
}

function card(pkg) {
  const status = statusOf(pkg);
  const link = trackLink(pkg);
  const details = [pkg.store, pkg.trackingNumber].filter(Boolean).join(" · ");
  const showBadge = pkg.trackingNumber && pkg.carrier !== "other";
  return el("div", { class: "card" },
    el("div", { class: "card-top" },
      el("h2", {}, pkg.name),
      showBadge ? el("span", { class: "badge" }, CARRIERS[pkg.carrier].name) : null),
    details ? el("div", { class: "meta" }, details) : null,
    el("div", { class: "status " + status.kind }, status.text),
    el("div", { class: "actions" },
      link ? el("a", { class: "button primary", href: link, target: "_blank", rel: "noopener" }, trackButtonLabel(pkg)) : null,
      el("button", { class: "secondary", onclick: () => toggleDelivered(pkg.id) }, pkg.delivered ? "Not delivered" : "Delivered"),
      el("button", { class: "secondary", onclick: () => openEditForm(pkg.id) }, "Edit")));
}

function render() {
  const active = packages.filter((p) => !p.delivered);
  const delivered = packages.filter((p) => p.delivered);

  // Soonest first. Packages without a date go after the dated ones, oldest first.
  active.sort((a, b) =>
    (a.expectedDate || "9999").localeCompare(b.expectedDate || "9999") || a.addedOn.localeCompare(b.addedOn));
  delivered.sort((a, b) => b.deliveredOn.localeCompare(a.deliveredOn));

  if (active.length === 1) $("summary").textContent = "1 package on the way.";
  else $("summary").textContent = active.length + " packages on the way.";

  if (active.length > 0) {
    $("active-list").replaceChildren(...active.map(card));
  } else {
    const message = packages.length === 0
      ? "No packages yet. Tap “Add a package” and paste an order email or a tracking number."
      : "Nothing on the way right now.";
    $("active-list").replaceChildren(el("p", { class: "empty" }, message));
  }

  $("delivered-section").hidden = delivered.length === 0;
  $("delivered-title").textContent = "Delivered (" + delivered.length + ")";
  $("delivered-list").replaceChildren(...delivered.map(card));
}

function toggleDelivered(id) {
  const pkg = packages.find((p) => p.id === id);
  pkg.delivered = !pkg.delivered;
  pkg.deliveredOn = pkg.delivered ? todayISO() : "";
  savePackages();
  render();
  if (pkg.delivered) showToast("Moved to Delivered at the bottom.");
}

// ---- Adding: paste, then find ----

$("add-button").addEventListener("click", () => {
  $("paste-text").value = "";
  showView("paste-view");
});

$("paste-cancel").addEventListener("click", () => showView("list-view"));

// The Paste button reads the clipboard and goes straight to the details, to save
// taps. Reading the clipboard needs her permission and an https page. Where the
// browser refuses, she can still press and hold in the box and choose Paste.
if (!navigator.clipboard || !navigator.clipboard.readText) $("paste-button").hidden = true;
$("paste-button").addEventListener("click", async () => {
  try {
    const text = await navigator.clipboard.readText();
    $("paste-text").value = text;
    findFromText(text);
  } catch (error) {
    $("paste-text").focus();
    showToast("Press and hold in the box, then tap Paste.");
  }
});

$("find-button").addEventListener("click", () => findFromText($("paste-text").value));

function findFromText(text) {
  if (!text.trim()) {
    showToast("Paste the order text first.");
    return;
  }
  const found = parseOrderText(text);
  const shared = {
    name: "",
    store: found.store ? found.store.name : "",
    expectedDate: found.expectedDate,
    trackingUrl: found.trackingUrl,
  };

  if (found.trackingNumbers.length === 0) {
    openForm([{ ...shared, trackingNumber: "", carrier: "other" }], null,
      "No tracking number found. Save it now, and add the number later with Edit.");
    return;
  }

  // Leave out numbers that are already on the list, so that pasting the
  // "shipped" email and then the "out for delivery" text does not make two cards.
  const known = new Set(packages.map((p) => p.trackingNumber));
  const newNumbers = found.trackingNumbers.filter((t) => !known.has(t.number));
  const skipped = found.trackingNumbers.length - newNumbers.length;
  if (newNumbers.length === 0) {
    showToast(skipped === 1 ? "That package is already on your list." : "Those packages are already on your list.");
    showView("list-view");
    return;
  }

  const drafts = newNumbers.map((t) => ({ ...shared, trackingNumber: t.number, carrier: t.carrier }));
  let message;
  if (drafts.length === 1) {
    const carrierName = drafts[0].carrier === "other" ? "" : CARRIERS[drafts[0].carrier].name + " ";
    message = "Found a " + carrierName + "tracking number. Add a name so you know what it is.";
  } else {
    message = "Found " + drafts.length + " tracking numbers. Each one becomes its own package.";
  }
  if (skipped > 0) message += " " + skipped + " more " + (skipped === 1 ? "is" : "are") + " already on your list.";
  openForm(drafts, null, message);
}

// ---- The details form (for adding and for editing) ----

function draftFields(draft, legendText) {
  const carrierSelect = el("select", { "data-field": "carrier" },
    ...Object.entries(CARRIERS).map(([key, carrier]) => el("option", { value: key }, carrier.name)));
  carrierSelect.value = draft.carrier || "other";

  const numberInput = el("input", {
    "data-field": "trackingNumber", value: draft.trackingNumber || "",
    autocapitalize: "characters", autocomplete: "off", spellcheck: "false",
  });
  // When she types or pastes a number by hand, guess its carrier again. A guess
  // of "other" does not replace a carrier that she picked herself.
  numberInput.addEventListener("change", () => {
    const guess = findTrackingNumbers(numberInput.value)[0];
    if (guess && guess.carrier !== "other") carrierSelect.value = guess.carrier;
  });

  return el("fieldset", { "data-tracking-url": draft.trackingUrl || "" },
    legendText ? el("legend", {}, legendText) : null,
    el("label", {}, "What is it?",
      el("input", { "data-field": "name", value: draft.name || "", placeholder: "Example: rain boots for Sam" })),
    el("label", {}, "Store",
      el("input", { "data-field": "store", value: draft.store || "", placeholder: "Example: Target" })),
    el("label", {}, "Tracking number", numberInput),
    el("label", {}, "Carrier", carrierSelect),
    el("label", {}, "Expected delivery",
      el("input", { "data-field": "expectedDate", type: "date", value: draft.expectedDate || "" })));
}

function openForm(drafts, id, message) {
  editingId = id;
  $("form-title").textContent = id ? "Edit package" : "Check the details";
  $("form-message").textContent = message;
  $("form-delete").hidden = !id;
  const fieldsets = drafts.map((draft, i) => draftFields(draft, drafts.length > 1 ? "Package " + (i + 1) : ""));
  $("form-fields").replaceChildren(...fieldsets);
  showView("form-view");
}

function openEditForm(id) {
  const pkg = packages.find((p) => p.id === id);
  openForm([pkg], id, "");
}

$("package-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const fieldsets = [...$("form-fields").querySelectorAll("fieldset")];
  for (const fieldset of fieldsets) {
    const value = (field) => fieldset.querySelector('[data-field="' + field + '"]').value.trim();
    const store = value("store");
    const details = {
      // A card needs a title, so an empty name becomes "<store> order" or "Package".
      name: value("name") || (store ? store + " order" : "Package"),
      store: store,
      trackingNumber: value("trackingNumber").replace(/\s/g, "").toUpperCase(),
      carrier: value("carrier"),
      expectedDate: value("expectedDate"),
      trackingUrl: fieldset.dataset.trackingUrl,
    };
    if (editingId) {
      Object.assign(packages.find((p) => p.id === editingId), details);
    } else {
      packages.push({ id: newId(), ...details, delivered: false, deliveredOn: "", addedOn: new Date().toISOString() });
    }
  }
  savePackages();
  render();
  showView("list-view");
  if (!editingId) showToast(fieldsets.length === 1 ? "Package added." : fieldsets.length + " packages added.");
});

$("form-cancel").addEventListener("click", () => showView("list-view"));

$("form-delete").addEventListener("click", () => {
  const pkg = packages.find((p) => p.id === editingId);
  if (!confirm("Delete “" + pkg.name + "”?")) return;
  packages = packages.filter((p) => p.id !== editingId);
  savePackages();
  render();
  showView("list-view");
});

$("clear-delivered").addEventListener("click", () => {
  if (!confirm("Remove all delivered packages from the list?")) return;
  packages = packages.filter((p) => !p.delivered);
  savePackages();
  render();
});

// ---- Start ----

render();
// "Arriving tomorrow" becomes "Arriving today" overnight, so redraw whenever she
// comes back to the app.
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) render();
});
