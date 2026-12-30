import { inr } from './UI.jsx';

export const DEFAULT_HEADER_BLOCKS = [
  { id: 'logo', type: 'LOGO', label: 'Company Logo', align: 'left', visible: true },
  { id: 'firm_name', type: 'FIRM_NAME', label: 'Firm Name', align: 'left', visible: true },
  { id: 'firm_addr', type: 'FIRM_ADDRESS', label: 'Firm Address', align: 'left', visible: true },
  { id: 'firm_gst', type: 'FIRM_GST_PAN', label: 'GSTIN & PAN', align: 'left', visible: true },
  { id: 'firm_contact', type: 'FIRM_CONTACT', label: 'Phone & Email', align: 'left', visible: true },
  { id: 'inv_meta', type: 'INVOICE_META', label: 'Invoice Number & Date', align: 'right', visible: true },
  { id: 'party', type: 'PARTY_DETAILS', label: 'Customer / Supplier Details', align: 'left', visible: true },
];

export const DEFAULT_COLUMNS = [
  { key: 'index', label: '#', widthPct: 6, align: 'center', visible: true },
  { key: 'itemName', label: 'Item Description', widthPct: 34, align: 'left', visible: true },
  { key: 'hsn', label: 'HSN', widthPct: 10, align: 'center', visible: true },
  { key: 'qty', label: 'Qty', widthPct: 8, align: 'right', visible: true },
  { key: 'rate', label: 'Rate', widthPct: 12, align: 'right', visible: true },
  { key: 'taxRate', label: 'GST %', widthPct: 8, align: 'right', visible: true },
  { key: 'taxAmount', label: 'Tax', widthPct: 10, align: 'right', visible: true },
  { key: 'total', label: 'Amount', widthPct: 12, align: 'right', visible: true },
];

export const DEFAULT_TEMPLATE_CONFIG = {
  paperSize: 'A4',
  orientation: 'portrait',
  fontSize: 12,
  accentColor: '#1e293b',
  backgroundColor: '#ffffff',
  textColor: '#0f172a',
  margins: { top: 10, right: 10, bottom: 10, left: 10 },
  logoUrl: '',
  signatureUrl: '',
  stampUrl: '',
  headerBlocks: DEFAULT_HEADER_BLOCKS,
  columns: DEFAULT_COLUMNS,
  showLogo: true,
  showGstin: true,
  showHsn: true,
  showTaxBreakup: true,
  showRoundOff: true,
  showPaymentDetails: true,
  showSignature: true,
  showStamp: false,
  headerText: 'TAX INVOICE',
  footerText: 'Thank you for your business!',
  terms: 'Goods once sold will be exchanged within 7 days with original tag & bill.',
};

function cellValue(key, item, idx) {
  switch (key) {
    case 'index': return idx + 1;
    case 'itemName': return item.product?.name || item.name || item.productId || 'Item';
    case 'sku': return item.product?.sku || item.sku || '—';
    case 'hsn': return item.product?.hsn || item.hsn || '—';
    case 'qty': {
      const q = Number(item.quantity ?? 0);
      const u = item.product?.unit?.symbol || item.unit || '';
      return u ? `${q} ${u}` : q;
    }
    case 'rate': return inr(item.price ?? 0);
    case 'discount': return inr(item.discount ?? 0);
    case 'taxRate': return `${Number(item.taxRate ?? 0)}%`;
    case 'taxAmount': {
      const amt = item.taxAmount ?? (Number(item.price ?? 0) * Number(item.quantity ?? 0) * Number(item.taxRate ?? 0)) / 100;
      return inr(amt);
    }
    case 'total': return inr(item.total ?? 0);
    default: return '—';
  }
}

export default function InvoiceRenderer({ config, firm, doc, nonGst = false }) {
  const cfg = { ...DEFAULT_TEMPLATE_CONFIG, ...(config || {}) };
  const isNonGst = nonGst || Boolean(firm?.settings?.isNonGst);
  const isThermal = ['THERMAL_58MM', 'THERMAL_80MM'].includes(cfg.paperSize);
  const blocks = cfg.headerBlocks?.length ? cfg.headerBlocks : DEFAULT_HEADER_BLOCKS;
  const cols = (cfg.columns?.length ? cfg.columns : DEFAULT_COLUMNS).filter(
    (c) =>
      c.visible &&
      (!isNonGst || !['hsn', 'taxRate', 'taxAmount'].includes(c.key)) &&
      (!isThermal || !['hsn', 'taxRate', 'taxAmount'].includes(c.key)),
  );
  const m = cfg.margins || { top: 10, right: 10, bottom: 10, left: 10 };

  const widthClass =
    cfg.paperSize === 'THERMAL_58MM'
      ? 'max-w-[280px]'
      : cfg.paperSize === 'THERMAL_80MM'
        ? 'max-w-[340px]'
        : cfg.paperSize === 'A5'
          ? 'max-w-[520px]'
          : 'max-w-[760px]';

  const alignCls = (a) => (a === 'center' ? 'text-center' : a === 'right' ? 'text-right' : 'text-left');

  const renderBlock = (b) => {
    if (!b.visible) return null;
    if (b.type === 'LOGO') {
      const logoSrc = cfg.logoUrl || firm?.logoUrl;
      if (!cfg.showLogo || !logoSrc) return null;
      return (
        <div key={b.id} className={alignCls(b.align)}>
          <img src={logoSrc} alt="Logo" className="inline-block max-h-14 object-contain" />
        </div>
      );
    }
    if (b.type === 'FIRM_NAME') {
      return (
        <div key={b.id} className={alignCls(b.align)}>
          <div className="font-bold text-lg" style={{ color: cfg.accentColor }}>
            {firm?.name || 'Your Firm Name'}
          </div>
          {firm?.settings?.tagline && <div className="text-[11px] text-slate-500">{firm.settings.tagline}</div>}
        </div>
      );
    }
    if (b.type === 'FIRM_ADDRESS') {
      const parts = [firm?.address, firm?.settings?.city, firm?.settings?.state, firm?.settings?.pincode].filter(Boolean);
      return <div key={b.id} className={`opacity-80 ${alignCls(b.align)}`}>{parts.length ? parts.join(', ') : 'Shop Address, City, State'}</div>;
    }
    if (b.type === 'FIRM_GST_PAN') {
      if (isNonGst || !cfg.showGstin) return null;
      return (
        <div key={b.id} className={`opacity-80 ${alignCls(b.align)}`}>
          {firm?.gstin ? `GSTIN: ${firm.gstin}` : 'GSTIN: 27ABCDE1234F1Z5'} {firm?.pan ? `• PAN: ${firm.pan}` : ''}
        </div>
      );
    }
    if (b.type === 'FIRM_CONTACT') {
      return (
        <div key={b.id} className={`opacity-80 ${alignCls(b.align)}`}>
          {firm?.phone || '+91 98765 43210'} {firm?.email ? `• ${firm.email}` : ''}
        </div>
      );
    }
    if (b.type === 'INVOICE_META') {
      const flexAlign = b.align === 'center' ? 'justify-center' : b.align === 'right' ? 'justify-end' : 'justify-start';
      return (
        <div key={b.id} className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 border-t border-b border-slate-300 py-1.5 my-1 ${flexAlign} ${alignCls(b.align)}`}>
          <span className="font-semibold">No: {doc?.invoiceNo || 'INV-2026-00001'}</span>
          <span className="opacity-50 hidden sm:inline">|</span>
          <span>Date: {doc?.createdAt ? new Date(doc.createdAt).toLocaleDateString() : new Date().toLocaleDateString()}</span>
          <span className="opacity-50 hidden sm:inline">|</span>
          <span>Type: {doc?.type || 'RETAIL'}</span>
        </div>
      );
    }
    if (b.type === 'PARTY_DETAILS') {
      return (
        <div key={b.id} className={`rounded px-2.5 py-1.5 my-1 ${alignCls(b.align)}`} style={{ backgroundColor: 'rgba(148, 163, 184, 0.14)' }}>
          <span className="font-semibold">{doc?.type === 'PURCHASE' ? 'Supplier:' : 'Bill To:'}</span> {doc?.customer?.name || 'Walk-in Customer'}
          {doc?.customer?.mobile ? ` (${doc.customer.mobile})` : ''}
        </div>
      );
    }
    return null;
  };

  const bgColor = cfg.backgroundColor || '#ffffff';
  const txtColor = cfg.textColor || '#0f172a';

  return (
    <div
      className={`sb-invoice-sheet mx-auto w-full shadow-sm border border-slate-300 ${widthClass}`}
      style={{
        backgroundColor: bgColor,
        color: txtColor,
        fontSize: `${cfg.fontSize}px`,
        padding: `${m.top}mm ${m.right}mm ${m.bottom}mm ${m.left}mm`,
      }}
    >
      {cfg.headerText && (
        <div className="mb-2 text-center text-xs font-bold uppercase tracking-widest" style={{ color: cfg.accentColor }}>
          {isNonGst ? 'CASH MEMO / BILL' : cfg.headerText}
        </div>
      )}

      <div className="space-y-1 mb-3">{blocks.map(renderBlock)}</div>

      <div className="my-3 overflow-x-auto print:overflow-visible">
        <table className={`w-full border-collapse ${isThermal ? 'table-fixed' : 'min-w-[460px] sm:min-w-0'}`}>
          <thead>
            <tr style={{ backgroundColor: cfg.accentColor, color: '#ffffff' }}>
              {cols.map((c) => (
                <th
                  key={c.key + c.label}
                  style={isThermal ? undefined : { width: `${c.widthPct}%` }}
                  className={`${isThermal ? 'px-1 py-1 text-[10px]' : 'px-1.5 py-1.5 text-[11px] sm:px-2 sm:text-xs'} font-semibold ${alignCls(c.align)}`}
                >
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(doc?.items || []).map((item, idx) => (
              <tr key={item.id || idx} className="border-b border-slate-200">
                {cols.map((c) => (
                  <td key={c.key + c.label} className={`${isThermal ? 'px-1 py-1 text-[10px] break-words' : 'px-1.5 py-1.5 text-[11px] sm:px-2 sm:text-xs'} ${alignCls(c.align)}`}>
                    {cellValue(c.key, item, idx)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-col items-end space-y-0.5 border-t border-slate-200 pt-2">
        <div>Subtotal: <strong>{inr(doc?.subtotal ?? 0)}</strong></div>
        {Number(doc?.discount ?? 0) > 0 && <div>Discount: -{inr(doc.discount)}</div>}
        {!isNonGst && cfg.showTaxBreakup && <div>Tax (GST): {inr(doc?.tax ?? 0)}</div>}
        {cfg.showRoundOff && Number(doc?.roundOff ?? 0) !== 0 && <div>Round Off: {inr(doc.roundOff)}</div>}
        <div className="text-base font-bold pt-1" style={{ color: cfg.accentColor }}>
          Grand Total: {inr(doc?.total ?? 0)}
        </div>
        {cfg.showPaymentDetails && doc?.paid !== undefined && (
          <div className="text-xs opacity-75">Paid: {inr(doc.paid)}</div>
        )}
      </div>

      {cfg.terms && (
        <div className="mt-4 border-t border-slate-300 pt-2 text-xs opacity-75">
          <strong>Terms &amp; Conditions:</strong> {cfg.terms}
        </div>
      )}

      {(cfg.showSignature || cfg.showStamp) && (
        <div className="mt-5 flex items-end justify-between">
          <div>
            {cfg.showStamp && cfg.stampUrl && <img src={cfg.stampUrl} alt="Stamp" className="max-h-14 object-contain" />}
          </div>
          {cfg.showSignature && (
            <div className="text-right">
              {cfg.signatureUrl && <img src={cfg.signatureUrl} alt="Signature" className="ml-auto max-h-12 object-contain" />}
              <div className="mt-1 border-t border-slate-400 pt-1 text-xs font-medium">Authorized Signatory</div>
            </div>
          )}
        </div>
      )}

      {cfg.footerText && (
        <div className="mt-4 text-center text-xs opacity-70">{cfg.footerText}</div>
      )}
    </div>
  );
}
