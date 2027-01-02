"use client";

import { PlayCircle } from "lucide-react";

export default function WorkingVideoPage() {
  return (
    <div className="flex min-h-[65vh] w-full items-center justify-center p-4">
      <div
        className="w-full max-w-md rounded-2xl border p-8 text-center shadow-sm"
        style={{
          backgroundColor: "color-mix(in srgb, var(--st-accent) 9%, #ffffff)",
          borderColor: "color-mix(in srgb, var(--st-accent) 20%, #e2e8f0)",
        }}
      >
        <div
          className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl text-white shadow-sm"
          style={{ backgroundColor: "var(--st-accent)" }}
        >
          <PlayCircle size={28} />
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          Working Video
        </h1>
        <p className="mt-2 text-sm font-semibold text-slate-600">
          Coming Soon
        </p>
      </div>
    </div>
  );
}
