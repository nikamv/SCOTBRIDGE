import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { useErpAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { PageHeader, inr } from '../components/UI.jsx';

// Minimal Code128B encoder for crisp scannable SVG barcodes
const CODE128_PATTERNS = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];

function encodeCode128B(text) {
  const safe = String(text || '0000').replace(/[^\x20-\x7e]/g, '') || '0000';
  const codes = [104];
  let checksum = 104;
  for (let i = 0; i < safe.length; i += 1) {
    const val = safe.charCodeAt(i) - 32;
    codes.push(val);
    checksum += val * (i + 1);
  }
  codes.push(checksum % 103);
  codes.push(106);
  return codes.map((c) => CODE128_PATTERNS[c] || CODE128_PATTERNS[0]).join('');
}

function BarcodeSvg({ value, heightPx = 28, color = '#000000' }) {
  const pattern = useMemo(() => encodeCode128B(value), [value]);
  const rects = [];
  let x = 0;
  for (let i = 0; i < pattern.length; i += 1) {
    const w = Number(pattern[i]);
    if (i % 2 === 0) rects.push(<rect key={i} x={x} y={0} width={w} height={heightPx} fill={color} />);
    x += w;
  }
  return (
    <svg viewBox={`0 0 ${Math.max(x, 1)} ${heightPx}`} style={{ height: `${heightPx}px` }} className="w-full" preserveAspectRatio="none">
      {rects}
    </svg>
  );
}

// Deterministic compact 2D matrix visual for QR / RFID tag preview
function QrMatrixSvg({ value, sizePx = 36, color = '#000000' }) {
  const str = String(value || 'SCOTBRIDGE');
  const cells = 11;
  const rects = [];
  for (let r = 0; r < cells; r += 1) {
    for (let c = 0; c < cells; c += 1) {
      const inFinder = (r < 3 && c < 3) || (r < 3 && c >= cells - 3) || (r >= cells - 3 && c < 3);
      const hash = ((str.charCodeAt((r * cells + c) % str.length) * 31 + r * 17 + c * 13) % 7) < 3;
      if (inFinder || hash) {
        rects.push(<rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill={color} />);
      }
    }
  }
  return (
    <svg viewBox={`0 0 ${cells} ${cells}`} style={{ width: `${sizePx}px`, height: `${sizePx}px` }} className="inline-block">
      {rects}
    </svg>
  );
}

function toHexEpc(str) {
  const s = String(str || 'SB01').slice(0, 12);
  let hex = 'E280';
  for (let i = 0; i < s.length; i += 1) {
    hex += s.charCodeAt(i).toString(16).toUpperCase().padStart(2, '0');
  }
  return hex.slice(0, 24);
}

// 20 selectable fields (Product + Firm + Barcode/QR/RFID + Custom Text)
const FIELD_CATALOG = [
  { key: 'firm.name', group: 'Firm', label: 'Firm / Shop Name', defaultW: 90, defaultSize: 10, bold: true },
  { key: 'firm.phone', group: 'Firm', label: 'Firm Phone / Mobile', defaultW: 90, defaultSize: 8 },
  { key: 'firm.address', group: 'Firm', label: 'Firm Address / City', defaultW: 90, defaultSize: 8 },
  { key: 'firm.gstin', group: 'Firm', label: 'Firm GSTIN', defaultW: 90, defaultSize: 8 },
  { key: 'product.name', group: 'Product', label: 'Product Name', defaultW: 92, defaultSize: 12, bold: true },
  { key: 'product.brand', group: 'Product', label: 'Brand Name', defaultW: 90, defaultSize: 9, bold: true },
  { key: 'product.category', group: 'Product', label: 'Category Name', defaultW: 90, defaultSize: 9 },
  { key: 'product.sku', group: 'Product', label: 'SKU Code', defaultW: 90, defaultSize: 8 },
  { key: 'product.barcode', group: 'Product', label: 'Barcode Number', defaultW: 90, defaultSize: 9 },
  { key: 'product.salePrice', group: 'Product', label: 'Selling Price / MRP', defaultW: 90, defaultSize: 15, bold: true, prefix: 'MRP ' },
  { key: 'product.purchasePrice', group: 'Product', label: 'Purchase / Cost Price', defaultW: 90, defaultSize: 9, prefix: 'Cost ' },
  { key: 'product.hsn', group: 'Product', label: 'HSN / SAC Code', defaultW: 45, defaultSize: 8, prefix: 'HSN: ' },
  { key: 'product.taxRate', group: 'Product', label: 'GST / Tax %', defaultW: 45, defaultSize: 8, prefix: 'GST: ' },
  { key: 'product.unit', group: 'Product', label: 'Unit (PCS / KG / LTR)', defaultW: 45, defaultSize: 9, prefix: 'Unit: ' },
  { key: 'product.description', group: 'Product', label: 'Product Description', defaultW: 90, defaultSize: 8 },
  { key: 'product.customFields', group: 'Product', label: 'Custom Fields (Size, Color, Batch...)', defaultW: 92, defaultSize: 9 },
  { key: 'barcode.svg', group: 'Codes & RFID', label: 'Scannable Barcode (1D Code128)', defaultW: 86, defaultSize: 28 },
  { key: 'qr.svg', group: 'Codes & RFID', label: 'QR Code (2D Matrix)', defaultW: 30, defaultSize: 36 },
  { key: 'rfid.badge', group: 'Codes & RFID', label: 'RFID UHF Tag / EPC ID', defaultW: 90, defaultSize: 8 },
  { key: 'custom.text', group: 'Custom', label: 'Custom Text / Footer Note', defaultW: 90, defaultSize: 8, prefix: 'Incl. of all taxes' },
];

const mkEl = (field, x, y, w, fontSize, opts = {}) => ({
  id: `${field}-${Math.random().toString(36).slice(2, 7)}`,
  field,
  x,
  y,
  w,
  fontSize,
  bold: Boolean(opts.bold),
  align: opts.align || 'center',
  prefix: opts.prefix ?? '',
  color: opts.color || '',
});

const INDUSTRY_PRESETS = {
  'garment-hang': {
    label: "Men's Wear / Apparel — Garment Hang Tag (50 × 80 mm)",
    industry: 'Garment',
    widthMm: 50,
    heightMm: 80,
    cols: 4,
    punchHole: true,
    rfidWatermark: false,
    elements: [
      mkEl('firm.name', 5, 10, 90, 10, { bold: true }),
      mkEl('product.brand', 5, 17, 90, 10, { bold: true }),
      mkEl('product.name', 5, 25, 90, 12, { bold: true }),
      mkEl('product.category', 5, 33, 90, 9),
      mkEl('product.customFields', 5, 40, 90, 9),
      mkEl('barcode.svg', 7, 54, 86, 30),
      mkEl('product.barcode', 5, 69, 90, 8),
      mkEl('product.salePrice', 5, 76, 90, 16, { bold: true, prefix: 'MRP ' }),
      mkEl('custom.text', 5, 89, 90, 8, { prefix: 'Incl. of all taxes' }),
    ],
  },
  'rfid-garment': {
    label: 'RFID Apparel Hang Tag (UHF EPC + Barcode, 50 × 90 mm)',
    industry: 'RFID',
    widthMm: 50,
    heightMm: 90,
    cols: 4,
    punchHole: true,
    rfidWatermark: true,
    elements: [
      mkEl('firm.name', 5, 9, 90, 10, { bold: true }),
      mkEl('rfid.badge', 5, 16, 90, 8, { bold: true }),
      mkEl('product.brand', 5, 24, 90, 10, { bold: true }),
      mkEl('product.name', 5, 31, 90, 12, { bold: true }),
      mkEl('product.customFields', 5, 40, 90, 9),
      mkEl('barcode.svg', 7, 56, 86, 28),
      mkEl('product.barcode', 5, 69, 90, 8),
      mkEl('product.salePrice', 5, 76, 90, 16, { bold: true, prefix: 'MRP ' }),
      mkEl('firm.phone', 5, 89, 90, 8, { prefix: 'Ph: ' }),
    ],
  },
  'rfid-sticker': {
    label: 'RFID UHF Retail Sticker (70 × 25 mm)',
    industry: 'RFID',
    widthMm: 70,
    heightMm: 25,
    cols: 3,
    punchHole: false,
    rfidWatermark: true,
    elements: [
      mkEl('firm.name', 3, 6, 60, 8, { bold: true, align: 'left' }),
      mkEl('rfid.badge', 63, 6, 34, 7, { bold: true, align: 'right' }),
      mkEl('product.name', 3, 22, 62, 10, { bold: true, align: 'left' }),
      mkEl('product.salePrice', 65, 22, 32, 12, { bold: true, align: 'right', prefix: '₹' }),
      mkEl('barcode.svg', 3, 48, 60, 22),
      mkEl('product.sku', 65, 58, 32, 8, { align: 'right' }),
    ],
  },
  'rfid-pallet': {
    label: 'RFID Warehouse / Asset Label (100 × 50 mm)',
    industry: 'RFID',
    widthMm: 100,
    heightMm: 50,
    cols: 2,
    punchHole: false,
    rfidWatermark: true,
    elements: [
      mkEl('firm.name', 4, 6, 60, 11, { bold: true, align: 'left' }),
      mkEl('firm.gstin', 4, 18, 60, 8, { align: 'left', prefix: 'GSTIN: ' }),
      mkEl('qr.svg', 76, 8, 20, 38, { align: 'right' }),
      mkEl('product.name', 4, 34, 68, 13, { bold: true, align: 'left' }),
      mkEl('rfid.badge', 4, 50, 68, 9, { bold: true, align: 'left' }),
      mkEl('barcode.svg', 4, 64, 62, 26),
      mkEl('product.hsn', 68, 64, 28, 8, { align: 'right', prefix: 'HSN: ' }),
      mkEl('product.salePrice', 68, 78, 28, 13, { bold: true, align: 'right', prefix: 'MRP ' }),
    ],
  },
  'kirana-38x25': {
    label: 'Kirana / Grocery — Compact Price Sticker (38 × 25 mm)',
    industry: 'Kirana',
    widthMm: 38,
    heightMm: 25,
    cols: 5,
    punchHole: false,
    rfidWatermark: false,
    elements: [
      mkEl('firm.name', 4, 6, 92, 8, { bold: true }),
      mkEl('product.name', 4, 22, 92, 9, { bold: true }),
      mkEl('barcode.svg', 6, 42, 88, 20),
      mkEl('product.unit', 4, 72, 40, 8, { align: 'left' }),
      mkEl('product.salePrice', 44, 70, 52, 11, { bold: true, align: 'right' }),
    ],
  },
  'shelf-75x35': {
    label: 'Supermarket — Shelf Edge Price Tag (75 × 35 mm)',
    industry: 'Kirana',
    widthMm: 75,
    heightMm: 35,
    cols: 3,
    punchHole: false,
    rfidWatermark: false,
    elements: [
      mkEl('product.brand', 4, 6, 55, 9, { bold: true, align: 'left' }),
      mkEl('product.unit', 62, 6, 34, 9, { align: 'right' }),
      mkEl('product.name', 4, 22, 60, 12, { bold: true, align: 'left' }),
      mkEl('product.salePrice', 60, 24, 36, 18, { bold: true, align: 'right' }),
      mkEl('barcode.svg', 4, 54, 56, 24),
      mkEl('product.barcode', 62, 66, 34, 8, { align: 'right' }),
    ],
  },
  'jewellery-75x14': {
    label: 'Jewellery — Butterfly / Dumb-bell Tag (75 × 14 mm)',
    industry: 'Jewellery',
    widthMm: 75,
    heightMm: 14,
    cols: 2,
    punchHole: false,
    rfidWatermark: false,
    elements: [
      mkEl('product.name', 2, 10, 34, 8, { bold: true, align: 'left' }),
      mkEl('product.customFields', 2, 50, 34, 7, { align: 'left' }),
      mkEl('barcode.svg', 38, 12, 30, 16),
      mkEl('product.salePrice', 70, 18, 28, 10, { bold: true, align: 'right' }),
    ],
  },
  'pharma-50x30': {
    label: 'Pharma / Cosmetics — Batch & Expiry Label (50 × 30 mm)',
    industry: 'Pharma',
    widthMm: 50,
    heightMm: 30,
    cols: 4,
    punchHole: false,
    rfidWatermark: false,
    elements: [
      mkEl('firm.name', 4, 5, 92, 8, { bold: true }),
      mkEl('product.name', 4, 18, 92, 10, { bold: true }),
      mkEl('product.customFields', 4, 36, 92, 8),
      mkEl('barcode.svg', 6, 54, 58, 22),
      mkEl('product.salePrice', 66, 58, 30, 12, { bold: true, align: 'right', prefix: 'MRP ' }),
    ],
  },
  'electronics-60x40': {
    label: 'Electronics / Mobile — Box & HSN Label (60 × 40 mm)',
    industry: 'Electronics',
    widthMm: 60,
    heightMm: 40,
    cols: 3,
    punchHole: false,
    rfidWatermark: false,
    elements: [
      mkEl('firm.name', 4, 5, 65, 9, { bold: true, align: 'left' }),
      mkEl('qr.svg', 74, 5, 22, 32, { align: 'right' }),
      mkEl('product.brand', 4, 18, 65, 8, { align: 'left' }),
      mkEl('product.name', 4, 28, 65, 11, { bold: true, align: 'left' }),
      mkEl('product.hsn', 4, 45, 45, 8, { align: 'left', prefix: 'HSN: ' }),
      mkEl('product.taxRate', 50, 45, 46, 8, { align: 'right', prefix: 'GST: ' }),
      mkEl('barcode.svg', 4, 60, 58, 24),
      mkEl('product.salePrice', 64, 64, 32, 13, { bold: true, align: 'right', prefix: 'MRP ' }),
    ],
  },
  'a4-24': {
    label: 'A4 Sticker Sheet (3 × 8 = 24 Labels, 64 × 34 mm)',
    industry: 'General',
    widthMm: 64,
    heightMm: 34,
    cols: 3,
    punchHole: false,
    rfidWatermark: false,
    elements: [
      mkEl('firm.name', 4, 6, 92, 9, { bold: true }),
      mkEl('product.name', 4, 20, 92, 11, { bold: true }),
      mkEl('barcode.svg', 8, 40, 84, 26),
      mkEl('product.barcode', 4, 68, 48, 8, { align: 'left' }),
      mkEl('product.salePrice', 52, 66, 44, 13, { bold: true, align: 'right', prefix: 'MRP ' }),
    ],
  },
};

const BUILTIN_KEYS = new Set(['name', 'sku', 'barcode', 'hsn', 'description', 'unit', 'purchasePrice', 'salePrice', 'taxRate', 'categoryId', 'brandId', 'image', 'openingQty', 'minStock']);

function resolveFieldValue(el, product, firm) {
  if (!product) return '';
  const dynValues = product.industryData?.values || product.customFields || {};
  if (el.field.startsWith('customField:')) {
    const key = el.field.slice('customField:'.length);
    const val = dynValues[key];
    return val !== undefined && val !== null && val !== '' ? `${el.prefix || ''}${val}` : '';
  }
  const code = product.barcode || product.sku || String(product.id || '').slice(0, 10).toUpperCase();
  switch (el.field) {
    case 'firm.name':
      return `${el.prefix || ''}${firm?.name || 'SCOTBRIDGE'}`;
    case 'firm.phone':
      return firm?.phone ? `${el.prefix || ''}${firm.phone}` : '';
    case 'firm.address': {
      const addr = [firm?.address, firm?.city, firm?.state].filter(Boolean).join(', ');
      return addr ? `${el.prefix || ''}${addr}` : '';
    }
    case 'firm.gstin':
      return firm?.gstin ? `${el.prefix || ''}${firm.gstin}` : '';
    case 'product.name':
      return `${el.prefix || ''}${product.name || ''}`;
    case 'product.brand':
      return product.brand?.name ? `${el.prefix || ''}${product.brand.name}` : '';
    case 'product.category':
      return product.category?.name ? `${el.prefix || ''}${product.category.name}` : '';
    case 'product.sku':
      return product.sku ? `${el.prefix || ''}${product.sku}` : '';
    case 'product.barcode':
      return `${el.prefix || ''}${code}`;
    case 'product.salePrice': {
      const price = product.retailPrice ?? product.mrp ?? product.salePrice ?? 0;
      return `${el.prefix || ''}${inr(price)}`;
    }
    case 'product.purchasePrice':
      return `${el.prefix || ''}${inr(product.purchasePrice ?? 0)}`;
    case 'product.hsn':
      return product.hsn ? `${el.prefix || ''}${product.hsn}` : '';
    case 'product.taxRate':
      return product.taxRate != null ? `${el.prefix || ''}${product.taxRate}%` : '';
    case 'product.unit': {
      const unitText = typeof product.unit === 'string' ? product.unit : (product.unit?.symbol || product.unit?.name || '');
      return unitText ? `${el.prefix || ''}${unitText}` : '';
    }
    case 'product.description':
      return product.description ? `${el.prefix || ''}${product.description}` : '';
    case 'custom.text':
      return el.prefix || 'Custom Note';
    case 'rfid.badge':
      return `RFID EPC: ${toHexEpc(code)}`;
    default:
      return '';
  }
}

function LabelCanvas({
  design,
  product,
  firm,
  interactive = false,
  selectedId = null,
  onSelect = null,
  onMoveElement = null,
}) {
  const boxRef = useRef(null);
  const dragRef = useRef(null);
  const code = product.barcode || product.sku || String(product.id || '0000').slice(0, 10).toUpperCase();
  const dynValues = product.industryData?.values || product.customFields || {};
  const customEntries = Object.entries(dynValues).filter(([k, v]) => !BUILTIN_KEYS.has(k) && v !== '' && v !== null && v !== undefined);

  const handlePointerDown = (e, el) => {
    if (!interactive) return;
    e.stopPropagation();
    onSelect?.(el.id);
    const rect = boxRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragRef.current = {
      id: el.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: el.x,
      origY: el.y,
      rectW: rect.width,
      rectH: rect.height,
    };
  };

  const handlePointerMove = (e) => {
    if (!interactive || !dragRef.current) return;
    const d = dragRef.current;
    const dxPct = ((e.clientX - d.startX) / d.rectW) * 100;
    const dyPct = ((e.clientY - d.startY) / d.rectH) * 100;
    const nextX = Math.max(0, Math.min(95, Math.round((d.origX + dxPct) * 10) / 10));
    const nextY = Math.max(0, Math.min(95, Math.round((d.origY + dyPct) * 10) / 10));
    onMoveElement?.(d.id, nextX, nextY);
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  return (
    <div
      ref={boxRef}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      className="relative select-none overflow-hidden"
      style={{
        width: `${design.widthMm}mm`,
        height: `${design.heightMm}mm`,
        backgroundColor: design.bgColor,
        color: design.textColor,
        border: design.borderStyle === 'none' ? 'none' : `1px ${design.borderStyle} ${design.borderColor}`,
        borderRadius: `${design.borderRadius}px`,
        fontFamily: design.fontFamily,
        boxSizing: 'border-box',
      }}
    >
      {design.punchHole && (
        <div
          className="pointer-events-none absolute left-1/2 top-1.5 h-2.5 w-2.5 -translate-x-1/2 rounded-full border border-slate-400 bg-slate-200"
        />
      )}

      {design.rfidWatermark && (
        <div className="pointer-events-none absolute right-1.5 top-1.5 text-[9px] font-bold tracking-wider opacity-25">
          ((•)) RFID
        </div>
      )}

      {design.elements.map((el) => {
        const isSelected = interactive && selectedId === el.id;
        const alignClass = el.align === 'left' ? 'text-left' : el.align === 'right' ? 'text-right' : 'text-center';

        return (
          <div
            key={el.id}
            onPointerDown={(e) => handlePointerDown(e, el)}
            className={`absolute leading-tight ${alignClass} ${interactive ? 'cursor-move' : ''} ${
              isSelected ? 'ring-2 ring-blue-500 ring-offset-1 rounded-sm bg-blue-500/5' : ''
            }`}
            style={{
              left: `${el.x}%`,
              top: `${el.y}%`,
              width: `${el.w}%`,
              fontSize: `${el.fontSize}px`,
              fontWeight: el.bold ? 700 : 400,
              color: el.color || design.textColor,
            }}
          >
            {el.field === 'barcode.svg' ? (
              <BarcodeSvg value={code} heightPx={el.fontSize} color={el.color || design.textColor} />
            ) : el.field === 'qr.svg' ? (
              <QrMatrixSvg value={code} sizePx={el.fontSize} color={el.color || design.textColor} />
            ) : el.field === 'product.customFields' ? (
              customEntries.length > 0 ? (
                <div className="flex flex-wrap justify-center gap-x-2 gap-y-0.5">
                  {customEntries.slice(0, 4).map(([k, v], idx) => (
                    <span key={k} className="capitalize">
                      {idx > 0 ? '• ' : ''}{k.replace(/_/g, ' ')}: <strong>{String(v)}</strong>
                    </span>
                  ))}
                </div>
              ) : null
            ) : el.field === 'rfid.badge' ? (
              <span className="inline-block rounded border border-current/40 px-1 py-0.5 font-mono">
                {resolveFieldValue(el, product, firm)}
              </span>
            ) : (
              <div className="truncate">{resolveFieldValue(el, product, firm)}</div>
            )}
          </div>
        );
      })}
    </div>
  );
}

const DEFAULT_DESIGN = {
  preset: 'garment-hang',
  widthMm: 50,
  heightMm: 80,
  cols: 4,
  gapMm: 3,
  fontFamily: 'sans-serif',
  bgColor: '#ffffff',
  textColor: '#000000',
  borderStyle: 'solid',
  borderColor: '#cbd5e1',
  borderRadius: 4,
  punchHole: true,
  rfidWatermark: false,
  elements: INDUSTRY_PRESETS['garment-hang'].elements,
};

export default function BarcodeLabelsPage() {
  const { firmId, firmScopeId, activeFirm, hasFeature } = useErpAuth();
  const { push } = useToast();
  const qc = useQueryClient();
  const storageKey = `sb_label_v2_${firmId || 'default'}`;

  const [tab, setTab] = useState('designer');
  const [design, setDesign] = useState(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved ? { ...DEFAULT_DESIGN, ...JSON.parse(saved) } : DEFAULT_DESIGN;
    } catch {
      return DEFAULT_DESIGN;
    }
  });
  const [selectedElId, setSelectedElId] = useState(() => design.elements[0]?.id || null);
  const [addFieldKey, setAddFieldKey] = useState('product.hsn');
  const [search, setSearch] = useState('');
  const [counts, setCounts] = useState({});
  const [previewProductId, setPreviewProductId] = useState('');

  const savedDesignQuery = useQuery({
    queryKey: ['erp-label-design', firmId],
    queryFn: () => erpApi(`/custom-fields/label-design${firmId ? `?firmId=${firmId}` : ''}`),
    enabled: Boolean(firmId),
  });

  useEffect(() => {
    if (savedDesignQuery.data && typeof savedDesignQuery.data === 'object') {
      const loaded = { ...DEFAULT_DESIGN, ...savedDesignQuery.data };
      setDesign(loaded);
      setSelectedElId(loaded.elements?.[0]?.id || null);
      localStorage.setItem(storageKey, JSON.stringify(loaded));
      return;
    }
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = { ...DEFAULT_DESIGN, ...JSON.parse(saved) };
        setDesign(parsed);
        setSelectedElId(parsed.elements?.[0]?.id || null);
      }
    } catch {
      // ignore
    }
  }, [savedDesignQuery.data, storageKey]);

  const saveDesignMut = useMutation({
    mutationFn: (payload) => erpApi('/custom-fields/label-design', { method: 'PUT', body: payload }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['erp-label-design', firmId] });
      push('Label settings saved');
    },
    onError: (e) => push(e.message, 'error'),
  });

  const products = useQuery({
    queryKey: ['erp-products-labels', firmScopeId, search],
    queryFn: () => {
      const p = new URLSearchParams();
      if (firmScopeId) p.set('firmId', firmScopeId);
      if (search.trim()) p.set('search', search.trim());
      p.set('pageSize', '100');
      return erpApi(`/products?${p.toString()}`);
    },
    enabled: Boolean(firmId),
  });

  const productForms = useQuery({
    queryKey: ['erp-forms-product-labels'],
    queryFn: () => erpApi('/forms?entity=PRODUCT'),
    enabled: Boolean(firmId),
  });

  const list = useMemo(() => products.data?.items || [], [products.data]);
  const previewProduct = useMemo(
    () => list.find((p) => p.id === previewProductId) || list[0] || null,
    [list, previewProductId],
  );

  const fullFieldCatalog = useMemo(() => {
    const dynamicMap = new Map();
    for (const form of productForms.data || []) {
      for (const f of form.fields || []) {
        if (!BUILTIN_KEYS.has(f.key) && !dynamicMap.has(f.key)) {
          dynamicMap.set(f.key, f.label || f.key);
        }
      }
    }
    for (const p of list) {
      for (const k of Object.keys(p.industryData?.values || p.customFields || {})) {
        if (!BUILTIN_KEYS.has(k) && !dynamicMap.has(k)) {
          dynamicMap.set(k, k.replace(/_/g, ' '));
        }
      }
    }
    const dynamicFields = [...dynamicMap.entries()].map(([key, label]) => ({
      key: `customField:${key}`,
      group: 'Dynamic Field',
      label,
      defaultW: 45,
      defaultSize: 9,
      prefix: `${label}: `,
    }));
    return [...FIELD_CATALOG, ...dynamicFields];
  }, [productForms.data, list]);

  const labels = useMemo(() => {
    const out = [];
    for (const p of list) {
      const qty = Number(counts[p.id] || 0);
      for (let i = 0; i < qty; i += 1) {
        out.push({ key: `${p.id}-${i}`, product: p });
      }
    }
    return out;
  }, [list, counts]);

  if (!hasFeature('BARCODE_LABEL_PRINT')) {
    return (
      <div className="rounded-xl border bg-white p-6 text-sm text-slate-600">
        Barcode &amp; Price Tag Label Printing is not enabled for this workspace. Contact your administrator to enable <strong>BARCODE_LABEL_PRINT</strong>.
      </div>
    );
  }

  const selectedEl = design.elements.find((e) => e.id === selectedElId) || null;

  const applyPreset = (presetKey) => {
    const p = INDUSTRY_PRESETS[presetKey];
    if (!p) return;
    const clonedEls = p.elements.map((e) => ({ ...e, id: `${e.field}-${Math.random().toString(36).slice(2, 7)}` }));
    setDesign((prev) => ({
      ...prev,
      preset: presetKey,
      widthMm: p.widthMm,
      heightMm: p.heightMm,
      cols: p.cols,
      punchHole: p.punchHole,
      rfidWatermark: p.rfidWatermark,
      elements: clonedEls,
    }));
    setSelectedElId(clonedEls[0]?.id || null);
  };

  const addField = () => {
    if (design.elements.length >= 15) {
      push('Maximum 15 fields per label reached', 'error');
      return;
    }
    const meta = fullFieldCatalog.find((f) => f.key === addFieldKey);
    if (!meta) return;
    const newEl = mkEl(meta.key, 5, Math.min(85, 8 + design.elements.length * 6), meta.defaultW, meta.defaultSize, {
      bold: meta.bold,
      prefix: meta.prefix ?? '',
    });
    setDesign((prev) => ({ ...prev, elements: [...prev.elements, newEl] }));
    setSelectedElId(newEl.id);
  };

  const updateEl = (id, patch) => {
    setDesign((prev) => ({
      ...prev,
      elements: prev.elements.map((e) => (e.id === id ? { ...e, ...patch } : e)),
    }));
  };

  const removeEl = (id) => {
    setDesign((prev) => ({
      ...prev,
      elements: prev.elements.filter((e) => e.id !== id),
    }));
    if (selectedElId === id) setSelectedElId(null);
  };

  const saveTemplate = () => {
    localStorage.setItem(storageKey, JSON.stringify(design));
    saveDesignMut.mutate({ firmId: firmId || null, design });
  };

  return (
    <div className="space-y-6">
      <div className="print:hidden space-y-6">
        <PageHeader
          title="Barcode, RFID & Label Designer"
          subtitle="Multi-industry label studio — drag fields anywhere on the label, support up to 15 fields, and print with live product data"
          action={
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={saveTemplate}
                disabled={saveDesignMut.isPending}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {saveDesignMut.isPending ? 'Saving...' : 'Save Settings'}
              </button>
              <button
                type="button"
                disabled={labels.length === 0}
                onClick={() => window.print()}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
              >
                Print / Save PDF ({labels.length} Labels)
              </button>
            </div>
          }
        />

        <div className="flex gap-2 border-b text-sm">
          {[
            ['designer', '1. Design Label Template'],
            ['print', `2. Select Products & Print (${labels.length})`],
          ].map(([k, l]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`border-b-2 px-4 py-2 font-medium ${tab === k ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500'}`}
            >
              {l}
            </button>
          ))}
        </div>

        {tab === 'designer' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7 space-y-4">
              <div className="rounded-xl border bg-white p-4 space-y-3 text-sm">
                <h3 className="font-semibold">Industry Label &amp; RFID Templates</h3>
                <div>
                  <label className="text-xs text-slate-500">Select Industry / RFID / Market Preset</label>
                  <select
                    value={design.preset}
                    onChange={(e) => applyPreset(e.target.value)}
                    className="mt-1 w-full rounded-lg border px-3 py-2 text-xs"
                  >
                    {Object.entries(INDUSTRY_PRESETS).map(([k, v]) => (
                      <option key={k} value={k}>{v.label}</option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="text-slate-500">Width (mm)</label>
                    <input type="number" min="15" max="210" value={design.widthMm} onChange={(e) => setDesign({ ...design, widthMm: Number(e.target.value) || 50 })} className="mt-1 w-full rounded border px-2.5 py-1.5" />
                  </div>
                  <div>
                    <label className="text-slate-500">Height (mm)</label>
                    <input type="number" min="10" max="297" value={design.heightMm} onChange={(e) => setDesign({ ...design, heightMm: Number(e.target.value) || 25 })} className="mt-1 w-full rounded border px-2.5 py-1.5" />
                  </div>
                  <div>
                    <label className="text-slate-500">Labels / Row</label>
                    <input type="number" min="1" max="8" value={design.cols} onChange={(e) => setDesign({ ...design, cols: Math.max(1, Number(e.target.value) || 1) })} className="mt-1 w-full rounded border px-2.5 py-1.5" />
                  </div>
                  <div>
                    <label className="text-slate-500">Gap (mm)</label>
                    <input type="number" min="0" max="20" step="0.5" value={design.gapMm} onChange={(e) => setDesign({ ...design, gapMm: Number(e.target.value) || 0 })} className="mt-1 w-full rounded border px-2.5 py-1.5" />
                  </div>
                </div>
                <div className="flex flex-wrap gap-4 pt-1 text-xs">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={design.punchHole} onChange={(e) => setDesign({ ...design, punchHole: e.target.checked })} />
                    Hang Tag Punch Hole
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={design.rfidWatermark} onChange={(e) => setDesign({ ...design, rfidWatermark: e.target.checked })} />
                    RFID UHF Tag Badge
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500">Font:</span>
                    <select value={design.fontFamily} onChange={(e) => setDesign({ ...design, fontFamily: e.target.value })} className="rounded border px-2 py-1 text-xs">
                      <option value="sans-serif">Sans</option>
                      <option value="monospace">Mono</option>
                      <option value="serif">Serif</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-500">Bg</span>
                    <input type="color" value={design.bgColor} onChange={(e) => setDesign({ ...design, bgColor: e.target.value })} className="h-6 w-8 cursor-pointer rounded border p-0" />
                    <span className="text-slate-500">Text</span>
                    <input type="color" value={design.textColor} onChange={(e) => setDesign({ ...design, textColor: e.target.value })} className="h-6 w-8 cursor-pointer rounded border p-0" />
                  </div>
                </div>
              </div>

              <div className="rounded-xl border bg-white p-4 space-y-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold">Label Fields ({design.elements.length} / 15)</h3>
                  <div className="flex gap-2">
                    <select value={addFieldKey} onChange={(e) => setAddFieldKey(e.target.value)} className="rounded-lg border px-2.5 py-1.5 text-xs">
                      {fullFieldCatalog.map((f) => (
                        <option key={f.key} value={f.key}>[{f.group}] {f.label}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={design.elements.length >= 15}
                      onClick={addField}
                      className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
                    >
                      + Add Field
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {design.elements.map((el) => {
                    const meta = fullFieldCatalog.find((f) => f.key === el.field);
                    const active = selectedElId === el.id;
                    return (
                      <button
                        key={el.id}
                        type="button"
                        onClick={() => setSelectedElId(el.id)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                          active ? 'bg-blue-600 text-white' : 'border hover:bg-blue-500/10'
                        }`}
                      >
                        {meta?.label || el.field.replace('customField:', '')}
                      </button>
                    );
                  })}
                </div>

                {selectedEl && (
                  <div className="rounded-lg border p-3 space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">
                        Position &amp; Style: {fullFieldCatalog.find((f) => f.key === selectedEl.field)?.label || selectedEl.field.replace('customField:', '')}
                      </span>
                      <button type="button" onClick={() => removeEl(selectedEl.id)} className="text-red-500 hover:underline">
                        Remove Field
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div>
                        <label className="text-slate-500">X Position (%)</label>
                        <input type="number" min="0" max="95" value={selectedEl.x} onChange={(e) => updateEl(selectedEl.id, { x: Number(e.target.value) || 0 })} className="mt-1 w-full rounded border px-2 py-1" />
                      </div>
                      <div>
                        <label className="text-slate-500">Y Position (%)</label>
                        <input type="number" min="0" max="95" value={selectedEl.y} onChange={(e) => updateEl(selectedEl.id, { y: Number(e.target.value) || 0 })} className="mt-1 w-full rounded border px-2 py-1" />
                      </div>
                      <div>
                        <label className="text-slate-500">Width (%)</label>
                        <input type="number" min="10" max="100" value={selectedEl.w} onChange={(e) => updateEl(selectedEl.id, { w: Math.max(10, Number(e.target.value) || 50) })} className="mt-1 w-full rounded border px-2 py-1" />
                      </div>
                      <div>
                        <label className="text-slate-500">Size (px)</label>
                        <input type="number" min="6" max="70" value={selectedEl.fontSize} onChange={(e) => updateEl(selectedEl.id, { fontSize: Math.max(6, Number(e.target.value) || 10) })} className="mt-1 w-full rounded border px-2 py-1" />
                      </div>
                      <div>
                        <label className="text-slate-500">Align</label>
                        <select value={selectedEl.align} onChange={(e) => updateEl(selectedEl.id, { align: e.target.value })} className="mt-1 w-full rounded border px-2 py-1">
                          <option value="left">Left</option>
                          <option value="center">Center</option>
                          <option value="right">Right</option>
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="text-slate-500">{selectedEl.field === 'custom.text' ? 'Custom Text' : 'Prefix Label'}</label>
                        <input value={selectedEl.prefix} onChange={(e) => updateEl(selectedEl.id, { prefix: e.target.value })} className="mt-1 w-full rounded border px-2 py-1" />
                      </div>
                      <div className="flex items-end pb-1">
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input type="checkbox" checked={selectedEl.bold} onChange={(e) => updateEl(selectedEl.id, { bold: e.target.checked })} />
                          Bold
                        </label>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="sticky top-6 rounded-xl border bg-white p-5 space-y-4">
                <div className="flex items-center justify-between border-b pb-2">
                  <h3 className="font-semibold text-sm">Live Label Canvas (Drag Fields)</h3>
                  <span className="text-xs text-slate-500">{design.widthMm} × {design.heightMm} mm</span>
                </div>
                {previewProduct ? (
                  <>
                    <div className="text-xs">
                      <label className="text-slate-500">Preview with Live Product</label>
                      <select
                        value={previewProduct.id}
                        onChange={(e) => setPreviewProductId(e.target.value)}
                        className="mt-1 w-full rounded-lg border px-2.5 py-1.5"
                      >
                        {list.map((p) => (
                          <option key={p.id} value={p.id}>{p.name} ({inr(p.retailPrice ?? p.mrp ?? p.salePrice ?? 0)})</option>
                        ))}
                      </select>
                    </div>

                    <div className="flex min-h-[280px] items-center justify-center overflow-auto rounded-xl border border-dashed bg-slate-50 p-6">
                      <LabelCanvas
                        design={design}
                        product={previewProduct}
                        firm={activeFirm}
                        interactive
                        selectedId={selectedElId}
                        onSelect={setSelectedElId}
                        onMoveElement={(id, x, y) => updateEl(id, { x, y })}
                      />
                    </div>
                  </>
                ) : (
                  <div className="flex min-h-[280px] flex-col items-center justify-center gap-3 rounded-xl border border-dashed p-6 text-center text-xs text-slate-500">
                    <div>No live products found for this firm yet. Add a product first to preview &amp; print live labels (no dummy data shown).</div>
                    <Link to="/products" className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white">
                      + Add Product
                    </Link>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setTab('print')}
                  className="w-full rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
                >
                  Next: Select Products &amp; Print →
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === 'print' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-4">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search product name, SKU or barcode..."
                className="w-full sm:w-72 rounded-lg border px-3 py-1.5 text-xs"
              />
              <div className="flex gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    const next = {};
                    for (const p of list) next[p.id] = 1;
                    setCounts(next);
                  }}
                  className="rounded border px-3 py-1.5"
                >
                  Set All to 1
                </button>
                {labels.length > 0 && (
                  <button type="button" onClick={() => setCounts({})} className="rounded border px-3 py-1.5">
                    Clear All
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border bg-white">
              <table className="w-full text-left text-sm">
                <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">SKU / Barcode</th>
                    <th className="px-4 py-3">Price</th>
                    <th className="px-4 py-3 w-52">Label Qty</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {list.map((p) => (
                    <tr key={p.id}>
                      <td className="px-4 py-2.5 font-medium">{p.name}</td>
                      <td className="px-4 py-2.5 text-xs text-slate-500">{p.barcode || p.sku}</td>
                      <td className="px-4 py-2.5">{inr(p.retailPrice ?? p.mrp ?? p.salePrice ?? 0)}</td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min="0"
                            max="500"
                            value={counts[p.id] ?? ''}
                            placeholder="0"
                            onChange={(e) => setCounts({ ...counts, [p.id]: e.target.value })}
                            className="w-20 rounded border px-2.5 py-1 text-xs"
                          />
                          <button type="button" onClick={() => setCounts({ ...counts, [p.id]: Number(counts[p.id] || 0) + 1 })} className="rounded border px-2 py-1 text-xs">+1</button>
                          <button type="button" onClick={() => setCounts({ ...counts, [p.id]: Number(counts[p.id] || 0) + 5 })} className="rounded border px-2 py-1 text-xs">+5</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {list.length === 0 && (
                    <tr><td colSpan={4} className="px-4 py-6 text-center text-xs text-slate-500">No products found for this firm.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {labels.length > 0 && (
        <div className="sb-labels-sheet space-y-3">
          <h3 className="print:hidden text-sm font-semibold">Print Sheet Preview ({labels.length} labels)</h3>
          <div
            className="grid justify-start"
            style={{
              gridTemplateColumns: `repeat(${design.cols}, ${design.widthMm}mm)`,
              gap: `${design.gapMm}mm`,
            }}
          >
            {labels.map(({ key, product }) => (
              <LabelCanvas key={key} design={design} product={product} firm={activeFirm} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
