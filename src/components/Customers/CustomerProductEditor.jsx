"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { Loader2, Pencil, Save, X } from "lucide-react";
import SearchableProductField from "@/components/customer/SearchableProductField";

export default function CustomerProductEditor({
  customerId,
  initialProducts = "",
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [products, setProducts] = useState(String(initialProducts || "").trim());
  const [loading, setLoading] = useState(false);

  const handleSave = async () => {
    const cleaned = String(products || "").trim();
    if (!cleaned) {
      toast.error("Please select at least one product.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/customer/update-products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId,
          products_interest: cleaned,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        toast.error(data?.error || "Failed to update products.");
        return;
      }

      setProducts(data.products_interest || cleaned);
      setEditing(false);
      toast.success("Product interested updated!");
      router.refresh();
    } catch {
      toast.error("Network error while updating products.");
    } finally {
      setLoading(false);
    }
  };

  if (!editing) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-gray-800 break-words">
          {products || "-"}
        </span>
        <button
          type="button"
          onClick={() => setEditing(true)}
          title="Edit Product Interested"
          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
        >
          <Pencil className="h-3 w-3" />
          Edit
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <SearchableProductField
        value={products}
        onChange={setProducts}
        multiple
        valueKey="code"
        placeholder="Search and select products"
      />
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleSave}
          disabled={loading}
          className="sales-theme-btn inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-semibold transition disabled:opacity-60 cursor-pointer whitespace-nowrap"
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Save className="h-3.5 w-3.5" />
          )}
          {loading ? "Saving..." : "Save"}
        </button>
        <button
          type="button"
          onClick={() => {
            setProducts(String(initialProducts || "").trim());
            setEditing(false);
          }}
          disabled={loading}
          aria-label="Cancel product edit"
          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-800 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
          Cancel
        </button>
      </div>
    </div>
  );
}
