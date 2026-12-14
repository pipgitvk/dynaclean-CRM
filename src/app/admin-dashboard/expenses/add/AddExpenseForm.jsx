"use client";

import { Controller, useForm } from "react-hook-form";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  sbiExpenseServiceTypeFormValue,
  sbiExpenseServiceTypeLabel,
} from "@/lib/sbiExpenseFilterOptions";
import { SBI_HOTEL_BOOKING_OPTIONS } from "@/lib/sbiHotelBookingOptions";

const SBI_EXPENSE_STATUS_OPTIONS = SBI_EXPENSE_MODE_OPTIONS;

function SbiAssignedServiceDetailsPanel({ detail }) {
  if (!detail) return null;
  const delivery =
    String(detail.delivery_address || "").trim() ||
    String(detail.customer_address || "").trim() ||
    "—";
  const rows = [
    ["Customer Name", detail.customer_name],
    ["Company name", detail.product_name],
    ["Delivery Address", delivery],
    ["Model Number", detail.model],
    [
      "Service Type",
      detail.service_type_label || sbiExpenseServiceTypeLabel(detail.service_type),
    ],
  ];
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-4 shadow-sm">
      <h3 className="text-sm font-semibold text-slate-900">Assigned service details</h3>
      <dl className="mt-3 space-y-2.5 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="grid gap-0.5 sm:grid-cols-[10.5rem_1fr] sm:gap-3">
            <dt className="font-medium text-slate-600">{label}:</dt>
            <dd className="font-medium text-slate-900 break-words">
              {String(value || "").trim() || "—"}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export default function AddExpenseForm({
  successRedirect = "/admin-dashboard/expenses",
  uiVariant = "default",
}) {
  const isSbiUi = uiVariant === "sbi";
  const router = useRouter();
  const [isSubmitting, setSubmitting] = useState(false);
  const { register, handleSubmit, reset, watch, control, setValue } = useForm({
    defaultValues: {
      expense_status: "",
      service_type: "",
      service_id: "",
      state: "",
      address: "",
      train_class: "",
      hotel_booking: "",
      hotel_employee: "",
      HotelCost: 0,
      MealsCost: 0,
      OtherExpenses: 0,
    },
  });
  const expenseStatus = watch("expense_status");
  const serviceType = watch("service_type");
  const selectedServiceId = watch("service_id");
  const hotelBooking = watch("hotel_booking");
  const travelMode = watch("travel_mode");
  const [repEmployees, setRepEmployees] = useState([]);
  const [repEmployeesLoading, setRepEmployeesLoading] = useState(false);
  const [repEmployeesServiceOnly, setRepEmployeesServiceOnly] = useState(false);
  const [serviceIdCatalog, setServiceIdCatalog] = useState([]);
  const [serviceIdOptionsLoading, setServiceIdOptionsLoading] = useState(false);

  useEffect(() => {
    if (!isSbiUi) return;
    let cancelled = false;
    setRepEmployeesLoading(true);
    fetch("/api/expenses/active-rep-employees", { credentials: "include" })
      .then((res) => res.json())
      .then((json) => {
        if (!cancelled && json.success) {
          setRepEmployees(json.data || []);
        }
      })
      .catch(() => {
        if (!cancelled) setRepEmployees([]);
      })
      .finally(() => {
        if (!cancelled) setRepEmployeesLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isSbiUi]);

  const serviceIdFetchGen = useRef(0);

  const loadServiceIdOptions = useCallback(
    async (searchQ = "") => {
      const type = String(serviceType || "").trim();
      if (!isSbiUi || !type) return;
      const fetchId = (serviceIdFetchGen.current += 1);
      setServiceIdOptionsLoading(true);
      try {
        const params = new URLSearchParams({ service_type: type });
        const q = String(searchQ || "").trim();
        if (q) params.set("q", q);
        const res = await fetch(`/api/expenses/sbi-service-options?${params}`, {
          credentials: "include",
        });
        const json = await res.json();
        if (fetchId !== serviceIdFetchGen.current) return;
        const rows = json.success && Array.isArray(json.data) ? json.data : [];
        setServiceIdCatalog(rows.filter((row) => String(row.service_id ?? "").trim()));
      } catch {
        if (fetchId === serviceIdFetchGen.current) setServiceIdCatalog([]);
      } finally {
        if (fetchId === serviceIdFetchGen.current) setServiceIdOptionsLoading(false);
      }
    },
    [isSbiUi, serviceType],
  );

  useEffect(() => {
    if (!isSbiUi || !String(serviceType || "").trim()) {
      setServiceIdCatalog([]);
      setValue("service_id", "");
      return;
    }
    setValue("service_id", "");
    void loadServiceIdOptions("");
  }, [isSbiUi, serviceType, setValue, loadServiceIdOptions]);

  useEffect(() => {
    if (!isSbiUi || !String(serviceType || "").trim() || !String(selectedServiceId || "").trim()) {
      return;
    }
    const hit = serviceIdCatalog.find(
      (row) => String(row.service_id) === String(selectedServiceId).trim(),
    );
    if (
      hit &&
      sbiExpenseServiceTypeFormValue(hit.service_type) &&
      sbiExpenseServiceTypeFormValue(hit.service_type) !== String(serviceType).trim()
    ) {
      setValue("service_id", "");
    }
  }, [isSbiUi, serviceType, selectedServiceId, serviceIdCatalog, setValue]);

  const handleServiceIdSearch = useCallback(
    (q) => {
      void loadServiceIdOptions(q);
    },
    [loadServiceIdOptions],
  );

  useEffect(() => {
    if (isSbiUi && expenseStatus === "hotel") {
      setValue("HotelCost", SBI_HOTEL_MAX_AMOUNT);
    }
  }, [expenseStatus, isSbiUi, setValue]);

  const repEmployeeOptions = useMemo(
    () => repEmployees.map((u) => ({ value: u, label: u })),
    [repEmployees],
  );
  const serviceIdSelectOptions = useMemo(() => {
    const typeFilter = String(serviceType || "").trim().toLowerCase();
    let list = serviceIdCatalog;
    if (typeFilter) {
      list = list.filter(
        (row) =>
          sbiExpenseServiceTypeFormValue(row.service_type).toLowerCase() === typeFilter,
      );
    }
    return [
      { value: "", label: "Select service ID…" },
      ...list.map((row) => ({
        value: String(row.service_id),
        label: String(row.label || row.service_id),
      })),
    ];
  }, [serviceIdCatalog, serviceType]);

  const assignedServiceDetail = useMemo(() => {
    const id = String(selectedServiceId || "").trim();
    if (!id) return null;
    return serviceIdCatalog.find((row) => String(row.service_id) === id) || null;
  }, [selectedServiceId, serviceIdCatalog]);
  const isTravelExpense = !isSbiUi || expenseStatus === "travel";
  const isFoodOrHotelExpense =
    isSbiUi && (expenseStatus === "food" || expenseStatus === "hotel");
  const showTrainClass = isSbiUi && expenseStatus === "travel" && isSbiTrainTravelMode(travelMode);
  const indianStateOptions = useMemo(
    () => INDIAN_STATES.map((st) => ({ value: st, label: st })),
    [],
  );
  const onSubmit = async (data) => {
    if (isSbiUi && !data.expense_status) {
      toast.error("Please select expense mode");
      return;
    }

    if (isSbiUi && !String(data.service_id || "").trim()) {
      toast.error("Please select service ID");
      return;
    }

    if (isSbiUi && !data.service_type) {
      toast.error("Please select service type");
      return;
    }

    const expenseMode = String(data.expense_status || "").toLowerCase();
    const needsStateAndAddress =
      isSbiUi && (expenseMode === "food" || expenseMode === "hotel");

    if (needsStateAndAddress && !String(data.state || "").trim()) {
      toast.error("Please select state");
      return;
    }

    if (needsStateAndAddress && !String(data.address || "").trim()) {
      toast.error("Please enter area");
      return;
    }

    if (isSbiUi && String(data.expense_status || "").toLowerCase() === "food") {
      const foodError = getSbiFoodAmountError(data.MealsCost);
      if (foodError) {
        toast.error(foodError);
        return;
      }
    }

    if (isSbiUi && String(data.expense_status || "").toLowerCase() === "hotel") {
      if (!String(data.hotel_booking || "").trim()) {
        toast.error("Please select room booking");
        return;
      }
      if (!String(data.hotel_employee || "").trim()) {
        toast.error("Please select an employee");
        return;
      }
      const hotelError = getSbiHotelAmountError(data.HotelCost);
      if (hotelError) {
        toast.error(hotelError);
        return;
      }
    }

    if (
      isSbiUi &&
      String(data.expense_status || "").toLowerCase() === "travel" &&
      isSbiTrainTravelMode(data.travel_mode) &&
      !String(data.train_class || "").trim()
    ) {
      toast.error("Please select train class (Sleeper / AC).");
      return;
    }

    setSubmitting(true);

    const formData = new FormData();
    const payload = { ...data };

    if (isSbiUi) {
      const status = String(data.expense_status || "").toLowerCase();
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
        payload.train_class = isSbiTrainTravelMode(data.travel_mode)
          ? String(data.train_class || "").trim()
          : "";
      }
    }

    for (const key in payload) {
      if (key === "attachments") {
        for (let i = 0; i < data.attachments.length; i++) {
          formData.append("attachments", data.attachments[i]);
        }
      } else if (payload[key] !== undefined && payload[key] !== null) {
        formData.append(key, payload[key]);
      }
    }

    try {
      const res = await fetch("/api/expenses", {
        method: "POST",
        body: formData,
      });

      const result = await res.json();

      if (res.ok) {
        toast.success("Expense added successfully!");
        router.push(successRedirect);
      } else {
        toast.error(result.error || "Failed to add expense");
      }
    } catch (err) {
      toast.error("Network error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    reset();
  };

  const fieldClass = isSbiUi
    ? "w-full rounded-xl border border-slate-200/90 bg-white p-2.5 text-sm shadow-sm focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-500/15"
    : "w-full border p-2 rounded-md";

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className={
        isSbiUi
          ? "mx-auto w-full max-w-5xl space-y-6"
          : "max-w-7xl mx-auto p-6 space-y-6 bg-white rounded-xl shadow"
      }
    >
      {!isSbiUi ? (
        <h2 className="text-2xl font-bold text-gray-800 mb-4">Add New Expense</h2>
      ) : null}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {isSbiUi ? (
          <>
            <div>
              <label className="block text-sm font-medium mb-1">Service Type *</label>
              <select
                {...register("service_type", { required: true })}
                className={fieldClass}
                defaultValue=""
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
              <p className="mt-1 text-xs text-slate-500">
                Choose Installation or Complaint first, then pick the service ID.
              </p>
            </div>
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
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-sm font-medium mb-1">Service ID *</label>
              <Controller
                name="service_id"
                control={control}
                render={({ field }) => (
                  <SearchableSelect
                    value={field.value || ""}
                    onChange={field.onChange}
                    options={serviceIdSelectOptions}
                    placeholder={
                      !serviceType
                        ? "Select service type first"
                        : serviceIdOptionsLoading
                          ? "Loading services…"
                          : "Search service ID, customer, type…"
                    }
                    searchPlaceholder="Search service ID, customer, type…"
                    className={fieldClass}
                    disabled={!serviceType || serviceIdOptionsLoading}
                    onSearchChange={handleServiceIdSearch}
                  />
                )}
              />
              <p className="mt-1 text-xs text-slate-500">
                {serviceType
                  ? `All ${serviceType} service records — search by ID or customer${
                      serviceIdOptionsLoading
                        ? "…"
                        : ` (${serviceIdSelectOptions.length - 1} shown)`
                    }.`
                  : "Select service type to load service IDs."}
              </p>
            </div>
            <div className="lg:col-span-3">
              <SbiAssignedServiceDetailsPanel detail={assignedServiceDetail} />
            </div>
            <div className="lg:col-span-3">
              <label className="block text-sm font-medium mb-1">Description *</label>
              <textarea
                {...register("description", { required: true })}
                className={fieldClass}
                rows={4}
                placeholder="Describe the expense…"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Expense Mode *</label>
              <select
                {...register("expense_status", { required: true })}
                className={fieldClass}
                defaultValue=""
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
          </>
        ) : (
          <div>
            <label className="block text-sm font-medium mb-1">Expense Date *</label>
            <input
              type="date"
              {...register("TravelDate", { required: true })}
              className={fieldClass}
            />
          </div>
        )}

        {isTravelExpense ? (
          <>
            <div>
              <label className="block text-sm font-medium mb-1">
                {isSbiUi ? "Travel From *" : "From Location *"}
              </label>
              <input
                {...register("FromLocation", { required: isTravelExpense })}
                className={fieldClass}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">
                {isSbiUi ? "Travel To *" : "To Location *"}
              </label>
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

        {isSbiUi ? (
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
                <input
                  {...register("designation")}
                  className={fieldClass}
                  placeholder="e.g. Manager"
                />
              </div>
            </div>
          </div>
        ) : (
          <>
            <div>
              <label className="block text-sm font-medium mb-1">Meeting Person Name *</label>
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
              <input
                {...register("designation")}
                className={fieldClass}
                placeholder="e.g. Manager"
              />
            </div>
          </>
        )}

        {isSbiUi && expenseStatus === "travel" ? (
          <div>
            <label className="block text-sm font-medium mb-1">Travel Mode *</label>
            <select
              {...register("travel_mode", { required: true })}
              className={fieldClass}
              defaultValue=""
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
              defaultValue=""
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

        {!isSbiUi ? (
          <div>
            <label className="block text-sm font-medium mb-1">Conveyance Mode *</label>
            <input
              {...register("ConveyanceMode", { required: true })}
              className={fieldClass}
            />
          </div>
        ) : null}

        {!isSbiUi ? (
          <>
            <div>
              <label className="block text-sm font-medium mb-1">Ticket Cost *</label>
              <input
                type="number"
                {...register("TicketCost", { required: true })}
                className={fieldClass}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Hotel Cost *</label>
              <input
                type="number"
                defaultValue={0}
                {...register("HotelCost", { required: true })}
                className={fieldClass}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Meals Cost *</label>
              <input
                type="number"
                defaultValue={0}
                {...register("MealsCost", { required: true })}
                className={fieldClass}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Other Expenses *</label>
              <input
                type="number"
                defaultValue={0}
                {...register("OtherExpenses", { required: true })}
                className={fieldClass}
              />
            </div>
          </>
        ) : null}

        {isSbiUi && expenseStatus === "travel" ? (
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
                placeholder="Restaurant / room / stay location"
                className={fieldClass}
              />
            </div>
          </div>
        ) : null}

        {isSbiUi && expenseStatus === "hotel" ? (
          <>
            <div>
              <label className="block text-sm font-medium mb-1">Room Booking *</label>
              <select
                {...register("hotel_booking", { required: true })}
                className={fieldClass}
                defaultValue=""
              >
                <option value="" disabled>
                  Select room booking
                </option>
                {SBI_HOTEL_BOOKING_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            {hotelBooking ? (
              <div>
                <label className="block text-sm font-medium mb-1">Employee *</label>
                <Controller
                  name="hotel_employee"
                  control={control}
                  rules={{ required: true }}
                  render={({ field }) => (
                    <SearchableSelect
                      options={repEmployeeOptions}
                      value={field.value || ""}
                      onChange={field.onChange}
                      placeholder={
                        repEmployeesLoading ? "Loading employees…" : "Select employee"
                      }
                      searchPlaceholder={
                        repEmployeesServiceOnly
                          ? "Search active service engineer…"
                          : "Search active employee…"
                      }
                      disabled={repEmployeesLoading}
                      className="rounded-xl border-slate-200/90 py-2.5 shadow-sm focus:border-violet-300"
                    />
                  )}
                />
                <p className="mt-1 text-xs text-slate-500">
                  {repEmployeesServiceOnly
                    ? "Active service engineers only."
                    : "Active employees from rep list."}
                </p>
              </div>
            ) : null}
          </>
        ) : null}

        {isSbiUi && expenseStatus === "food" ? (
          <div>
            <label className="block text-sm font-medium mb-1">Food Cost *</label>
            <input
              type="number"
              min={0}
              max={SBI_FOOD_MAX_AMOUNT}
              step="0.01"
              {...register("MealsCost", {
                required: true,
                max: {
                  value: SBI_FOOD_MAX_AMOUNT,
                  message: `Maximum ₹${SBI_FOOD_MAX_AMOUNT}`,
                },
              })}
              className={fieldClass}
            />
            <p className="mt-1 text-xs text-slate-500">
              Food allowance is ₹{SBI_FOOD_MAX_AMOUNT} per 24 hours.
            </p>
          </div>
        ) : null}
        {isSbiUi && expenseStatus === "hotel" ? (
          <div>
            <label className="block text-sm font-medium mb-1">Room Cost *</label>
            <input
              type="number"
              min={0}
              max={SBI_HOTEL_MAX_AMOUNT}
              step="0.01"
              {...register("HotelCost", {
                required: true,
                max: {
                  value: SBI_HOTEL_MAX_AMOUNT,
                  message: `Maximum ₹${SBI_HOTEL_MAX_AMOUNT}`,
                },
              })}
              className={fieldClass}
            />
            <p className="mt-1 text-xs text-slate-500">
              Room allowance is ₹{SBI_HOTEL_MAX_AMOUNT} per 24 hours.
            </p>
          </div>
        ) : null}
        {isSbiUi && expenseStatus === "other" ? (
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

      {!isSbiUi ? (
        <div>
          <label className="block text-sm font-medium mb-1">Description *</label>
          <textarea
            {...register("description", { required: true })}
            className={fieldClass}
            rows={4}
          />
        </div>
      ) : null}

      <div>
        <label className="block text-sm font-medium mb-1">
          Attachments (Multiple files allowed)
        </label>
        <input
          type="file"
          {...register("attachments")}
          multiple
          className={fieldClass}
        />
      </div>

      <div className="flex flex-col sm:flex-row justify-between gap-4">
        <button
          type="button"
          onClick={handleReset}
          className={
            isSbiUi
              ? "w-full cursor-pointer rounded-xl border border-slate-200 bg-slate-50 px-6 py-3 text-sm font-semibold text-slate-700 hover:bg-white sm:w-auto"
              : "w-full sm:w-auto px-6 py-3 bg-gray-500 text-gray-100 rounded-lg hover:bg-gray-600 cursor-pointer"
          }
        >
          Reset
        </button>

        <button
          type="submit"
          disabled={isSubmitting}
          className={
            isSbiUi
              ? "w-full cursor-pointer rounded-xl bg-violet-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-violet-700 disabled:opacity-50 sm:w-auto"
              : "w-full sm:w-auto px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          }
        >
          {isSubmitting ? "Submitting..." : "Add Expense"}
        </button>
      </div>
    </form>
  );
}