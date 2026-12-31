"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import toast from "react-hot-toast";
import SearchableProductField from "@/components/customer/SearchableProductField";

const VISIT_LOCATIONS = [
  "Tamilnadu Office",
  "Tamilnadu Factory",
  "Delhi Office",
  "Delhi Factory",
];

export default function ScheduleVisitForm({
  customerId,
  customerName,
  contact,
  address,
  onSuccess,
  prefillVisitAddress = true,
  minimalForm = false,
  redirectOnSuccess = "",
}) {
  const router = useRouter();
  const [selectedModels, setSelectedModels] = useState("");
  const {
    register,
    handleSubmit,
    setValue,
    formState: { isSubmitting },
  } = useForm({
    defaultValues: {
      location: "",
      visitAddress: prefillVisitAddress ? address || "" : "",
    },
  });

  const onSubmit = async (data) => {
    const location = String(data.location || "").trim();
    if (!location) {
      toast.error("Please select a location");
      return;
    }
    const finalAddress = String(data.visitAddress || "").trim() || location;
    const finalPurpose = minimalForm
      ? String(data.purpose || "").trim()
      : data.purpose;

    try {
      const res = await fetch("/api/schedule-visit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId,
          customerName,
          contact,
          location,
          model: minimalForm ? selectedModels : "",
          visitAddress: finalAddress,
          purpose: finalPurpose,
          scheduledDate: data.scheduledDate,
        }),
      });
      const result = await res.json();
      if (res.ok && result.success) {
        toast.success("Visit schedule submitted for approval");
        if (redirectOnSuccess) {
          router.push(redirectOnSuccess);
          router.refresh();
        } else {
          onSuccess?.();
        }
      } else {
        toast.error(result.error || "Submission failed");
      }
    } catch {
      toast.error("Network error");
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 text-gray-800">
      <div>
        <label className="block font-semibold mb-1 text-gray-700 text-sm">
          Scheduled Visit Location <span className="text-red-500">*</span>
        </label>
        <select
          {...register("location", {
            required: true,
            onChange: (e) => {
              const val = e.target.value;
              if (val) setValue("visitAddress", val);
            },
          })}
          defaultValue=""
          className="w-full p-3 border border-gray-300 rounded-md text-sm bg-white"
        >
          <option value="" disabled>
            Select Location
          </option>
          {VISIT_LOCATIONS.map((loc) => (
            <option key={loc} value={loc}>
              {loc}
            </option>
          ))}
        </select>
      </div>

      {minimalForm && (
        <div>
          <label className="block font-semibold mb-1 text-gray-700 text-sm">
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
      )}

      {!minimalForm && (
        <>
          <div>
            <label className="block font-semibold mb-1 text-gray-700 text-sm">Visit Address</label>
            <textarea
              {...register("visitAddress", { required: !minimalForm })}
              className="w-full h-20 p-3 border border-gray-300 rounded-md text-sm"
              placeholder="Enter visit address"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1 text-gray-700 text-sm">Purpose</label>
            <textarea
              {...register("purpose", { required: !minimalForm })}
              className="w-full h-16 p-3 border border-gray-300 rounded-md text-sm"
              placeholder="Purpose of visit"
            />
          </div>
        </>
      )}

      <div>
        <label className="block font-semibold mb-1 text-gray-700 text-sm">Scheduled Date & Time</label>
        <input
          type="datetime-local"
          {...register("scheduledDate", { required: true })}
          className="w-full p-3 border border-gray-300 rounded-md text-sm"
        />
      </div>

      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full py-2.5 bg-violet-600 text-white font-semibold rounded-md hover:bg-violet-700 disabled:opacity-50 text-sm"
      >
        {isSubmitting ? "Submitting..." : "Submit for Approval"}
      </button>
    </form>
  );
}
