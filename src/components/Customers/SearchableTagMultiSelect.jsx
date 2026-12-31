"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { ChevronDown, Search, Check, X } from "lucide-react";

export default function SearchableTagMultiSelect({
  options = [],
  selected = [],
  isSelected,
  onToggle,
  lockedTags = [],
  isLocked,
  placeholder = "Select follow-up tags...",
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 0);
    } else {
      setQuery("");
    }
  }, [open]);

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => String(opt).toLowerCase().includes(q));
  }, [options, query]);

  const checkSelected = (tag) =>
    typeof isSelected === "function" ? isSelected(tag) : selected.includes(tag);

  const checkLocked = (tag) => {
    if (typeof isLocked === "function" && isLocked(tag)) return true;
    return lockedTags.some(
      (lt) => String(lt).toLowerCase() === String(tag).toLowerCase()
    );
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full min-h-[42px] rounded-md border border-gray-300 bg-white px-3 py-2 text-left text-sm flex items-center justify-between gap-2 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100 cursor-pointer"
      >
        <div className="flex flex-wrap items-center gap-1.5 flex-1 min-w-0">
          {selected.length === 0 ? (
            <span className="text-gray-400">{placeholder}</span>
          ) : (
            selected.map((tag) => {
              const locked = checkLocked(tag);
              const isPrime = String(tag).toLowerCase() === "prime";
              return (
                <span
                  key={tag}
                  className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-semibold ${
                    isPrime
                      ? "bg-yellow-400 text-yellow-950 border border-yellow-500/40"
                      : "bg-blue-600 text-white"
                  }`}
                >
                  <span>{tag}</span>
                  {!locked && (
                    <span
                      role="button"
                      tabIndex={0}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggle(tag);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          e.stopPropagation();
                          onToggle(tag);
                        }
                      }}
                      title={`Remove ${tag}`}
                      className={`rounded-sm p-0.5 cursor-pointer ${
                        isPrime ? "hover:bg-yellow-500/50" : "hover:bg-blue-700"
                      }`}
                    >
                      <X className="h-3 w-3" />
                    </span>
                  )}
                </span>
              );
            })
          )}
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-gray-500 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div className="absolute z-40 mt-1 w-full rounded-lg border border-gray-200 bg-white shadow-lg overflow-hidden">
          <div className="flex items-center gap-2 border-b border-gray-100 px-3 py-2 bg-gray-50">
            <Search className="h-4 w-4 text-gray-400 shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search follow-up tags..."
              className="w-full bg-transparent text-sm text-gray-800 placeholder:text-gray-400 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="text-gray-400 hover:text-gray-600 cursor-pointer"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="max-h-60 overflow-y-auto py-1">
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-3 text-center text-sm text-gray-400">
                No matching tags found.
              </div>
            ) : (
              filteredOptions.map((tag) => {
                const active = checkSelected(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => onToggle(tag)}
                    className={`w-full px-3 py-2 text-left text-sm flex items-center gap-2.5 transition cursor-pointer ${
                      active
                        ? "bg-blue-50 text-blue-700 font-medium"
                        : "text-gray-700 hover:bg-gray-50"
                    }`}
                  >
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                        active
                          ? "bg-blue-600 border-blue-600 text-white"
                          : "border-gray-300 bg-white"
                      }`}
                    >
                      {active && <Check className="h-3 w-3 stroke-[3]" />}
                    </span>
                    <span className="truncate">{tag}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
