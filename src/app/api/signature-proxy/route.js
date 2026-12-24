import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import path from "path";

function safeSignatureFilename(raw) {
  const name = String(raw ?? "").trim();
  if (!name || name.includes("..") || name.includes("/") || name.includes("\\")) {
    return null;
  }
  return name;
}

async function fileToDataUrl(filePath) {
  const buffer = await readFile(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const contentType =
    ext === ".jpg" || ext === ".jpeg"
      ? "image/jpeg"
      : ext === ".webp"
        ? "image/webp"
        : "image/png";
  return `data:${contentType};base64,${buffer.toString("base64")}`;
}

// Proxy signature images (local public/signatures, then remote) as data URLs for PDF export
export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const filename = safeSignatureFilename(searchParams.get("filename"));

    if (!filename) {
      return NextResponse.json(
        { error: "Missing or invalid filename" },
        { status: 400 }
      );
    }

    const localPath = path.join(process.cwd(), "public", "signatures", filename);
    try {
      const dataUrl = await fileToDataUrl(localPath);
      return NextResponse.json({ dataUrl });
    } catch {
      /* try remote */
    }

    const remoteUrls = [
      `https://app.dynacleanindustries.com/signatures/${encodeURIComponent(filename)}`,
      `https://service.dynacleanindustries.com/signatures/${encodeURIComponent(filename)}`,
    ];

    for (const remoteUrl of remoteUrls) {
      try {
        const response = await fetch(remoteUrl);
        if (!response.ok) continue;
        const arrayBuffer = await response.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        const contentType = response.headers.get("content-type") || "image/png";
        const base64 = buffer.toString("base64");
        return NextResponse.json({
          dataUrl: `data:${contentType};base64,${base64}`,
        });
      } catch {
        /* next origin */
      }
    }

    return NextResponse.json({ error: "Signature file not found" }, { status: 404 });
  } catch (err) {
    console.error("[signature-proxy] Error:", err);
    return NextResponse.json(
      { error: "Failed to fetch signature" },
      { status: 500 }
    );
  }
}
