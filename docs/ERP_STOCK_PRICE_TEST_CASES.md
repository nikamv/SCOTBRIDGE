# SCOTBRIDGE ERP — Stock, Price & All-Industries Test Cases

This guide explains **how Stock, Purchase Price, Selling Price, and GST calculations work** across SCOTBRIDGE, plus step-by-step test cases for all **7 industries**.

---

## 1. Core Stock & Price Formulas (No Mismatch Rules)

1. **Product Master (`Products`)**
   - **Unit** (`KG`, `GM`, `LTR`, `PCS`, `BOX`, `MTR`): `"Qty"` in Purchases, POS, and Sales always means **"number of that product's unit"**.
   - Example: If `Sugar` has Unit = `KG`, then `Qty = 50` means **50 KG** and `Price = 45` means **₹45 per KG**.
2. **Purchase (`Purchases → + Record Purchase`)**
   - `Line Subtotal = Qty × Purchase Rate`
   - `Tax = Line Subtotal × Firm GST % / 100` *(0 in Non-GST mode)*
   - `Bill Total = Subtotal + Tax`
   - **Stock Rule**: `New Stock = Existing Stock + Purchased Qty` (updated atomically inside a PostgreSQL transaction).
   - **Guard**: `Paid Amount` cannot exceed `Bill Total`.
3. **POS & Sales (`POS` / `Sales`)**
   - `Line Subtotal = Qty × Selling Rate`
   - `Tax = Line Subtotal × Tax % / 100`
   - `Grand Total = Round(Subtotal + Tax - Discount)`
   - **Stock Rule**: `New Stock = Existing Stock - Sold Qty` (supports decimals like `0.5 KG`, `1.25 KG`).
   - **Cancel Rule**: Cancelling a confirmed sale immediately restores `Sold Qty` back to stock (`Existing Stock + Sold Qty`).

---

## 2. Industry-by-Industry Test Cases

| # | Industry | Form Template | Test Input (Product → Purchase → Sale) | Expected Stock & Bill Result |
|---|---|---|---|---|
| **1** | **KIRANA** | `Loose / Weight Product (KG)` | Add `Sugar` (Unit: `KG`, Price: `45`) → Purchase `50` @ `40` (5% GST) → POS Sell `0.5` @ `45` → Wholesale Sell `10` @ `42` (Disc `20`) → Cancel Wholesale | Purchase Total: `₹2,100` (`50 KG`) → After `0.5 KG` POS: `49.5 KG` (`₹24`) → After `10 KG` Wholesale: `39.5 KG` (`₹421`) → After Cancel: **`49.5 KG`** |
| **2** | **MEDICAL** | `Medicine / Tablet / Syrup` + `Pharma Distributor Bill` | Add `Dolo 650` (Salt: `Paracetamol`, Unit: `PCS`, MRP: `30`) → Purchase `100` @ `20` (Batch: `B101`, Expiry: `2027-12-31`) → Sell `15` @ `30` | Purchase: `100 PCS` (`₹2,000`) → After Sale: **`85 PCS`** (`₹450`) |
| **3** | **MENS_WEAR** | `Apparel / Garment` | Add `Cotton Shirt` (Size: `L`, Color: `Blue`, Price: `899`) → Purchase `20` @ `450` → Sell `2` @ `899` | Purchase: `20 PCS` → After Sale: **`18 PCS`** (`₹1,798`) |
| **4** | **FOOTWEAR** | `Footwear Pair` | Add `Running Shoes` (Size: `9`, Color: `Black`, Price: `1500`) → Purchase `12` @ `900` → Sell `1` @ `1500` | Purchase: `12 Pairs` → After Sale: **`11 Pairs`** (`₹1,500`) |
| **5** | **JEWELLERY** | `Gold / Silver Ornament` | Add `Gold Ring` (Purity: `22K (916)`, Gross: `5.2g`, Net: `5.0g`, Price: `38000`) → Purchase `2` @ `34000` → Sell `1` @ `38000` | Purchase: `2` → After Sale: **`1`** (`₹38,000`) |
| **6** | **ELECTRONICS** | `Mobile / Gadget (IMEI / Serial)` | Add `Smartphone 128GB` (Model: `X1`, Warranty: `12`, Price: `18000`) → Purchase `5` @ `15000` → Sell `1` @ `18000` | Purchase: `5` → After Sale: **`4`** (`₹18,000`) |
| **7** | **HARDWARE** | `Length / Weight / Dimension Item` | Add `PVC Pipe 4m` (Unit: `MTR`, Dimensions: `4m x 2in`, Price: `120`) → Purchase `100` @ `85` → Sell `12.5` @ `120` | Purchase: `100 MTR` → After Sale: **`87.5 MTR`** (`₹1,500`) |

---

## 3. Automated Verification Command

Run the automated end-to-end suite in `services/api`:

```bash
npm test -w @scotbridge/api -- tests/all-industries-stock-price.test.js
```
