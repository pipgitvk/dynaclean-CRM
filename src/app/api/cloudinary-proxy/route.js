import { NextResponse } from "next/server";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const url = searchParams.get("url");

    if (!url) {
      return NextResponse.json({ error: "Missing url parameter" }, { status: 400 });
    }

    // Only allow Cloudinary URLs
    if (!url.includes("res.cloudinary.com")) {
      return NextResponse.json({ error: "Only Cloudinary URLs are allowed" }, { status: 400 });
    }

    // Decode the URL in case it's double-encoded
    const decodedUrl = decodeURIComponent(url);

    // Try fetching the file directly from Cloudinary
    // Cloudinary public files don't need auth — 401 usually means wrong resource_type in URL
    // Try the original URL first, then swap resource type if needed
    const urlsToTry = [decodedUrl];

    // If it's a PDF served under /image/upload/, also try /raw/upload/
    if (decodedUrl.includes("/image/upload/") && decodedUrl.toLowerCase().endsWith(".pdf")) {
      urlsToTry.push(decodedUrl.replace("/image/upload/", "/raw/upload/"));
    }
    // If it's under /raw/upload/, also try /image/upload/
    if (decodedUrl.includes("/raw/upload/")) {
      urlsToTry.push(decodedUrl.replace("/raw/upload/", "/image/upload/"));
    }

    let response = null;
    for (const tryUrl of urlsToTry) {
      try {
        response = await fetch(tryUrl, {
          headers: {
            "User-Agent": "Mozilla/5.0 (compatible; DynacleanCRM/1.0)",
          },
        });
        if (response.ok) break;
        console.log(`[cloudinary-proxy] ${tryUrl} → ${response.status}`);
      } catch (err) {
        console.log(`[cloudinary-proxy] fetch failed for ${tryUrl}:`, err.message);
      }
    }

    if (!response || !response.ok) {
      const status = response?.status || 502;
      console.error(`[cloudinary-proxy] All URLs failed. Last status: ${status}`);
      return NextResponse.json(
        { error: `Failed to fetch file: ${status}` },
        { status }
      );
    }

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const hintedName = String(searchParams.get("filename") || "")
      .replace(/[\r\n"]/g, "")
      .slice(0, 180);
    const urlName = decodedUrl.split("/").pop().split("?")[0] || "file";
    let filename = hintedName || urlName;

    const isPdfBytes =
      buffer.length >= 4 && buffer.subarray(0, 4).toString("utf8") === "%PDF";
    const isPngBytes =
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47;
    const isJpegBytes =
      buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;

    let ext = (filename.includes(".") ? filename.split(".").pop() : urlName.split(".").pop() || "")
      .toLowerCase()
      .replace(/\?.*$/, "");

    if (!ext && isPdfBytes) ext = "pdf";
    else if (!ext && isPngBytes) ext = "png";
    else if (!ext && isJpegBytes) ext = "jpg";

    if (ext && !filename.toLowerCase().endsWith(`.${ext}`)) {
      filename = `${filename.replace(/\.[^./]+$/, "")}.${ext}`;
    }

    // Raw Cloudinary PDFs are served as octet-stream and force a download.
    // Use the original filename so the browser opens them inline.
    let contentType = response.headers.get("content-type") || "application/octet-stream";
    if (ext === "pdf" || isPdfBytes) contentType = "application/pdf";
    else if (ext === "jpg" || ext === "jpeg" || isJpegBytes) contentType = "image/jpeg";
    else if (ext === "png" || isPngBytes) contentType = "image/png";
    else if (ext === "gif") contentType = "image/gif";
    else if (ext === "webp") contentType = "image/webp";

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `inline; filename="${filename}"`,
        "Cache-Control": "public, max-age=86400",
        "Access-Control-Allow-Origin": "*",
      },
    });
  } catch (err) {
    console.error("[cloudinary-proxy] Unexpected error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
