# Uttaranchal Stone Crusher — Sale, Stock & Collection Register

A web app for the crusher's daily work. It replaces the monthly Excel register (`UTTARANCHAL_STONE_CRUSHER_<Month>_DataEntrySystem.xlsx`) and keeps the same words: Token No., Party, Material, Weight (TON), Royalty, Dala, Bill Sale (Credit) and Cash / GPay / UPI.

It works on a phone at the weighbridge and on a laptop in the office. There is no server and no build step: open `index.html` and you are ready to go.

## Features

| Area | What it does |
| --- | --- |
| **Dashboard** | Shows today's vehicles, quantity, sales and total outstanding. Also shows material-wise sales bars, a 6-day production vs sales chart and the most recent entries. |
| **Vehicle Entry** | Records date, time, token number (counts up by itself), vehicle, place, party, material, weight, royalty, rate, payment type, dala, amount, driver and remarks. The shift is detected automatically (Day 7 AM–7 PM, Night 7 PM–7 AM) and can be changed by hand. A Bill Sale (Credit) amount is calculated as Weight × Rate from the price list. A missing field shows the same `MISSING: …` message as the Excel input panel. |
| **Dispatch / Sales** | The daily register, split into Day/Night × Bill Sale/Cash sections like the Excel sheets. Includes a daily snapshot and payment summary, plus edit, delete, challan, Excel export and print. |
| **Stock Management** | Shows opening + production (inward) − sales (outward) for each material, a 7-day trend and a production log. |
| **Customers / Parties** | A ledger for each party: opening balance + credit sales − payments = balance. Shows the running balance and payment history, and exports to Excel. |
| **Drivers / Transporters** | Keeps the driver list with each driver's trip count. Drivers are added automatically from entries, and a known vehicle number fills in its driver. |
| **Payments** | Records money received against a party's dues. |
| **Expenses** | Records diesel, wages, repairs and other costs, with a monthly total by category. |
| **Reports** | Covers today, the last 7 days, this month, last month or any date range. Shows material-wise, party-wise, cash and online money separately and day-by-day figures. Exports a multi-sheet Excel file and prints to PDF. |
| **PDF Challan** | A print-ready cash or credit challan with the amount in words and signature lines. Use *Print → Save as PDF*. *Send on WhatsApp* opens WhatsApp with the challan written as a message to the customer's saved number; you press Send. |
| **Excel Import / Export** | Imports your existing monthly register: daily sheets named `01-Aug`, `02-Aug`… plus rates from `MASTER DATA`. It can also import a simple one-row-per-vehicle sheet (download the template from Settings). Duplicates are skipped. Exports all data, a single day, a report or a party ledger. |
| **Price List** | Sets the sale rate (₹/TON) and opening stock for each material, and lets you add new materials. Saving rates also prices any bill sales that were saved or imported without a rate. |
| **Change Record** | What was changed or deleted, when and under which name, with the old value. A deleted entry, payment, expense or driver can be brought back. Only for the Malik when login is on. |
| **Settings** | Company name, address and GSTIN (used on the challan), the next token number, JSON backup/restore, demo data and delete-all. |

## Running it

- **Laptop:** double-click `index.html`, or serve the folder (`python3 -m http.server`) and open `http://localhost:8000`.
- **Phone:** host the folder on any static host (GitHub Pages: *Settings → Pages → Deploy from branch*) and open the link. In the browser menu, use *Add to Home screen*.
- **Try it:** Settings → *Load Demo Data* (only in an empty register). *Remove Demo Data* takes out exactly what it added.

## Your data

All records are saved in the browser you use (IndexedDB database `usc-register`, see `js/store.js`). Nothing is uploaded. Every save also logs what the record was before, when it changed and under which signed-in name. A register from an earlier version (`localStorage`, key `usc-data-v1`) is copied over and checked the first time the app opens; the old copy is left in place. Each phone or laptop keeps its own copy, so use **Settings → Download Backup** regularly and **Restore Backup** to move data between devices.

## Opening without internet

On an `https://` address (or `localhost`) the app keeps its own files on the device after the first visit, so it opens, saves and makes Excel files without internet, and can be added to the Home screen. **Settings → Use without internet** says when it is ready.

After **every** change to the app run `node tools/stamp.js` and commit `sw.js`; otherwise devices stay on the old version. `node tools/stamp.js --check` tells whether that is needed. When a new version is ready the app shows a *Use new version* button; the register itself is not touched.

## Language

**Settings → Language** switches the screens between Hindi and English on that device. Saved data, Excel files, the challan and the WhatsApp message stay in English.

## Login (optional)

With `js/config.js` empty there is no login. To turn it on:

1. In the [Firebase console](https://console.firebase.google.com) create a project, enable **Authentication → Email/Password**, and create a **Firestore** database in production mode.
2. In **Authentication → Users** add the Malik and copy the *User UID*. Put it in `owner()` in `firestore.rules`, then paste the rules into **Firestore → Rules** and publish. Do not commit the UID.
3. Add a web app in **Project settings** and copy `apiKey` and `projectId` into `js/config.js`.

The Malik adds everyone else in the app: **Settings → Add Person**. A munshi can enter and correct the current day, but cannot delete, change rates, merge customers or edit earlier days. Login does not move any register data yet; that comes with syncing.

## Files

```
index.html              app shell
css/tokens.css          design tokens (dark navy + orange; light theme for print)
css/components.css      design-system components (usc-* classes)
css/app.css             layout, phone/laptop responsive rules, print/challan styles
js/usc.js               shared helpers: ₹ formatting, shift detection, master lists
sw.js                   keeps the app's files on the device (list written by tools/stamp.js)
manifest.webmanifest    name and icons for the Home screen
fonts/, icons/          kept with the app, nothing is loaded from other sites
js/lang.js              Hindi words for the screen; add new text here as "English = हिन्दी"
js/config.js            which Firebase project to use; empty = this device only, no login
js/cloud.js             login and rights (Malik / Munshi)
firestore.rules         the same rights, enforced on the server; paste into the Firebase console
js/store.js             storage: one record per item, a log of every change, all-or-nothing saves
js/app.js               the app (views, ledger maths, Excel import/export, challan)
js/vendor/xlsx.full.min.js  SheetJS 0.18.5 (Apache-2.0), bundled so Excel works offline
```

The colours, type and components come from the **Uttaranchal Stone Crusher** design system. `css/tokens.css`, `css/components.css` and `js/usc.js` are generated from it or copied from it.
