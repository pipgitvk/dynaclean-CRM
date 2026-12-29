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

export function buildSpareQrPayload(spareId) {
  return `CRM-SPARE:${String(spareId ?? "").trim()}`;
}

export function buildSpareQrUrl(spareId, baseUrl) {
  const origin = normalizeBaseUrl(baseUrl || getDefaultQrBaseUrl());
  return `${origin}/spare-qr/${encodeURIComponent(String(spareId))}`;
}

export async function createQrDataUrl(text, size = 320) {
  return QRCode.toDataURL(String(text || ""), {
    width: size,
    margin: 2,
    errorCorrectionLevel: "M",
    color: {
      dark: "#000000",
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

export async function downloadSingleSpareLabelPng(spare) {
  const spareId = spare.spare_id ?? spare.id;
  const qrPayload = buildSpareQrPayload(spareId);
  const name = spare.item_name || spare.spare_name || "-";
  const spareNumber = spare.spare_number || "";
  const qty = Number(spare.available_qty ?? spare.total_qty ?? spare.total ?? 0);
  const location = spare.location ? String(spare.location).trim() : "Not set";

  const qrDataUrl = await createQrDataUrl(qrPayload, 420);
  const canvas = document.createElement("canvas");
  canvas.width = 480;
  canvas.height = 610;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

  ctx.fillStyle = "#0f172a";
  ctx.fillRect(10, 10, canvas.width - 20, 56);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 24px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(
    spareNumber ? `ID: ${spareId}  |  ${spareNumber}` : `SPARE ID: ${spareId}`,
    canvas.width / 2,
    46
  );

  const img = new Image();
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = reject;
    img.src = qrDataUrl;
  });
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 70, 82, 340, 340);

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
  ctx.fillText(wrapCanvasText(ctx, `Loc: ${location}`, 420, 1)[0], canvas.width / 2, y + 48);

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
    const qrPayload = buildSpareQrPayload(spareId);
    const qrDataUrl = await createQrDataUrl(qrPayload, 320);

    doc.setDrawColor(180, 190, 205);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, cellW, cellH, 2, 2);

    doc.setFillColor(15, 23, 42);
    doc.roundedRect(x, y, cellW, 7.5, 2, 2, "F");
    doc.rect(x, y + 3.7, cellW, 3.8, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.text(
      spareNumber ? `ID: ${spareId} | ${spareNumber}` : `SPARE ID: ${spareId}`,
      x + cellW / 2,
      y + 5.1,
      { align: "center", maxWidth: cellW - 4 }
    );

    const qrSize = 36;
    doc.addImage(qrDataUrl, "PNG", x + (cellW - qrSize) / 2, y + 10, qrSize, qrSize);

    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    const wrappedName = doc.splitTextToSize(String(name), cellW - 5).slice(0, 2);
    doc.text(wrappedName, x + cellW / 2, y + 50.5, { align: "center", lineHeightFactor: 1.15 });

    doc.setFontSize(7.5);
    doc.setTextColor(4, 120, 87);
    doc.text(`Qty: ${qty}`, x + cellW / 2, y + cellH - 8.5, { align: "center" });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(29, 78, 216);
    doc.text(
      doc.splitTextToSize(`Loc: ${location}`, cellW - 5)[0] || "Loc: Not set",
      x + cellW / 2,
      y + cellH - 4.2,
      { align: "center" }
    );

    if (typeof onProgress === "function") {
      onProgress(i + 1, spares.length);
    }
  }

  doc.save(`spare_qr_${new Date().toISOString().slice(0, 10)}.pdf`);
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

  const printWin = window.open("", "_blank", "width=1050,height=780");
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
    const qrPayload = buildSpareQrPayload(spareId);
    const imgSrc = await createQrDataUrl(qrPayload, 260);

    cards.push(`
      <div class="label">
        <div class="label-header">${escapeHtml(
          spareNumber ? `ID: ${spareId} | ${spareNumber}` : `SPARE ID: ${spareId}`
        )}</div>
        <div class="code-wrap">
          <img src="${imgSrc}" alt="QR ${escapeHtml(spareId)}" />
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
      padding: 5px 8px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .code-wrap {
      padding: 8px 6px 4px;
      display: flex;
      justify-content: center;
      align-items: center;
    }
    .code-wrap img {
      width: 130px;
      height: 130px;
      image-rendering: pixelated;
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
    <div style="font-size:13px;font-weight:600;">Spare QR Labels (${spares.length})</div>
    <button onclick="window.print()">Print Labels</button>
  </div>
  <div class="grid">${cards.join("")}</div>
</body>
</html>`);
  printWin.document.close();
}
