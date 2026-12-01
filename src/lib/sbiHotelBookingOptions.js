export const SBI_HOTEL_BOOKING_OPTIONS = [
  { value: "by_employee", label: "Room booked by employee" },
  { value: "by_company", label: "Room booked by company" },
];

export function labelForSbiHotelBooking(value) {
  const key = normalizeSbiHotelBooking(value);
  const opt = SBI_HOTEL_BOOKING_OPTIONS.find((o) => o.value === key);
  if (opt) return opt.label;
  if (key === "by_himself" || key === "by_employee") return "Room booked by employee";
  if (key === "by_company") return "Room booked by company";
  return value || "";
}

export function normalizeSbiHotelBooking(value) {
  const v = String(value || "").trim().toLowerCase();
  if (
    v === "by_employee" ||
    v === "by_himself" ||
    v === "by himself" ||
    v === "hotel booked by employee" ||
    v === "room booked by employee"
  ) {
    return "by_employee";
  }
  if (
    v === "by_company" ||
    v === "by company" ||
    v === "hotel booked by company" ||
    v === "room booked by company"
  ) {
    return "by_company";
  }
  return v || "";
}