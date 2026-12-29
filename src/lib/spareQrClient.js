import JsBarcode from "jsbarcode";
import jsPDF from "jspdf";

const STORAGE_KEY = "spare_qr_base_url";

export function normalizeBaseUrl(url) {
  return String(url || "").trim().replace(/\/+$/, "");
}

export function getDefaultQrBaseUrl() {
  if (typeof window !== "undefined") {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved && /^https?:\/\//i.test(saved.trim())) {
        return normalizeBaseUrl(saved);
      }
    } catch {
      // ignore storage errors
    }
    return normalizeBaseUrl(window.location.origin);
  }
  return normalizeBaseUrl(process.env.NEXT_PUBLIC_BASE_URL || "");
}

export function saveQrBaseUrl(url) {
  if (typeof window === "undefined") return;
  try {
    const clean = normalizeBaseUrl(url);
    if (clean) {
      window.localStorage.setItem(STORAGE_KEY, clean);
    } else {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function buildSpareQrUrl(spareId, baseUrl) {
  const origin = normalizeBaseUrl(baseUrl || getDefaultQrBaseUrl());
  return `${origin}/spare-qr/${encodeURIComponent(String(spareId))}`;
}

export function getSpareBarcodeValue(spare) {
  return String(spare?.spare_id ?? spare?.id ?? "").trim();
}

export function createBarcodeDataUrl(value, options = {}) {
  const text = String(value ?? "").trim();
  if (!text || typeof document === "undefined") return "";

  const canvas = document.createElement("canvas");
  JsBarcode(canvas, text, {
    format: "CODE128",
    width: options.width ?? 2.4,
    height: options.height ?? 72,
    displayValue: options.displayValue ?? true,
    fontSize: options.fontSize ?? 16,
    fontOptions: "bold",
    margin: options.margin ?? 8,
    textMargin: options.textMargin ?? 4,
    lineColor: "#0f172a",
    background: "#ffffff",
  });
  return canvas.toDataURL("image/png");
}

function wrapCanvasText(ctx, text, maxWidth, maxLines = 2) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  if (words.length === 0) return ["-"];
  const lines = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  const usedWords = lines.join(" ").split(/\s+/).length;
  if (usedWords < words.length && lines.length > 0) {
    let last = lines[lines.length - 1];
    while (last.length > 1 && ctx.measureText(`${last}...`).width > maxWidth) {
      last = last.slice(0, -1);
    }
    lines[lines.length - 1] = `${last}...`;
  }
  return lines;
}

export async function downloadSingleSpareLabelPng(spare) {
  const spareId = spare.spare_id ?? spare.id;
  const barcodeValue = getSpareBarcodeValue(spare);
  const name = spare.item_name || spare.spare_name || "-";
  const spareNumber = spare.spare_number || "";
  const qty = Number(spare.available_qty ?? spare.total_qty ?? spare.total ?? 0);
  const location = spare.location ? String(spare.location).trim() : "Not set";
  const barcodeDataUrl = createBarcodeDataUrl(barcodeValue, {
    width: 3.2,
    height: 110,
    fontSize: 22,
    margin: 12,
  });

  const canvas = document.createElement("canvas");
  canvas.width = 620;
  canvas.height = 350;
  const ctx = canvas.getContext("2d");

  // Background & border
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);

  // Header strip
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(8, 8, canvas.width - 16, 48);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 22px sans-serif";
  ctx.textAlign = "center";
  const headerText = spareNumber
    ? `ID: ${spareId}  |  Spare No: ${spareNumber}`
    : `SPARE ID: ${spareId}`;
  ctx.fillText(headerText, canvas.width / 2, 40);

  // Draw Barcode image scaled to fit nicely centered
  const img = new Image();
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = reject;
    img.src = barcodeDataUrl;
  });
  const maxW = 540;
  const maxH = 148;
  const scale = Math.min(maxW / img.width, maxH / img.height, 1.4);
  const drawW = img.width * scale;
  const drawH = img.height * scale;
  const drawX = (canvas.width - drawW) / 2;
  const drawY = 72 + (maxH - drawH) / 2;
  ctx.drawImage(img, drawX, drawY, drawW, drawH);

  // Text details
  ctx.textAlign = "center";
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 21px sans-serif";
  const nameLines = wrapCanvasText(ctx, name, 560, 2);
  let y = 248;
  for (const line of nameLines) {
    ctx.fillText(line, canvas.width / 2, y);
    y += 26;
  }

  ctx.font = "600 18px sans-serif";
  ctx.fillStyle = "#047857";
  ctx.fillText(`Available Qty: ${qty}`, 175, 318);

  ctx.fillStyle = "#1d4ed8";
  const locText = wrapCanvasText(ctx, `Loc: ${location}`, 280, 1)[0];
  ctx.fillText(locText, 445, 318);

  const safeSlug = String(spareNumber || spareId).replace(/[^\w.-]+/g, "_");
  const a = document.createElement("a");
  a.href = canvas.toDataURL("image/png");
  a.download = `spare_barcode_${spareId}_${safeSlug}.png`;
  a.click();
}

export async function downloadSparesBarcodePdf(spares, onProgress) {
  if (!Array.isArray(spares) || spares.length === 0) return;

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const marginX = 8;
  const marginY = 8;
  const gapX = 5;
  const gapY = 4;
  const cols = 2;
  const rows = 6;
  const perPage = cols * rows;

  const cellW = (pageWidth - marginX * 2 - gapX * (cols - 1)) / cols;
  const cellH = (pageHeight - marginY * 2 - gapY * (rows - 1)) / rows;

  for (let i = 0; i < spares.length; i++) {
    const spare = spares[i];
    const indexOnPage = i % perPage;
    if (i > 0 && indexOnPage === 0) {
      doc.addPage();
    }

    const col = indexOnPage % cols;
    const row = Math.floor(indexOnPage / cols);
    const x = marginX + col * (cellW + gapX);
    const y = marginY + row * (cellH + gapY);

    const spareId = spare.spare_id ?? spare.id;
    const spareNumber = spare.spare_number || "";
    const name = spare.item_name || spare.spare_name || "-";
    const qty = Number(spare.available_qty ?? spare.total_qty ?? spare.total ?? 0);
    const location = spare.location ? String(spare.location).trim() : "Not set";
    const barcodeValue = getSpareBarcodeValue(spare);
    const barcodeDataUrl = createBarcodeDataUrl(barcodeValue, {
      width: 2.6,
      height: 70,
      fontSize: 16,
      margin: 6,
    });

    // Card border
    doc.setDrawColor(180, 190, 205);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, cellW, cellH, 2, 2);

    // Header bar
    doc.setFillColor(15, 23, 42);
    doc.roundedRect(x, y, cellW, 6.8, 2, 2, "F");
    doc.rect(x, y + 3.4, cellW, 3.4, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    const headerLabel = spareNumber
      ? `ID: ${spareId} | Spare No: ${spareNumber}`
      : `SPARE ID: ${spareId}`;
    doc.text(headerLabel, x + cellW / 2, y + 4.7, {
      align: "center",
      maxWidth: cellW - 4,
    });

    // Barcode image preserving aspect ratio
    const imgProps = doc.getImageProperties(barcodeDataUrl);
    const maxW = cellW - 10;
    const maxH = 19;
    const ratio = Math.min(maxW / imgProps.width, maxH / imgProps.height);
    const bw = imgProps.width * ratio;
    const bh = imgProps.height * ratio;
    const bx = x + (cellW - bw) / 2;
    const by = y + 8.5 + (maxH - bh) / 2;
    doc.addImage(barcodeDataUrl, "PNG", bx, by, bw, bh);

    // Name
    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    const wrappedName = doc.splitTextToSize(String(name), cellW - 6).slice(0, 1);
    doc.text(wrappedName[0] || "-", x + cellW / 2, y + 32, {
      align: "center",
    });

    // Qty & Location
    doc.setFontSize(7.3);
    doc.setTextColor(4, 120, 87);
    doc.text(`Qty: ${qty}`, x + 5, y + cellH - 3.6);

    doc.setTextColor(29, 78, 216);
    const locText = doc.splitTextToSize(`Loc: ${location}`, cellW / 2 + 4)[0] || "Loc: Not set";
    doc.text(locText, x + cellW - 5, y + cellH - 3.6, { align: "right" });

    if (typeof onProgress === "function") {
      onProgress(i + 1, spares.length);
    }
  }

  doc.save(`spare_barcodes_${new Date().toISOString().slice(0, 10)}.pdf`);
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function openSparesBarcodePrintWindow(spares, onProgress) {
  if (!Array.isArray(spares) || spares.length === 0) return;

  const printWin = window.open("", "_blank", "width=1000,height=750");
  if (!printWin) {
    throw new Error("Popup blocked. Please allow popups to print barcode labels.");
  }

  printWin.document.write(
    `<!doctype html><html><head><title>Preparing Barcodes...</title></head><body style="font-family:sans-serif;padding:24px;">Generating barcode labels...</body></html>`
  );

  const cards = [];
  for (let i = 0; i < spares.length; i++) {
    const spare = spares[i];
    const spareId = spare.spare_id ?? spare.id;
    const spareNumber = spare.spare_number || "";
    const name = spare.item_name || spare.spare_name || "-";
    const qty = Number(spare.available_qty ?? spare.total_qty ?? spare.total ?? 0);
    const location = spare.location ? String(spare.location).trim() : "Not set";
    const barcodeValue = getSpareBarcodeValue(spare);
    const barcodeDataUrl = createBarcodeDataUrl(barcodeValue, {
      width: 2.2,
      height: 62,
      fontSize: 15,
      margin: 6,
    });

    cards.push(`
      <div class="label">
        <div class="label-header">${escapeHtml(
          spareNumber ? `ID: ${spareId} | Spare No: ${spareNumber}` : `SPARE ID: ${spareId}`
        )}</div>
        <div class="barcode-wrap">
          <img src="${barcodeDataUrl}" alt="Barcode ${escapeHtml(spareId)}" />
        </div>
        <div class="name">${escapeHtml(name)}</div>
        <div class="meta">
          <span class="qty">Qty: ${escapeHtml(qty)}</span>
          <span class="loc">Loc: ${escapeHtml(location)}</span>
        </div>
      </div>
    `);

    if (typeof onProgress === "function") {
      onProgress(i + 1, spares.length);
    }
  }

  printWin.document.open();
  printWin.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Spare Barcode Labels (${spares.length})</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 12px;
      font-family: Arial, Helvetica, sans-serif;
      background: #f8fafc;
      color: #0f172a;
    }
    .toolbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 12px;
      padding: 10px 14px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
    }
    .toolbar button {
      background: #0f172a;
      color: #fff;
      border: none;
      padding: 8px 16px;
      border-radius: 6px;
      cursor: pointer;
      font-size: 13px;
      font-weight: 600;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 10px;
    }
    .label {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      overflow: hidden;
      background: #fff;
      text-align: center;
      padding-bottom: 8px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .label-header {
      background: #0f172a;
      color: #fff;
      font-size: 11px;
      font-weight: 700;
      padding: 5px 8px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .barcode-wrap {
      padding: 8px 10px 4px;
      display: flex;
      justify-content: center;
      align-items: center;
    }
    .barcode-wrap img {
      max-width: 100%;
      height: 68px;
      object-fit: contain;
    }
    .name {
      font-size: 11px;
      font-weight: 700;
      padding: 0 10px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .meta {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      font-size: 10px;
      padding: 4px 10px 0;
    }
    .qty { color: #047857; font-weight: 700; }
    .loc {
      color: #1d4ed8;
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    @media print {
      @page { size: A4 portrait; margin: 8mm; }
      body { background: #fff; padding: 0; }
      .toolbar { display: none; }
      .grid { gap: 4mm; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div style="font-size:13px;font-weight:600;">Spare Barcode Labels (${spares.length})</div>
    <button onclick="window.print()">Print Barcodes</button>
  </div>
  <div class="grid">${cards.join("")}</div>
</body>
</html>`);
  printWin.document.close();
}

export const downloadSparesQrPdf = (spares, _baseUrl, onProgress) =>
  downloadSparesBarcodePdf(spares, onProgress);

export const openSparesQrPrintWindow = (spares, _baseUrl, onProgress) =>
  openSparesBarcodePrintWindow(spares, onProgress);
