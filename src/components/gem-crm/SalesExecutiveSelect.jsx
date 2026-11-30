"use client";

import { useEffect, useMemo, useState } from "react";
import SearchableSelect from "@/components/ui/SearchableSelect";

/** Searchable dropdown of active sales users (rep_list). */
export default function SalesExecutiveSelect({
  value,
  onChange,
  label = "Sales executive",
  required = false,
  disabled = false,
}) {
  const [options, setOptions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/gem-crm/support/l1-links/sales-executives", {
          credentials: "include",
        });
        const json = await res.json();
        if (!cancelled && json.success) {
          setOptions(json.data || []);
        }
      } catch {
        if (!cancelled) setOptions([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const selectOptions = useMemo(() => {
    const base = options.map((u) => ({ value: u, label: u }));
    const trimmed = String(value || "").trim();
    if (trimmed && !base.some((o) => o.value === trimmed)) {
      return [{ value: trimmed, label: `${trimmed} (saved)` }, ...base];
    }
    return base;
  }, [options, value]);

  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-slate-700">
        {label}
        {required ? " *" : ""}
      </label>
      <SearchableSelect
        options={selectOptions}
        value={value || ""}
        onChange={onChange}
        placeholder={loading ? "Loading sales team…" : "Select sales executive…"}
        searchPlaceholder="Search active sales person…"
        disabled={disabled || loading}
      />
      <p className="mt-1 text-xs text-slate-500">Active sales users from rep list — search by name.</p>
    </div>
  );
}