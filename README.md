# Ghana Alu & Glass Estimate

An offline-ready **PWA (Progressive Web App)** for Ghanaian businesses that fabricate and install aluminium sliding windows and doors, shower cubicles and cruisers, steel and stainless steel balustrades, tempered glass, and all types of glass.

Built with **plain HTML, CSS, and JavaScript** (zero frameworks, zero passwords, no server required — data is stored on the device).

## Features

- **Business Setup** — Save name, owner, address, phone/WhatsApp, email, compressed logo & signature images, bank/MoMo details, default terms, and starting estimate/invoice numbers.
- **Multi-Job Estimates** — Auto-numbered (`EST-0001`), add/rename/duplicate/remove jobs, client details, date, and validity period.
- **Materials Catalog & Dimensions** — Editable Ghanaian starter catalog (aluminium profiles, clear/tinted/frosted/reflective/5mm–12mm tempered glass, mirror, hardware, shower cubicle kits, stainless steel, consumables) plus Custom material. Supports `width × height` (`mm`, `cm`, `m`, `ft`), area (`m²`), running length (`m`), and cutting wastage %.
- **Workmanship & Other Costs** — Fabrication, installation, welding, glazing, finishing (fixed, per day, or per `m²`), plus transport/scaffolding/equipment hire.
- **Integer Pesewa Math (`GH₵`)** — All money stored as whole pesewas, formatted to 2 decimals. Includes discount (GH₵ or %), optional VAT/levies toggle, hidden profit margin/contingency blended cleanly on client printouts, deposit, and part-payment tracking.
- **A4 Print / Save as PDF & WhatsApp Share** — Choose **Detailed** or **Summary** printout, print-safe CSS with no split rows, plus one-tap WhatsApp message link with Ghana `+233` formatting.
- **Records & Backup** — Search, status filters (`Draft`, `Sent`, `Accepted`, `Declined`, `Invoiced`), duplicate, convert to invoice, Clients list, Materials Shopping List, JSON Export/Import backup with weekly reminder.

## Install on Phone

1. Open the deployed HTTPS link on Chrome (Android) or Safari (iPhone).
2. Tap **Install App** (or browser menu → **Add to Home Screen**).
3. Once installed, it works completely offline.

## Run Tests

```bash
node tests/calc.test.js
```

## Build Icons (for static hosting)

```bash
node scripts/generate-icons.js
```
