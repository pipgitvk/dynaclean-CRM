"use client";

import TypeableDateFilterInput from "@/components/ui/TypeableDateFilterInput";
import Link from "next/link";
import dayjs from "dayjs";
import { useState, useEffect, useCallback, useMemo } from "react";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import {
  Eye,
  CreditCard,
  Pencil,
  Link as LinkIcon,
  Search,
  CalendarDays,
  ChevronDown,
  RotateCcw,
  ReceiptIndianRupee,
  Filter,
} from "lucide-react";
import Modal from "./Model";
import {
  ExpenseSbiSummaryCard,
  ExpenseApprovalStatusBadge,
  ExpenseRowImageAttachments,
  ExpenseAmountApprovalCell,
  ExpenseLinkedStatementsCell,
  ExpenseServiceTypeAndModeCell,
  ExpenseStateAreaCell,
  expenseSbiFilterInputClass,
  expenseSbiSelectClass,
  expenseSbiSelectCompactClass,
  expenseSbiSelectContainedClass,
  expenseSbiSelectChevronClass,
  formatExpenseStatusLabel,
} from "@/components/ServiceBeforeInstallation/ExpenseApprovalSbiUi";
import StatementLinkModal from "./StatementLinkModal";
import MultiStatementLinkModal from "./MultiStatementLinkModal";
import ExpenseSbiApprovalActions, {
  canManageExpenseApproval,
} from "@/components/ServiceBeforeInstallation/ExpenseSbiApprovalActions";
import {
  CompactActionDivider,
  CompactActionGroup,
  CompactActionIcon,
} from "@/components/ui/CompactActionIcons";
import { canProcessExpensePaymentRole } from "@/lib/roleKeyUtils";
import { expenseHasLinkedStatements } from "@/lib/expenseLinkedStatements";
import {
  clearSbiExpenseApprovalFilters,
  readSbiExpenseApprovalFilters,
  writeSbiExpenseApprovalFilters,
} from "@/lib/sbiExpenseApprovalFilterStorage";
import { limitExpenseRowsToServiceEngineers } from "@/lib/expenseViewerScope";
import {
  SBI_APPROVAL_STATUS_FILTER_OPTIONS,
  SBI_EXPENSE_MODE_OPTIONS,
  SBI_SERVICE_TYPE_OPTIONS,
  SBI_TRAVEL_MODE_OPTIONS,
} from "@/lib/sbiExpenseFilterOptions";

function isInactiveExpenseEmployee(row) {
  return Number(row?.employee_status) === 0;
}

function formatExpenseUsername(row) {
  const name = row?.username || "";
  if (!isInactiveExpenseEmployee(row)) return name;
  return (
    <>
      {name}
      <span className="ml-1 text-xs font-medium text-amber-700">(Inactive)</span>
    </>
  );
}

function formatExpenseTravelDate(value) {
  if (value == null || value === "" || value === "0000-00-00") return "-";
  const d = dayjs(value);
  return d.isValid() ? d.format("DD-MM-YYYY") : "-";
}

function formatExpenseSubmitTimestamp(value) {
  if (value == null || value === "" || value === "0000-00-00") return "-";
  const d = dayjs(value);
  return d.isValid() ? d.format("DD-MM-YYYY HH:mm") : "-";
}

function normalizeExpenseModeKey(row) {
  return String(row.expense_status || "").trim().toLowerCase();
}

function normalizeServiceTypeKey(row) {
  return String(row.service_type || "").trim().toLowerCase();
}

function rowTravelModeValue(row) {
  return String(row.travel_mode || row.ConveyanceMode || "").trim();
}

function formatExpenseTravelMode(row) {
  const v = rowTravelModeValue(row);
  const trainClass = String(row.train_class || "").trim();
  if (!v || v === "-") return trainClass || "-";
  if (trainClass) return `${v} — ${trainClass}`;
  return v;
}

function expenseRowTotalAmount(row) {
  return (
    Number(row.TicketCost || 0) +
    Number(row.HotelCost || 0) +
    Number(row.MealsCost || 0) +
    Number(row.OtherExpenses || 0)
  );
}

function buildExpenseRowSearchText(row) {
  const total = expenseRowTotalAmount(row);
  const approved = Number(row.approved_amount || 0);
  const chunks = [];

  for (const v of Object.values(row)) {
    if (v == null || v === "") continue;
    chunks.push(String(v));
  }

  chunks.push(total.toFixed(2), String(total));
  if (approved > 0) {
    chunks.push(approved.toFixed(2), String(approved));
  }

  ["TicketCost", "HotelCost", "MealsCost", "OtherExpenses"].forEach((key) => {
    const n = Number(row[key] || 0);
    if (n > 0) {
      chunks.push(n.toFixed(2), String(n));
    }
  });

  chunks.push(
    formatExpenseTravelMode(row),
    formatExpenseStatusLabel(row.expense_status),
    formatExpenseTravelDate(row.TravelDate),
    formatExpenseSubmitTimestamp(row.timestamp),
    row.timestamp ? dayjs(row.timestamp).format("YYYY-MM-DD") : "",
    String(row.username || ""),
    String(row.approval_status || ""),
    String(row.service_type || ""),
    String(row.state || ""),
    String(row.address || ""),
    row.service_id ? `#${row.service_id}` : "",
    String(row.service_id || ""),
    String(row.rejection_remark || ""),
    `₹${total.toFixed(2)}`,
    approved > 0 ? `₹${approved.toFixed(2)}` : "",
  );

  try {
    const linked = JSON.parse(row.linked_statement_ids || "[]");
    if (Array.isArray(linked)) {
      linked.forEach((id) => {
        chunks.push(String(id), `#${id}`);
      });
    }
  } catch {
    const raw = String(row.linked_statement_ids || "").trim();
    if (raw) chunks.push(raw);
  }

  return chunks.join(" ").toLowerCase();
}

/** SBI — submit on/after this date (inclusive), approved, statement not linked */
const SBI_PENDING_LINK_STATEMENTS_FROM_DATE = "2026-05-10";
const EXPENSE_SUMMARY_BUCKET_TOTAL = "total";

function expenseSubmitOnOrAfterSbiLinkCutoff(row) {
  const ts = row?.timestamp;
  if (!ts || ts === "0000-00-00 00:00:00" || ts === "0000-00-00") return false;
  const submitted = dayjs(ts);
  if (!submitted.isValid()) return false;
  return !submitted.isBefore(dayjs(SBI_PENDING_LINK_STATEMENTS_FROM_DATE), "day");
}

function isPendingLinkedStatementsRow(row, statusOfFn) {
  return (
    statusOfFn(row) === "approved" &&
    !expenseHasLinkedStatements(row) &&
    expenseSubmitOnOrAfterSbiLinkCutoff(row)
  );
}

function expenseRowMatchesSearch(row, rawQuery) {
  const q = String(rawQuery || "").trim().toLowerCase();
  if (!q) return true;

  const haystack = buildExpenseRowSearchText(row);
  const qPlain = q.replace(/[₹,]/g, "").trim();

  if (haystack.includes(q)) return true;
  if (qPlain && haystack.includes(qPlain)) return true;

  const tokens = qPlain.split(/\s+/).filter(Boolean);
  if (tokens.length > 1) {
    return tokens.every((token) => haystack.includes(token));
  }
  return false;
}

function expenseSummaryBucketMatches(row, bucket, { statusOf, isBlankAmount, isBlankDate }) {
  if (!bucket || bucket === "total") return true;
  const status = statusOf(row);
  switch (bucket) {
    case "rejected":
      return status === "rejected";
    case "approved":
      return status === "approved";
    case "pending_approval":
      return (
        (status === "pending" || status === "pending approval") &&
        isBlankAmount(row.approved_amount)
      );
    case "pending_payment":
      return status === "approved" && isBlankDate(row.payment_date);
    case "paid":
      return status === "approved" && !isBlankDate(row.payment_date);
    case "pending_linked_statements":
      return isPendingLinkedStatementsRow(row, statusOf);
    default:
      return true;
  }
}

function ExpenseSummaryCard({
  label,
  amount,
  caption,
  borderClass,
  active,
  clickable,
  onClick,
}) {
  const shell = `bg-white p-4 rounded-lg shadow border-l-4 ${borderClass} text-left w-full`;
  const interactive = clickable
    ? ` cursor-pointer transition hover:shadow-md hover:-translate-y-0.5 ${
        active ? "ring-2 ring-offset-2 ring-slate-400/80" : ""
      }`
    : "";

  const inner = (
    <>
      <div className="text-sm text-gray-500 font-medium uppercase tracking-wider">{label}</div>
      <div className="text-2xl font-bold text-gray-800">₹{amount.toFixed(2)}</div>
      <div className="text-xs text-gray-500 mt-1">{caption}</div>
    </>
  );

  if (clickable) {
    return (
      <button type="button" onClick={onClick} className={`${shell} ${interactive}`}>
        {inner}
      </button>
    );
  }

  return <div className={shell}>{inner}</div>;
}

function getCurrentMonthDateRange() {
  const ref = dayjs();
  return {
    fromDate: ref.startOf("month").format("YYYY-MM-DD"),
    toDate: ref.endOf("month").format("YYYY-MM-DD"),
  };
}

function getLastMonthDateRange() {
  const ref = dayjs().subtract(1, "month");
  return {
    fromDate: ref.startOf("month").format("YYYY-MM-DD"),
    toDate: ref.endOf("month").format("YYYY-MM-DD"),
  };
}

function createDefaultExpenseFilters({ sbi: _sbi = false } = {}) {
  const { fromDate, toDate } = getCurrentMonthDateRange();
  return {
    searchQuery: "",
    fromDate,
    toDate,
    selectedEmployee: "",
    selectedStatus: "",
    selectedServiceType: "",
    selectedExpenseMode: "",
    selectedTravelMode: "",
    completionTaskFromDate: "",
    completionTaskToDate: "",
  };
}

/** Calendar day for filters (avoids UTC shift on DB date/datetime strings). */
function toExpenseFilterDay(value) {
  if (value == null || value === "" || value === "0000-00-00" || value === "0000-00-00 00:00:00") {
    return null;
  }
  const raw = String(value).trim();
  const isoDate = raw.match(/^(\d{4}-\d{2}-\d{2})/)?.[1];
  if (isoDate) {
    const d = dayjs(isoDate, "YYYY-MM-DD", true);
    return d.isValid() ? d : null;
  }
  const d = dayjs(raw);
  return d.isValid() ? d.startOf("day") : null;
}

function expenseRowDateInFilterRange(value, fromDate, toDate) {
  const from = String(fromDate || "").trim();
  const to = String(toDate || "").trim();
  if (!from && !to) return true;
  const rowDay = toExpenseFilterDay(value);
  if (!rowDay) return false;
  const fromDay = from ? toExpenseFilterDay(from) : null;
  const toDay = to ? toExpenseFilterDay(to) : null;
  if (fromDay && rowDay.isBefore(fromDay, "day")) return false;
  if (toDay && rowDay.isAfter(toDay, "day")) return false;
  return true;
}

export default function ExpenseTable({
  rows,
  role,
  approverUsername = "",
  serviceEngineerUsernames = [],
  clickableSummaryCards = false,
  uiVariant = "default",
  initialSummaryBucket = "",
  expensePageBase = "",
}) {
  const isSbiUi = uiVariant === "sbi";
  const restrictToServiceEngineers = limitExpenseRowsToServiceEngineers(role);

  const tableRows = useMemo(() => {
    if (!restrictToServiceEngineers) return rows;
    if (!Array.isArray(serviceEngineerUsernames) || serviceEngineerUsernames.length === 0) {
      return rows;
    }
    const allowed = new Set(
      serviceEngineerUsernames.map((u) => String(u).trim().toLowerCase()).filter(Boolean),
    );
    return rows.filter((row) =>
      allowed.has(String(row.username || "").trim().toLowerCase()),
    );
  }, [rows, restrictToServiceEngineers, serviceEngineerUsernames]);
  const showSbiApprovalActions =
    isSbiUi && canManageExpenseApproval(role);
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const dashboardBase = (() => {
    const match = pathname?.match(/^\/[\w-]+-dashboard/);
    return match ? match[0] : "/admin-dashboard";
  })();

  const expensesRoot = expensePageBase || `${dashboardBase}/expenses`;

  const filtersRequireApply = isSbiUi && clickableSummaryCards;
  const [sbiFiltersHydrated, setSbiFiltersHydrated] = useState(!filtersRequireApply);
  const [filterDraft, setFilterDraft] = useState(() =>
    createDefaultExpenseFilters({ sbi: isSbiUi }),
  );
  const [filterApplied, setFilterApplied] = useState(() =>
    createDefaultExpenseFilters({ sbi: isSbiUi }),
  );
  const activeFilters = filtersRequireApply ? filterApplied : filterDraft;
  const {
    searchQuery,
    fromDate,
    toDate,
    selectedEmployee,
    selectedStatus,
    selectedServiceType,
    selectedExpenseMode,
    selectedTravelMode,
    completionTaskFromDate,
    completionTaskToDate,
  } = activeFilters;
  const draftFilters = filterDraft;

  const patchFilter = useCallback(
    (patch, { applyNow = false } = {}) => {
      const shouldApply = applyNow || !filtersRequireApply;
      const completionDateTouched =
        isSbiUi &&
        (("completionTaskFromDate" in patch &&
          String(patch.completionTaskFromDate || "").trim()) ||
          ("completionTaskToDate" in patch &&
            String(patch.completionTaskToDate || "").trim()));
      setFilterDraft((prev) => {
        let next = { ...prev, ...patch };
        const hasCompletionDates =
          String(next.completionTaskFromDate || "").trim() ||
          String(next.completionTaskToDate || "").trim();
        const submitDatePatched =
          ("fromDate" in patch && String(patch.fromDate || "").trim()) ||
          ("toDate" in patch && String(patch.toDate || "").trim());
        if (isSbiUi && hasCompletionDates) {
          next = { ...next, fromDate: "", toDate: "" };
        }
        if (isSbiUi && submitDatePatched) {
          next = { ...next, completionTaskFromDate: "", completionTaskToDate: "" };
        }
        if (shouldApply) setFilterApplied(next);
        return next;
      });
      if (completionDateTouched) setDatePeriodMode("custom");
    },
    [filtersRequireApply, isSbiUi],
  );

  const filtersDirty = useMemo(() => {
    if (!filtersRequireApply) return false;
    return JSON.stringify(filterDraft) !== JSON.stringify(filterApplied);
  }, [filterDraft, filterApplied, filtersRequireApply]);

  /** SBI approval: table uses applied filters until user clicks Apply. */
  const filterPatchOpts = useMemo(
    () => (filtersRequireApply ? {} : { applyNow: true }),
    [filtersRequireApply],
  );

  /** SBI header period: today | lastMonth | custom */
  const [datePeriodMode, setDatePeriodMode] = useState(() =>
    isSbiUi ? "currentMonth" : "month",
  );
  const [summaryBucket, setSummaryBucket] = useState(() =>
    clickableSummaryCards ? EXPENSE_SUMMARY_BUCKET_TOTAL : null,
  );
  const [selectedExpenseIds, setSelectedExpenseIds] = useState(new Set());

  // Function to update URL search params
  const updateQueryParam = useCallback((name, value) => {
    const params = new URLSearchParams(searchParams.toString());
    if (value) {
      params.set(name, value);
    } else {
      params.delete(name);
    }
    router.push(`${pathname}?${params.toString()}`, { scroll: false });
  }, [searchParams, pathname, router]);

  const syncSummaryBucketInUrl = useCallback(
    (bucket) => {
      const params = new URLSearchParams(searchParams.toString());
      if (!bucket || bucket === EXPENSE_SUMMARY_BUCKET_TOTAL) {
        params.delete("bucket");
      } else {
        params.set("bucket", bucket);
      }
      const qs = params.toString();
      router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [searchParams, pathname, router],
  );

  const applyDraftFilters = useCallback(() => {
    setFilterApplied(filterDraft);
    updateQueryParam("username", filterDraft.selectedEmployee);
  }, [filterDraft, updateQueryParam]);

  useEffect(() => {
    if (!filtersRequireApply) return;
    const stored = readSbiExpenseApprovalFilters();
    if (stored?.filters) {
      const filters =
        stored.datePeriodMode === "month"
          ? { ...stored.filters, ...getLastMonthDateRange() }
          : stored.filters;
      setFilterDraft(filters);
      setFilterApplied(filters);
    }
    if (stored?.datePeriodMode) {
      const mode =
        stored.datePeriodMode === "month" ? "lastMonth" : stored.datePeriodMode;
      setDatePeriodMode(mode);
    }
    setSbiFiltersHydrated(true);
  }, [filtersRequireApply]);

  useEffect(() => {
    if (!filtersRequireApply || !sbiFiltersHydrated) return;
    writeSbiExpenseApprovalFilters({
      filters: filterApplied,
      datePeriodMode,
    });
  }, [filterApplied, datePeriodMode, filtersRequireApply, sbiFiltersHydrated]);

  // Sync with URL search params (deep-link username only; SBI keeps stored filters otherwise)
  useEffect(() => {
    if (filtersRequireApply && !sbiFiltersHydrated) return;
    const userParam = searchParams.get("username") || "";
    if (userParam) {
      patchFilter(
        {
          selectedEmployee: userParam,
          fromDate: "",
          toDate: "",
        },
        filterPatchOpts,
      );
    } else if (!filtersRequireApply) {
      patchFilter({ selectedEmployee: "" }, filterPatchOpts);
    }
  }, [searchParams, patchFilter, filtersRequireApply, sbiFiltersHydrated, filterPatchOpts]);

  useEffect(() => {
    if (filtersRequireApply && !sbiFiltersHydrated) return;
    if (!clickableSummaryCards) return;
    const bucket = String(initialSummaryBucket || "").trim();
    if (!bucket || bucket === EXPENSE_SUMMARY_BUCKET_TOTAL) {
      setSummaryBucket(EXPENSE_SUMMARY_BUCKET_TOTAL);
      return;
    }
    setSummaryBucket(bucket);
    if (bucket === "pending_linked_statements" && isSbiUi) {
      setDatePeriodMode("custom");
      patchFilter(
        {
          fromDate: SBI_PENDING_LINK_STATEMENTS_FROM_DATE,
          toDate: "",
        },
        filterPatchOpts,
      );
    }
  }, [
    initialSummaryBucket,
    clickableSummaryCards,
    isSbiUi,
    patchFilter,
    filtersRequireApply,
    sbiFiltersHydrated,
    filterPatchOpts,
  ]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
  const [isMultiLinkModalOpen, setIsMultiLinkModalOpen] = useState(false);
  const [selectedRow, setSelectedRow] = useState(null);
  const [selectedRowForLink, setSelectedRowForLink] = useState(null);
  const [sortConfig, setSortConfig] = useState({ key: null, direction: "asc" });

  const getRowTotal = (row) =>
    Number(row.TicketCost || 0) +
    Number(row.HotelCost || 0) +
    Number(row.MealsCost || 0) +
    Number(row.OtherExpenses || 0);

  const refreshExpenseRows = useCallback(() => {
    router.refresh();
  }, [router]);

  const isExpenseSettled = (row) => expenseHasLinkedStatements(row);

  const editExpenseAction = (row) => (
    <Link
      href={`${expensesRoot}/${row.ID}/edit`}
      className="inline-flex h-8 w-8 items-center justify-center text-yellow-600 hover:text-yellow-800"
      title="Edit expense"
    >
      <Pencil size={16} />
    </Link>
  );

  const payExpenseAction = (row) =>
    canProcessExpensePaymentRole(role) ? (
      <button
        type="button"
        onClick={() => {
          if (row.approval_status !== "Approved") {
            alert("Please Approve the expense first");
            return;
          }
          setSelectedRow(row);
          setIsModalOpen(true);
        }}
        className="inline-flex h-8 w-8 items-center justify-center text-green-600 hover:text-green-800"
        title={
          isSbiUi && row.approval_status === "Approved"
            ? "Process payment / link statement"
            : "Process payment"
        }
      >
        {isSbiUi && row.approval_status === "Approved" ? (
          <span className="relative inline-flex h-5 w-5 items-center justify-center">
            <CreditCard size={16} className="text-green-600" aria-hidden />
            <LinkIcon
              size={11}
              strokeWidth={2.5}
              className="absolute -bottom-0.5 -right-1 text-indigo-700"
              aria-hidden
            />
          </span>
        ) : (
          <CreditCard size={16} />
        )}
      </button>
    ) : (
      <span className="inline-block h-8 w-8 shrink-0" aria-hidden />
    );

  const renderExpenseSecondaryActions = useCallback(
    (row) => {
      const isPending =
        row.approval_status !== "Approved" && row.approval_status !== "Rejected";

      if (isSbiUi) {
        const payLabel =
          row.approval_status === "Approved"
            ? "Process payment / link statement"
            : "Process payment";
        return (
          <>
            <CompactActionIcon
              href={`${expensesRoot}/${row.ID}`}
              label="View expense"
              className="text-sky-600 hover:border-sky-200 hover:bg-sky-50 hover:text-sky-800"
            >
              <Eye className="h-[1.125rem] w-[1.125rem] stroke-[2.25]" />
            </CompactActionIcon>
            {canProcessExpensePaymentRole(role) ? (
              <>
                <CompactActionDivider />
                <CompactActionIcon
                  label={payLabel}
                  className="text-emerald-600 hover:border-emerald-200 hover:bg-emerald-50 hover:text-emerald-700"
                  onClick={() => {
                    if (row.approval_status !== "Approved") {
                      alert("Please Approve the expense first");
                      return;
                    }
                    setSelectedRow(row);
                    setIsModalOpen(true);
                  }}
                >
                  {row.approval_status === "Approved" ? (
                    <span className="relative inline-flex h-5 w-5 items-center justify-center">
                      <CreditCard
                        className="h-[1.125rem] w-[1.125rem] text-emerald-600"
                        aria-hidden
                      />
                      <LinkIcon
                        size={11}
                        strokeWidth={2.5}
                        className="absolute -bottom-0.5 -right-1 text-indigo-700"
                        aria-hidden
                      />
                    </span>
                  ) : (
                    <CreditCard className="h-[1.125rem] w-[1.125rem] stroke-[2.25]" />
                  )}
                </CompactActionIcon>
              </>
            ) : null}
            {isPending ? (
              <>
                <CompactActionDivider />
                <CompactActionIcon
                  href={`${expensesRoot}/${row.ID}/edit`}
                  label="Edit expense"
                  className="text-amber-700 hover:border-amber-200 hover:bg-amber-50 hover:text-amber-800"
                >
                  <Pencil className="h-[1.125rem] w-[1.125rem] stroke-[2.25]" />
                </CompactActionIcon>
              </>
            ) : null}
          </>
        );
      }

      return (
        <>
          <Link
            href={`${expensesRoot}/${row.ID}`}
            className="inline-flex h-8 w-8 items-center justify-center text-blue-600 hover:text-blue-800"
            title="View expense"
          >
            <Eye size={16} />
          </Link>
          {isPending ? editExpenseAction(row) : null}
          {row.approval_status === "Approved" ? (
            <button
              type="button"
              onClick={() => {
                setSelectedRowForLink(row);
                setIsLinkModalOpen(true);
              }}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-indigo-700 transition hover:bg-indigo-50 hover:text-indigo-900"
              title={isExpenseSettled(row) ? "Edit payment link" : "Link payment"}
            >
              <LinkIcon size={18} strokeWidth={2.35} aria-hidden />
            </button>
          ) : (
            <span className="inline-block h-8 w-8 shrink-0" aria-hidden />
          )}
          {payExpenseAction(row)}
        </>
      );
    },
    [expensesRoot, role, isSbiUi, isExpenseSettled, setSelectedRow, setIsModalOpen],
  );

  const isBlankAmount = (value) =>
    value == null || value === "" || Number.isNaN(Number(value)) || Number(value) <= 0;

  const isBlankDate = (value) => !value || value === "0000-00-00";

  const statusOf = (row) => (row.approval_status || "").toLowerCase();

  const rowMatchesSearchAndDate = (row) => {
    const matchesSearch = expenseRowMatchesSearch(row, searchQuery);
    const submitDateFilterActive =
      String(fromDate || "").trim() || String(toDate || "").trim();
    const completionDateFilterActive =
      isSbiUi &&
      (String(completionTaskFromDate || "").trim() ||
        String(completionTaskToDate || "").trim());
    let matchesDateRange = true;
    if (submitDateFilterActive && !(isSbiUi && completionDateFilterActive)) {
      const useSubmitTimestamp =
        isSbiUi ||
        (clickableSummaryCards && summaryBucket === "pending_linked_statements");
      const rowDate = useSubmitTimestamp ? row.timestamp : row.TravelDate;
      matchesDateRange = expenseRowDateInFilterRange(rowDate, fromDate, toDate);
    }
    return matchesSearch && matchesDateRange;
  };

  const bucketHelpers = { statusOf, isBlankAmount, isBlankDate };

  const rowMatchesEmployee = (row) =>
    !selectedEmployee ||
    String(row.username || "").trim() === String(selectedEmployee).trim();

  const rowMatchesCompletionTaskDate = (row) =>
    !isSbiUi ||
    expenseRowDateInFilterRange(
      row.TravelDate,
      completionTaskFromDate,
      completionTaskToDate,
    );

  const rowMatchesApprovalStatusFilter = (row) => {
    if (!selectedStatus) return true;
    return (
      row.approval_status === selectedStatus ||
      (selectedStatus === "Pending approval" &&
        (row.approval_status === "Pending" ||
          row.approval_status === "Pending approval"))
    );
  };

  const showSbiDetailFilters = isSbiUi && clickableSummaryCards;

  const rowMatchesSbiDetailFieldFilters = (row) => {
    if (!showSbiDetailFilters) return true;
    if (selectedServiceType) {
      if (normalizeServiceTypeKey(row) !== selectedServiceType.toLowerCase()) return false;
    }
    if (selectedExpenseMode) {
      if (normalizeExpenseModeKey(row) !== selectedExpenseMode.toLowerCase()) return false;
    }
    if (selectedTravelMode && rowTravelModeValue(row) !== selectedTravelMode) return false;
    return true;
  };

  /** Applied filter bar (search, dates, employee, SBI fields, status) — excludes summary card bucket. */
  const rowMatchesAppliedFilterBar = (row) =>
    rowMatchesSearchAndDate(row) &&
    rowMatchesEmployee(row) &&
    rowMatchesSbiDetailFieldFilters(row) &&
    rowMatchesCompletionTaskDate(row) &&
    rowMatchesApprovalStatusFilter(row);

  const rowMatchesTableContext = (row) => {
    if (!rowMatchesAppliedFilterBar(row)) return false;
    if (
      clickableSummaryCards &&
      summaryBucket &&
      summaryBucket !== EXPENSE_SUMMARY_BUCKET_TOTAL
    ) {
      return expenseSummaryBucketMatches(row, summaryBucket, bucketHelpers);
    }
    return true;
  };

  const toggleSummaryCard = (bucketId) => {
    if (bucketId === EXPENSE_SUMMARY_BUCKET_TOTAL) {
      setSummaryBucket(EXPENSE_SUMMARY_BUCKET_TOTAL);
      patchFilter({ selectedStatus: "" }, filterPatchOpts);
      syncSummaryBucketInUrl(EXPENSE_SUMMARY_BUCKET_TOTAL);
      return;
    }
    const activating = summaryBucket !== bucketId;
    if (activating && bucketId === "pending_linked_statements" && isSbiUi) {
      setDatePeriodMode("custom");
      patchFilter(
        {
          fromDate: SBI_PENDING_LINK_STATEMENTS_FROM_DATE,
          toDate: dayjs().format("YYYY-MM-DD"),
          selectedStatus: "",
        },
        filterPatchOpts,
      );
    } else {
      patchFilter({ selectedStatus: "" }, filterPatchOpts);
    }
    const nextBucket = activating ? bucketId : EXPENSE_SUMMARY_BUCKET_TOTAL;
    setSummaryBucket(nextBucket);
    syncSummaryBucketInUrl(nextBucket);
  };

  const employeePoolRows = clickableSummaryCards
    ? tableRows.filter(
        (row) => rowMatchesSearchAndDate(row) && rowMatchesEmployee(row),
      )
    : tableRows.filter(rowMatchesTableContext);

  const employees = useMemo(() => {
    const fromRows = Array.from(new Set(employeePoolRows.map((row) => row.username)))
      .filter(Boolean)
      .sort((a, b) => String(a).trim().localeCompare(String(b).trim()));
    if (
      restrictToServiceEngineers &&
      Array.isArray(serviceEngineerUsernames) &&
      serviceEngineerUsernames.length > 0
    ) {
      return [...serviceEngineerUsernames].sort((a, b) =>
        String(a).trim().localeCompare(String(b).trim()),
      );
    }
    return fromRows;
  }, [employeePoolRows, restrictToServiceEngineers, serviceEngineerUsernames]);

  const employeeInactiveByUsername = new Map();
  for (const row of tableRows) {
    const key = String(row.username || "").trim();
    if (!key) continue;
    if (isInactiveExpenseEmployee(row)) employeeInactiveByUsername.set(key, true);
  }

  const filteredRows = tableRows.filter((row) => rowMatchesTableContext(row));

  const isDirector = (role || "").toUpperCase() === "DIRECTOR";

  const getApprovedValue = (row) =>
    row.approval_status === "Rejected" ? 0 : Number(row.approved_amount || 0);

  const calculateTotals = (data) => {
    const summary = {
      totalAmount: 0,
      totalCount: 0,
      rejectedAmount: 0,
      rejectedCount: 0,
      approvedAmount: 0,
      approvedCount: 0,
      pendingApprovalAmount: 0,
      pendingApprovalCount: 0,
      pendingPaymentAmount: 0,
      pendingPaymentCount: 0,
      pendingLinkedStatementsAmount: 0,
      pendingLinkedStatementsCount: 0,
      paidAmount: 0,
      paidCount: 0,
    };

    data.forEach((row) => {
      const uploaded = getRowTotal(row);
      const approvedAmt = Number(row.approved_amount || 0);
      const status = statusOf(row);

      summary.totalAmount += uploaded;
      summary.totalCount += 1;

      if (status === "rejected") {
        summary.rejectedAmount += uploaded;
        summary.rejectedCount += 1;
      }

      if (status === "approved") {
        summary.approvedAmount += approvedAmt > 0 ? approvedAmt : uploaded;
        summary.approvedCount += 1;
      }

      if (
        (status === "pending" || status === "pending approval") &&
        isBlankAmount(row.approved_amount)
      ) {
        summary.pendingApprovalAmount += uploaded;
        summary.pendingApprovalCount += 1;
      }

      if (status === "approved" && isBlankDate(row.payment_date)) {
        summary.pendingPaymentAmount += approvedAmt > 0 ? approvedAmt : uploaded;
        summary.pendingPaymentCount += 1;
      }

      if (isPendingLinkedStatementsRow(row, statusOf)) {
        summary.pendingLinkedStatementsAmount += approvedAmt > 0 ? approvedAmt : uploaded;
        summary.pendingLinkedStatementsCount += 1;
      }

      if (status === "approved" && !isBlankDate(row.payment_date)) {
        summary.paidAmount += approvedAmt > 0 ? approvedAmt : uploaded;
        summary.paidCount += 1;
      }
    });

    return summary;
  };

  const summaryRows = clickableSummaryCards
    ? tableRows.filter((row) => rowMatchesAppliedFilterBar(row))
    : filteredRows;

  const {
    totalAmount,
    totalCount,
    rejectedAmount,
    rejectedCount,
    approvedAmount,
    approvedCount,
    pendingApprovalAmount,
    pendingApprovalCount,
    pendingPaymentAmount,
    pendingPaymentCount,
    pendingLinkedStatementsAmount,
    pendingLinkedStatementsCount,
    paidAmount,
    paidCount,
  } = calculateTotals(summaryRows);

  const handleSort = (key) => {
    setSortConfig((prev) =>
      prev.key === key
        ? { key, direction: prev.direction === "asc" ? "desc" : "asc" }
        : { key, direction: "asc" }
    );
  };

  const sortedRows = [...filteredRows].sort((a, b) => {
    if (!sortConfig.key) return 0;
    const dir = sortConfig.direction === "asc" ? 1 : -1;
    const key = sortConfig.key;

    const getVal = (row) => {
      switch (key) {
        case "ID":
          return Number(row.ID || 0);
        case "TravelDate":
          return row.TravelDate ? dayjs(row.TravelDate).valueOf() : 0;
        case "timestamp":
          return row.timestamp ? dayjs(row.timestamp).valueOf() : 0;
        case "expense_status":
          return (row.expense_status || "").toLowerCase();
        case "service_type":
          return (row.service_type || "").toLowerCase();
        case "service_id":
          return String(row.service_id || "");
        case "travel_mode":
          return formatExpenseTravelMode(row).toLowerCase();
        case "person_name":
          return (row.person_name || "").toLowerCase();
        case "person_contact":
          return (row.person_contact || "").toLowerCase();
        case "designation":
          return (row.designation || "").toLowerCase();
        case "state":
          return (row.state || "").toLowerCase();
        case "username":
          return (row.username || "").toLowerCase();
        case "FromLocation":
          return (row.FromLocation || "").toLowerCase();
        case "Tolocation":
          return (row.Tolocation || "").toLowerCase();
        case "Total":
          return getRowTotal(row);
        case "approved_amount":
          return getApprovedValue(row);
        case "payment_date":
          return row.payment_date && row.payment_date !== "0000-00-00"
            ? dayjs(row.payment_date).valueOf()
            : 0;
        case "approval_status":
          return (row.approval_status || "").toLowerCase();
        default:
          return 0;
      }
    };

    const va = getVal(a);
    const vb = getVal(b);
    if (typeof va === "string" || typeof vb === "string") {
      return va.localeCompare(vb) * dir;
    }
    return (va - vb) * dir;
  });

  const toggleExpenseSelection = (id, row) => {
    if (row.approval_status !== "Approved") {
      alert("Only approved expenses can be selected for linking");
      return;
    }
    if (isExpenseSettled(row)) {
      alert("Settled expenses cannot be selected");
      return;
    }
    setSelectedExpenseIds(prev => {
      const newSet = new Set(prev);
      if (newSet.has(id)) {
        newSet.delete(id);
      } else {
        newSet.add(id);
      }
      return newSet;
    });
  };

  const toggleSelectAll = () => {
    const eligibleRows = sortedRows.filter(row => 
      row.approval_status === "Approved" && !isExpenseSettled(row)
    );
    const currentlySelectedEligible = eligibleRows.filter(row => selectedExpenseIds.has(row.ID));
    if (currentlySelectedEligible.length === eligibleRows.length && eligibleRows.length > 0) {
      // Deselect only eligible ones
      setSelectedExpenseIds(prev => {
        const newSet = new Set(prev);
        eligibleRows.forEach(row => newSet.delete(row.ID));
        return newSet;
      });
    } else {
      // Select all eligible
      setSelectedExpenseIds(prev => {
        const newSet = new Set(prev);
        eligibleRows.forEach(row => newSet.add(row.ID));
        return newSet;
      });
    }
  };

  const calculateSelectedTotals = () => {
    let selectedTotalAmount = 0;
    let selectedApprovedAmount = 0;
    sortedRows.forEach(row => {
      if (selectedExpenseIds.has(row.ID)) {
        selectedTotalAmount += getRowTotal(row);
        const isRejected = row.approval_status === "Rejected";
        const rowApproved = Number(row.approved_amount || 0);
        if (!isRejected && rowApproved > 0) {
          selectedApprovedAmount += rowApproved;
        }
      }
    });
    return { selectedTotalAmount, selectedApprovedAmount };
  };

  const { selectedTotalAmount, selectedApprovedAmount } = calculateSelectedTotals();

  const SortIcon = ({ column }) => {
    if (sortConfig.key !== column) return null;
    return <span className="ml-1">{sortConfig.direction === "asc" ? "▲" : "▼"}</span>;
  };

  // Reset all filters
  const handleReset = () => {
    const defaults = {
      ...createDefaultExpenseFilters({ sbi: isSbiUi }),
      fromDate: "",
      toDate: "",
      completionTaskFromDate: "",
      completionTaskToDate: "",
    };
    setFilterDraft(defaults);
    setFilterApplied(defaults);
    const params = new URLSearchParams(searchParams.toString());
    params.delete("username");
    params.delete("bucket");
    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    if (clickableSummaryCards) setSummaryBucket(EXPENSE_SUMMARY_BUCKET_TOTAL);
    setDatePeriodMode("custom");
    if (filtersRequireApply) clearSbiExpenseApprovalFilters();
  };

  const currentMonthLabel = useMemo(() => dayjs().format("MMM YYYY"), []);
  const lastMonthLabel = useMemo(
    () => dayjs().subtract(1, "month").format("MMM YYYY"),
    [],
  );

  const handleDatePeriodModeChange = (mode) => {
    setDatePeriodMode(mode);
    if (clickableSummaryCards) setSummaryBucket(EXPENSE_SUMMARY_BUCKET_TOTAL);

    const today = dayjs().format("YYYY-MM-DD");
    if (mode === "today") {
      patchFilter({ fromDate: today, toDate: today }, filterPatchOpts);
      return;
    }
    if (mode === "currentMonth") {
      patchFilter(getCurrentMonthDateRange(), filterPatchOpts);
      return;
    }
    if (mode === "lastMonth") {
      patchFilter(getLastMonthDateRange(), filterPatchOpts);
      return;
    }
    // custom — keep existing from/to; user sets them in the filter bar
  };

  const handleCustomFromDate = (value) => {
    patchFilter({ fromDate: value }, filterPatchOpts);
    setDatePeriodMode("custom");
    if (clickableSummaryCards) setSummaryBucket(EXPENSE_SUMMARY_BUCKET_TOTAL);
  };

  const handleCustomToDate = (value) => {
    patchFilter({ toDate: value }, filterPatchOpts);
    setDatePeriodMode("custom");
    if (clickableSummaryCards) setSummaryBucket(EXPENSE_SUMMARY_BUCKET_TOTAL);
  };

  const handleCompletionTaskFromDate = (value) => {
    patchFilter({ completionTaskFromDate: value }, filterPatchOpts);
  };

  const handleCompletionTaskToDate = (value) => {
    patchFilter({ completionTaskToDate: value }, filterPatchOpts);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setSelectedRow(null);
  };

  const handlePaymentSuccess = () => {
    // You can update state or fetch the rows again to reflect the change in the table.
    // Example: setRows(updatedRows);
    closeModal(); // Close the modal
  };

  const handleLinkSuccess = (linkedIds) => {
    const linkedJson = JSON.stringify(linkedIds || []);
    const expenseId = selectedRowForLink?.ID;
    if (expenseId != null) {
      setSelectedRow((prev) =>
        prev && String(prev.ID) === String(expenseId)
          ? { ...prev, linked_statement_ids: linkedJson }
          : prev,
      );
      setSelectedRowForLink((prev) =>
        prev ? { ...prev, linked_statement_ids: linkedJson } : prev,
      );
    }
  };

  const tableWrapperClass = isSbiUi
    ? "hidden md:block w-full overflow-auto border-y border-violet-100/80 bg-white"
    : "hidden md:block overflow-auto bg-white shadow rounded-lg";
  const sbiTableBleedClass = isSbiUi ? "-mx-4 sm:-mx-6" : "";

  const tableHeadClass = isSbiUi
    ? "bg-violet-50/90 sticky top-0 z-10"
    : "bg-gray-100 sticky top-0 z-10";

  const tableHeadRowClass = isSbiUi
    ? "text-left text-xs font-bold uppercase tracking-wide text-violet-900/90"
    : "text-left font-semibold text-gray-700";

  const tableBodyClass = isSbiUi
    ? "divide-y divide-violet-50 text-slate-800"
    : "text-gray-800 divide-y divide-gray-200";

  const tableRowClass = (idx) =>
    isSbiUi ? (idx % 2 === 0 ? "bg-white" : "bg-slate-50/60") : "";

  const engineerColumnLabel = isSbiUi ? "Engineer Name" : "Username";
  const allEngineersFilterLabel =
    restrictToServiceEngineers && isSbiUi
      ? "All service engineers"
      : isSbiUi
        ? "All Engineers"
        : "All Employees";
  const travelFromColumnLabel = isSbiUi ? "Travel From" : "From";
  const travelToColumnLabel = isSbiUi ? "Travel To" : "To";
  const travelDateColumnLabel = isSbiUi ? "Date of Completion Task" : "Date";
  const submitExpenseDateColumnLabel = isSbiUi ? "Date of Submit Expense" : null;
  const expAmountColumnLabel = isSbiUi ? "Exp Amount" : "Total";

  return (
    <div className={isSbiUi ? "space-y-5" : "space-y-4"}>
      {isSbiUi ? (
        <div className="flex flex-col gap-4 border-b border-violet-100/80 pb-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <div className="shrink-0 rounded-xl bg-gradient-to-br from-violet-600 to-violet-800 p-2.5 text-white shadow-lg shadow-violet-500/25">
              <ReceiptIndianRupee className="h-5 w-5" strokeWidth={2.25} aria-hidden />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-slate-900 sm:text-xl">
                Expense Approval Dashboard
              </h2>
              <p className="mt-0.5 text-sm text-slate-500">
                Review employee uploads, approvals, and pending payments
              </p>
            </div>
          </div>
          <div className="relative w-full max-w-[14rem] sm:w-auto">
            <CalendarDays
              className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-violet-600"
              aria-hidden
            />
            <select
              value={datePeriodMode}
              onChange={(e) => handleDatePeriodModeChange(e.target.value)}
              className={`${expenseSbiSelectClass} ${expenseSbiSelectContainedClass} w-full pl-10 font-semibold`}
              aria-label="Date period"
            >
              <option value="today">Today</option>
              <option value="currentMonth">This month ({currentMonthLabel})</option>
              <option value="lastMonth">Last month ({lastMonthLabel})</option>
              <option value="custom">Custom date</option>
            </select>
            <span className={expenseSbiSelectChevronClass} aria-hidden>
              <ChevronDown className="h-4 w-4" />
            </span>
          </div>
        </div>
      ) : null}

      {/* Summary Cards */}
      <div
        className={
          isSbiUi
            ? `grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 ${isDirector ? "xl:grid-cols-4 2xl:grid-cols-7" : "xl:grid-cols-3 2xl:grid-cols-6"}`
            : `grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 ${isDirector ? "xl:grid-cols-6" : "xl:grid-cols-5"} gap-4 mb-4`
        }
      >
        {isSbiUi ? (
          <>
            <ExpenseSbiSummaryCard
              bucketId="total"
              label="Total"
              amount={totalAmount}
              caption={`${totalCount} uploaded by engineers`}
              clickable={clickableSummaryCards}
              active={summaryBucket === EXPENSE_SUMMARY_BUCKET_TOTAL}
              onClick={() => toggleSummaryCard("total")}
            />
            <ExpenseSbiSummaryCard
              bucketId="rejected"
              label="Rejected"
              amount={rejectedAmount}
              caption={`${rejectedCount} rejected`}
              clickable={clickableSummaryCards}
              active={summaryBucket === "rejected"}
              onClick={() => toggleSummaryCard("rejected")}
            />
            <ExpenseSbiSummaryCard
              bucketId="approved"
              label="Approved"
              amount={approvedAmount}
              caption={`${approvedCount} approved`}
              clickable={clickableSummaryCards}
              active={summaryBucket === "approved"}
              onClick={() => toggleSummaryCard("approved")}
            />
            <ExpenseSbiSummaryCard
              bucketId="pending_approval"
              label="Pending approval"
              amount={pendingApprovalAmount}
              caption={`${pendingApprovalCount} pending, amount blank`}
              clickable={clickableSummaryCards}
              active={summaryBucket === "pending_approval"}
              onClick={() => toggleSummaryCard("pending_approval")}
            />
            <ExpenseSbiSummaryCard
              bucketId="pending_payment"
              label="Pending for payment"
              amount={pendingPaymentAmount}
              caption={`${pendingPaymentCount} approved, not paid`}
              clickable={clickableSummaryCards}
              active={summaryBucket === "pending_payment"}
              onClick={() => toggleSummaryCard("pending_payment")}
            />
            <ExpenseSbiSummaryCard
              bucketId="pending_linked_statements"
              label="Paid but not linked"
              amount={pendingLinkedStatementsAmount}
              caption={`${pendingLinkedStatementsCount} approved · no statement link · submit ≥ 10-05-2026`}
              clickable={clickableSummaryCards}
              active={summaryBucket === "pending_linked_statements"}
              onClick={() => toggleSummaryCard("pending_linked_statements")}
            />
            {isDirector ? (
              <ExpenseSbiSummaryCard
                bucketId="paid"
                label="Paid"
                amount={paidAmount}
                caption={`${paidCount} paid`}
                clickable={clickableSummaryCards}
                active={summaryBucket === "paid"}
                onClick={() => toggleSummaryCard("paid")}
              />
            ) : null}
          </>
        ) : (
          <>
            <ExpenseSummaryCard
              label="Total"
              amount={totalAmount}
              caption={`${totalCount} uploaded by employees`}
              borderClass="border-blue-600"
              clickable={clickableSummaryCards}
              active={summaryBucket === EXPENSE_SUMMARY_BUCKET_TOTAL}
              onClick={() => toggleSummaryCard("total")}
            />
            <ExpenseSummaryCard
              label="Rejected"
              amount={rejectedAmount}
              caption={`${rejectedCount} rejected`}
              borderClass="border-red-600"
              clickable={clickableSummaryCards}
              active={summaryBucket === "rejected"}
              onClick={() => toggleSummaryCard("rejected")}
            />
            <ExpenseSummaryCard
              label="Approved"
              amount={approvedAmount}
              caption={`${approvedCount} approved`}
              borderClass="border-green-600"
              clickable={clickableSummaryCards}
              active={summaryBucket === "approved"}
              onClick={() => toggleSummaryCard("approved")}
            />
            <ExpenseSummaryCard
              label="Pending approval"
              amount={pendingApprovalAmount}
              caption={`${pendingApprovalCount} pending, amount blank`}
              borderClass="border-yellow-600"
              clickable={clickableSummaryCards}
              active={summaryBucket === "pending_approval"}
              onClick={() => toggleSummaryCard("pending_approval")}
            />
            <ExpenseSummaryCard
              label="Pending for payment"
              amount={pendingPaymentAmount}
              caption={`${pendingPaymentCount} approved, not paid`}
              borderClass="border-orange-600"
              clickable={clickableSummaryCards}
              active={summaryBucket === "pending_payment"}
              onClick={() => toggleSummaryCard("pending_payment")}
            />
            {isDirector && (
              <ExpenseSummaryCard
                label="Paid"
                amount={paidAmount}
                caption={`${paidCount} paid`}
                borderClass="border-teal-600"
                clickable={clickableSummaryCards}
                active={summaryBucket === "paid"}
                onClick={() => toggleSummaryCard("paid")}
              />
            )}
          </>
        )}
        {selectedExpenseIds.size > 0 && (
          <div
            className={
              isSbiUi
                ? "rounded-2xl border border-violet-100 bg-violet-50/50 p-4 shadow-sm"
                : "bg-white p-4 rounded-lg shadow border-l-4 border-purple-600"
            }
          >
            <div className="flex justify-between items-start">
              <div>
                <div className="text-sm text-gray-500 font-medium uppercase tracking-wider">
                  Selected Approved Amount
                </div>
                <div className="text-2xl font-bold text-gray-800">
                  ₹{selectedApprovedAmount.toFixed(2)}
                </div>
              </div>
              <button
                onClick={() => setIsMultiLinkModalOpen(true)}
                className="text-purple-600 hover:text-purple-800 cursor-pointer"
                title="Link Payment"
                type="button"
              >
                <LinkIcon size={20} strokeWidth={2.35} className="text-indigo-700" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Filters */}
      <div
        className={
          isSbiUi
            ? `mb-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-3 ${
                showSbiDetailFilters
                  ? "flex flex-col gap-2.5"
                  : "flex flex-wrap items-center gap-2 sm:gap-3"
              }`
            : "mb-4 flex flex-wrap items-center gap-2 sm:gap-4"
        }
      >
        <div
          className={
            showSbiDetailFilters
              ? "flex flex-wrap items-end gap-2 sm:gap-2.5"
              : "contents"
          }
        >
          <div
            className={`relative min-w-[12rem] ${
              showSbiDetailFilters
                ? "w-full min-w-0 flex-1 basis-full sm:max-w-xs md:max-w-sm"
                : "w-full min-w-[12rem] flex-1 sm:max-w-md"
            }`}
          >
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden
            />
            <input
              type="text"
              placeholder={
                isSbiUi
                  ? showSbiDetailFilters
                    ? "Search amount, ID, engineer…"
                    : "Search amount, ID, engineer, service, location…"
                  : "Search amount, ID, name, location…"
              }
              value={draftFilters.searchQuery}
              onChange={(e) => patchFilter({ searchQuery: e.target.value })}
              onKeyDown={(e) => {
                if (filtersRequireApply && e.key === "Enter") {
                  e.preventDefault();
                  applyDraftFilters();
                }
              }}
              className={
                isSbiUi ? expenseSbiFilterInputClass : "w-full rounded-lg border px-4 py-2 sm:w-auto"
              }
            />
          </div>
          <div
            className={
              isSbiUi
                ? `relative min-w-0 shrink-0 ${
                    showSbiDetailFilters ? "w-full sm:w-[10.75rem]" : "w-full sm:w-auto sm:min-w-[9.5rem]"
                  }`
                : ""
            }
          >
            <select
              value={draftFilters.selectedEmployee}
              onChange={(e) => patchFilter({ selectedEmployee: e.target.value })}
              className={
                isSbiUi
                  ? `${expenseSbiSelectClass} ${expenseSbiSelectContainedClass} w-full`
                  : "w-full rounded-lg border px-4 py-2 sm:w-auto"
              }
            >
              <option value="">{allEngineersFilterLabel}</option>
              {employees.map((emp) => (
                <option key={emp} value={emp}>
                  {emp}
                  {employeeInactiveByUsername.has(String(emp).trim()) ? " (Inactive)" : ""}
                </option>
              ))}
            </select>
            {isSbiUi ? (
              <span className={expenseSbiSelectChevronClass} aria-hidden>
                <ChevronDown className="h-4 w-4" />
              </span>
            ) : null}
          </div>
          {!showSbiDetailFilters ? (
            <div className={isSbiUi ? "relative min-w-0 w-full sm:w-auto sm:min-w-[9.5rem]" : ""}>
              <select
                value={draftFilters.selectedStatus}
                onChange={(e) => {
                  patchFilter({ selectedStatus: e.target.value });
                  if (clickableSummaryCards) setSummaryBucket(EXPENSE_SUMMARY_BUCKET_TOTAL);
                }}
                className={
                  isSbiUi
                    ? `${expenseSbiSelectClass} ${expenseSbiSelectContainedClass} w-full`
                    : "w-full rounded-lg border px-4 py-2 sm:w-auto"
                }
              >
                <option value="">All Status</option>
                {SBI_APPROVAL_STATUS_FILTER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {isSbiUi ? (
                <span className={expenseSbiSelectChevronClass} aria-hidden>
                  <ChevronDown className="h-4 w-4" />
                </span>
              ) : null}
            </div>
          ) : null}
          <div
            className={
              isSbiUi
                ? `flex shrink-0 flex-col gap-0.5 ${showSbiDetailFilters ? "" : "w-full sm:w-auto"}`
                : `flex flex-wrap items-center gap-2 ${showSbiDetailFilters ? "shrink-0" : "w-full sm:w-auto"}`
            }
            role="group"
            aria-label={
              isSbiUi ? "Date of Submit Expense range" : "Travel date range"
            }
          >
            {isSbiUi ? (
              <span className="text-[10px] font-bold uppercase tracking-wide text-violet-800">
                Submit expense
              </span>
            ) : null}
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={
                  isSbiUi
                    ? "shrink-0 text-xs font-semibold text-slate-500"
                    : "hidden text-sm text-gray-500 sm:inline"
                }
              >
                From:
              </span>
              <TypeableDateFilterInput
                value={draftFilters.fromDate}
                onChange={
                  isSbiUi ? handleCustomFromDate : (value) => patchFilter({ fromDate: value })
                }
                aria-label={
                  isSbiUi ? "Date of Submit Expense from" : "Travel date from"
                }
                className={
                  isSbiUi
                    ? `rounded-xl border border-slate-200/90 bg-white px-3 py-2.5 text-sm shadow-sm ${
                        showSbiDetailFilters ? "w-[9.5rem] max-w-full" : "w-full sm:w-auto"
                      }`
                    : "w-full rounded-lg border px-4 py-2 sm:w-auto"
                }
              />
              <span
                className={
                  isSbiUi
                    ? "shrink-0 text-xs font-semibold text-slate-500"
                    : "hidden text-sm text-gray-500 sm:inline"
                }
              >
                To:
              </span>
              <TypeableDateFilterInput
                value={draftFilters.toDate}
                onChange={isSbiUi ? handleCustomToDate : (value) => patchFilter({ toDate: value })}
                aria-label={isSbiUi ? "Date of Submit Expense to" : "Travel date to"}
                className={
                  isSbiUi
                    ? `rounded-xl border border-slate-200/90 bg-white px-3 py-2.5 text-sm shadow-sm ${
                        showSbiDetailFilters ? "w-[9.5rem] max-w-full" : "w-full sm:w-auto"
                      }`
                    : "w-full rounded-lg border px-4 py-2 sm:w-auto"
                }
              />
            </div>
          </div>
          {isSbiUi ? (
            <div
              className={`flex shrink-0 flex-col gap-0.5 ${showSbiDetailFilters ? "" : "w-full sm:w-auto"}`}
              role="group"
              aria-label="Date of Completion Task range"
            >
              <span className="text-[10px] font-bold uppercase tracking-wide text-violet-800">
                Completion task
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <span className="shrink-0 text-xs font-semibold text-slate-500">From:</span>
                <TypeableDateFilterInput
                  value={draftFilters.completionTaskFromDate}
                  onChange={handleCompletionTaskFromDate}
                  aria-label="Date of Completion Task from"
                  className={`rounded-xl border border-slate-200/90 bg-white px-3 py-2.5 text-sm shadow-sm ${
                    showSbiDetailFilters ? "w-[9.5rem] max-w-full" : "w-full sm:w-auto"
                  }`}
                />
                <span className="shrink-0 text-xs font-semibold text-slate-500">To:</span>
                <TypeableDateFilterInput
                  value={draftFilters.completionTaskToDate}
                  onChange={handleCompletionTaskToDate}
                  aria-label="Date of Completion Task to"
                  className={`rounded-xl border border-slate-200/90 bg-white px-3 py-2.5 text-sm shadow-sm ${
                    showSbiDetailFilters ? "w-[9.5rem] max-w-full" : "w-full sm:w-auto"
                  }`}
                />
              </div>
            </div>
          ) : null}
          <div
            className={`flex flex-wrap items-center gap-2 ${
              showSbiDetailFilters ? "w-full sm:ml-auto sm:w-auto" : ""
            }`}
          >
            {showSbiDetailFilters ? (
              <span
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-violet-200 bg-white px-3 py-2 text-sm font-bold text-violet-900 shadow-sm"
                title="Rows shown in the table with current filters"
              >
                <span className="text-[10px] font-semibold uppercase tracking-wide text-violet-600">
                  Total
                </span>
                <span className="tabular-nums">{sortedRows.length}</span>
              </span>
            ) : null}
            {filtersRequireApply ? (
              <button
                type="button"
                onClick={applyDraftFilters}
                className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition sm:w-auto ${
                  filtersDirty
                    ? "bg-violet-600 ring-2 ring-violet-300/60 hover:bg-violet-700"
                    : "bg-violet-500 hover:bg-violet-600"
                }`}
              >
                <Filter className="h-4 w-4" aria-hidden />
                Apply
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleReset}
              className={
                isSbiUi
                  ? filtersRequireApply
                    ? "inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-400 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-500 sm:w-auto"
                    : "inline-flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-700 sm:w-auto"
                  : "w-full cursor-pointer rounded-lg bg-gray-300 px-4 py-2 text-sm transition-colors hover:bg-gray-400 sm:w-auto"
              }
            >
              {isSbiUi ? <RotateCcw className="h-4 w-4" aria-hidden /> : null}
              Reset
            </button>
          </div>
        </div>
        {showSbiDetailFilters ? (
          <div className="grid grid-cols-2 gap-2 border-t border-slate-100/90 pt-2.5 md:grid-cols-4">
            {[
              {
                id: "serviceType",
                label: "Service type",
                value: draftFilters.selectedServiceType,
                onChange: (val) => patchFilter({ selectedServiceType: val }),
                options: SBI_SERVICE_TYPE_OPTIONS,
                allLabel: "All types",
              },
              {
                id: "expenseMode",
                label: "Expense mode",
                value: draftFilters.selectedExpenseMode,
                onChange: (val) => patchFilter({ selectedExpenseMode: val }),
                options: SBI_EXPENSE_MODE_OPTIONS,
                allLabel: "All modes",
              },
              {
                id: "travelMode",
                label: "Travel mode",
                value: draftFilters.selectedTravelMode,
                onChange: (val) => patchFilter({ selectedTravelMode: val }),
                options: SBI_TRAVEL_MODE_OPTIONS,
                allLabel: "All travel",
              },
              {
                id: "approvalStatus",
                label: "Status",
                value: draftFilters.selectedStatus,
                onChange: (val) => {
                  patchFilter({ selectedStatus: val });
                  if (clickableSummaryCards) setSummaryBucket(EXPENSE_SUMMARY_BUCKET_TOTAL);
                },
                options: SBI_APPROVAL_STATUS_FILTER_OPTIONS,
                allLabel: "All status",
              },
            ].map(({ id, label, value, onChange, options, allLabel }) => (
              <div key={id} className="min-w-0">
                <label
                  htmlFor={`sbi-filter-${id}`}
                  className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wide text-slate-500"
                >
                  {label}
                </label>
                <div className="relative min-w-0">
                  <select
                    id={`sbi-filter-${id}`}
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    className={expenseSbiSelectCompactClass}
                  >
                    <option value="">{allLabel}</option>
                    {options.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <span className={`${expenseSbiSelectChevronClass} w-8`} aria-hidden>
                    <ChevronDown className="h-3.5 w-3.5" />
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>
      <div className={sbiTableBleedClass}>
      {/* Desktop Table View */}
      <div className={tableWrapperClass}>
        <table className="min-w-full table-auto text-sm">
          <thead className={tableHeadClass}>
            <tr className={tableHeadRowClass}>
              <th className="p-3">
                <input
                  type="checkbox"
                  checked={sortedRows.filter(row => 
                    row.approval_status === "Approved" && 
                    !isExpenseSettled(row)
                  ).length > 0 && selectedExpenseIds.size === sortedRows.filter(row => 
                    row.approval_status === "Approved" && 
                    !isExpenseSettled(row)
                  ).length}
                  onChange={toggleSelectAll}
                  className="w-4 h-4 cursor-pointer"
                />
              </th>
              <th onClick={() => handleSort("ID")} className="p-3 cursor-pointer select-none">ID<SortIcon column="ID" /></th>
              {isSbiUi ? (
                <>
                  <th
                    onClick={() => handleSort("timestamp")}
                    className="min-w-[11.5rem] whitespace-nowrap p-3 cursor-pointer select-none"
                  >
                    <span className="inline-flex items-center gap-1 whitespace-nowrap">
                      {submitExpenseDateColumnLabel}
                      <SortIcon column="timestamp" />
                    </span>
                  </th>
                  <th
                    onClick={() => handleSort("TravelDate")}
                    className="min-w-[7.5rem] whitespace-nowrap p-3 cursor-pointer select-none"
                  >
                    <span className="inline-flex items-center gap-1 whitespace-nowrap">
                      {travelDateColumnLabel}
                      <SortIcon column="TravelDate" />
                    </span>
                  </th>
                  <th
                    onClick={() => handleSort("username")}
                    className="min-w-[9.5rem] whitespace-nowrap p-3 cursor-pointer select-none pr-4"
                  >
                    <span className="inline-flex items-center gap-1 whitespace-nowrap">
                      {engineerColumnLabel}
                      <SortIcon column="username" />
                    </span>
                  </th>
                  <th
                    onClick={() => handleSort("service_type")}
                    className="min-w-[9.5rem] max-w-[14rem] p-3 cursor-pointer select-none"
                  >
                    <span className="inline-flex flex-col gap-0.5 leading-tight">
                      <span>Service Type</span>
                      <span className="text-[10px] font-semibold normal-case text-violet-700/80">
                        &amp; Expense Mode
                      </span>
                    </span>
                    <SortIcon column="service_type" />
                  </th>
                  <th
                    onClick={() => handleSort("state")}
                    className="min-w-[8.5rem] max-w-[12rem] p-3 cursor-pointer select-none"
                  >
                    <span className="inline-flex flex-col gap-0.5 leading-tight">
                      <span>State</span>
                      <span className="text-[10px] font-semibold normal-case text-violet-700/80">
                        &amp; Area
                      </span>
                    </span>
                    <SortIcon column="state" />
                  </th>
                  <th
                    onClick={() => handleSort("Total")}
                    className="min-w-[10rem] max-w-[14rem] p-3 cursor-pointer select-none"
                  >
                    <span className="inline-flex items-center gap-1 whitespace-nowrap">
                      Amount Details
                      <SortIcon column="Total" />
                    </span>
                  </th>
                  <th onClick={() => handleSort("FromLocation")} className="p-3 cursor-pointer select-none">
                    {travelFromColumnLabel}
                    <SortIcon column="FromLocation" />
                  </th>
                  <th onClick={() => handleSort("Tolocation")} className="p-3 cursor-pointer select-none">
                    {travelToColumnLabel}
                    <SortIcon column="Tolocation" />
                  </th>
                  <th
                    onClick={() => handleSort("travel_mode")}
                    className="min-w-[9rem] whitespace-nowrap p-3 cursor-pointer select-none"
                  >
                    Travel Mode
                    <SortIcon column="travel_mode" />
                  </th>
                  <th onClick={() => handleSort("approval_status")} className="p-3 cursor-pointer select-none">
                    Status
                    <SortIcon column="approval_status" />
                  </th>
                  <th className="min-w-[9rem] p-3">Linked Statements</th>
                  <th onClick={() => handleSort("payment_date")} className="p-3 cursor-pointer select-none">
                    Paid Date
                    <SortIcon column="payment_date" />
                  </th>
                  <th className="w-14 min-w-14 max-w-14 whitespace-nowrap p-2 text-center">
                    Image
                  </th>
                </>
              ) : (
                <>
                  <th
                    onClick={() => handleSort("TravelDate")}
                    className="p-3 cursor-pointer select-none"
                  >
                    <span className="inline-flex items-center gap-1 whitespace-nowrap">
                      {travelDateColumnLabel}
                      <SortIcon column="TravelDate" />
                    </span>
                  </th>
                  <th onClick={() => handleSort("username")} className="p-3 cursor-pointer select-none">
                    <span className="inline-flex items-center gap-1 whitespace-nowrap">
                      {engineerColumnLabel}
                      <SortIcon column="username" />
                    </span>
                  </th>
                  <th onClick={() => handleSort("FromLocation")} className="p-3 cursor-pointer select-none">
                    {travelFromColumnLabel}
                    <SortIcon column="FromLocation" />
                  </th>
                  <th onClick={() => handleSort("Tolocation")} className="p-3 cursor-pointer select-none">
                    {travelToColumnLabel}
                    <SortIcon column="Tolocation" />
                  </th>
                  <th onClick={() => handleSort("Total")} className="p-3 cursor-pointer select-none">
                    {expAmountColumnLabel}
                    <SortIcon column="Total" />
                  </th>
                  <th onClick={() => handleSort("approved_amount")} className="p-3 cursor-pointer select-none">
                    Approved Amt
                    <SortIcon column="approved_amount" />
                  </th>
                  <th className="p-3">Approved By</th>
                  <th onClick={() => handleSort("payment_date")} className="p-3 cursor-pointer select-none">
                    Payment Date
                    <SortIcon column="payment_date" />
                  </th>
                  <th onClick={() => handleSort("approval_status")} className="p-3 cursor-pointer select-none">
                    Status
                    <SortIcon column="approval_status" />
                  </th>
                </>
              )}
              {!isSbiUi ? <th className="p-3">Linked Statements</th> : null}
              <th className="p-3">Action</th>
            </tr>
          </thead>
          <tbody className={tableBodyClass}>
            {sortedRows.length > 0 ? (
              sortedRows.map((row, rowIdx) => {
                const totalCost =
                  Number(row.TicketCost || 0) +
                  Number(row.HotelCost || 0) +
                  Number(row.MealsCost || 0) +
                  Number(row.OtherExpenses || 0);

                return (
                  <tr key={row.ID} className={tableRowClass(rowIdx)}>
                    <td className="p-3">
                      <input
                        type="checkbox"
                        checked={selectedExpenseIds.has(row.ID)}
                        onChange={() => toggleExpenseSelection(row.ID, row)}
                        className="w-4 h-4 cursor-pointer"
                        disabled={row.approval_status !== "Approved" || isExpenseSettled(row)}
                      />
                    </td>
                    <td className="p-3">{row.ID}</td>
                    {isSbiUi ? (
                      <>
                        <td className="whitespace-nowrap p-3 text-xs tabular-nums sm:text-sm">
                          {formatExpenseSubmitTimestamp(row.timestamp)}
                        </td>
                        <td className="whitespace-nowrap p-3">
                          {formatExpenseTravelDate(row.TravelDate)}
                        </td>
                        <td className="min-w-[9.5rem] whitespace-nowrap p-3">
                          {formatExpenseUsername(row)}
                        </td>
                        <td className="p-3 align-top">
                          <ExpenseServiceTypeAndModeCell
                            serviceType={row.service_type}
                            serviceId={row.service_id}
                            expenseStatus={row.expense_status}
                          />
                        </td>
                        <td className="p-3 align-top">
                          <ExpenseStateAreaCell
                            state={row.state}
                            address={row.address}
                          />
                        </td>
                        <td className="p-3 align-top">
                          <ExpenseAmountApprovalCell
                            expAmount={`₹${totalCost.toFixed(2)}`}
                            approvedAmount={
                              row.approval_status === "Rejected" ||
                              !(Number(row.approved_amount) > 0)
                                ? "-"
                                : `₹${Number(row.approved_amount).toFixed(2)}`
                            }
                            approvedBy={row.approved_by}
                            rejectionRemark={
                              row.approval_status === "Rejected"
                                ? row.rejection_remark
                                : ""
                            }
                          />
                        </td>
                        <td className="p-3">{row.FromLocation}</td>
                        <td className="p-3">{row.Tolocation}</td>
                        <td
                          className="max-w-[10rem] truncate p-3 text-xs sm:text-sm"
                          title={formatExpenseTravelMode(row)}
                        >
                          {formatExpenseTravelMode(row)}
                        </td>
                        <td className="p-3">
                          <ExpenseApprovalStatusBadge status={row.approval_status} />
                        </td>
                        <td className="p-3 align-top">
                          <ExpenseLinkedStatementsCell
                            linkedStatementIdsRaw={row.linked_statement_ids}
                            statementBasePath={dashboardBase}
                            variant="sbi"
                          />
                        </td>
                        <td className="p-3">
                          {row.payment_date && row.payment_date !== "0000-00-00"
                            ? dayjs(row.payment_date).format("DD-MM-YYYY")
                            : "-"}
                        </td>
                        <td className="w-14 min-w-14 max-w-14 p-2 align-middle">
                          <ExpenseRowImageAttachments
                            attachmentsRaw={row.attachments}
                            variant="table"
                          />
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="p-3">{formatExpenseTravelDate(row.TravelDate)}</td>
                        <td className="p-3">{formatExpenseUsername(row)}</td>
                        <td className="p-3">{row.FromLocation}</td>
                        <td className="p-3">{row.Tolocation}</td>
                        <td className="p-3">₹{totalCost.toFixed(2)}</td>
                        <td className="p-3">
                          {row.approval_status === "Rejected" ||
                          !(Number(row.approved_amount) > 0)
                            ? "-"
                            : `₹${Number(row.approved_amount).toFixed(2)}`}
                        </td>
                        <td className="p-3">{row.approved_by || "-"}</td>
                        <td className="p-3">
                          {row.payment_date && row.payment_date !== "0000-00-00"
                            ? dayjs(row.payment_date).format("DD-MM-YYYY")
                            : "-"}
                        </td>
                        <td className="p-3">{row.approval_status}</td>
                      </>
                    )}
                    {!isSbiUi ? (
                      <td className="p-3 align-top">
                        <ExpenseLinkedStatementsCell
                          linkedStatementIdsRaw={row.linked_statement_ids}
                          statementBasePath={dashboardBase}
                          variant="default"
                        />
                      </td>
                    ) : null}
                    <td className="min-w-[10.5rem] p-3 align-top">
                      {isSbiUi ? (
                        <CompactActionGroup ariaLabel="Expense actions">
                          {renderExpenseSecondaryActions(row)}
                          {showSbiApprovalActions ? (
                            <>
                              <CompactActionDivider />
                              <ExpenseSbiApprovalActions
                                expenseId={row.ID}
                                totalAmount={totalCost}
                                approvalStatus={row.approval_status}
                                approverUsername={approverUsername}
                                onSuccess={refreshExpenseRows}
                              />
                            </>
                          ) : null}
                        </CompactActionGroup>
                      ) : (
                        <div className="flex flex-wrap items-center gap-2">
                          {renderExpenseSecondaryActions(row)}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td
                  colSpan={isSbiUi ? 16 : 13}
                  className="p-4 text-center text-gray-500"
                >
                  No entries found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {/* Mobile Card View */}
      <div className="md:hidden flex flex-col gap-4">
        {sortedRows.length === 0 && (
          <div className="text-center text-gray-500">No entries found.</div>
        )}

        {sortedRows.map((row) => {
          const totalCost =
            Number(row.TicketCost || 0) +
            Number(row.HotelCost || 0) +
            Number(row.MealsCost || 0) +
            Number(row.OtherExpenses || 0);

          return (
            <div
              key={row.ID}
              className="border rounded-lg p-4 shadow-sm bg-white text-sm space-y-1"
            >
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={selectedExpenseIds.has(row.ID)}
                  onChange={() => toggleExpenseSelection(row.ID, row)}
                  className="w-4 h-4 cursor-pointer"
                  disabled={row.approval_status !== "Approved" || isExpenseSettled(row)}
                />
                <strong>ID:</strong> {row.ID}
              </div>
              {!isSbiUi ? (
                <div>
                  <strong>Date:</strong> {formatExpenseTravelDate(row.TravelDate)}
                </div>
              ) : null}
              {isSbiUi ? (
                <div>
                  <strong>Date of Submit Expense:</strong>{" "}
                  {formatExpenseSubmitTimestamp(row.timestamp)}
                </div>
              ) : null}
              {isSbiUi ? (
                <div>
                  <strong>Date of Completion Task:</strong>{" "}
                  {formatExpenseTravelDate(row.TravelDate)}
                </div>
              ) : null}
              {isSbiUi ? (
                <div>
                  <strong>Engineer Name:</strong> {formatExpenseUsername(row)}
                </div>
              ) : null}
              {isSbiUi ? (
                <ExpenseServiceTypeAndModeCell
                  serviceType={row.service_type}
                  serviceId={row.service_id}
                  expenseStatus={row.expense_status}
                />
              ) : null}
              {isSbiUi ? (
                <div>
                  <strong className="block pb-1">State &amp; Area</strong>
                  <ExpenseStateAreaCell
                    state={row.state}
                    address={row.address}
                  />
                </div>
              ) : null}
              {isSbiUi ? (
                <ExpenseAmountApprovalCell
                  expAmount={`₹${totalCost.toFixed(2)}`}
                  approvedAmount={
                    row.approval_status === "Rejected" ||
                    !(Number(row.approved_amount) > 0)
                      ? "-"
                      : `₹${Number(row.approved_amount).toFixed(2)}`
                  }
                  approvedBy={row.approved_by}
                  rejectionRemark={
                    row.approval_status === "Rejected" ? row.rejection_remark : ""
                  }
                />
              ) : (
                <div>
                  <strong>Total:</strong> ₹{totalCost.toFixed(2)}
                </div>
              )}
              {!isSbiUi ? (
                <>
                  <div>
                    <strong>Approved Amt:</strong>{" "}
                    {row.approval_status === "Rejected" ||
                    !(Number(row.approved_amount) > 0)
                      ? "-"
                      : `₹${Number(row.approved_amount).toFixed(2)}`}
                  </div>
                  <div>
                    <strong>Approved By:</strong> {row.approved_by || "-"}
                  </div>
                </>
              ) : null}
              {isSbiUi ? (
                <>
                  <div>
                    <strong>Travel From:</strong> {row.FromLocation}
                  </div>
                  <div>
                    <strong>Travel To:</strong> {row.Tolocation}
                  </div>
                  <div>
                    <strong>Travel Mode:</strong> {formatExpenseTravelMode(row)}
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <strong>From:</strong> {row.FromLocation}
                  </div>
                  <div>
                    <strong>To:</strong> {row.Tolocation}
                  </div>
                </>
              )}
              {isSbiUi ? (
                <div>
                  <strong>Status:</strong>{" "}
                  <ExpenseApprovalStatusBadge status={row.approval_status} />
                </div>
              ) : (
                <div>
                  <strong>Status:</strong> {row.approval_status}
                </div>
              )}
              <div>
                <strong className="block pb-1">Linked Statements</strong>
                <ExpenseLinkedStatementsCell
                  linkedStatementIdsRaw={row.linked_statement_ids}
                  statementBasePath={dashboardBase}
                  variant={isSbiUi ? "sbi" : "default"}
                />
              </div>
              <div>
                <strong>{isSbiUi ? "Paid Date:" : "Payment Date:"}</strong>{" "}
                {row.payment_date && row.payment_date !== "0000-00-00"
                  ? dayjs(row.payment_date).format("DD-MM-YYYY")
                  : "-"}
              </div>
              {isSbiUi ? (
                <div className="flex items-center gap-2">
                  <strong>Image:</strong>
                  <ExpenseRowImageAttachments
                    attachmentsRaw={row.attachments}
                    variant="table"
                  />
                </div>
              ) : null}
              <div className="pt-2">
                {isSbiUi ? (
                  <CompactActionGroup ariaLabel="Expense actions">
                    {renderExpenseSecondaryActions(row)}
                    {showSbiApprovalActions ? (
                      <>
                        <CompactActionDivider />
                        <ExpenseSbiApprovalActions
                          expenseId={row.ID}
                          totalAmount={totalCost}
                          approvalStatus={row.approval_status}
                          approverUsername={approverUsername}
                          onSuccess={refreshExpenseRows}
                        />
                      </>
                    ) : null}
                  </CompactActionGroup>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    {renderExpenseSecondaryActions(row)}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {isSbiUi ? (
        <p className="px-4 pt-3 text-sm font-medium text-slate-500 sm:px-6">
          {sortedRows.length === 0
            ? "Showing 0 entries"
            : `Showing 1 to ${sortedRows.length} of ${sortedRows.length} entries`}
        </p>
      ) : null}
      </div>

      <Modal
        isOpen={isModalOpen}
        closeModal={closeModal}
        row={selectedRow}
        role={role}
        onPaymentSuccess={handlePaymentSuccess}
        uiVariant={isSbiUi ? "sbi" : "default"}
        onOpenLinkPayment={
          isSbiUi
            ? () => {
                setSelectedRowForLink(selectedRow);
                setIsLinkModalOpen(true);
              }
            : undefined
        }
        expenseSettled={
          selectedRow ? expenseHasLinkedStatements(selectedRow) : false
        }
      />

      <StatementLinkModal
        isOpen={isLinkModalOpen}
        closeModal={() => setIsLinkModalOpen(false)}
        row={selectedRowForLink}
        onLinkSuccess={handleLinkSuccess}
      />

      <MultiStatementLinkModal
        isOpen={isMultiLinkModalOpen}
        closeModal={() => setIsMultiLinkModalOpen(false)}
        selectedExpenseIds={selectedExpenseIds}
        selectedApprovedAmount={selectedApprovedAmount}
        onLinkSuccess={() => setSelectedExpenseIds(new Set())}
      />
    </div>
  );
}
