"use client";

import { Controller, useForm } from "react-hook-form";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { useEffect, useMemo, useState } from "react";
import dayjs from "dayjs";
import SearchableSelect from "@/components/ui/SearchableSelect";
import {
  getSbiFoodAmountError,
  getSbiHotelAmountError,
  SBI_FOOD_MAX_AMOUNT,
  SBI_HOTEL_MAX_AMOUNT,
} from "@/lib/sbiFoodExpenseRules";
import {
  isSbiTrainTravelMode,
  SBI_TRAIN_CLASS_OPTIONS,
} from "@/lib/sbiTravelOptions";
import { INDIAN_STATES } from "@/lib/indianStates";
import {
  SBI_EXPENSE_MODE_OPTIONS,
  SBI_SERVICE_TYPE_OPTIONS,
  SBI_TRAVEL_MODE_OPTIONS,
} from "@/lib/sbiExpenseFilterOptions";

const SBI_EXPENSE_STATUS_OPTIONS = SBI_EXPENSE_MODE_OPTIONS;

export default function SbiExpenseEditForm({ expenseId, successRedirect }) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setSubmitting] = useState(false);
  const [existingAttachments, setExistingAttachments] = useState([]);

  const { register, handleSubmit, reset, watch, control } = useForm({
    defaultValues: {
      expense_status: "",
      service_type: "",
      state: "",
      address: "",
      train_class: "",
      HotelCost: 0,
      MealsCost: 0,
      OtherExpenses: 0,
      TicketCost: 0,
    },
  });

  const expenseStatus = watch("expense_status");
  const travelMode = watch("travel_mode");
  const isTravelExpense = expenseStatus === "travel";
  const isFoodOrHotelExpense =
    expenseStatus === "food" || expenseStatus === "hotel";
  const showTrainClass =
    expenseStatus === "travel" && isSbiTrainTravelMode(travelMode);

  const indianStateOptions = useMemo(
    () => INDIAN_STATES.map((st) => ({ value: st, label: st })),
    [],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `/api/service-before-installation/expenses/${expenseId}`,
        );
        if (!res.ok) throw new Error("load failed");
        const row = await res.json();
        if (cancelled) return;

        const mode = String(row.expense_status || "").trim().toLowerCase();
        const tm = String(row.travel_mode || row.ConveyanceMode || "").trim();

        reset({
          TravelDate: row.TravelDate
            ? dayjs(row.TravelDate).format("YYYY-MM-DD")
            : "",
          FromLocation: row.FromLocation || "",
          Tolocation: row.Tolocation || "",
          distance: row.distance ?? 0,
          person_name: row.person_name || "",
          person_contact: row.person_contact || "",
          designation: row.designation || "",
          ConveyanceMode: row.ConveyanceMode || "",
          travel_mode: tm,
          train_class: row.train_class || "",
          expense_status: mode,
          service_type: row.service_type || "",
          state: row.state || "",
          address: row.address || "",
          TicketCost: row.TicketCost ?? 0,
          HotelCost: row.HotelCost ?? 0,
          MealsCost: row.MealsCost ?? 0,
          OtherExpenses: row.OtherExpenses ?? 0,
          description: row.description || "",
        });

        if (row.attachments) {
          setExistingAttachments(
            String(row.attachments)
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
          );
        }
      } catch {
        toast.error("Failed to load expense");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [expenseId, reset]);

  const removeExistingAttachment = (index) => {
    setExistingAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  const onSubmit = async (data) => {
    if (!data.expense_status) {
      toast.error("Please select expense mode");
      return;
    }
    if (!data.service_type) {
      toast.error("Please select service type");
      return;
    }

    const expenseMode = String(data.expense_status || "").toLowerCase();
    const needsStateAndAddress =
      expenseMode === "food" || expenseMode === "hotel";

    if (needsStateAndAddress && !String(data.state || "").trim()) {
      toast.error("Please select state");
      return;
    }
    if (needsStateAndAddress && !String(data.address || "").trim()) {
      toast.error("Please enter area");
      return;
    }

    if (expenseMode === "food") {
      const foodError = getSbiFoodAmountError(data.MealsCost);
      if (foodError) {
        toast.error(foodError);
        return;
      }
    }
    if (expenseMode === "hotel") {
      const hotelError = getSbiHotelAmountError(data.HotelCost);
      if (hotelError) {
        toast.error(hotelError);
        return;
      }
    }
    if (
      expenseMode === "travel" &&
      isSbiTrainTravelMode(data.travel_mode) &&
      !String(data.train_class || "").trim()
    ) {
      toast.error("Please select train class (Sleeper / AC).");
      return;
    }

    setSubmitting(true);
    const formData = new FormData();
    const payload = { ...data };

    const status = expenseMode;
    payload.TicketCost = status === "travel" ? data.TicketCost ?? 0 : 0;
    payload.MealsCost = status === "food" ? data.MealsCost ?? 0 : 0;
    payload.HotelCost = status === "hotel" ? data.HotelCost ?? 0 : 0;
    payload.OtherExpenses = status === "other" ? data.OtherExpenses ?? 0 : 0;

    if (status !== "travel") {
      payload.FromLocation = data.FromLocation || "-";
      payload.Tolocation = data.Tolocation || "-";
      payload.distance = data.distance || 0;
      payload.travel_mode = "";
      payload.train_class = "";
      payload.ConveyanceMode = "-";
    } else if (data.travel_mode) {
      payload.ConveyanceMode = data.travel_mode;
      payload.travel_mode = data.travel_mode;
      payload.train_class = isSbiTrainTravelMode(data.travel_mode)
        ? String(data.train_class || "").trim()
        : "";
    }

    for (const key in payload) {
      if (key === "attachments") {
        for (let i = 0; i < (data.attachments?.length || 0); i++) {
          formData.append("attachments", data.attachments[i]);
        }
      } else if (payload[key] !== undefined && payload[key] !== null) {
        formData.append(key, payload[key]);
      }
    }

    formData.append("existingAttachments", existingAttachments.join(", "));

    try {
      const res = await fetch(`/api/expenses/${expenseId}`, {
        method: "PUT",
        body: formData,
      });
      const result = await res.json().catch(() => ({}));
      if (res.ok) {
        toast.success("Expense updated successfully!");
        router.push(successRedirect);
      } else {
        toast.error(result.error || "Failed to update expense");
      }
    } catch {
      toast.error("Network error");
    } finally {
      setSubmitting(false);
    }
  };

  const fieldClass =
    "w-full rounded-xl border border-slate-200/90 bg-white p-2.5 text-sm shadow-sm focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-500/15";

  if (loading) {
    return <div className="p-6">Loading...</div>;
  }

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="mx-auto w-full max-w-5xl space-y-6"
    >

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        <div>
          <label className="block text-sm font-medium mb-1">
            Date of Completion Task *
          </label>
          <input
            type="date"
            {...register("TravelDate", { required: true })}
            className={fieldClass}
          />
        </div>

        <div>
            <label className="block text-sm font-medium mb-1">Service Type *</label>
            <select
              {...register("service_type", { required: true })}
              className={fieldClass}
            >
              <option value="" disabled>
                Select service type
              </option>
              {SBI_SERVICE_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

        <div>
            <label className="block text-sm font-medium mb-1">Expense Mode *</label>
            <select
              {...register("expense_status", { required: true })}
              className={fieldClass}
            >
              <option value="" disabled>
                Select expense type
              </option>
              {SBI_EXPENSE_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

        {isTravelExpense ? (
          <>
            <div>
              <label className="block text-sm font-medium mb-1">Travel From *</label>
              <input
                {...register("FromLocation", { required: isTravelExpense })}
                className={fieldClass}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Travel To *</label>
              <input
                {...register("Tolocation", { required: isTravelExpense })}
                className={fieldClass}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Distance (km) *</label>
              <input
                type="number"
                {...register("distance", { required: isTravelExpense })}
                className={fieldClass}
              />
            </div>
          </>
        ) : null}

        <div className="lg:col-span-3 space-y-3">
          <h3 className="text-sm font-semibold text-slate-800">
            Meeting Person Details
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            <div>
              <label className="block text-sm font-medium mb-1">
                Meeting Person Name *
              </label>
              <input
                {...register("person_name", { required: true })}
                className={fieldClass}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Person Contact *</label>
              <input
                {...register("person_contact", { required: true })}
                className={fieldClass}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Designation</label>
              <input {...register("designation")} className={fieldClass} />
            </div>
          </div>
        </div>

        {expenseStatus === "travel" ? (
          <div>
            <label className="block text-sm font-medium mb-1">Travel Mode *</label>
            <select
              {...register("travel_mode", { required: true })}
              className={fieldClass}
            >
              <option value="" disabled>
                Select travel mode
              </option>
              {SBI_TRAVEL_MODE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {showTrainClass ? (
          <div>
            <label className="block text-sm font-medium mb-1">Train Class *</label>
            <select
              {...register("train_class", { required: true })}
              className={fieldClass}
            >
              <option value="" disabled>
                Select Sleeper / AC class
              </option>
              {SBI_TRAIN_CLASS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {expenseStatus === "travel" ? (
          <div>
            <label className="block text-sm font-medium mb-1">Travel Cost *</label>
            <input
              type="number"
              {...register("TicketCost", { required: true })}
              className={fieldClass}
            />
          </div>
        ) : null}

        {isFoodOrHotelExpense ? (
          <div className="flex flex-col gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">State *</label>
              <Controller
                name="state"
                control={control}
                rules={{ required: true }}
                render={({ field }) => (
                  <SearchableSelect
                    options={indianStateOptions}
                    value={field.value || ""}
                    onChange={field.onChange}
                    placeholder="Select state"
                    searchPlaceholder="Search state…"
                    className="rounded-xl border-slate-200/90 py-2.5 shadow-sm focus:border-violet-300"
                  />
                )}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Area *</label>
              <textarea
                {...register("address", { required: true })}
                rows={2}
                className={fieldClass}
              />
            </div>
          </div>
        ) : null}

        {expenseStatus === "food" ? (
          <div>
            <label className="block text-sm font-medium mb-1">Food Cost *</label>
            <input
              type="number"
              min={0}
              max={SBI_FOOD_MAX_AMOUNT}
              step="0.01"
              {...register("MealsCost", { required: true })}
              className={fieldClass}
            />
            <p className="mt-1 text-xs text-slate-500">
              Food allowance is ₹{SBI_FOOD_MAX_AMOUNT} per 24 hours.
            </p>
          </div>
        ) : null}

        {expenseStatus === "hotel" ? (
          <div>
            <label className="block text-sm font-medium mb-1">Hotel Cost *</label>
            <input
              type="number"
              min={0}
              max={SBI_HOTEL_MAX_AMOUNT}
              step="0.01"
              {...register("HotelCost", { required: true })}
              className={fieldClass}
            />
            <p className="mt-1 text-xs text-slate-500">
              Hotel allowance is ₹{SBI_HOTEL_MAX_AMOUNT} per 24 hours.
            </p>
          </div>
        ) : null}

        {expenseStatus === "other" ? (
          <div>
            <label className="block text-sm font-medium mb-1">Other Expenses *</label>
            <input
              type="number"
              {...register("OtherExpenses", { required: true })}
              className={fieldClass}
            />
          </div>
        ) : null}
      </div>

      <div>
        <label className="block text-sm font-medium mb-1">Description *</label>
        <textarea {...register("description", { required: true })} className={fieldClass} rows={4} />
      </div>

      {existingAttachments.length > 0 ? (
        <div>
          <label className="block text-sm font-medium mb-1">Existing Attachments</label>
          <div className="space-y-2">
            {existingAttachments.map((attachment, index) => (
              <div
                key={index}
                className="flex items-center justify-between rounded bg-gray-50 p-2"
              >
                <span className="text-sm text-gray-700">
                  {attachment.split("/").pop()}
                </span>
                <button
                  type="button"
                  onClick={() => removeExistingAttachment(index)}
                  className="text-sm text-red-600 hover:text-red-800"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div>
        <label className="block text-sm font-medium mb-1">Add Attachments</label>
        <input
          type="file"
          {...register("attachments")}
          multiple
          className={fieldClass}
        />
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={() => router.back()}
          className="rounded-xl border border-slate-200 bg-slate-50 px-6 py-3 text-sm font-semibold text-slate-700 hover:bg-white"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={isSubmitting}
          className="rounded-xl bg-violet-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-violet-700 disabled:opacity-50"
        >
          {isSubmitting ? "Saving..." : "Save Changes"}
        </button>
      </div>
    </form>
  );
}