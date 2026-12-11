import jsPDF from "jspdf";
import html2canvas from "html2canvas";

const DOC_WIDTH_PX = 900;

async function imagesToBase64(root) {
  await Promise.all(
    Array.from(root.querySelectorAll("img")).map(async (img) => {
      const src = img.currentSrc || img.src;
      if (!src || src.startsWith("data:")) return;
      try {
        const res = await fetch(src, { mode: "cors", cache: "force-cache" });
        if (!res.ok) return;
        const blob = await res.blob();
        const base64 = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result);
          reader.onerror = reject;
          reader.readAsDataURL(blob);
        });
        img.src = base64;
        img.removeAttribute("srcset");
      } catch {
        /* ignore */
      }
    }),
  );
}

function mountInIsolatedIframe(element) {
  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.cssText = `position:fixed;left:-15000px;top:0;width:${DOC_WIDTH_PX + 40}px;height:4000px;border:0;visibility:hidden;`;
  document.body.appendChild(iframe);
  const idoc = iframe.contentDocument;
  idoc.open();
  idoc.write(
    '<!DOCTYPE html><html><head><meta charset="utf-8"></head><body style="margin:0;padding:0;background:#fff;"></body></html>',
  );
  idoc.close();
  idoc.body.appendChild(element);
  return iframe;
}

/**
 * Renders credit-note markup (embedded .cn-doc CSS) to portrait A4 PDF.
 * @param {HTMLElement} sourceEl `.cn-doc` root
 */
export async function captureCreditNoteElementAsPdf(sourceEl) {
  if (!sourceEl) throw new Error("Document element not found");

  const cloned = sourceEl.cloneNode(true);
  cloned.style.width = `${DOC_WIDTH_PX}px`;
  cloned.style.maxWidth = `${DOC_WIDTH_PX}px`;

  const iframe = mountInIsolatedIframe(cloned);
  let canvas;

  try {
    await new Promise((r) => setTimeout(r, 150));
    await imagesToBase64(cloned);
    await new Promise((r) => setTimeout(r, 100));

    const captureWidth = cloned.scrollWidth || DOC_WIDTH_PX;
    const captureHeight = Math.max(cloned.scrollHeight, cloned.offsetHeight, 1);

    canvas = await html2canvas(cloned, {
      scale: 2,
      useCORS: true,
      allowTaint: true,
      foreignObjectRendering: false,
      backgroundColor: "#ffffff",
      logging: false,
      width: captureWidth,
      height: captureHeight,
      windowWidth: captureWidth,
      windowHeight: captureHeight,
    });
  } finally {
    document.body.removeChild(iframe);
  }

  const imgData = canvas.toDataURL("image/jpeg", 0.92);
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const margin = 8;
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const contentW = pageW - margin * 2;
  const imgH = (canvas.height * contentW) / canvas.width;

  let heightLeft = imgH;
  let y = margin;

  pdf.addImage(imgData, "JPEG", margin, y, contentW, imgH);
  heightLeft -= pageH - margin * 2;

  while (heightLeft > 0) {
    pdf.addPage();
    y = margin - (imgH - heightLeft);
    pdf.addImage(imgData, "JPEG", margin, y, contentW, imgH);
    heightLeft -= pageH - margin * 2;
  }

  return pdf;
}