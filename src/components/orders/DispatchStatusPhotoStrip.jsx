"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";

function photoUrlsFromDispatchRows(rows) {
  const urls = [];
  for (const row of rows || []) {
    const parts = String(row.photos || "")
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    for (const src of parts) {
      if (!urls.includes(src)) urls.push(src);
    }
  }
  return urls.slice(0, 8);
}

/**
 * Small dispatch thumbnails under order status (list views).
 */
export default function DispatchStatusPhotoStrip({ orderId, dispatchStatus }) {
  const [urls, setUrls] = useState([]);
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState(null);

  const dispatched = Number(dispatchStatus) === 1;

  useEffect(() => {
    if (!dispatched || !orderId) {
      setUrls([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const res = await fetch(
          `/api/dispatch?order_id=${encodeURIComponent(orderId)}&scope=dispatched`,
        );
        const json = await res.json();
        if (cancelled) return;
        if (res.ok && json.data) {
          setUrls(photoUrlsFromDispatchRows(json.data));
        } else {
          setUrls([]);
        }
      } catch {
        if (!cancelled) setUrls([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [orderId, dispatched]);

  if (!dispatched) return null;
  if (!loading && urls.length === 0) return null;

  return (
    <>
      <div className="mt-1.5 flex max-w-[200px] flex-wrap justify-center gap-1">
        {loading ? (
          <span className="text-[10px] text-gray-400">Photos…</span>
        ) : (
          urls.map((src, index) => (
            <button
              key={`${src}-${index}`}
              type="button"
              title="View dispatch photo"
              onClick={() => setPreview(src)}
              className="shrink-0 overflow-hidden rounded border border-gray-200 bg-gray-50 shadow-sm transition hover:ring-2 hover:ring-blue-300"
            >
              <img
                src={src}
                alt={`Dispatch ${index + 1}`}
                className="h-9 w-9 object-cover"
                loading="lazy"
              />
            </button>
          ))
        )}
      </div>

      {preview ? (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPreview(null)}
          role="dialog"
          aria-modal="true"
        >
          <div className="relative max-h-[90vh] w-full max-w-5xl">
            <button
              type="button"
              onClick={() => setPreview(null)}
              className="absolute -top-10 right-0 rounded p-1 text-white hover:bg-white/10"
              aria-label="Close"
            >
              <X className="h-6 w-6" />
            </button>
            <img
              src={preview}
              alt="Dispatch"
              className="max-h-[85vh] w-full rounded-lg bg-white object-contain"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        </div>
      ) : null}
    </>
  );
}