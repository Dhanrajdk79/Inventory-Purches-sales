# User Guide

This guide shows how to use StockMaster day to day, one role at a time. The examples use the demo data; every demo account's password is `Demo@12345`.

> Screenshots go in `docs/screenshots/`. Each spot where one belongs is marked **📷**.

## Contents

1. [Signing in](#1-signing-in)
2. [Dashboard](#2-dashboard)
3. [Products](#3-products)
4. [Inventory and the stock ledger](#4-inventory-and-the-stock-ledger)
5. [Purchases and goods receipt](#5-purchases-and-goods-receipt)
6. [Sales, cancellations and returns](#6-sales-cancellations-and-returns)
7. [Reports](#7-reports)
8. [Users and passwords (Administrator)](#8-users-and-passwords-administrator)
9. [Who can do what](#9-who-can-do-what)
10. [Walkthrough video script](#10-walkthrough-video-script)

---

## 1. Signing in

Open the app and enter your email and password.

- **Forgot your password?** Click *Forgot password* and enter your email. An administrator approves the request and gives you a temporary password. The first time you sign in with it, you must choose a new password.
- Deactivated accounts cannot sign in.
- On a phone, the menu sits behind the **☰** button at the top left.

📷 `screenshots/01-login.png`: login page

## 2. Dashboard

The dashboard shows what needs attention:

- **Cards**: active products, products at or below their reorder level, units available to sell (and how many are reserved), and the value of stock at cost.
- **Low Stock**: products to reorder, with anything already on order.
- **Expected Receipts** (managers): open purchase orders and their due dates, with overdue orders highlighted. Sales staff see **Pending Sales** here instead.
- **Recent Stock Movements**: the latest ledger entries and who made them.

📷 `screenshots/02-dashboard.png`: dashboard as the inventory manager

## 3. Products

**Products → Add Product** (Administrator or Inventory Manager)

| Field | Notes |
|---|---|
| Name, SKU | The SKU must be unique |
| Variant | For example *Red / M*. Create one product per variant, each with its own SKU, so each has its own stock |
| Unit | pcs, kg, box, litre, ream… (pick from the list or type your own) |
| Warehouse / Location | For example *Main Warehouse - Rack A2* |
| Selling and cost price | Cost price is used for stock valuation |
| Opening stock | Recorded in the ledger as the product's **opening balance** |
| Reorder level | When stock falls to this level or below, the product shows up as **low stock** |

To change details, use **Edit**. Stock cannot be changed here; use **Adjust** on the Inventory page, so that every change goes into the ledger. **Delete** deactivates the product and keeps its history.

📷 `screenshots/03-add-product.png`: add product form with variant, unit and location

## 4. Inventory and the stock ledger

The **Inventory** page shows four figures for every product:

| Column | Meaning |
|---|---|
| **On Hand** | Physically in stock |
| **Reserved** | On pending sales; promised but not yet dispatched |
| **Available** | On hand − reserved: what you can still sell |
| **Incoming** | Ordered from suppliers but not yet received |

You can filter by name, SKU or variant, by stock level and by location.

📷 `screenshots/04-inventory.png`: inventory table

**Ledger.** Click **Ledger** on any product to see its stock card:

- the opening balance;
- every movement in date order, with its type, reference, the change, the balance before and after, and who made it;
- the closing balance;
- an integrity check, which shows **Balanced** when everything adds up.

You can pick a date range.

📷 `screenshots/05-product-ledger.png`: ledger of *Wireless Mouse*

**Adjust** (Administrator or Inventory Manager):

- **Increase** or **Decrease**: correct the stock after a physical count.
- **Write off damaged / expired**: recorded as a separate *Damage* movement, so losses can be reported.

A reason is always required. Stock can never go below zero.

Ledger entries **cannot be edited or deleted**. To fix a mistake, record a new adjustment, so the full history is always kept.

📷 `screenshots/06-adjust-stock.png`: damage write-off

The **Stock Movement History** at the bottom lists every movement for all products. You can filter it by product, type and date.

## 5. Purchases and goods receipt

*(Administrator or Inventory Manager)*

1. **Purchases → New Purchase**: choose the supplier, an **expected delivery date** and the products, with quantities and prices. The order is **Pending**, and its quantities show as **Incoming** on the Inventory page. Stock does not change yet.
2. When goods arrive, click **Receive**. For each line, enter how many actually arrived:
   - Receiving only part of the order makes it **Partially received**. Receive again when the rest arrives.
   - When everything has arrived, the order becomes **Received**.
   - Every receipt adds stock through a *Purchase* ledger movement, recorded under your name.
3. **Overdue** orders (past the expected date and not fully received) are highlighted in red.
4. **Cancel** an order that won't arrive. If part of it was already received, this **closes it short**: the received stock stays and the rest is no longer expected. A reason is required.

📷 `screenshots/07-purchases.png`: purchase list with statuses and progress bars
📷 `screenshots/08-receive-goods.png`: receive dialog with per-line quantities

## 6. Sales, cancellations and returns

*(Administrator or Sales Staff)*

1. **Sales → New Sale**: choose the customer and the products. The form shows how many units are **available**. You cannot sell more than that, because units already promised on other pending sales are not counted as available.
2. Saving creates a **Pending** sale, which **reserves** the stock.
3. **Complete** the sale when the goods leave: stock is deducted through a *Sale* ledger movement.
4. **Cancel** a pending sale, with a reason, to release the reservation. A completed sale cannot be cancelled; use a return instead.
5. **Return**: on a completed sale, choose the items and quantities coming back. Stock is added back through a *Return* movement. You cannot return more than was sold, minus anything already returned.

📷 `screenshots/09-new-sale.png`: new sale showing available stock
📷 `screenshots/10-sale-details.png`: completed sale with who created and completed it
📷 `screenshots/11-return.png`: return form

## 7. Reports

**Reports** has one tab per report. Tabs that cover a period have a period filter (7, 30 or 90 days, all time, or custom dates), and every table has **Export CSV**.

| Tab | Shows | Who |
|---|---|---|
| **Sales** | Net revenue after returns, completed, pending and cancelled sales, sales by product, daily sales | All roles |
| **Purchases** | Ordered, received and still expected value; overdue orders; open orders; totals by supplier | Administrator, Manager |
| **Stock Movement** | Per product: opening, purchased, sold, returned, adjusted, damaged, closing; latest movements | All roles |
| **Low Stock** | Products at or below their reorder level, incoming quantity, suggested order quantity | All roles |
| **Valuation** | Stock value at cost and at selling price, by category and by product | Administrator, Manager |
| **Reconciliation** | Proof that stock on hand equals the ledger for every product | Administrator, Manager |

📷 `screenshots/12-report-movement.png`: stock movement report
📷 `screenshots/13-report-valuation.png`: valuation
📷 `screenshots/14-report-reconciliation.png`: reconciliation ("All products reconcile")

## 8. Users and passwords (Administrator)

**Users** lets the administrator:

- add users and choose their role;
- change a user's name, email or role;
- **deactivate** a user, which blocks sign-in and keeps their history;
- set a temporary password, which the user must change at the next sign-in;
- approve or reject **password-reset requests** submitted from the login page.

📷 `screenshots/15-users.png`: users and reset requests

## 9. Who can do what

| | Administrator | Inventory Manager | Sales Staff |
|---|:-:|:-:|:-:|
| View products, stock, ledger, low stock | ✓ | ✓ | ✓ |
| Add or edit products, categories, suppliers | ✓ | ✓ | – |
| Adjust stock, write off damage | ✓ | ✓ | – |
| Purchase orders, receive goods | ✓ | ✓ | – |
| Customers, sales, cancellations, returns | ✓ | – | ✓ |
| Valuation and reconciliation reports | ✓ | ✓ | – |
| Users and password resets | ✓ | – | – |

## 10. Walkthrough video script

A suggested 6–8 minute recording using the demo data:

| Time | Sign in as | Show |
|---|---|---|
| 0:00 | – | Title, the problem the system solves, the three roles |
| 0:30 | manager | **Dashboard**: low stock, overdue PO-2026-003, recent movements |
| 1:15 | manager | **Products**: add a T-shirt variant with unit, location and opening stock; then open its **Ledger** to show the OPENING entry with your name |
| 2:15 | manager | **Purchases**: open the overdue PO-2026-003 and **receive part** of it (partial), then the rest (received). Show the stock and incoming change on Inventory. |
| 3:30 | sales | **Sales**: Wireless Mouse shows 52 available (8 reserved). Create a sale, then show that over-selling is refused with a clear message. Complete INV-2026-009. Cancel INV-2026-010 with a reason. |
| 4:45 | sales | **Return** 2 units from INV-2026-001 |
| 5:15 | manager | **Adjust**: write off 1 damaged HDMI cable, then try to remove more than is on hand (refused) |
| 5:45 | manager | **Reports**: Stock Movement (opening + in − out = closing), Valuation (export CSV), **Reconciliation: all products reconcile** |
| 6:45 | sales | Open `/users` (access denied); show the phone layout |
| 7:15 | – | Briefly: the immutable ledger trigger, the concurrency tests (`npm run test:e2e`, 26 passing), and the docs |
