"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { X } from "lucide-react";
import toast from "react-hot-toast";

export default function AddCustomerModal({ open, onClose, onSuccess }) {
  const [duplicateWarning, setDuplicateWarning] = useState("");
  const {
    register,
    watch,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm();

  const phoneValue = watch("phone");

  useEffect(() => {
    if (!open) {
      reset();
      setDuplicateWarning("");
    }
  }, [open, reset]);

  useEffect(() => {
    if (!open) return;
    if (!phoneValue || String(phoneValue).replace(/\D/g, "").length < 10) {
      setDuplicateWarning("");
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/check-phone?phone=${encodeURIComponent(phoneValue)}`,
        );
        const data = await res.json();
        if (data.duplicate) {
          setDuplicateWarning(
            `Duplicate: This number exists${data.customerId ? ` (Customer ID: ${data.customerId})` : ""}`,
          );
        } else {
          setDuplicateWarning("");
        }
      } catch {
        setDuplicateWarning("");
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [open, phoneValue]);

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

      const text = await res.text();
      let json = null;
      try {
        json = JSON.parse(text);
      } catch {
        json = null;
      }

      if (res.ok && json?.success) {
        toast.success("Customer added successfully!");
        const cleanedPhone = String(data.phone || "").replace(/\D/g, "");
        const firstName = String(data.first_name || "").trim();
        const lastName = String(data.last_name || "").trim();
        onSuccess?.({
          customer_id: json.customerId,
          first_name: firstName,
          last_name: lastName,
          customer_name: `${firstName} ${lastName}`.trim(),
          company: String(data.company || "").trim(),
          phone: cleanedPhone,
        });
        reset();
        setDuplicateWarning("");
        onClose?.();
      } else {
        toast.error(json?.error || `Failed: ${text}`);
      }
    } catch {
      toast.error("Network error");
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-customer-modal-title"
    >
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-white px-5 py-4">
          <h2
            id="add-customer-modal-title"
            className="text-lg font-semibold text-gray-800"
          >
            Add New Customer
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-500 hover:text-gray-800"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                First Name *
              </label>
              <input
                {...register("first_name", { required: true })}
                className="w-full p-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Last Name
              </label>
              <input
                {...register("last_name")}
                className="w-full p-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Email
              </label>
              <input
                type="email"
                {...register("email")}
                className="w-full p-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Phone *
              </label>
              <input
                type="tel"
                {...register("phone", {
                  required: true,
                  pattern: /^\s*\d{10}\s*$/,
                })}
                placeholder="10-digit number"
                className="w-full p-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              {duplicateWarning && (
                <p className="mt-1 text-xs text-amber-600">{duplicateWarning}</p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Company
            </label>
            <input
              {...register("company")}
              className="w-full p-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              GSTIN
            </label>
            <input
              {...register("gstin")}
              className="w-full p-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Address
            </label>
            <input
              {...register("address")}
              className="w-full p-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Lead Campaign *
              </label>
              <select
                {...register("lead_campaign", { required: true })}
                className="w-full p-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Select</option>
                <option value="india_mart">India Mart</option>
                <option value="social_media">Social Media</option>
                <option value="google_ads">Google Ads</option>
                <option value="website_visit">Website Visit</option>
                <option value="manager_assigned">Manager Assign</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Interested Product *
              </label>
              <select
                {...register("products_interest", { required: true })}
                className="w-full p-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Select</option>
                <option value="Scrubber">Scrubber</option>
                <option value="Sweeper">Sweeper</option>
                <option value="Jet Pressure">Jet Pressure</option>
                <option value="Vacuum">Vacuum Cleaner</option>
                <option value="Escalator Cleaner">Escalator Cleaner</option>
                <option value="Sweeper Truck">Sweeper Truck</option>
                <option value="All Products">All Products</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Tags *
            </label>
            <select
              {...register("tags", { required: true })}
              className="w-full p-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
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
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Communication Mode *
            </label>
            <select
              {...register("communication_mode", { required: true })}
              className="w-full p-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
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
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Next Follow-up Date *
            </label>
            <input
              type="datetime-local"
              {...register("next_followup_date", { required: true })}
              className="w-full p-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Notes / Follow-up Info *
            </label>
            <textarea
              {...register("notes", { required: true })}
              rows={3}
              className="w-full p-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !!duplicateWarning}
              className="px-5 py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? "Submitting..." : "Add Customer"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
