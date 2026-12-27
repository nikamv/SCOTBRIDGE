/**
 * Master Dynamic Form Templates per Industry (PRODUCT, PURCHASE, SALE).
 * Seeded into tenant DB table `industry_settings` (key: `dynamic_forms_v1`, firm_id: NULL).
 */

const basePurchase = (name, extraFields = [], isDefault = true) => ({
  entity: 'PURCHASE',
  name,
  isDefault,
  fields: [
    { key: 'supplierId', label: 'Supplier', type: 'SUPPLIER', required: true, showInTable: true },
    { key: 'billNo', label: 'Bill / Invoice No', type: 'TEXT', required: false, showInTable: true, placeholder: 'Auto if blank' },
    { key: 'items', label: 'Purchase Items', type: 'LINE_ITEMS', required: true, showInTable: false },
    ...extraFields,
    { key: 'paid', label: 'Paid Amount', type: 'NUMBER', required: false, showInTable: true },
  ],
});

const baseSale = (name, extraFields = [], isDefault = true) => ({
  entity: 'SALE',
  name,
  isDefault,
  fields: [
    { key: 'type', label: 'Invoice Type', type: 'SELECT', required: true, showInTable: true, options: ['RETAIL', 'WHOLESALE', 'ESTIMATE', 'QUOTATION'] },
    { key: 'customerId', label: 'Customer', type: 'CUSTOMER', required: false, showInTable: true },
    { key: 'items', label: 'Line Items', type: 'LINE_ITEMS', required: true, showInTable: false },
    ...extraFields,
    { key: 'discount', label: 'Discount', type: 'NUMBER', required: false, showInTable: false },
    { key: 'paid', label: 'Paid Amount', type: 'NUMBER', required: false, showInTable: true },
  ],
});

export const INDUSTRY_FORM_TEMPLATES = {
  KIRANA: [
    {
      entity: 'PRODUCT',
      name: 'Loose / Weight Product (KG)',
      isDefault: true,
      fields: [
        { key: 'name', label: 'Product Name', type: 'TEXT', required: true, showInTable: true, placeholder: 'e.g. Sugar, Rice, Dal' },
        { key: 'categoryName', label: 'Category', type: 'CATEGORY', required: true, showInTable: true },
        { key: 'unitId', label: 'Weight Unit', type: 'UNIT', required: true, showInTable: true },
        { key: 'retailPrice', label: 'Price per KG/Unit', type: 'NUMBER', required: true, showInTable: true },
        { key: 'openingStock', label: 'Stock Qty (KG)', type: 'NUMBER', required: false, showInTable: true },
        { key: 'minStock', label: 'Min Stock Alert', type: 'NUMBER', required: false, showInTable: false },
      ],
    },
    {
      entity: 'PRODUCT',
      name: 'Liquid / Volume Product (LTR)',
      isDefault: false,
      fields: [
        { key: 'name', label: 'Product Name', type: 'TEXT', required: true, showInTable: true, placeholder: 'e.g. Cooking Oil, Milk' },
        { key: 'categoryName', label: 'Category', type: 'CATEGORY', required: true, showInTable: true },
        { key: 'brandName', label: 'Brand', type: 'BRAND', required: false, showInTable: true },
        { key: 'unitId', label: 'Volume Unit', type: 'UNIT', required: true, showInTable: true },
        { key: 'pack_size', label: 'Pack Size (ml / L)', type: 'TEXT', required: false, showInTable: true, placeholder: 'e.g. 1 Ltr / 500 ml' },
        { key: 'retailPrice', label: 'Selling Price', type: 'NUMBER', required: true, showInTable: true },
        { key: 'openingStock', label: 'Opening Qty', type: 'NUMBER', required: false, showInTable: true },
      ],
    },
    {
      entity: 'PRODUCT',
      name: 'Fixed Price Pack (MRP)',
      isDefault: false,
      fields: [
        { key: 'name', label: 'Product Name', type: 'TEXT', required: true, showInTable: true, placeholder: 'e.g. Biscuit Pack, Soap' },
        { key: 'categoryName', label: 'Category', type: 'CATEGORY', required: true, showInTable: true },
        { key: 'brandName', label: 'Brand', type: 'BRAND', required: false, showInTable: true },
        { key: 'retailPrice', label: 'Fixed MRP Price', type: 'NUMBER', required: true, showInTable: true },
        { key: 'openingStock', label: 'Pack Qty', type: 'NUMBER', required: false, showInTable: true },
        { key: 'minStock', label: 'Min Stock Alert', type: 'NUMBER', required: false, showInTable: false },
      ],
    },
    basePurchase('Kirana Supplier Bill', [{ key: 'transport_hamali', label: 'Transport / Hamali', type: 'NUMBER', required: false, showInTable: false }], true),
    basePurchase('Mandi / Bora Purchase', [{ key: 'bag_count', label: 'Bag / Bora Count', type: 'NUMBER', required: false, showInTable: true }], false),
    baseSale('Kirana Retail / Loose Bill', [], true),
    baseSale('Wholesale / Bulk Order', [{ key: 'delivery_note', label: 'Delivery Note', type: 'TEXT', required: false, showInTable: false }], false),
  ],

  MEDICAL: [
    {
      entity: 'PRODUCT',
      name: 'Medicine / Tablet / Syrup',
      isDefault: true,
      fields: [
        { key: 'name', label: 'Medicine Name', type: 'TEXT', required: true, showInTable: true, placeholder: 'e.g. Dolo 650' },
        { key: 'categoryName', label: 'Category', type: 'CATEGORY', required: true, showInTable: true },
        { key: 'brandName', label: 'Company / Brand', type: 'BRAND', required: false, showInTable: true },
        { key: 'unitId', label: 'Pack Unit', type: 'UNIT', required: false, showInTable: true },
        { key: 'salt_composition', label: 'Salt Composition', type: 'TEXT', required: false, showInTable: true },
        { key: 'drug_schedule', label: 'Drug Schedule', type: 'SELECT', required: false, showInTable: false, options: ['OTC', 'Schedule H', 'Schedule H1', 'Schedule X'] },
        { key: 'retailPrice', label: 'MRP / Price', type: 'NUMBER', required: true, showInTable: true },
        { key: 'openingStock', label: 'QTY', type: 'NUMBER', required: false, showInTable: true },
        { key: 'minStock', label: 'Min Stock Alert', type: 'NUMBER', required: false, showInTable: false },
      ],
    },
    {
      entity: 'PRODUCT',
      name: 'Surgical / General Item',
      isDefault: false,
      fields: [
        { key: 'name', label: 'Item Name', type: 'TEXT', required: true, showInTable: true },
        { key: 'categoryName', label: 'Category', type: 'CATEGORY', required: true, showInTable: true },
        { key: 'brandName', label: 'Brand', type: 'BRAND', required: false, showInTable: true },
        { key: 'retailPrice', label: 'Selling Price', type: 'NUMBER', required: true, showInTable: true },
        { key: 'openingStock', label: 'QTY', type: 'NUMBER', required: false, showInTable: true },
      ],
    },
    basePurchase('Pharma Distributor Bill', [
      { key: 'batch_no', label: 'Batch No.', type: 'TEXT', required: false, showInTable: true },
      { key: 'expiry_date', label: 'Expiry Date', type: 'DATE', required: false, showInTable: true },
    ], true),
    baseSale('Prescription / Counter Sale', [
      { key: 'doctor_name', label: 'Doctor Name', type: 'TEXT', required: false, showInTable: true },
    ], true),
  ],

  MENS_WEAR: [
    {
      entity: 'PRODUCT',
      name: 'Apparel / Garment',
      isDefault: true,
      fields: [
        { key: 'name', label: 'Product Name', type: 'TEXT', required: true, showInTable: true, placeholder: 'e.g. Cotton Formal Shirt' },
        { key: 'categoryName', label: 'Category', type: 'CATEGORY', required: true, showInTable: true },
        { key: 'brandName', label: 'Brand', type: 'BRAND', required: false, showInTable: true },
        { key: 'size', label: 'Size', type: 'SELECT', required: false, showInTable: true, options: ['S', 'M', 'L', 'XL', 'XXL', '28', '30', '32', '34', '36', '38', '40'] },
        { key: 'color', label: 'Color', type: 'TEXT', required: false, showInTable: true },
        { key: 'fabric', label: 'Fabric / Style', type: 'TEXT', required: false, showInTable: false },
        { key: 'retailPrice', label: 'Selling Price', type: 'NUMBER', required: true, showInTable: true },
        { key: 'openingStock', label: 'QTY', type: 'NUMBER', required: false, showInTable: true },
        { key: 'imageUrl', label: 'Image', type: 'IMAGE', required: false, showInTable: false },
      ],
    },
    {
      entity: 'PRODUCT',
      name: 'Accessory (Belt / Tie / Socks)',
      isDefault: false,
      fields: [
        { key: 'name', label: 'Item Name', type: 'TEXT', required: true, showInTable: true },
        { key: 'categoryName', label: 'Category', type: 'CATEGORY', required: true, showInTable: true },
        { key: 'brandName', label: 'Brand', type: 'BRAND', required: false, showInTable: true },
        { key: 'retailPrice', label: 'Selling Price', type: 'NUMBER', required: true, showInTable: true },
        { key: 'openingStock', label: 'QTY', type: 'NUMBER', required: false, showInTable: true },
      ],
    },
    basePurchase('Garment Lot / Wholesale Bill', [{ key: 'lot_no', label: 'Lot / Design No.', type: 'TEXT', required: false, showInTable: true }], true),
    baseSale('Showroom Retail / Fitting Bill', [{ key: 'alteration_note', label: 'Alteration Note', type: 'TEXT', required: false, showInTable: false }], true),
  ],

  FOOTWEAR: [
    {
      entity: 'PRODUCT',
      name: 'Footwear Pair',
      isDefault: true,
      fields: [
        { key: 'name', label: 'Product Name', type: 'TEXT', required: true, showInTable: true, placeholder: 'e.g. Running Sports Shoes' },
        { key: 'categoryName', label: 'Category', type: 'CATEGORY', required: true, showInTable: true },
        { key: 'brandName', label: 'Brand', type: 'BRAND', required: false, showInTable: true },
        { key: 'shoe_size', label: 'Size (IND/UK)', type: 'SELECT', required: false, showInTable: true, options: ['5', '6', '7', '8', '9', '10', '11', '12'] },
        { key: 'color', label: 'Color', type: 'TEXT', required: false, showInTable: true },
        { key: 'retailPrice', label: 'Selling Price', type: 'NUMBER', required: true, showInTable: true },
        { key: 'openingStock', label: 'QTY (Pairs)', type: 'NUMBER', required: false, showInTable: true },
        { key: 'imageUrl', label: 'Image', type: 'IMAGE', required: false, showInTable: false },
      ],
    },
    basePurchase('Footwear Carton / Lot Bill', [{ key: 'carton_count', label: 'Carton Count', type: 'NUMBER', required: false, showInTable: true }], true),
    baseSale('Footwear Counter Sale', [{ key: 'exchange_days', label: 'Exchange Window (Days)', type: 'NUMBER', required: false, showInTable: false }], true),
  ],

  JEWELLERY: [
    {
      entity: 'PRODUCT',
      name: 'Gold / Silver Ornament',
      isDefault: true,
      fields: [
        { key: 'name', label: 'Ornament Name', type: 'TEXT', required: true, showInTable: true, placeholder: 'e.g. Gold Ring 22K' },
        { key: 'categoryName', label: 'Category', type: 'CATEGORY', required: true, showInTable: true },
        { key: 'purity', label: 'Purity', type: 'SELECT', required: true, showInTable: true, options: ['24K (999)', '22K (916)', '18K (750)', 'Silver 925'] },
        { key: 'gross_weight_g', label: 'Gross Weight (g)', type: 'NUMBER', required: true, showInTable: true },
        { key: 'net_weight_g', label: 'Net Weight (g)', type: 'NUMBER', required: true, showInTable: true },
        { key: 'huid_no', label: 'HUID / Hallmark', type: 'TEXT', required: false, showInTable: false },
        { key: 'retailPrice', label: 'Selling Price', type: 'NUMBER', required: true, showInTable: true },
        { key: 'openingStock', label: 'QTY', type: 'NUMBER', required: false, showInTable: true },
        { key: 'imageUrl', label: 'Image', type: 'IMAGE', required: false, showInTable: false },
      ],
    },
    basePurchase('Bullion / Karigar Purchase', [{ key: 'karigar_name', label: 'Karigar / Touch %', type: 'TEXT', required: false, showInTable: true }], true),
    baseSale('Jewellery Tax / Exchange Bill', [{ key: 'old_gold_exchange', label: 'Old Gold Exchange (₹)', type: 'NUMBER', required: false, showInTable: true }], true),
  ],

  ELECTRONICS: [
    {
      entity: 'PRODUCT',
      name: 'Mobile / Gadget (IMEI / Serial)',
      isDefault: true,
      fields: [
        { key: 'name', label: 'Product Name', type: 'TEXT', required: true, showInTable: true, placeholder: 'e.g. Smartphone 128GB' },
        { key: 'categoryName', label: 'Category', type: 'CATEGORY', required: true, showInTable: true },
        { key: 'brandName', label: 'Brand', type: 'BRAND', required: false, showInTable: true },
        { key: 'model_no', label: 'Model Number', type: 'TEXT', required: false, showInTable: true },
        { key: 'warranty_months', label: 'Warranty (Months)', type: 'NUMBER', required: false, showInTable: true },
        { key: 'retailPrice', label: 'Selling Price', type: 'NUMBER', required: true, showInTable: true },
        { key: 'openingStock', label: 'QTY', type: 'NUMBER', required: false, showInTable: true },
        { key: 'imageUrl', label: 'Image', type: 'IMAGE', required: false, showInTable: false },
      ],
    },
    {
      entity: 'PRODUCT',
      name: 'Accessory / Cable / Charger',
      isDefault: false,
      fields: [
        { key: 'name', label: 'Item Name', type: 'TEXT', required: true, showInTable: true },
        { key: 'categoryName', label: 'Category', type: 'CATEGORY', required: true, showInTable: true },
        { key: 'brandName', label: 'Brand', type: 'BRAND', required: false, showInTable: true },
        { key: 'retailPrice', label: 'Selling Price', type: 'NUMBER', required: true, showInTable: true },
        { key: 'openingStock', label: 'QTY', type: 'NUMBER', required: false, showInTable: true },
      ],
    },
    basePurchase('Distributor Bill (IMEI / Serial)', [{ key: 'imei_serials', label: 'IMEI / Serial Numbers', type: 'TEXT', required: false, showInTable: true }], true),
    baseSale('Electronics / Warranty Invoice', [{ key: 'imei_sold', label: 'IMEI / Serial Sold', type: 'TEXT', required: false, showInTable: true }], true),
  ],

  HARDWARE: [
    {
      entity: 'PRODUCT',
      name: 'Length / Weight / Dimension Item',
      isDefault: true,
      fields: [
        { key: 'name', label: 'Product Name', type: 'TEXT', required: true, showInTable: true, placeholder: 'e.g. PVC Pipe, Steel Rod' },
        { key: 'categoryName', label: 'Category', type: 'CATEGORY', required: true, showInTable: true },
        { key: 'brandName', label: 'Brand', type: 'BRAND', required: false, showInTable: true },
        { key: 'unitId', label: 'Unit', type: 'UNIT', required: true, showInTable: true },
        { key: 'dimensions', label: 'Dimensions (L x W / Gauge)', type: 'TEXT', required: false, showInTable: true },
        { key: 'retailPrice', label: 'Selling Price', type: 'NUMBER', required: true, showInTable: true },
        { key: 'openingStock', label: 'QTY', type: 'NUMBER', required: false, showInTable: true },
      ],
    },
    {
      entity: 'PRODUCT',
      name: 'Paint / Liquid / Bucket (LTR)',
      isDefault: false,
      fields: [
        { key: 'name', label: 'Paint / Product Name', type: 'TEXT', required: true, showInTable: true },
        { key: 'categoryName', label: 'Category', type: 'CATEGORY', required: true, showInTable: true },
        { key: 'brandName', label: 'Brand', type: 'BRAND', required: false, showInTable: true },
        { key: 'unitId', label: 'Unit (LTR/KG)', type: 'UNIT', required: true, showInTable: true },
        { key: 'shade_code', label: 'Shade / Color Code', type: 'TEXT', required: false, showInTable: true },
        { key: 'retailPrice', label: 'Selling Price', type: 'NUMBER', required: true, showInTable: true },
        { key: 'openingStock', label: 'QTY', type: 'NUMBER', required: false, showInTable: true },
      ],
    },
    basePurchase('Hardware / Mill Supply Bill', [{ key: 'vehicle_no', label: 'Vehicle / Lorry No.', type: 'TEXT', required: false, showInTable: true }], true),
    baseSale('Hardware / Contractor Bill', [{ key: 'site_address', label: 'Site / Delivery Address', type: 'TEXT', required: false, showInTable: false }], true),
  ],
};

export function getIndustryFormTemplates(industryCode, idFactory = (i) => `seed-${i}`) {
  const list = INDUSTRY_FORM_TEMPLATES[industryCode] || INDUSTRY_FORM_TEMPLATES.KIRANA;
  return list.map((tpl, idx) => ({
    id: idFactory(idx, tpl),
    ...tpl,
    fields: tpl.fields.map((f) => ({ ...f })),
  }));
}
