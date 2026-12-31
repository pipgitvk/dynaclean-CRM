"use client";

import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { Loader2, Search, CheckCircle2 } from "lucide-react";
import SearchableStateField from "@/components/customer/SearchableStateField";

export default function AddCustomerForm() {
  const router = useRouter();
  const [duplicateWarning, setDuplicateWarning] = useState("");
  const [gstinLoading, setGstinLoading] = useState(false);
  const [gstinInfo, setGstinInfo] = useState(null);
  const {
    register,
    watch,
    setValue,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm();

  const phoneValue = watch("phone");
  const gstinValue = watch("gstin");

  const handleFetchGstin = async () => {
    const cleaned = String(gstinValue || "").trim().toUpperCase();
    if (!/^[0-9A-Z]{15}$/.test(cleaned)) {
      toast.error("Please enter a valid 15-character GSTIN.");
      return;
    }

    setValue("gstin", cleaned, { shouldDirty: true });
    setGstinLoading(true);
    setGstinInfo(null);

    try {
      const res = await fetch(
        `/api/gstin-lookup?gstin=${encodeURIComponent(cleaned)}`
      );
      const data = await res.json();
      if (!res.ok || !data?.success) {
        toast.error(data?.error || "GSTIN lookup failed.");
        return;
      }

      if (data.company_name) {
        setValue("company", data.company_name, { shouldDirty: true });
      }
      if (data.registered_address) {
        setValue("address", data.registered_address, { shouldDirty: true });
      }
      if (data.registration_date) {
        setValue("company_reg_date", data.registration_date, {
          shouldDirty: true,
        });
      }
      if (data.state) {
        setValue("state", data.state, { shouldDirty: true });
      }

      setGstinInfo({
        status: data.status || "",
        test: Boolean(data.test),
        trade_name: data.trade_name || "",
        registration_date: data.registration_date || "",
      });
      toast.success("GSTIN details fetched!");
    } catch {
      toast.error("Network error while fetching GSTIN.");
    } finally {
      setGstinLoading(false);
    }
  };

  useEffect(() => {
    if (!phoneValue || String(phoneValue).replace(/\D/g, "").length < 10) {
      setDuplicateWarning("");
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/check-phone?phone=${encodeURIComponent(phoneValue)}`);
        const data = await res.json();
        if (data.duplicate) {
          setDuplicateWarning(
            `Duplicate: This number exists${data.customerId ? ` (Customer ID: ${data.customerId})` : ""}`
          );
        } else {
          setDuplicateWarning("");
        }
      } catch {
        setDuplicateWarning("");
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [phoneValue]);

  const onSubmit = async (data) => {
    const form = new FormData();
    Object.entries(data).forEach(([k, v]) => {
      if (v) form.append(k, v);
    });

    try {
      const res = await fetch("/api/new-customers", {
        method: "POST",
        body: form,
      });

      if (res.ok) {
        const responseData = await res.json();
        toast.success("Customer added successfully!");
        router.refresh();
        // Redirect to customers list page
        router.push("/user-dashboard/customers");
      } else {
        const text = await res.text();
        try {
          const data = JSON.parse(text);
          if (data.error) {
            toast.error(data.error);
            return;
          }
        } catch { }
        toast.error("Failed: " + text);
      }
    } catch {
      toast.error("Network error");
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div className="flex flex-wrap gap-4">
        <div className="flex-1">
          <label className="block font-medium">First Name *</label>
          <input
            {...register("first_name", { required: true })}
            className="w-full p-2 border rounded-md"
          />
        </div>
        <div className="flex-1">
          <label className="block font-medium">Last Name </label>
          <input
            {...register("last_name", { required: false })}
            className="w-full p-2 border rounded-md"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block font-medium">Email</label>
          <input
            type="email"
            {...register("email")}
            className="w-full p-2 border rounded-md"
          />
        </div>
        <div>
          <label className="block font-medium">Phone *</label>
          <input
            type="tel"
            {...register("phone", { required: true, pattern: /^\s*\d{10}\s*$/ })}
            className="w-full p-2 border rounded-md"
          />
          {duplicateWarning && (
            <p className="mt-1 text-sm text-amber-600">{duplicateWarning}</p>
          )}
        </div>
      </div>

      <div>
        <label className="block font-medium">GSTIN</label>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            {...register("gstin", { required: false })}
            onChange={(e) => {
              const nextVal = e.target.value.toUpperCase();
              setValue("gstin", nextVal, {
                shouldDirty: true,
              });
              if (gstinInfo) {
                setGstinInfo(null);
                setValue("company", "", { shouldDirty: true });
                setValue("company_reg_date", "", { shouldDirty: true });
                setValue("address", "", { shouldDirty: true });
              }
            }}
            maxLength={15}
            placeholder="Enter 15-character GSTIN (e.g. 00AAAAA0000A1ZT)"
            className="flex-1 p-2 border rounded-md uppercase"
          />
          <button
            type="button"
            onClick={handleFetchGstin}
            disabled={gstinLoading}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-slate-900 text-white text-sm font-semibold rounded-md hover:bg-slate-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            {gstinLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Search className="h-4 w-4" />
            )}
            {gstinLoading ? "Fetching..." : "Fetch Details"}
          </button>
        </div>
        {gstinInfo && (
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-emerald-700 font-medium">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>
              GSTIN verified
              {gstinInfo.status ? ` (${gstinInfo.status})` : ""}
              {gstinInfo.test ? " • Sample record" : ""}
              {gstinInfo.trade_name ? ` • Trade Name: ${gstinInfo.trade_name}` : ""}
            </span>
          </div>
        )}
      </div>

      {gstinInfo && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium">Company</label>
              <input
                {...register("company")}
                readOnly
                tabIndex={-1}
                className="w-full p-2 border rounded-md bg-slate-100 text-slate-700 cursor-not-allowed select-none"
              />
            </div>
            <div>
              <label className="block font-medium">Date of Company Registration</label>
              <input
                type="date"
                {...register("company_reg_date")}
                readOnly
                tabIndex={-1}
                className="w-full p-2 border rounded-md bg-slate-100 text-slate-700 cursor-not-allowed pointer-events-none select-none"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium">Address</label>
            <input
              {...register("address")}
              readOnly
              tabIndex={-1}
              className="w-full p-2 border rounded-md bg-slate-100 text-slate-700 cursor-not-allowed select-none"
            />
          </div>
        </>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block font-medium">Lead Campaign *</label>
          <select
            {...register("lead_campaign", { required: true })}
            className="w-full p-2 border rounded-md"
          >
            <option value="">Select</option>
            <option value="india_mart">India Mart</option>
            <option value="social_media">Social Media</option>
            <option value="google_ads">Google Ads</option>
            <option value="website_visit">Website Visit</option>
            <option value="direct_call">Direct Call</option>
            <option value="manager_assigned">Manager Assign</option>
          </select>
        </div>
        <div>
          <label className="block font-medium">Interested Product *</label>
          <select
            {...register("products_interest", { required: true })}
            defaultValue=""
            className="w-full p-2 border rounded-md bg-white"
          >
            <option value="">Select</option>
            <option value="Single Product">Single Product</option>
            <option value="Multiple Products">Multiple Products</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block font-medium">Tags *</label>
          <select
            {...register("tags", { required: true })}
            className="w-full p-2 border rounded-md"
          >
            <option value="">Select</option>
            <option value="facility">Facilities Management Company</option>
            <option value="industry">Industrial Facilities</option>
            <option value="commercial">Commercial Buildings</option>
            <option value="healthcare">Healthcare Facilities</option>
            <option value="institute">Educational Institutions</option>
            <option value="govt">Government Facilities</option>
            <option value="property">Property Management Companies</option>
            <option value="construction">Construction Company</option>
            <option value="transport">Transportation Companies</option>
            <option value="society">Society</option>
            <option value="dealer">Dealer</option>
            <option value="Other">Others</option>
          </select>
        </div>
        <div>
          <label className="block font-medium">State</label>
          <input type="hidden" {...register("state")} />
          <SearchableStateField
            value={watch("state") || ""}
            onChange={(val) =>
              setValue("state", val, { shouldDirty: true })
            }
          />
        </div>
      </div>

      <div>
        <label className="block font-medium">Communication Mode *</label>
        <select
          {...register("communication_mode", { required: true })}
          className="w-full p-2 border rounded-md"
        >
          <option value="">Select</option>
          <option value="Call">Call</option>
          <option value="WhatsApp">WhatsApp</option>
          <option value="SMS">SMS</option>
          <option value="Visit">Visit</option>
          <option value="Email">Email</option>
        </select>
      </div>

      <div>
        <label className="block font-medium">Next Follow-up Date *</label>
        <input
          type="datetime-local"
          {...register("next_followup_date", { required: true })}
          className="w-full p-2 border rounded-md"
        />
      </div>

      <div>
        <label className="block font-medium">Notes / Follow-up Info</label>
        <textarea
          {...register("notes")}
          className="w-full p-2 border rounded-md"
        />
      </div>

      <button
        type="submit"
        disabled={isSubmitting || !!duplicateWarning}
        className="w-full py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {isSubmitting ? "Submitting..." : "Add Customer"}
      </button>
    </form>
  );
}
