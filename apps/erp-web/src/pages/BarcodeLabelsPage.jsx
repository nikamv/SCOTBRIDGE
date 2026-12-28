import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { erpApi } from '../lib/api.js';
import { useErpAuth } from '../context/AuthContext.jsx';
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
  const codes = [104]; // Start Code B
  let checksum = 104;
  for (let i = 0; i < safe.length; i += 1) {
    const val = safe.charCodeAt(i) - 32;
    codes.push(val);
    checksum += val * (i + 1);
  }
  codes.push(checksum % 103);
  codes.push(106); // Stop
  return codes.map((c) => CODE128_PATTERNS[c] || CODE128_PATTERNS[0]).join('');
}

function BarcodeSvg({ value, height = 34 }) {
  const pattern = useMemo(() => encodeCode128B(value), [value]);
  const rects = [];
  let x = 0;
  for (let i = 0; i < pattern.length; i += 1) {
    const w = Number(pattern[i]);
    if (i % 2 === 0) rects.push(<rect key={i} x={x} y={0} width={w} height={height} fill="#000" />);
    x += w;
  }
  return (
    <svg viewBox={`0 0 ${Math.max(x, 1)} ${height}`} className="mx-auto h-9 w-full max-w-[170px]" preserveAspectRatio="none">
      {rects}
    </svg>
  );
}

const SIZE_PRESETS = {
  '50x25': { label: '50 × 25 mm (Retail Tag)', cols: 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4', card: 'p-2.5' },
  '38x25': { label: '38 × 25 mm (Compact Tag)', cols: 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-5', card: 'p-2' },
  a4: { label: 'A4 Sticker Sheet (3 × 8)', cols: 'grid-cols-3', card: 'p-3' },
};

export default function BarcodeLabelsPage() {
  const { firmId, firmScopeId, activeFirm, hasFeature } = useErpAuth();
  const [search, setSearch] = useState('');
  const [counts, setCounts] = useState({});
  const [size, setSize] = useState('50x25');
  const [showFirm, setShowFirm] = useState(true);
  const [showPrice, setShowPrice] = useState(true);
  const [showSku, setShowSku] = useState(true);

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

  const list = products.data?.items || [];

  const labels = useMemo(() => {
    const out = [];
    for (const p of list) {
      const qty = Number(counts[p.id] || 0);
      const code = p.barcode || p.sku || p.id.slice(0, 10).toUpperCase();
      for (let i = 0; i < qty; i += 1) {
        out.push({ key: `${p.id}-${i}`, product: p, code });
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

  const preset = SIZE_PRESETS[size];

  return (
    <div className="space-y-6">
      <div className="print:hidden space-y-6">
        <PageHeader
          title="Barcode & Price Tag Labels"
          subtitle="Select products, set label quantities, and print thermal or A4 barcode stickers"
          action={
            <button
              type="button"
              disabled={labels.length === 0}
              onClick={() => window.print()}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
            >
              Print / Save PDF ({labels.length} Labels)
            </button>
          }
        />

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-white p-4 text-sm">
          <div className="flex flex-wrap items-center gap-3">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search product name, SKU or barcode..."
              className="w-64 rounded-lg border px-3 py-1.5 text-xs"
            />
            <select value={size} onChange={(e) => setSize(e.target.value)} className="rounded-lg border px-3 py-1.5 text-xs">
              {Object.entries(SIZE_PRESETS).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={showFirm} onChange={(e) => setShowFirm(e.target.checked)} />
              Firm Name
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={showPrice} onChange={(e) => setShowPrice(e.target.checked)} />
              Selling Price
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={showSku} onChange={(e) => setShowSku(e.target.checked)} />
              SKU / Barcode Text
            </label>
            {labels.length > 0 && (
              <button type="button" onClick={() => setCounts({})} className="rounded border px-2.5 py-1 text-xs">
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
                <th className="px-4 py-3 w-40">Label Qty</th>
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
                      <button
                        type="button"
                        onClick={() => setCounts({ ...counts, [p.id]: Number(counts[p.id] || 0) + 1 })}
                        className="rounded border px-2 py-1 text-xs"
                      >
                        +1
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {list.length === 0 && (
                <tr><td colSpan={4} className="px-4 py-6 text-center text-xs text-slate-500">No products found.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {labels.length > 0 && (
        <div className="space-y-3">
          <h3 className="print:hidden text-sm font-semibold">Label Preview</h3>
          <div className={`grid gap-3 ${preset.cols}`}>
            {labels.map(({ key, product, code }) => (
              <div
                key={key}
                className={`rounded-lg border border-slate-300 bg-white text-center text-black ${preset.card}`}
                style={{ backgroundColor: '#ffffff', color: '#000000' }}
              >
                {showFirm && (
                  <div className="truncate text-[10px] font-bold uppercase tracking-wide text-slate-700">
                    {activeFirm?.name || 'SCOTBRIDGE'}
                  </div>
                )}
                <div className="truncate text-xs font-semibold">{product.name}</div>
                <div className="my-1">
                  <BarcodeSvg value={code} />
                </div>
                {showSku && <div className="font-mono text-[10px] tracking-wider">{code}</div>}
                {showPrice && <div className="mt-0.5 text-sm font-bold">{inr(product.salePrice)}</div>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
