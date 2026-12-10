# Package Tracker

A phone web app that keeps a list of packages on the way. The user copies an
order email, a shipping text, or a tracking number, and pastes it into the app.
The app finds the tracking numbers, the carrier, the store and the expected
delivery date, and adds one card for each package. Each card has a Track button
that opens the carrier's tracking page.

The app stores the list in the phone's browser storage (localStorage). It has no
server and no accounts, and nothing leaves the phone. Built 2026-12-10.

## How to use it

1. Open https://dfriesen.github.io/package-tracker/ in Safari on the phone.
   GitHub Pages serves it from the `main` branch of
   https://github.com/dfriesen/package-tracker (public), and a push to `main`
   updates the site in about a minute.
2. Tap Share, then "Add to Home Screen". The app then opens full screen from its
   icon. Use it from the icon, not from a Safari tab: Safari can clear the storage
   of a site that is not on the home screen after 7 days without a visit.
3. Tap "+ Add a package", then "Paste" (or press and hold in the box and tap
   Paste), then "Find tracking info". Check the details, add a name, and save.
4. Tap "Delivered" when a package comes. Delivered packages move to a closed
   list at the bottom.

## What the parser finds

- UPS (`1Z…`), USPS (22 digits starting 91–95, and international `AA123456789US`)
  and Amazon Logistics (`TBA…`) numbers anywhere in the text.
- FedEx (12 or 15 digits) and DHL (10 digits) numbers only when the text names
  that carrier, because order numbers and phone numbers have the same shape.
- Any other number of 8–35 letters and digits right after a "Tracking number"
  label, or a paste that is one number alone. These open on 17TRACK, which finds
  the carrier from the number.
- The first of 24 known stores named in the text (`STORES` in `parser.js`).
  For Amazon, Target, Walmart, Etsy and eBay, a package without a tracking number
  gets a button to the store's orders page.
- The first date within 80 characters after a word like "arriving", "delivery",
  "expected" or "estimated": "Dec 12", "12/14", "today", "tomorrow", or a weekday.
  A month and day without a year more than 60 days in the past means next year.

Every field can be changed on the details form before saving, and later with Edit.

## Not done yet

- Live status. The app does not fetch "In transit" from the carriers. That needs
  a key from a tracking service and a small server to call it.
- Backup and sync. The list is on one phone only.

## Files

| File | What it does | Reads | Writes |
|---|---|---|---|
| `index.html` | The page: list view, paste view, details form | `styles.css`, `parser.js`, `app.js`, `manifest.json`, `icons/` | — |
| `parser.js` | Finds numbers, carriers, store, date and tracking link in pasted text | — | — |
| `app.js` | Shows the cards, runs the add, edit and delivered steps | `parser.js` | the phone's localStorage |
| `styles.css` | Layout for phones, light and dark mode | — | — |
| `manifest.json` | Name, colors and icons for "Add to Home Screen" | — | — |
| `tools/make_icons.py` | Draws the box icon (Pillow) | — | `icons/*.png` |
| `tests/run_tests.sh` | Runs the parser tests with JavaScriptCore (ships with macOS) | `parser.js`, `tests/parser_tests.js` | — |
| `tests/parser_tests.js` | 14 sample pastes and the result each must give | — | — |

## Try it on the Mac

```
cd /Users/dfriesen/Library/CloudStorage/Dropbox/track_app
python3 -m http.server 8000
```

Then open http://localhost:8000 in Safari. The Paste button needs an https
address, so on this local address the press-and-hold paste is the way to paste.
