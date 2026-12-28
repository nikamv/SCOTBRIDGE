import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { useErpAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { PageHeader, inr } from '../components/UI.jsx';

// Minimal Code128B encoder for crisp scannable SVG barcodes without external dependencies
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

function BarcodeSvg({ value, heightPx = 34, color = '#000000' }) {
  const pattern = useMemo(() => encodeCode128B(value), [value]);
  const rects = [];
  let x = 0;
  for (let i = 0; i < pattern.length; i += 1) {
    const w = Number(pattern[i]);
    if (i % 2 === 0) rects.push(<rect key={i} x={x} y={0} width={w} height={heightPx} fill={color} />);
    x += w;
  }
  return (
    <svg viewBox={`0 0 ${Math.max(x, 1)} ${heightPx}`} style={{ height: `${heightPx}px` }} className="mx-auto w-full" preserveAspectRatio="none">
      {rects}
    </svg>
  );
}

const MARKET_PRESETS = {
  '50x25': {
    label: '50 × 25 mm — Standard Retail Sticker',
    widthMm: 50,
    heightMm: 25,
    cols: 4,
    barcodeHeight: 26,
    fontSize: 10,
    priceSize: 13,
    blocks: ['firm', 'name', 'barcode', 'code', 'price'],
  },
  '38x25': {
    label: '38 × 25 mm — Compact Kirana / Pharma Tag',
    widthMm: 38,
    heightMm: 25,
    cols: 5,
    barcodeHeight: 22,
    fontSize: 9,
    priceSize: 12,
    blocks: ['firm', 'name', 'barcode', 'price'],
  },
  '50x50': {
    label: '50 × 50 mm — Square Box / Apparel Sticker',
    widthMm: 50,
    heightMm: 50,
    cols: 4,
    barcodeHeight: 38,
    fontSize: 11,
    priceSize: 15,
    blocks: ['firm', 'brand', 'name', 'custom', 'barcode', 'code', 'price', 'footer'],
  },
  'hang-50x80': {
    label: '50 × 80 mm — Garment Hang Tag (Men\'s Wear)',
    widthMm: 50,
    heightMm: 80,
    cols: 4,
    barcodeHeight: 40,
    fontSize: 11,
    priceSize: 16,
    blocks: ['firm', 'brand', 'name', 'category', 'custom', 'barcode', 'code', 'price', 'footer'],
  },
  'jewellery-75x12': {
    label: '75 × 12 mm — Jewellery Butterfly / Dumb-bell Tag',
    widthMm: 75,
    heightMm: 14,
    cols: 2,
    barcodeHeight: 18,
    fontSize: 8,
    priceSize: 10,
    blocks: ['name', 'custom', 'barcode', 'price'],
  },
  'shelf-75x35': {
    label: '75 × 35 mm — Supermarket Shelf Edge Label',
    widthMm: 75,
    heightMm: 35,
    cols: 3,
    barcodeHeight: 26,
    fontSize: 11,
    priceSize: 18,
    blocks: ['brand', 'name', 'price', 'barcode', 'code'],
  },
  'a4-24': {
    label: 'A4 Sheet (3 × 8 = 24 Labels, 64 × 34 mm)',
    widthMm: 64,
    heightMm: 34,
    cols: 3,
    barcodeHeight: 30,
    fontSize: 10,
    priceSize: 14,
    blocks: ['firm', 'name', 'brand', 'barcode', 'code', 'price'],
  },
  'a4-40': {
    label: 'A4 Sheet (4 × 10 = 40 Labels, 48 × 26 mm)',
    widthMm: 48,
    heightMm: 26,
    cols: 4,
    barcodeHeight: 24,
    fontSize: 9,
    priceSize: 12,
    blocks: ['firm', 'name', 'barcode', 'code', 'price'],
  },
  custom: {
    label: 'Custom Size (Enter mm)',
    widthMm: 55,
    heightMm: 30,
    cols: 4,
    barcodeHeight: 28,
    fontSize: 10,
    priceSize: 14,
    blocks: ['firm', 'name', 'barcode', 'code', 'price'],
  },
};

const ALL_BLOCKS = [
  { id: 'firm', label: 'Firm / Shop Name' },
  { id: 'brand', label: 'Brand' },
  { id: 'category', label: 'Category' },
  { id: 'name', label: 'Product Name' },
  { id: 'custom', label: 'Extra / Custom Fields (Size, Color, etc.)' },
  { id: 'barcode', label: 'Scannable Barcode (Code128)' },
  { id: 'code', label: 'Barcode / SKU Text' },
  { id: 'price', label: 'Selling Price (MRP)' },
  { id: 'footer', label: 'Custom Footer Note' },
];

const DEFAULT_DESIGN = {
  preset: 'hang-50x80',
  widthMm: 50,
  heightMm: 80,
  cols: 4,
  paddingMm: 2.5,
  gapMm: 3,
  align: 'center',
  fontFamily: 'sans-serif',
  fontSize: 11,
  priceSize: 16,
  pricePrefix: 'MRP ',
  barcodeHeight: 38,
  bgColor: '#ffffff',
  textColor: '#000000',
  borderStyle: 'solid',
  borderColor: '#cbd5e1',
  borderRadius: 4,
  footerText: 'Incl. of all taxes',
  blocks: ['firm', 'brand', 'name', 'custom', 'barcode', 'code', 'price', 'footer'],
};

const SAMPLE_PRODUCT = {
  id: 'sample-1',
  name: 'Classic Slim Fit Shirt',
  sku: 'SHIRT-BLK-L',
  barcode: '890123456789',
  salePrice: 1499,
  brand: { name: 'Raymond' },
  category: { name: 'Formal Shirts' },
  customFields: { size: 'L (40)', color: 'Navy Blue', fabric: '100% Cotton' },
};

function LabelCard({ design, product, firmName, previewScale = 1 }) {
  const code = product.barcode || product.sku || String(product.id || '0000').slice(0, 10).toUpperCase();
  const customEntries = Object.entries(product.customFields || {}).filter(([, v]) => v !== '' && v !== null && v !== undefined);
  const alignClass = design.align === 'left' ? 'text-left' : design.align === 'right' ? 'text-right' : 'text-center';

  return (
    <div
      className={`flex flex-col justify-between overflow-hidden ${alignClass}`}
      style={{
        width: `${design.widthMm}mm`,
        minHeight: `${design.heightMm}mm`,
        padding: `${design.paddingMm}mm`,
        backgroundColor: design.bgColor,
        color: design.textColor,
        border: design.borderStyle === 'none' ? 'none' : `1px ${design.borderStyle} ${design.borderColor}`,
        borderRadius: `${design.borderRadius}px`,
        fontFamily: design.fontFamily,
        fontSize: `${design.fontSize}px`,
        lineHeight: 1.25,
        transform: previewScale !== 1 ? `scale(${previewScale})` : undefined,
        transformOrigin: 'top center',
        boxSizing: 'border-box',
      }}
    >
      {design.blocks.map((blockId) => {
        if (blockId === 'firm') {
          return (
            <div key="firm" className="truncate font-bold uppercase tracking-wider opacity-80" style={{ fontSize: `${Math.max(7, design.fontSize - 2)}px` }}>
              {firmName || 'SCOTBRIDGE'}
            </div>
          );
        }
        if (blockId === 'brand') {
          return product.brand?.name ? (
            <div key="brand" className="truncate font-semibold uppercase tracking-wide opacity-75" style={{ fontSize: `${Math.max(7, design.fontSize - 1)}px` }}>
              {product.brand.name}
            </div>
          ) : null;
        }
        if (blockId === 'category') {
          return product.category?.name ? (
            <div key="category" className="truncate opacity-70" style={{ fontSize: `${Math.max(7, design.fontSize - 2)}px` }}>
              {product.category.name}
            </div>
          ) : null;
        }
        if (blockId === 'name') {
          return (
            <div key="name" className="truncate font-bold" style={{ fontSize: `${design.fontSize + 1}px` }}>
              {product.name}
            </div>
          );
        }
        if (blockId === 'custom') {
          if (customEntries.length === 0) return null;
          return (
            <div key="custom" className="flex flex-wrap justify-center gap-x-2 gap-y-0.5 opacity-85" style={{ fontSize: `${Math.max(7, design.fontSize - 1)}px` }}>
              {customEntries.slice(0, 4).map(([k, v]) => (
                <span key={k} className="capitalize">{k.replace(/_/g, ' ')}: <strong>{String(v)}</strong></span>
              ))}
            </div>
          );
        }
        if (blockId === 'barcode') {
          return (
            <div key="barcode" className="my-0.5 w-full">
              <BarcodeSvg value={code} heightPx={design.barcodeHeight} color={design.textColor} />
            </div>
          );
        }
        if (blockId === 'code') {
          return (
            <div key="code" className="font-mono tracking-wider opacity-80" style={{ fontSize: `${Math.max(7, design.fontSize - 2)}px` }}>
              {code}
            </div>
          );
        }
        if (blockId === 'price') {
          return (
            <div key="price" className="font-extrabold" style={{ fontSize: `${design.priceSize}px` }}>
              {design.pricePrefix}{inr(product.salePrice)}
            </div>
          );
        }
        if (blockId === 'footer') {
          return design.footerText ? (
            <div key="footer" className="truncate opacity-65" style={{ fontSize: `${Math.max(6, design.fontSize - 3)}px` }}>
              {design.footerText}
            </div>
          ) : null;
        }
        return null;
      })}
    </div>
  );
}

export default function BarcodeLabelsPage() {
  const { firmId, firmScopeId, activeFirm, hasFeature } = useErpAuth();
  const { push } = useToast();
  const storageKey = `sb_label_design_${firmId || 'default'}`;

  const [tab, setTab] = useState('designer');
  const [design, setDesign] = useState(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved ? { ...DEFAULT_DESIGN, ...JSON.parse(saved) } : DEFAULT_DESIGN;
    } catch {
      return DEFAULT_DESIGN;
    }
  });
  const [search, setSearch] = useState('');
  const [counts, setCounts] = useState({});
  const [previewProductId, setPreviewProductId] = useState('');

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) setDesign({ ...DEFAULT_DESIGN, ...JSON.parse(saved) });
    } catch {
      // ignore
    }
  }, [storageKey]);

  const products = useQuery({
    queryKey: ['erp-products-labels', firmScopeId, search],
    queryFn: () => {
      const p = new URLSearchParams();
      if (firmScopeId) p.set('firmId', firmScopeId);
      if (search.trim()) p.set('search', search.trim());
      p.set('limit', '200');
      return erpApi(`/catalog/products?${p.toString()}`);
    },
    enabled: Boolean(firmId),
  });

  const list = useMemo(() => products.data?.items || [], [products.data]);
  const previewProduct = useMemo(
    () => list.find((p) => p.id === previewProductId) || list[0] || SAMPLE_PRODUCT,
    [list, previewProductId],
  );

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

  const applyPreset = (presetKey) => {
    const p = MARKET_PRESETS[presetKey];
    if (!p) return;
    setDesign((prev) => ({
      ...prev,
      preset: presetKey,
      widthMm: p.widthMm,
      heightMm: p.heightMm,
      cols: p.cols,
      barcodeHeight: p.barcodeHeight,
      fontSize: p.fontSize,
      priceSize: p.priceSize,
      blocks: p.blocks,
    }));
  };

  const toggleBlock = (id) => {
    setDesign((prev) => {
      const exists = prev.blocks.includes(id);
      return {
        ...prev,
        blocks: exists ? prev.blocks.filter((b) => b !== id) : [...prev.blocks, id],
      };
    });
  };

  const moveBlock = (id, dir) => {
    setDesign((prev) => {
      const idx = prev.blocks.indexOf(id);
      if (idx === -1) return prev;
      const target = idx + dir;
      if (target < 0 || target >= prev.blocks.length) return prev;
      const next = [...prev.blocks];
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, blocks: next };
    });
  };

  const saveTemplate = () => {
    localStorage.setItem(storageKey, JSON.stringify(design));
    push('Label design saved for this firm');
  };

  return (
    <div className="space-y-6">
      <div className="print:hidden space-y-6">
        <PageHeader
          title="Barcode & Label Designer"
          subtitle="Design custom retail, garment, kirana, jewellery, or A4 labels and print with live product data"
          action={
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={saveTemplate} className="rounded-lg border px-4 py-2 text-sm font-medium">
                Save Design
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
                <h3 className="font-semibold">Market Label Type &amp; Dimensions</h3>
                <div>
                  <label className="text-xs text-slate-500">Market Standard Preset</label>
                  <select
                    value={design.preset}
                    onChange={(e) => applyPreset(e.target.value)}
                    className="mt-1 w-full rounded-lg border px-3 py-2 text-xs"
                  >
                    {Object.entries(MARKET_PRESETS).map(([k, v]) => (
                      <option key={k} value={k}>{v.label}</option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="text-slate-500">Width (mm)</label>
                    <input type="number" min="15" max="210" value={design.widthMm} onChange={(e) => setDesign({ ...design, preset: 'custom', widthMm: Number(e.target.value) || 50 })} className="mt-1 w-full rounded border px-2.5 py-1.5" />
                  </div>
                  <div>
                    <label className="text-slate-500">Height (mm)</label>
                    <input type="number" min="10" max="297" value={design.heightMm} onChange={(e) => setDesign({ ...design, preset: 'custom', heightMm: Number(e.target.value) || 25 })} className="mt-1 w-full rounded border px-2.5 py-1.5" />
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
              </div>

              <div className="rounded-xl border bg-white p-4 space-y-3 text-sm">
                <h3 className="font-semibold">Fields &amp; Element Order</h3>
                <p className="text-xs text-slate-500">Toggle fields on/off and use ↑ ↓ arrows to arrange the layout on the label.</p>
                <div className="space-y-1.5">
                  {design.blocks.map((id, idx) => {
                    const meta = ALL_BLOCKS.find((b) => b.id === id);
                    if (!meta) return null;
                    return (
                      <div key={id} className="flex items-center justify-between rounded-lg border px-3 py-1.5 text-xs">
                        <label className="flex items-center gap-2 cursor-pointer font-medium">
                          <input type="checkbox" checked onChange={() => toggleBlock(id)} />
                          {meta.label}
                        </label>
                        <div className="flex items-center gap-1">
                          <button type="button" disabled={idx === 0} onClick={() => moveBlock(id, -1)} className="rounded border px-2 py-0.5 disabled:opacity-30">↑</button>
                          <button type="button" disabled={idx === design.blocks.length - 1} onClick={() => moveBlock(id, 1)} className="rounded border px-2 py-0.5 disabled:opacity-30">↓</button>
                        </div>
                      </div>
                    );
                  })}
                  {ALL_BLOCKS.filter((b) => !design.blocks.includes(b.id)).map((b) => (
                    <div key={b.id} className="flex items-center justify-between rounded-lg border border-dashed px-3 py-1.5 text-xs opacity-65">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" checked={false} onChange={() => toggleBlock(b.id)} />
                        {b.label}
                      </label>
                      <span className="text-[10px]">Hidden</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border bg-white p-4 space-y-3 text-sm">
                <h3 className="font-semibold">Typography, Barcode &amp; Colors</h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="text-slate-500">Alignment</label>
                    <select value={design.align} onChange={(e) => setDesign({ ...design, align: e.target.value })} className="mt-1 w-full rounded border px-2.5 py-1.5">
                      <option value="center">Center</option>
                      <option value="left">Left</option>
                      <option value="right">Right</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-slate-500">Font Style</label>
                    <select value={design.fontFamily} onChange={(e) => setDesign({ ...design, fontFamily: e.target.value })} className="mt-1 w-full rounded border px-2.5 py-1.5">
                      <option value="sans-serif">Clean Sans</option>
                      <option value="monospace">Monospace</option>
                      <option value="serif">Classic Serif</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-slate-500">Border</label>
                    <select value={design.borderStyle} onChange={(e) => setDesign({ ...design, borderStyle: e.target.value })} className="mt-1 w-full rounded border px-2.5 py-1.5">
                      <option value="solid">Solid</option>
                      <option value="dashed">Dashed</option>
                      <option value="none">None</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-slate-500">Text Size (px)</label>
                    <input type="number" min="7" max="20" value={design.fontSize} onChange={(e) => setDesign({ ...design, fontSize: Number(e.target.value) || 10 })} className="mt-1 w-full rounded border px-2.5 py-1.5" />
                  </div>
                  <div>
                    <label className="text-slate-500">Price Size (px)</label>
                    <input type="number" min="9" max="32" value={design.priceSize} onChange={(e) => setDesign({ ...design, priceSize: Number(e.target.value) || 14 })} className="mt-1 w-full rounded border px-2.5 py-1.5" />
                  </div>
                  <div>
                    <label className="text-slate-500">Barcode Height (px)</label>
                    <input type="number" min="12" max="70" value={design.barcodeHeight} onChange={(e) => setDesign({ ...design, barcodeHeight: Number(e.target.value) || 30 })} className="mt-1 w-full rounded border px-2.5 py-1.5" />
                  </div>
                  <div>
                    <label className="text-slate-500">Price Prefix</label>
                    <input value={design.pricePrefix} onChange={(e) => setDesign({ ...design, pricePrefix: e.target.value })} placeholder="MRP " className="mt-1 w-full rounded border px-2.5 py-1.5" />
                  </div>
                  <div>
                    <label className="text-slate-500">Footer Note</label>
                    <input value={design.footerText} onChange={(e) => setDesign({ ...design, footerText: e.target.value })} className="mt-1 w-full rounded border px-2.5 py-1.5" />
                  </div>
                  <div className="flex gap-2">
                    <div className="flex-1">
                      <label className="text-slate-500">Bg</label>
                      <input type="color" value={design.bgColor} onChange={(e) => setDesign({ ...design, bgColor: e.target.value })} className="mt-1 h-8 w-full cursor-pointer rounded border p-0.5" />
                    </div>
                    <div className="flex-1">
                      <label className="text-slate-500">Text</label>
                      <input type="color" value={design.textColor} onChange={(e) => setDesign({ ...design, textColor: e.target.value })} className="mt-1 h-8 w-full cursor-pointer rounded border p-0.5" />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="sticky top-6 rounded-xl border bg-white p-5 space-y-4">
                <div className="flex items-center justify-between border-b pb-2">
                  <h3 className="font-semibold text-sm">Live Label Preview</h3>
                  <span className="text-xs text-slate-500">{design.widthMm} × {design.heightMm} mm</span>
                </div>
                {list.length > 0 ? (
                  <div className="text-xs">
                    <label className="text-slate-500">Preview with Live Product</label>
                    <select
                      value={previewProduct.id}
                      onChange={(e) => setPreviewProductId(e.target.value)}
                      className="mt-1 w-full rounded-lg border px-2.5 py-1.5"
                    >
                      {list.map((p) => (
                        <option key={p.id} value={p.id}>{p.name} ({inr(p.salePrice)})</option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed p-2.5 text-xs text-slate-500">
                    Showing sample preview because no products exist for this firm yet. Add products to preview &amp; print live items.
                  </div>
                )}

                <div className="flex min-h-[240px] items-center justify-center rounded-xl border border-dashed bg-slate-50 p-6">
                  <LabelCard design={design} product={previewProduct} firmName={activeFirm?.name} previewScale={1.25} />
                </div>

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
                className="w-72 rounded-lg border px-3 py-1.5 text-xs"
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
                      <td className="px-4 py-2.5">{inr(p.salePrice)}</td>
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
        <div className="space-y-3">
          <h3 className="print:hidden text-sm font-semibold">Print Sheet Preview ({labels.length} labels)</h3>
          <div
            className="grid justify-start"
            style={{
              gridTemplateColumns: `repeat(${design.cols}, ${design.widthMm}mm)`,
              gap: `${design.gapMm}mm`,
            }}
          >
            {labels.map(({ key, product }) => (
              <LabelCard key={key} design={design} product={product} firmName={activeFirm?.name} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
