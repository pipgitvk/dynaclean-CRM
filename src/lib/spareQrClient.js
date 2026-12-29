import QRCode from "qrcode";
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

export async function createQrDataUrl(text, size = 256) {
  return QRCode.toDataURL(text, {
    width: size,
    margin: 1,
    errorCorrectionLevel: "M",
    color: {
      dark: "#0f172a",
      light: "#ffffff",
    },
  });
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

export async function downloadSingleSpareLabelPng(spare, baseUrl) {
  const spareId = spare.spare_id ?? spare.id;
  const name = spare.item_name || spare.spare_name || "-";
  const spareNumber = spare.spare_number || "";
  const qty = Number(spare.available_qty ?? spare.total_qty ?? spare.total ?? 0);
  const location = spare.location ? String(spare.location).trim() : "Not set";
  const url = buildSpareQrUrl(spareId, baseUrl);
  const qrDataUrl = await createQrDataUrl(url, 420);

  const canvas = document.createElement("canvas");
  canvas.width = 480;
  canvas.height = 610;
  const ctx = canvas.getContext("2d");

  // Background & border
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

  // Header strip
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(10, 10, canvas.width - 20, 56);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 24px sans-serif";
  ctx.textAlign = "center";
  const headerText = spareNumber
    ? `ID: ${spareId}  |  ${spareNumber}`
    : `SPARE ID: ${spareId}`;
  ctx.fillText(headerText, canvas.width / 2, 46);

  // Draw QR code image
  const img = new Image();
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = reject;
    img.src = qrDataUrl;
  });
  ctx.drawImage(img, 70, 82, 340, 340);

  // Text details
  ctx.textAlign = "center";
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 22px sans-serif";
  const nameLines = wrapCanvasText(ctx, name, 420, 2);
  let y = 458;
  for (const line of nameLines) {
    ctx.fillText(line, canvas.width / 2, y);
    y += 28;
  }

  ctx.font = "600 18px sans-serif";
  ctx.fillStyle = "#047857";
  ctx.fillText(`Available Qty: ${qty}`, canvas.width / 2, y + 18);

  ctx.fillStyle = "#1d4ed8";
  const locLines = wrapCanvasText(ctx, `Location: ${location}`, 420, 1);
  ctx.fillText(locLines[0], canvas.width / 2, y + 48);

  const safeSlug = String(spareNumber || spareId).replace(/[^\w.-]+/g, "_");
  const a = document.createElement("a");
  a.href = canvas.toDataURL("image/png");
  a.download = `spare_qr_${spareId}_${safeSlug}.png`;
  a.click();
}

export async function downloadSparesQrPdf(spares, baseUrl, onProgress) {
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
  const gapX = 4;
  const gapY = 4;
  const cols = 3;
  const rows = 4;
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
    const qrUrl = buildSpareQrUrl(spareId, baseUrl);
    const qrDataUrl = await createQrDataUrl(qrUrl, 240);

    // Card border
    doc.setDrawColor(180, 190, 205);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, cellW, cellH, 2, 2);

    // Header bar
    doc.setFillColor(15, 23, 42);
    doc.roundedRect(x, y, cellW, 8, 2, 2, "F");
    doc.rect(x, y + 4, cellW, 4, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    const headerLabel = spareNumber
      ? `ID: ${spareId} | ${spareNumber}`
      : `SPARE ID: ${spareId}`;
    doc.text(headerLabel, x + cellW / 2, y + 5.4, {
      align: "center",
      maxWidth: cellW - 4,
    });

    // QR Code
    const qrSize = 36;
    const qrX = x + (cellW - qrSize) / 2;
    const qrY = y + 10.5;
    doc.addImage(qrDataUrl, "PNG", qrX, qrY, qrSize, qrSize);

    // Name
    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    const wrappedName = doc.splitTextToSize(String(name), cellW - 5).slice(0, 2);
    doc.text(wrappedName, x + cellW / 2, qrY + qrSize + 4.5, {
      align: "center",
      lineHeightFactor: 1.15,
    });

    // Qty & Location
    const bottomY = y + cellH - 8.5;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(4, 120, 87);
    doc.text(`Qty: ${qty}`, x + cellW / 2, bottomY, {
      align: "center",
      maxWidth: cellW - 4,
    });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(29, 78, 216);
    const locText = doc.splitTextToSize(`Loc: ${location}`, cellW - 5)[0] || "Loc: Not set";
    doc.text(locText, x + cellW / 2, bottomY + 4.3, {
      align: "center",
    });

    if (typeof onProgress === "function") {
      onProgress(i + 1, spares.length);
    }
  }

  doc.save(`spare_qr_labels_${new Date().toISOString().slice(0, 10)}.pdf`);
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function openSparesQrPrintWindow(spares, baseUrl, onProgress) {
  if (!Array.isArray(spares) || spares.length === 0) return;

  const printWin = window.open("", "_blank", "width=1000,height=750");
  if (!printWin) {
    throw new Error("Popup blocked. Please allow popups to print QR labels.");
  }

  printWin.document.write(
    `<!doctype html><html><head><title>Preparing QR Labels...</title></head><body style="font-family:sans-serif;padding:24px;">Generating QR labels...</body></html>`
  );

  const cards = [];
  for (let i = 0; i < spares.length; i++) {
    const spare = spares[i];
    const spareId = spare.spare_id ?? spare.id;
    const spareNumber = spare.spare_number || "";
    const name = spare.item_name || spare.spare_name || "-";
    const qty = Number(spare.available_qty ?? spare.total_qty ?? spare.total ?? 0);
    const location = spare.location ? String(spare.location).trim() : "Not set";
    const qrUrl = buildSpareQrUrl(spareId, baseUrl);
    const qrDataUrl = await createQrDataUrl(qrUrl, 220);

    cards.push(`
      <div class="label">
        <div class="label-header">${escapeHtml(
          spareNumber ? `ID: ${spareId} | ${spareNumber}` : `SPARE ID: ${spareId}`
        )}</div>
        <div class="qr-wrap">
          <img src="${qrDataUrl}" alt="QR ${escapeHtml(spareId)}" />
        </div>
        <div class="name">${escapeHtml(name)}</div>
        <div class="meta qty">Qty: ${escapeHtml(qty)}</div>
        <div class="meta loc">Loc: ${escapeHtml(location)}</div>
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
  <title>Spare QR Labels (${spares.length})</title>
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
      grid-template-columns: repeat(3, 1fr);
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
      padding: 5px 6px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .qr-wrap {
      padding: 8px 8px 4px;
    }
    .qr-wrap img {
      width: 125px;
      height: 125px;
      display: block;
      margin: 0 auto;
    }
    .name {
      font-size: 11px;
      font-weight: 700;
      padding: 0 8px;
      line-height: 1.25;
      min-height: 28px;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .meta {
      font-size: 10px;
      padding: 0 8px;
      margin-top: 2px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .qty { color: #047857; font-weight: 700; }
    .loc { color: #1d4ed8; font-weight: 600; }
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
    <div style="font-size:13px;font-weight:600;">Spare QR Labels (${spares.length})</div>
    <button onclick="window.print()">Print Labels</button>
  </div>
  <div class="grid">${cards.join("")}</div>
</body>
</html>`);
  printWin.document.close();
}
