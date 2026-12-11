export function computeCreditNoteTotals(cn) {
  const items = Array.isArray(cn?.items) ? cn.items : [];
  const taxableAmount = items.reduce((sum, it) => sum + Number(it.taxable_price || 0), 0);
  const totalTax = items.reduce((sum, it) => {
    const t = Number(it.taxable_price || 0);
    const r = Number(it.gst_rate || 0);
    return sum + (t * r) / 100;
  }, 0);
  const cgstTotal = items.reduce((sum, it) => {
    const t = Number(it.taxable_price || 0);
    const r = Number(it.cgst_rate || 0);
    return sum + (t * r) / 100;
  }, 0);
  const sgstTotal = items.reduce((sum, it) => {
    const t = Number(it.taxable_price || 0);
    const r = Number(it.sgst_rate || 0);
    return sum + (t * r) / 100;
  }, 0);
  const igstTotal = items.reduce((sum, it) => {
    const t = Number(it.taxable_price || 0);
    const r = Number(it.igst_rate || 0);
    return sum + (t * r) / 100;
  }, 0);
  const grandTotal = taxableAmount + totalTax;
  return {
    items,
    taxableAmount,
    totalTax,
    cgstTotal,
    sgstTotal,
    igstTotal,
    grandTotal,
  };
}

export function formatCreditNoteMoney(v) {
  return Number(v || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatCreditNoteDate(d) {
  if (!d) return "-";
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return String(d);
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}