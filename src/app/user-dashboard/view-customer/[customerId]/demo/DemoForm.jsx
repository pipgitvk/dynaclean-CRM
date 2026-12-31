"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { ChevronDown, Search, X } from "lucide-react";
import SearchableProductField from "@/components/customer/SearchableProductField";

function ProductSearchSelect({
  label,
  placeholder,
  value,
  products,
  loading,
  error,
  displayMode = "name", // "name" | "code"
  onInputChange,
  onSelect,
  onClear,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.item_name.toLowerCase().includes(q) ||
        p.item_code.toLowerCase().includes(q) ||
        p.product_number.toLowerCase().includes(q)
    );
  }, [products, query]);

  const inputValue = open && query !== "" ? query : value || "";

  return (
    <div ref={containerRef} className="relative">
      <label className="block font-semibold mb-1 text-gray-700 text-lg">
        {label}
      </label>
      <div className="relative">
        <input
          type="text"
          value={inputValue}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(e) => {
            const nextVal = e.target.value;
            setQuery(nextVal);
            onInputChange(nextVal);
            if (!open) setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOpen(false);
              setQuery("");
            }
          }}
          placeholder={loading ? "Loading products..." : placeholder}
          autoComplete="off"
          className="w-full p-4 pr-16 border border-gray-300 rounded-md text-base focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white"
        />
        <div className="absolute inset-y-0 right-0 flex items-center pr-3 gap-1">
          {(value || query) && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                onClear();
                setOpen(false);
              }}
              aria-label={`Clear ${label}`}
              className="p-1 text-gray-400 hover:text-gray-700 rounded cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            aria-label={`Toggle ${label} options`}
            className="p-1 text-gray-400 hover:text-gray-700 rounded cursor-pointer"
          >
            <ChevronDown
              className={`w-5 h-5 transition-transform ${open ? "rotate-180" : ""}`}
            />
          </button>
        </div>
      </div>

      {open && (
        <div className="absolute z-30 mt-1 w-full bg-white border border-gray-200 rounded-md shadow-lg max-h-64 overflow-y-auto">
          <div className="sticky top-0 bg-gray-50 px-3 py-2 border-b border-gray-100 flex items-center gap-2 text-xs text-gray-500">
            <Search className="w-3.5 h-3.5 shrink-0" />
            <span>
              {loading
                ? "Loading products..."
                : error
                  ? "Failed to load products"
                  : `${filtered.length} product${filtered.length === 1 ? "" : "s"} found`}
            </span>
          </div>

          {loading ? (
            <div className="px-4 py-3 text-sm text-gray-500">
              Loading products...
            </div>
          ) : error ? (
            <div className="px-4 py-3 text-sm text-red-600">{error}</div>
          ) : filtered.length === 0 ? (
            <div className="px-4 py-3 text-sm text-gray-500">
              No products found
            </div>
          ) : (
            <ul className="divide-y divide-gray-100">
              {filtered.map((product) => {
                const isSelected =
                  displayMode === "code"
                    ? value === product.item_code
                    : value === product.item_name;
                return (
                  <li key={`${product.id}-${product.item_code}`}>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        onSelect(product);
                        setQuery("");
                        setOpen(false);
                      }}
                      className={`w-full text-left px-4 py-2.5 hover:bg-blue-50 transition-colors cursor-pointer ${
                        isSelected ? "bg-blue-50" : ""
                      }`}
                    >
                      {displayMode === "code" ? (
                        <>
                          <div className="text-sm font-semibold text-gray-900">
                            {product.item_code || "-"}
                          </div>
                          <div className="text-xs text-gray-600 truncate">
                            {product.item_name || "-"}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="text-sm font-semibold text-gray-900 truncate">
                            {product.item_name || "-"}
                          </div>
                          <div className="text-xs text-gray-600">
                            Model: {product.item_code || "-"}
                          </div>
                        </>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export default function DemoForm({
  customerId,
  customerName,
  dashboardBase = "user-dashboard",
}) {
  const router = useRouter();
  const [products, setProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productsError, setProductsError] = useState("");
  const [selectedModels, setSelectedModels] = useState("");

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { isSubmitting },
  } = useForm({
    defaultValues: {
      demo_address: "",
      demo_date_time: "",
      machine1: "",
      model1: "",
      machine2: "",
      model2: "",
      machine3: "",
      model3: "",
    },
  });

  useEffect(() => {
    let active = true;
    const loadProducts = async () => {
      try {
        setLoadingProducts(true);
        setProductsError("");
        const res = await fetch("/api/products/list");
        if (!res.ok) throw new Error("Failed to load products");
        const data = await res.json();
        const normalized = (Array.isArray(data) ? data : [])
          .map((item) => ({
            id: item.id,
            item_code: String(item.item_code ?? "").trim(),
            item_name: String(item.item_name ?? "").trim(),
            product_number: String(item.product_number ?? "").trim(),
          }))
          .filter((item) => item.item_name || item.item_code)
          .sort((a, b) => a.item_name.localeCompare(b.item_name));

        if (active) setProducts(normalized);
      } catch (err) {
        console.error("Failed to fetch products:", err);
        if (active) setProductsError("Could not load products list");
      } finally {
        if (active) setLoadingProducts(false);
      }
    };

    loadProducts();
    return () => {
      active = false;
    };
  }, []);

  const handleSelectProduct = (n, product) => {
    setValue(`machine${n}`, product.item_name, { shouldDirty: true });
    setValue(`model${n}`, product.item_code, { shouldDirty: true });
  };

  const handleClearProduct = (n) => {
    setValue(`machine${n}`, "", { shouldDirty: true });
    setValue(`model${n}`, "", { shouldDirty: true });
  };

  const onSubmit = async (data) => {
    let payloadData = { ...data };

    if (dashboardBase === "sales-dashboard") {
      const codes = String(selectedModels || "")
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean);

      const nameByCode = new Map(
        products.map((p) => [
          String(p.item_code || "").toLowerCase(),
          p.item_name || "",
        ])
      );

      const m1Code = codes[0] || "";
      const m2Code = codes[1] || "";
      const m3Codes = codes.slice(2);

      payloadData = {
        ...data,
        model1: m1Code,
        machine1: m1Code ? nameByCode.get(m1Code.toLowerCase()) || "" : "",
        model2: m2Code,
        machine2: m2Code ? nameByCode.get(m2Code.toLowerCase()) || "" : "",
        model3: m3Codes.join(", "),
        machine3: m3Codes
          .map((c) => nameByCode.get(c.toLowerCase()) || "")
          .filter(Boolean)
          .join(", "),
      };
    }

    try {
      const res = await fetch("/api/demo-registration", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customerId, ...payloadData }),
      });
      if (res.ok) {
        toast.success("✅ Registration submitted");
        router.push(`/${dashboardBase}/view-customer/${customerId}`);
      } else {
        toast.error("❌ Submission failed");
      }
    } catch {
      toast.error("⚠️ Network error");
    }
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="space-y-6 text-gray-800 text-lg"
    >
      {/* Demo Address */}
      <div>
        <label className="block font-semibold mb-1 text-gray-700 text-lg">
          Demonstration Address
        </label>
        {dashboardBase === "sales-dashboard" ? (
          <select
            {...register("demo_address", { required: true })}
            defaultValue=""
            className="w-full p-4 border border-gray-300 rounded-md text-base bg-white"
          >
            <option value="" disabled>
              Select Location
            </option>
            <option value="Tamilnadu Office">Tamilnadu Office</option>
            <option value="Tamilnadu Factory">Tamilnadu Factory</option>
            <option value="Delhi Office">Delhi Office</option>
            <option value="Delhi Factory">Delhi Factory</option>
          </select>
        ) : (
          <textarea
            {...register("demo_address", { required: true })}
            className="w-full h-24 p-4 border border-gray-300 rounded-md text-base"
            placeholder="Enter full address for the demo"
          />
        )}
      </div>

      {/* Date & Time */}
      <div>
        <label className="block font-semibold mb-1 text-gray-700 text-lg">
          Demonstration Date & Time
        </label>
        <input
          type="datetime-local"
          {...register("demo_date_time", { required: true })}
          className="w-full p-4 border border-gray-300 rounded-md text-base"
        />
      </div>

      {/* Machine & Model Searchable Product Selects */}
      {dashboardBase === "sales-dashboard" ? (
        <div>
          <label className="block font-semibold mb-1 text-gray-700 text-lg">
            Model
          </label>
          <SearchableProductField
            value={selectedModels}
            onChange={setSelectedModels}
            multiple
            valueKey="code"
            placeholder="Search and select models"
          />
        </div>
      ) : (
        [1, 2, 3].map((n) => (
          <div key={n} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input type="hidden" {...register(`machine${n}`)} />
            <input type="hidden" {...register(`model${n}`)} />

            <ProductSearchSelect
              label={`Machine Name ${n}`}
              placeholder={`Search machine name ${n}`}
              value={watch(`machine${n}`)}
              products={products}
              loading={loadingProducts}
              error={productsError}
              displayMode="name"
              onInputChange={(val) =>
                setValue(`machine${n}`, val, { shouldDirty: true })
              }
              onSelect={(product) => handleSelectProduct(n, product)}
              onClear={() => handleClearProduct(n)}
            />

            <ProductSearchSelect
              label={`Model ${n}`}
              placeholder={`Search model ${n}`}
              value={watch(`model${n}`)}
              products={products}
              loading={loadingProducts}
              error={productsError}
              displayMode="code"
              onInputChange={(val) =>
                setValue(`model${n}`, val, { shouldDirty: true })
              }
              onSelect={(product) => handleSelectProduct(n, product)}
              onClear={() => handleClearProduct(n)}
            />
          </div>
        ))
      )}

      {/* Submit Button */}
      <div className="pt-4">
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full py-3 text-lg bg-green-600 text-white font-semibold rounded-md hover:bg-green-700 disabled:opacity-50 cursor-pointer"
        >
          {isSubmitting ? "Submitting..." : "Save Registration"}
        </button>
      </div>
    </form>
  );
}
