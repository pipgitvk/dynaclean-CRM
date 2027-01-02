"use client";

import { useEffect, useState } from "react";
import { Image as ImageIcon, Loader2, X } from "lucide-react";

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
 * When `buttonMode` is true, renders a clickable "Photos" button that opens a lazy-loaded gallery modal.
 */
export default function DispatchStatusPhotoStrip({
  orderId,
  dispatchStatus,
  buttonMode = false,
}) {
  const [urls, setUrls] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [preview, setPreview] = useState(null);

  const dispatched = Number(dispatchStatus) === 1;

  const fetchPhotos = async () => {
    if (!dispatched || !orderId || loading) return;
    setLoading(true);
    try {
      const res = await fetch(
        `/api/dispatch?order_id=${encodeURIComponent(orderId)}&scope=dispatched`,
      );
      const json = await res.json();
      if (res.ok && json.data) {
        setUrls(photoUrlsFromDispatchRows(json.data));
      } else {
        setUrls([]);
      }
    } catch {
      setUrls([]);
    } finally {
      setLoading(false);
      setLoaded(true);
    }
  };

  useEffect(() => {
    if (buttonMode) return;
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
  }, [orderId, dispatched, buttonMode]);

  if (!dispatched) return null;

  if (buttonMode) {
    const handleOpen = (e) => {
      e.stopPropagation();
      setModalOpen(true);
      if (!loaded) fetchPhotos();
    };

    return (
      <>
        <button
          type="button"
          onClick={handleOpen}
          className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold transition hover:opacity-85 cursor-pointer"
          style={{
            borderColor: "color-mix(in srgb, var(--st-accent, #2563eb) 35%, #cbd5e1)",
            color: "var(--st-accent, #2563eb)",
            backgroundColor: "color-mix(in srgb, var(--st-accent, #2563eb) 6%, #ffffff)",
          }}
          title="View dispatch photos"
        >
          <ImageIcon className="h-3 w-3 shrink-0" />
          Photos
        </button>

        {modalOpen ? (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-[2px] p-4"
            onClick={() => {
              setModalOpen(false);
              setPreview(null);
            }}
            role="dialog"
            aria-modal="true"
          >
            <div
              className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
                <h3 className="text-sm font-extrabold text-slate-900">
                  Dispatch Photos — Order #{orderId}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setModalOpen(false);
                    setPreview(null);
                  }}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="max-h-[72vh] overflow-y-auto p-5">
                {loading ? (
                  <div className="flex items-center justify-center gap-2 py-12 text-sm font-medium text-slate-500">
                    <Loader2 className="h-5 w-5 animate-spin" />
                    Loading photos...
                  </div>
                ) : urls.length === 0 ? (
                  <div className="py-12 text-center text-sm font-medium text-slate-500">
                    No dispatch photos found.
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                    {urls.map((src, index) => (
                      <button
                        key={`${src}-${index}`}
                        type="button"
                        onClick={() => setPreview(src)}
                        className="group overflow-hidden rounded-xl border border-slate-200 bg-slate-50 shadow-2xs transition hover:border-slate-300 hover:shadow-md cursor-pointer"
                        title="Click to enlarge"
                      >
                        <img
                          src={src}
                          alt={`Dispatch ${index + 1}`}
                          className="h-32 w-full object-cover transition group-hover:scale-105"
                          loading="lazy"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : null}

        {preview ? (
          <div
            className="fixed inset-0 z-[110] flex items-center justify-center bg-black/85 p-4"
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