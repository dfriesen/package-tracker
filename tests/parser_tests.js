// tests/parser_tests.js
// Sample pasted texts and the result that parser.js must give for each.
// Run with tests/run_tests.sh. "Today" is fixed at Thursday 2026-12-10.

const TODAY = new Date(2026, 11, 10);

const CASES = [
  {
    name: "Amazon shipped email: no tracking number, weekday with a date",
    text: "Hello Jane, your Amazon.com order has shipped!\nArriving Saturday, December 12\nTrack package\nOrder # 112-3456789-1234567\nKids' rain boots",
    numbers: [], store: "Amazon", date: "2026-12-12",
  },
  {
    name: "UPS number printed in groups, numeric date after a weekday",
    text: "UPS Update: Tracking Number: 1Z 999 AA1 01 2345 6784\nScheduled Delivery: Monday, 12/14/2026",
    numbers: ["ups 1Z999AA10123456784"], store: "", date: "2026-12-14",
  },
  {
    name: "USPS text message, delivery today",
    text: "USPS: Your item 9400 1118 9922 3197 4284 90 is out for delivery today.",
    numbers: ["usps 9400111899223197428490"], store: "", date: "2026-12-10",
  },
  {
    name: "Target order shipped by FedEx",
    text: "Target: Your order has shipped via FedEx. Tracking #: 7712 3456 7890. Estimated delivery Wed, Dec 16.",
    numbers: ["fedex 771234567890"], store: "Target", date: "2026-12-16",
  },
  {
    name: "12-digit order number without the word FedEx is not a tracking number",
    text: "Thanks for your order! Order number 123456789012 is confirmed.",
    numbers: [], store: "", date: "",
  },
  {
    name: "Bare tracking number pasted alone",
    text: "  771234567890 \n",
    numbers: ["other 771234567890"], store: "", date: "",
  },
  {
    name: "Other carrier after a tracking label",
    text: "Your Old Navy order shipped with OnTrac. Tracking number: D10011234567890. Expected Dec 11",
    numbers: ["other D10011234567890"], store: "Old Navy", date: "2026-12-11",
  },
  {
    name: "Two UPS packages in one email",
    text: "Package 1 of 2: 1Z999AA10123456784\nPackage 2 of 2: 1Z999AA10123456785\nArriving tomorrow",
    numbers: ["ups 1Z999AA10123456784", "ups 1Z999AA10123456785"], store: "", date: "2026-12-11",
  },
  {
    name: "Amazon Logistics number after a label is not counted twice",
    text: "Tracking ID: TBA123456789012. Delivery Friday",
    numbers: ["amazon TBA123456789012"], store: "", date: "2026-12-11",
  },
  {
    name: "January date read in December means next year",
    text: "Etsy: Your order shipped! Estimated arrival Jan 3. https://www.etsy.com/your/orders/123?ref=track_link",
    numbers: [], store: "Etsy", date: "2027-01-03", url: "https://www.etsy.com/your/orders/123?ref=track_link",
  },
  {
    name: "DHL number counts when the text names DHL",
    text: "DHL Express shipment 1234567890 arriving tomorrow",
    numbers: ["dhl 1234567890"], store: "", date: "2026-12-11",
  },
  {
    name: "Same number twice in one email gives one package",
    text: "Tracking: 1Z999AA10123456784. Track your package 1Z999AA10123456784 at ups.com",
    numbers: ["ups 1Z999AA10123456784"], store: "", date: "",
  },
  {
    name: "Plain words gap and target are not stores; Apple Pay is not a store",
    text: "We will close the gap and hit our target. Paid with Apple Pay.",
    numbers: [], store: "", date: "",
  },
  {
    name: "Store name in capitals, apostrophe left out",
    text: "KOHLS order confirmation. Get it by Dec 18",
    numbers: [], store: "Kohl's", date: "2026-12-18",
  },
];

let failures = 0;
for (const c of CASES) {
  const result = parseOrderText(c.text, TODAY);
  const got = {
    numbers: result.trackingNumbers.map((t) => t.carrier + " " + t.number).join(" | "),
    store: result.store ? result.store.name : "",
    date: result.expectedDate,
    url: result.trackingUrl,
  };
  const want = { numbers: c.numbers.join(" | "), store: c.store, date: c.date, url: c.url || "" };
  const wrong = Object.keys(want).filter((key) => got[key] !== want[key]);
  if (wrong.length === 0) {
    print("PASS  " + c.name);
  } else {
    failures += 1;
    print("FAIL  " + c.name);
    for (const key of wrong) print("        " + key + ": got '" + got[key] + "', want '" + want[key] + "'");
  }
}
print("\n" + (CASES.length - failures) + " of " + CASES.length + " cases pass");
