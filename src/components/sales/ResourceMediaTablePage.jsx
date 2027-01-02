"use client";

import { useEffect, useState } from "react";
import Image from "next/image";

function normalizeImg(src) {
  if (!src || typeof src !== "string") return null;
  const trimmed = src.trim();
  if (!trimmed) return null;
  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("data:")
  )
    return encodeURI(trimmed);
  const path = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  let base = "https://app.dynacleanindustries.com";
  if (typeof window !== "undefined") {
    const origin = window.location.origin || "";
    if (/localhost|127\.0\.0\.1/.test(origin)) {
      base = origin;
    }
  }
  return encodeURI(`${base}${path}`);
}

function normalizeDocLink(url) {
  if (!url || typeof url !== "string") return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://"))
    return trimmed;
  if (trimmed.startsWith("/product_documents/")) {
    const p = encodeURIComponent(trimmed);
    return `/api/files/product-documents?path=${p}`;
  }
  return trimmed;
}

const OUTLINE_BTN_CLASS =
  "inline-flex items-center justify-center rounded-lg border px-4 py-1.5 text-xs font-bold transition whitespace-nowrap hover:opacity-90";

const outlineBtnStyle = {
  borderColor: "var(--st-accent)",
  color: "var(--st-accent)",
  backgroundColor: "#ffffff",
};

export default function ResourceMediaTablePage({
  title,
  showVideo = false,
  showManual = false,
  showCatalogue = false,
}) {
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [loading, setLoading] = useState(false);

  const load = async (opts = {}) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      const qs = opts.q ?? q;
      const cat = opts.category ?? category;
      if (qs) params.set("q", qs);
      if (cat) params.set("category", cat);

      const res = await fetch(
        `/api/installation-videos/with-video?${params.toString()}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      setItems(data.items || []);
      setCategories(data.categories || []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const extraCols =
    (showVideo ? 1 : 0) + (showManual ? 1 : 0) + (showCatalogue ? 1 : 0);
  const totalCols = 4 + extraCols;

  return (
    <div className="w-full space-y-4">
      {/* Top unified theme header + filter card */}
      <section
        className="rounded-2xl border p-4 sm:p-5 shadow-xs space-y-3"
        style={{
          backgroundColor: "color-mix(in srgb, var(--st-accent) 9%, #ffffff)",
          borderColor: "color-mix(in srgb, var(--st-accent) 20%, #e2e8f0)",
        }}
      >
        <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
          {title}
        </h1>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <label className="text-xs font-bold text-slate-700">Search</label>
            <input
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-slate-300 focus:ring-2 focus:ring-slate-200/70"
              placeholder="Name / Model / Spec"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) =>
                e.key === "Enter" && load({ q: e.currentTarget.value })
              }
            />
          </div>

          <div className="flex w-full flex-col gap-1 sm:w-48">
            <label className="text-xs font-bold text-slate-700">Category</label>
            <select
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 outline-none focus:border-slate-300"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                load({ category: e.target.value });
              }}
            >
              <option value="">All</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => load()}
              className="sales-theme-btn h-10 rounded-lg px-4 text-sm font-bold shadow-xs transition"
            >
              Filter
            </button>
            <button
              type="button"
              onClick={() => {
                setQ("");
                setCategory("");
                load({ q: "", category: "" });
              }}
              className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
            >
              Reset
            </button>
          </div>
        </div>
      </section>

      {/* Mobile: card layout */}
      <div className="md:hidden">
        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Loading...
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            No products found
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {items.map((p) => {
              const img = normalizeImg(p.product_image);
              return (
                <div
                  key={p.id}
                  className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs"
                >
                  <div className="flex justify-center">
                    {img ? (
                      <Image
                        unoptimized
                        src={img}
                        alt={p.item_name}
                        width={360}
                        height={240}
                        className="h-[170px] w-full rounded-xl border border-slate-100 bg-slate-50 object-contain"
                      />
                    ) : (
                      <div className="flex h-[170px] w-full items-center justify-center rounded-xl border border-slate-100 bg-slate-50 text-xs font-medium text-slate-400">
                        Image
                      </div>
                    )}
                  </div>
                  <div className="space-y-1 text-sm">
                    <div className="font-bold text-slate-900">
                      {p.item_name}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className="inline-block rounded-md px-2 py-0.5 font-bold"
                        style={{
                          backgroundColor:
                            "color-mix(in srgb, var(--st-accent) 10%, #ffffff)",
                          color: "var(--st-accent)",
                        }}
                      >
                        {p.item_code}
                      </span>
                    </div>
                    <details className="pt-1">
                      <summary
                        className="cursor-pointer text-xs font-bold"
                        style={{ color: "var(--st-accent)" }}
                      >
                        Specification
                      </summary>
                      <div className="mt-1 whitespace-pre-wrap break-words text-xs text-slate-700">
                        {p.specification}
                      </div>
                    </details>
                  </div>
                  <div className="grid grid-cols-1 gap-2 pt-1">
                    {showVideo &&
                      (p.installation_video_link ? (
                        <a
                          href={p.installation_video_link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`${OUTLINE_BTN_CLASS} w-full py-2`}
                          style={outlineBtnStyle}
                        >
                          Open Video
                        </a>
                      ) : (
                        <button
                          disabled
                          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-400"
                        >
                          No video
                        </button>
                      ))}
                    {showManual &&
                      (p.user_manual_link ? (
                        <a
                          href={normalizeDocLink(p.user_manual_link)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`${OUTLINE_BTN_CLASS} w-full py-2`}
                          style={outlineBtnStyle}
                        >
                          Open Manual
                        </a>
                      ) : (
                        <button
                          disabled
                          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-400"
                        >
                          No manual
                        </button>
                      ))}
                    {showCatalogue &&
                      (p.catalogue_link ? (
                        <a
                          href={normalizeDocLink(p.catalogue_link)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`${OUTLINE_BTN_CLASS} w-full py-2`}
                          style={outlineBtnStyle}
                        >
                          Open Catalogue
                        </a>
                      ) : (
                        <button
                          disabled
                          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-400"
                        >
                          No catalogue
                        </button>
                      ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Desktop: clean white rounded table card */}
      <div className="hidden md:block overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-xs">
        <table className="min-w-[820px] w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200/80 bg-slate-50/70 text-left text-xs font-bold text-slate-600">
              <th className="px-4 py-3.5 w-24">Image</th>
              <th className="px-4 py-3.5 min-w-[210px]">Product Name</th>
              <th className="px-4 py-3.5 whitespace-nowrap">Model No</th>
              <th className="px-4 py-3.5">Specification</th>
              {showVideo && (
                <th className="px-4 py-3.5 text-center whitespace-nowrap">
                  Installation Video
                </th>
              )}
              {showManual && (
                <th className="px-4 py-3.5 text-center whitespace-nowrap">
                  User Manual
                </th>
              )}
              {showCatalogue && (
                <th className="px-4 py-3.5 text-center whitespace-nowrap">
                  Catalogue
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td
                  colSpan={totalCols}
                  className="p-10 text-center text-sm text-slate-500"
                >
                  Loading...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td
                  colSpan={totalCols}
                  className="p-10 text-center text-sm text-slate-500"
                >
                  No products found
                </td>
              </tr>
            ) : (
              items.map((p) => {
                const img = normalizeImg(p.product_image);
                return (
                  <tr
                    key={p.id}
                    className="transition hover:bg-slate-50/60"
                  >
                    <td className="px-4 py-3.5">
                      <div className="group relative inline-block">
                        {img ? (
                          <Image
                            unoptimized
                            src={img}
                            alt={p.item_name}
                            width={56}
                            height={56}
                            className="h-14 w-14 rounded-xl border border-slate-100 bg-slate-50 object-contain p-1"
                          />
                        ) : (
                          <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-slate-100 bg-slate-100/80 text-[11px] font-medium text-slate-500">
                            Image
                          </div>
                        )}
                        {img && (
                          <div className="absolute -left-1 top-16 z-20 hidden rounded-xl border border-slate-200 bg-white p-2 shadow-xl group-hover:block">
                            <Image
                              unoptimized
                              src={img}
                              alt={p.item_name}
                              width={280}
                              height={280}
                              className="object-contain"
                            />
                          </div>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 font-bold text-slate-900">
                      {p.item_name}
                    </td>

                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span
                        className="inline-block rounded-md px-2.5 py-1 text-xs font-bold"
                        style={{
                          backgroundColor:
                            "color-mix(in srgb, var(--st-accent) 10%, #ffffff)",
                          color: "var(--st-accent)",
                        }}
                      >
                        {p.item_code}
                      </span>
                    </td>

                    <td className="px-4 py-3.5 max-w-[440px]">
                      <div className="group relative">
                        <div className="line-clamp-2 text-xs leading-relaxed text-slate-600">
                          {p.specification || "-"}
                        </div>
                        {p.specification ? (
                          <div className="absolute left-0 top-full z-20 mt-1 hidden max-h-[60vh] w-[460px] overflow-auto rounded-xl border border-slate-200 bg-white p-3.5 text-xs leading-relaxed text-slate-800 shadow-xl group-hover:block">
                            {p.specification}
                          </div>
                        ) : null}
                      </div>
                    </td>

                    {showVideo && (
                      <td className="px-4 py-3.5 text-center whitespace-nowrap">
                        {p.installation_video_link ? (
                          <a
                            href={p.installation_video_link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={OUTLINE_BTN_CLASS}
                            style={outlineBtnStyle}
                          >
                            Open Video
                          </a>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                    )}

                    {showManual && (
                      <td className="px-4 py-3.5 text-center whitespace-nowrap">
                        {p.user_manual_link ? (
                          <a
                            href={normalizeDocLink(p.user_manual_link)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={OUTLINE_BTN_CLASS}
                            style={outlineBtnStyle}
                          >
                            Manual
                          </a>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                    )}

                    {showCatalogue && (
                      <td className="px-4 py-3.5 text-center whitespace-nowrap">
                        {p.catalogue_link ? (
                          <a
                            href={normalizeDocLink(p.catalogue_link)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={OUTLINE_BTN_CLASS}
                            style={outlineBtnStyle}
                          >
                            Catalogue
                          </a>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
