# SCOTBRIDGE – Customer ERP Test Cases

**URL:** `http://localhost:5174`  
**Automated Test Suite:** `npm test -w @scotbridge/api` (`services/api/tests/erp.test.js`)

---

## 1. Authentication & Tenant Isolation
| ID | Test Case | Steps | Expected Result |
|---|---|---|---|
| ERP-AUTH-01 | Login with subdomain | Enter `skiplive`, owner email & password → Sign in | Resolves `scotbridge_tenant_skiplive`, redirects to ERP Dashboard |
| ERP-AUTH-02 | Unknown domain rejected | Enter non-existent subdomain | HTTP 404 Workspace domain not found |
| ERP-AUTH-03 | Blocked tenant rejected | Block tenant in Super Admin → try ERP login | HTTP 403 Account is blocked |
| ERP-AUTH-04 | Support Login (Impersonate) | Super Admin → Customer → **Support Login** → **Open Customer ERP ↗** | Opens `localhost:5174` signed in as owner with indigo Support Session banner |

## 2. Firms, Branches, Warehouses & Staff
| ID | Test Case | Steps | Expected Result |
|---|---|---|---|
| ERP-ORG-01 | Firm & Branch switching | Go to **Firms, Branches & Warehouses** → **+ New Firm** → switch Firm in top header | New firm created with Main Branch & Main Warehouse; header dropdown switches active firm |
| ERP-ORG-02 | Staff & RBAC | Go to **Staff & Roles** → **+ Add Staff** (assign `Cashier` role) → login as Cashier → try creating a product | Cashier can open POS & bill, but `POST /products` returns 403 |

## 3. Products, Parties & Inventory
| ID | Test Case | Steps | Expected Result |
|---|---|---|---|
| ERP-CAT-01 | Category, Brand & Product | Go to **Products & Catalog** → **+ Category**, **+ Brand**, **+ Add Product** with Opening Stock = `50` | Product listed with stock `50`; opening stock recorded in Stock Ledger |
| ERP-INV-01 | Stock Tally workflow | **Inventory & Stock Tally** → **Stock Tally** → **+ New Stock Tally** → **Open** → change Physical Qty → **Submit for Approval** → **Approve** | Stock Balance & Stock Ledger updated to approved physical quantity |

## 4. POS, Sales & Purchases
| ID | Test Case | Steps | Expected Result |
|---|---|---|---|
| ERP-SAL-01 | POS / Retail / Wholesale Sale | **POS & Sales** → click product → Complete Bill | Sequential invoice number generated, stock deducted, printable invoice modal opens |
| ERP-SAL-02 | Cancel Invoice | **Sales History** → **Cancel** on an invoice | Invoice marked `CANCELLED`, stock restored in Inventory |
| ERP-PUR-01 | Purchase Bill | **Purchases** → **+ Record Purchase** → select supplier & product | Purchase recorded, stock increased |

## 5. Accounting, Reports, Communication & Industry
| ID | Test Case | Steps | Expected Result |
|---|---|---|---|
| ERP-ACC-01 | Expenses & Statements | **Accounting & Expenses** → **Expenses** → **+ Add Expense**; check **Financial Statements** | Expense saved; P&L and Balance Sheet load |
| ERP-REP-01 | Reports & CSV Export | **Reports & GST** → switch Sales/Purchases/Stock/GST → **Export CSV** | CSV downloads |
| ERP-COM-01 | Communication | **Communication** → send test WhatsApp/SMS/Email | Dispatched via mock adapter and logged in Communication Logs |
| ERP-IND-01 | Industry Isolation & Variants | Open **Industry Module** | Shows only the customer's assigned industry tools (for `MENS_WEAR`: select product, add Size `L` / Color `White` / Barcode / Qty) |
