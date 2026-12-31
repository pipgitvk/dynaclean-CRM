"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import QuotationLookupForm from "./QuotationLookupForm";
import OrderForm from "./OrderForm";

function NewOrderContent() {
  const searchParams = useSearchParams();
  const initialQuoteNumber = String(
    searchParams.get("quote_number") ||
      searchParams.get("quotation_number") ||
      ""
  ).trim();

  const [quotation, setQuotation] = useState(null);
  const [autoLoading, setAutoLoading] = useState(Boolean(initialQuoteNumber));
  const [autoError, setAutoError] = useState("");

  useEffect(() => {
    if (!initialQuoteNumber) {
      setAutoLoading(false);
      return;
    }
    let active = true;
    setAutoLoading(true);
    setAutoError("");
    fetch(`/api/quotations/${encodeURIComponent(initialQuoteNumber)}`)
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        if (data?.success) {
          setQuotation(data);
        } else {
          setAutoError(data?.error || "Quotation not found.");
        }
      })
      .catch(() => {
        if (active) setAutoError("Failed to load quotation.");
      })
      .finally(() => {
        if (active) setAutoLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialQuoteNumber]);

  return (
    <div className="max-w-4xl mx-auto p-6">
      <h1 className="text-2xl font-bold mb-6 flex justify-between items-center">
        Create New Order
      </h1>

      {autoLoading ? (
        <div className="rounded-lg border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">
          Loading quotation {initialQuoteNumber}...
        </div>
      ) : !quotation ? (
        <>
          {autoError && (
            <p className="mb-4 text-sm text-red-600 font-medium">{autoError}</p>
          )}
          <QuotationLookupForm
            onLoad={setQuotation}
            initialQuoteId={initialQuoteNumber}
          />
        </>
      ) : (
        <OrderForm quotation={quotation} reset={() => setQuotation(null)} />
      )}
    </div>
  );
}

export default function NewOrderPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-4xl mx-auto p-6 text-sm text-slate-500">
          Loading...
        </div>
      }
    >
      <NewOrderContent />
    </Suspense>
  );
}
