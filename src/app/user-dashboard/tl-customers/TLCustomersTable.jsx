"use client";

import TypeableDateFilterInput from "@/components/ui/TypeableDateFilterInput";
import {
  useState,
  useTransition,
  useMemo,
  useEffect,
  useRef,
  useCallback,
} from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  X,
  UserPlus,
  Edit,
  Eye,
  EyeOff,
  RefreshCw,
  Loader2,
  Shield,
  FileSpreadsheet,
  FileText,
} from "lucide-react";
import toast from "react-hot-toast";
import CustomerQuickViewModal from "@/components/Customers/CustomerQuickViewModal";
import CustomerSearchSuggestionItem from "@/components/Customers/CustomerSearchSuggestionItem";
import { applyTLCustomersChipFilter } from "@/lib/tlCustomersChipFilter";
import Link from "next/link";
import { NOTES_LANGUAGE_OPTIONS } from "@/constants/notesLanguageOptions";
import dayjs from "dayjs";
import {
  getTlCustomersTableTagOptions,
  getTlMultiTagChipClass,
} from "@/utils/tlFollowupTagOptions";
import { pickEffectiveNextFollowup } from "@/utils/tlNextFollowupResolve";
import {
  formatCrmDatetimeForISTDisplay,
  formatCrmDayjsForISTDisplay,
} from "@/lib/timezone";
import TLCustomerFollowUpCards from "@/components/TL/TLCustomerFollowUpCards";
import PreBookingModal from "@/components/PreBookingModal";
import PreBookingColumn from "@/components/PreBookingColumn";

export default function TLCustomersTable({
  customers,
  allCustomersForKPI = [],
  kpiStats = null,
  employees,
  productsList = [],
  searchParams,
  currentPage = 1,
  totalPages = 1,
  totalRecords = 0,
  pageSize = 50,
  isAdmin = false,
  tlOnly = true,
  preBookingOnly = false,
  isSuperAdmin = false,
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const persistedCustomers = useRef(customers);
  const persistedKpiStats = useRef(kpiStats);
  const persistedKpiRows = useRef(allCustomersForKPI);
  const persistedMeta = useRef({
    currentPage,
    totalPages,
    totalRecords,
    tlOnly,
    preBookingOnly,
  });

  useEffect(() => {
    if (!isPending) {
      persistedCustomers.current = customers;
      persistedKpiStats.current = kpiStats;
      persistedKpiRows.current = allCustomersForKPI;
      persistedMeta.current = {
        currentPage,
        totalPages,
        totalRecords,
        tlOnly,
        preBookingOnly,
      };
    }
  }, [
    isPending,
    customers,
    kpiStats,
    allCustomersForKPI,
    currentPage,
    totalPages,
    totalRecords,
    tlOnly,
    preBookingOnly,
  ]);

  const displayCustomers = isPending
    ? persistedCustomers.current
    : customers;
  const displayKpiStats = isPending ? persistedKpiStats.current : kpiStats;
  const displayKpiRows = isPending
    ? persistedKpiRows.current
    : allCustomersForKPI;
  const displayMeta = isPending
    ? persistedMeta.current
    : {
        currentPage,
        totalPages,
        totalRecords,
        tlOnly,
        preBookingOnly,
      };
  const viewTlOnly = displayMeta.tlOnly;
  const viewCurrentPage = displayMeta.currentPage;
  const viewTotalPages = displayMeta.totalPages;
  const viewTotalRecords = displayMeta.totalRecords;
  const [searchTerm, setSearchTerm] = useState(searchParams?.search || "");
  const [selectedEmployee, setSelectedEmployee] = useState(
    searchParams?.employee || "",
  );
  const [selectedStatus, setSelectedStatus] = useState(
    searchParams?.status || "",
  );
  const [selectedStage, setSelectedStage] = useState(searchParams?.stage || "");
  const [selectedTag, setSelectedTag] = useState(searchParams?.tag || "");
  const [selectedModel, setSelectedModel] = useState(
    searchParams?.model || "",
  );
  const [nextFromDate, setNextFromDate] = useState(
    searchParams?.nextFromDate || "",
  );
  const [nextToDate, setNextToDate] = useState(searchParams?.nextToDate || "");
  const [followedFromDate, setFollowedFromDate] = useState(
    searchParams?.followedFromDate || "",
  );
  const [followedToDate, setFollowedToDate] = useState(
    searchParams?.followedToDate || "",
  );
  const [selectedNotesLanguage, setSelectedNotesLanguage] = useState(
    searchParams?.notes_language || "",
  );
  const [assigningLead, setAssigningLead] = useState(null);
  const [latestquote, setLatestquote] = useState([]);
  const [selectedEmpForAssign, setSelectedEmpForAssign] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");
  const [showQuotePopup, setShowQuotePopup] = useState(false);
  const [loading, setLoading] = useState(false);
  const [exportingFormat, setExportingFormat] = useState(null);
  const [products, setProducts] = useState(productsList);
  const [showProductsDropdown, setShowProductsDropdown] = useState(false);
  const [productSearch, setProductSearch] = useState("");
  const [preBookingModal, setPreBookingModal] = useState({
    isOpen: false,
    customerId: null,
    customerName: null,
  });
  const [searchSuggestions, setSearchSuggestions] = useState([]);
  const [searchSuggestOpen, setSearchSuggestOpen] = useState(false);
  const [searchSuggestLoading, setSearchSuggestLoading] = useState(false);
  const [searchSuggestHighlight, setSearchSuggestHighlight] = useState(-1);
  const searchSuggestRef = useRef(null);
  const searchSuggestDebounceRef = useRef(null);
  const searchSuggestAbortRef = useRef(null);
  const [customerQuickViewModal, setCustomerQuickViewModal] = useState(null);
  const [hiddenTlMap, setHiddenTlMap] = useState({});
  const [togglingTlId, setTogglingTlId] = useState(null);

  const isLeadHiddenFromTlReport = (customer) => {
    const key = String(customer.customer_id);
    if (key in hiddenTlMap) return hiddenTlMap[key];
    return Boolean(Number(customer.hide_from_tl_report || 0));
  };

  const handleToggleHideFromTlReport = async (customer) => {
    const key = String(customer.customer_id);
    const current = isLeadHiddenFromTlReport(customer);
    const next = !current;
    setTogglingTlId(key);
    try {
      const res = await fetch("/api/admin/tl-report-visibility", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: customer.customer_id,
          hideFromTlReport: next,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        toast.error(data?.error || "Failed to update TL Report visibility.");
        return;
      }
      setHiddenTlMap((prev) => ({ ...prev, [key]: Boolean(data.hideFromTlReport) }));
      toast.success(
        data.hideFromTlReport
          ? `Lead #${customer.customer_id} hidden from TL Report.`
          : `Lead #${customer.customer_id} visible in TL Report.`
      );
    } catch {
      toast.error("Network error while updating visibility.");
    } finally {
      setTogglingTlId(null);
    }
  };

  const fetchSearchSuggestions = useCallback((q) => {
    if (searchSuggestDebounceRef.current) {
      clearTimeout(searchSuggestDebounceRef.current);
    }
    const trimmed = String(q ?? "").trim();
    if (trimmed.length < 2) {
      setSearchSuggestions([]);
      setSearchSuggestOpen(false);
      setSearchSuggestLoading(false);
      return;
    }

    searchSuggestDebounceRef.current = setTimeout(async () => {
      if (searchSuggestAbortRef.current) {
        searchSuggestAbortRef.current.abort();
      }
      const controller = new AbortController();
      searchSuggestAbortRef.current = controller;
      setSearchSuggestLoading(true);
      try {
        const res = await fetch(
          `/api/tl-customers/search-suggestions?q=${encodeURIComponent(trimmed)}`,
          { cache: "no-store", signal: controller.signal },
        );
        const data = await res.json();
        if (data.success && Array.isArray(data.suggestions)) {
          setSearchSuggestions(data.suggestions);
          setSearchSuggestOpen(data.suggestions.length > 0);
          setSearchSuggestHighlight(-1);
        } else {
          setSearchSuggestions([]);
          setSearchSuggestOpen(false);
        }
      } catch (err) {
        if (err?.name === "AbortError") return;
        setSearchSuggestions([]);
        setSearchSuggestOpen(false);
      } finally {
        if (!controller.signal.aborted) {
          setSearchSuggestLoading(false);
        }
      }
    }, 400);
  }, []);

  useEffect(() => {
    fetchSearchSuggestions(searchTerm);
    return () => {
      if (searchSuggestDebounceRef.current) {
        clearTimeout(searchSuggestDebounceRef.current);
      }
    };
  }, [searchTerm, fetchSearchSuggestions]);

  useEffect(() => {
    function handlePointerDown(e) {
      if (!searchSuggestRef.current?.contains(e.target)) {
        setSearchSuggestOpen(false);
      }
    }
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, []);

  // Fetch products if not provided via props
  useEffect(() => {
    if (productsList.length === 0 && isAdmin) {
      fetch("/api/products/list")
        .then((res) => res.json())
        .then((data) => {
          if (Array.isArray(data)) {
            setProducts(data);
          }
        })
        .catch((err) => console.error("Failed to fetch products:", err));
    }
  }, [productsList, isAdmin]);

  const filterTagOptions = useMemo(() => getTlCustomersTableTagOptions(), []);
  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter((product) => {
      const searchable = `${product.item_code || ""} ${product.item_name || ""}`
        .trim()
        .toLowerCase();
      return searchable.includes(q);
    });
  }, [products, productSearch]);

  const basePath = isAdmin
    ? "/admin-dashboard/tl-customers"
    : "/user-dashboard/tl-customers";

  const buildFilterParams = (overrides = {}) => {
    const values = {
      search: searchTerm,
      employee: selectedEmployee,
      status: selectedStatus,
      stage: selectedStage,
      tag: selectedTag,
      model: selectedModel,
      nextFromDate,
      nextToDate,
      followedFromDate,
      followedToDate,
      notes_language: selectedNotesLanguage,
      ...overrides,
    };
    const params = new URLSearchParams();
    Object.entries(values).forEach(([key, val]) => {
      if (val) params.set(key, val);
    });
    params.set("tlOnly", tlOnly ? "true" : "false");
    if (preBookingOnly) params.set("preBookingOnly", "true");
    return params;
  };

  const pickSearchSuggestion = (s) => {
    setSearchTerm(String(s.customer_id));
    setSearchSuggestOpen(false);
    setSearchSuggestHighlight(-1);
  };

  const quickViewDashboardBase = isAdmin
    ? "admin-dashboard"
    : "user-dashboard";

  const openCustomerQuickViewModal = (kind, customerId) => {
    setSearchSuggestOpen(false);
    setCustomerQuickViewModal({ kind, customerId });
  };

  const onSearchInputKeyDown = (e) => {
    if (
      e.key === "Enter" &&
      searchSuggestOpen &&
      searchSuggestHighlight >= 0 &&
      searchSuggestions[searchSuggestHighlight]
    ) {
      e.preventDefault();
      pickSearchSuggestion(searchSuggestions[searchSuggestHighlight]);
      return;
    }
    if (!searchSuggestOpen || searchSuggestions.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSearchSuggestHighlight(
        (h) => (h + 1) % searchSuggestions.length,
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSearchSuggestHighlight((h) =>
        h <= 0 ? searchSuggestions.length - 1 : h - 1,
      );
    } else if (e.key === "Escape") {
      setSearchSuggestOpen(false);
    }
  };

  // Use allCustomersForKPI for counts, or fallback to customers if not provided
  const customersForKPI =
    displayKpiRows.length > 0 ? displayKpiRows : displayCustomers;

  const activeSearch = useMemo(
    () => String(searchParams?.search ?? "").trim(),
    [searchParams?.search],
  );

  const chipFilterContext = useMemo(
    () => ({
      tlOnly: viewTlOnly,
      isSuperAdmin,
      statusFilter: selectedStatus,
      preBookingOnly: displayMeta.preBookingOnly,
      search: activeSearch,
    }),
    [
      viewTlOnly,
      isSuperAdmin,
      selectedStatus,
      displayMeta.preBookingOnly,
      activeSearch,
    ],
  );

  const getFilteredCustomers = () =>
    applyTLCustomersChipFilter(
      displayCustomers,
      activeFilter,
      chipFilterContext,
    );

  // Get counts for each filter using KPI data (all customers)
  const getFilterCounts = () => {
    if (displayKpiStats?.filterCounts) return displayKpiStats.filterCounts;
    const now = dayjs();
    const total = customersForKPI.filter((customer) => allowCustomerByStatus(customer)).length;
    // const upcoming = customersForKPI.filter((customer) => {
    //   const nextFollowup =
    //     customer.tl_next_followup || customer.latest_next_followup;
    //   if (!nextFollowup) return false;
    //   const followupTime = dayjs(nextFollowup);
    //   const hoursDiff = followupTime.diff(now, "hour");
    //   return hoursDiff > 0 && hoursDiff <= 3;
    // }).length;

    const upcoming = customersForKPI.filter(
      (customer) =>
        allowCustomerByStatus(customer) &&
        customer.multi_tag &&
        customer.multi_tag.toLowerCase().includes("strong followup"),
    ).length;

    const due = customersForKPI.filter((customer) => {
      if (!allowCustomerByStatus(customer)) return false;
      // Exclude closed stages
      const excludedStages = [
        "Won (Order Received)",
        "Lost",
        "Disqualified / Invalid Lead",
      ];
      if (excludedStages.includes(customer.stage)) return false;

      const followupTime = pickEffectiveNextFollowup(customer);
      if (!followupTime) return false;
      return followupTime.isBefore(now);
    }).length;
    const prime = customersForKPI.filter(
      (customer) =>
        allowCustomerByStatus(customer) &&
        customer.multi_tag &&
        customer.multi_tag.toLowerCase().includes("prime"),
    ).length;

    return { total, upcoming, due, prime };
  };

  // api call for latest quotation for cutomer
  const fetchLatestQuotation = async ({ customerId }) => {
    // console.log("Fetching quotations for user:", customerId);
    setLoading(true);
    const url = `/api/quotations-show?customer_id=${encodeURIComponent(customerId)}`;

    try {
      const res = await fetch(url, { next: { revalidate: 3600 } });
      if (!res.ok) {
        throw new Error(`HTTP error! status: ${res.status}`);
      }
      const data = await res.json();
      setLatestquote(Array.isArray(data) ? data[0] : data);
      setShowQuotePopup(true);
      // setFiltered(data); // set filtered too
    } catch (error) {
      console.error("Failed to fetch quotations:", error);
      setLatestquote([]);
      // setFiltered([]);
    } finally {
      setLoading(false);
    }
  };

  // Get counts for tags
  const getTagCounts = () => {
    if (displayKpiStats && displayKpiRows.length === 0) {
      const empty = {};
      filterTagOptions.forEach((tag) => {
        empty[tag] = 0;
      });
      return empty;
    }
    const tagCounts = {};
    filterTagOptions.forEach((tag) => {
      tagCounts[tag] = customersForKPI.filter((customer) => {
        if (!allowCustomerByStatus(customer)) return false;
        if (!customer.multi_tag) return tag === "Clear";
        return customer.multi_tag
          .split(", ")
          .map((t) => t.trim())
          .includes(tag);
      }).length;
    });
    return tagCounts;
  };

  // denied customer not show
  const allowCustomerByStatus = (customer) => {
    if (activeSearch) {
      if (!selectedStatus) return true;
      return customer.status === selectedStatus;
    }
    // When tlOnly is OFF, superadmin can see Denied/Invalid leads
    if (!tlOnly && isSuperAdmin) {
      // If no status filter selected (All Statuses), show everything
      if (!selectedStatus) {
        return true;
      }
      // Show Denied or Invalid ONLY when explicitly selected
      if (selectedStatus === "Denied") {
        return customer.status === "Denied";
      }
      if (selectedStatus === "Invalid") {
        return customer.status === "Invalid";
      }
    }

    // Otherwise hide Denied and Invalid
    return customer.status !== "Denied" && customer.status !== "Invalid";
  };

  // Get counts for statuses
  const getStatusCounts = () => {
    if (displayKpiStats?.statusCounts) return displayKpiStats.statusCounts;
    const statuses = [
      "New",
      "Good",
      "Very Good",
      "Average",
      "Poor",
      "Denied",
      "Invalid",
      "old_reassign",
    ];
    const statusCounts = {};
    statuses.forEach((status) => {
      statusCounts[status] = customersForKPI.filter(
        (customer) => {
          // For status counts, we still show all (since you can explicitly select Denied/Invalid
          return customer.status === status;
        }
      ).length;
    });
    return statusCounts;
  };

  // Get counts for stages
  const getStageCounts = () => {
    if (displayKpiStats?.stageCounts) return displayKpiStats.stageCounts;
    const stages = [
      "New",
      "Contacted",
      "Interested",
      "Demo Scheduled",
      "Demo Completed",
      "without GST order",
      "Qualified",
      "Quotation Sent",
      "Quotation Revised",
      "Negotiation / Follow-up",
      "Decision Pending",
      "Won (Order Received)",
      "Lost",
      "Disqualified / Invalid Lead",
    ];
    const stageCounts = {};
    stages.forEach((stage) => {
      stageCounts[stage] = customersForKPI.filter(
        (customer) => {
          return allowCustomerByStatus(customer) && customer.stage === stage;
        }
      ).length;
    });
    return stageCounts;
  };

  // const handleFilterClick = (filter) => {
  //   setActiveFilter(filter);
  //   // Reset other filters when clicking a filter
  // };

  const handleFilterClick = (filter) => {
    setActiveFilter(filter);

    // startTransition(() => {
    //   const params = new URLSearchParams();

    //   if (searchTerm) params.set("search", searchTerm);
    //   if (selectedEmployee) params.set("employee", selectedEmployee);
    //   if (selectedStatus) params.set("status", selectedStatus);
    //   if (selectedStage) params.set("stage", selectedStage);
    //   if (selectedTag) params.set("tag", selectedTag);
    //   if (nextFromDate) params.set("nextFromDate", nextFromDate);
    //   if (nextToDate) params.set("nextToDate", nextToDate);

    //   //  force page = 1
    //   params.set("page", "1");

    //   router.push(`${basePath}?${params.toString()}`);
    // });
  };

  const handleSearch = (e) => {
    e.preventDefault();
    startTransition(() => {
      router.push(`${basePath}?${buildFilterParams().toString()}`);
    });
  };

  const handleExport = async (format) => {
    if (!isAdmin) return;
    setExportingFormat(format);
    try {
      const params = buildFilterParams();
      params.set("activeFilter", activeFilter);
      params.set("format", format);
      const res = await fetch(`/api/tl-customers/export?${params.toString()}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.message || "Export failed");
      }
      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") || "";
      const match = disposition.match(/filename="([^"]+)"/);
      const fallback =
        format === "excel" ? "tl-customers.xlsx" : "tl-customers.pdf";
      const fileName = match?.[1] || fallback;
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error(err);
      alert(err.message || "Could not download file.");
    } finally {
      setExportingFormat(null);
    }
  };

  const handleReset = () => {
    startTransition(() => {
      setSearchTerm("");
      setSelectedEmployee("");
      setSelectedStatus("");
      setSelectedStage("");
      setSelectedTag("");
      setSelectedModel("");
      setNextFromDate("");
      setNextToDate("");
      setFollowedFromDate("");
      setFollowedToDate("");
      setSelectedNotesLanguage("");
      router.push(basePath);
    });
  };

  const handlePageChange = (newPage) => {
    startTransition(() => {
      router.push(
        `${basePath}?${buildFilterParams({ page: newPage.toString() }).toString()}`
      );
    });
  };

  // store back functionality
  const currentQuery = buildFilterParams();
  const queryString = currentQuery.toString();

  const handleAssignLead = async (customerId) => {
    if (!selectedEmpForAssign) {
      alert("Please select an employee");
      return;
    }

    try {
      const response = await fetch("/api/tl-assign-lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_id: customerId,
          employee_username: selectedEmpForAssign,
        }),
        next: { revalidate: 3600 },
      });

      const data = await response.json();

      if (data.success) {
        alert("Lead assigned successfully");
        setAssigningLead(null);
        router.refresh();
      } else {
        alert(data.error || "Failed to assign lead");
      }
    } catch (error) {
      console.error("Error assigning lead:", error);
      alert("Failed to assign lead");
    }
  };

  const getQualityScoreColor = (score) => {
    if (!score) return "bg-gray-200";
    if (score >= 8) return "bg-green-500 text-white";
    if (score >= 5) return "bg-yellow-500 text-white";
    return "bg-red-500 text-white";
  };

  const stageConfig = {
    New: { progress: 0, color: "bg-blue-500", label: "New" },
    Contacted: { progress: 10, color: "bg-blue-500", label: "Contacted" },
    Interested: { progress: 20, color: "bg-orange-500", label: "Interested" },
    "Demo Scheduled": {
      progress: 30,
      color: "bg-orange-500",
      label: "Demo Scheduled",
    },
    "Demo Completed": {
      progress: 40,
      color: "bg-orange-500",
      label: "Demo Completed",
    },
    Qualified: { progress: 50, color: "bg-green-400", label: "Qualified" },
    "Quotation Sent": {
      progress: 60,
      color: "bg-sky-500",
      label: "Quotation Sent",
    },
    "Quotation Revised": {
      progress: 70,
      color: "bg-sky-500",
      label: "Quotation Revised",
    },
    "Negotiation / Follow-up": {
      progress: 80,
      color: "bg-pink-500",
      label: "Negotiation",
    },
    "Decision Pending": {
      progress: 85,
      color: "bg-pink-500",
      label: "Decision Pending",
    },
    "Won (Order Received)": {
      progress: 100,
      color: "bg-green-500",
      label: "Won",
    },
    Lost: { progress: 100, color: "bg-gray-500", label: "Lost" },
    "Disqualified / Invalid Lead": {
      progress: 100,
      color: "bg-gray-500",
      label: "Disqualified",
    },
  };

  const getStageInfo = (stage) =>
    stageConfig[stage] || {
      progress: 0,
      color: "bg-gray-400",
      label: stage || "New",
    };

  const renderStageProgress = (stage) => {
    const stageInfo = getStageInfo(stage);
    return (
      <div className="w-full">
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs font-medium text-gray-700">
            {stageInfo.label}
          </span>
          <span className="text-xs text-gray-500">{stageInfo.progress}%</span>
        </div>
        <div className="w-full bg-gray-200 rounded-full h-2">
          <div
            className={`h-2 rounded-full ${stageInfo.color}`}
            style={{ width: `${stageInfo.progress}%` }}
          />
        </div>
      </div>
    );
  };

  return (
    <div className="bg-white rounded-lg shadow-md">
      {/* Search and Filters */}
      <div className="p-4 sm:p-6 border-b border-gray-200 overflow-x-hidden">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 sm:gap-6">
          {/* Left side - Search filters */}
          <div className="w-full flex-1">
            <form onSubmit={handleSearch}>
              <div className="flex flex-wrap items-end gap-3 w-full min-w-0">
                {/* Search */}
                <div className="w-full min-w-0 basis-full sm:basis-auto sm:min-w-[14rem] sm:flex-1 sm:max-w-md">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Search (ID, Phone, Name, Company)
                  </label>
                  <div className="relative z-[100]" ref={searchSuggestRef}>
                    <input
                      type="search"
                      value={searchTerm}
                      onChange={(e) => {
                        setSearchTerm(e.target.value);
                        setSearchSuggestOpen(true);
                      }}
                      onFocus={() => {
                        if (searchSuggestions.length > 0) {
                          setSearchSuggestOpen(true);
                        }
                      }}
                      onKeyDown={onSearchInputKeyDown}
                      placeholder="Search (ID, Phone, Name, Company)"
                      autoComplete="off"
                      aria-autocomplete="list"
                      aria-expanded={searchSuggestOpen}
                      className="w-full pl-10 pr-9 py-2.5 sm:py-2 text-base sm:text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-400"
                    />
                    <Search
                      className="absolute left-3 top-2.5 text-gray-400 pointer-events-none"
                      size={20}
                    />
                    {searchSuggestLoading ? (
                      <Loader2
                        className="absolute right-3 top-2.5 text-blue-500 animate-spin"
                        size={18}
                      />
                    ) : searchTerm.trim() ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchTerm("");
                          setSearchSuggestions([]);
                          setSearchSuggestOpen(false);
                          setSearchSuggestHighlight(-1);
                        }}
                        className="absolute right-2.5 top-2 p-0.5 text-blue-700 hover:text-blue-900 rounded"
                        aria-label="Clear search"
                      >
                        <X size={18} />
                      </button>
                    ) : null}
                    {searchSuggestOpen && searchSuggestions.length > 0 ? (
                      <ul
                        className="absolute left-0 right-0 top-full z-[101] mt-1 w-full max-h-[min(70vh,28rem)] sm:max-h-[min(24rem,70vh)] overflow-y-auto overflow-x-hidden bg-white border border-gray-200 rounded-lg shadow-xl overscroll-contain [-webkit-overflow-scrolling:touch]"
                        role="listbox"
                      >
                        {searchSuggestions.map((s, index) => (
                          <li
                            key={s.customer_id}
                            role="option"
                            aria-selected={index === searchSuggestHighlight}
                            className="border-b border-gray-100 last:border-b-0"
                            onMouseEnter={() =>
                              setSearchSuggestHighlight(index)
                            }
                          >
                            <CustomerSearchSuggestionItem
                              suggestion={s}
                              highlighted={index === searchSuggestHighlight}
                              showPopupActions={Boolean(isAdmin)}
                              onPick={pickSearchSuggestion}
                              onTl={() =>
                                openCustomerQuickViewModal("tl", s.customer_id)
                              }
                              onView={() =>
                                openCustomerQuickViewModal(
                                  "view",
                                  s.customer_id,
                                )
                              }
                            />
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {searchSuggestOpen &&
                    searchTerm.trim() &&
                    !searchSuggestLoading &&
                    searchSuggestions.length === 0 ? (
                      <div className="absolute left-0 right-0 top-full z-[101] mt-1 w-full px-3 py-2 text-xs text-gray-500 bg-white border border-gray-200 rounded-md shadow">
                        No matching customers
                      </div>
                    ) : null}
                  </div>
                </div>

                {/* Employee */}
                <div className="w-full min-w-0 sm:w-auto sm:min-w-[9.5rem] sm:flex-1 sm:max-w-[12rem]">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Employee
                  </label>
                  <select
                    value={selectedEmployee}
                    onChange={(e) => setSelectedEmployee(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">All Employees</option>
                    {employees.map((emp) => (
                      <option key={emp.username} value={emp.username}>
                        {emp.name || emp.username}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Status */}
                <div className="w-full min-w-0 sm:w-auto sm:min-w-[9.5rem] sm:flex-1 sm:max-w-[12rem]">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Status
                  </label>
                  <select
                    value={selectedStatus}
                    onChange={(e) => {
                      const status = e.target.value;
                      setSelectedStatus(status);
                      startTransition(() => {
                        router.push(
                          `${basePath}?${buildFilterParams({ status }).toString()}`
                        );
                      });
                    }}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">All Statuses</option>
                    {[
                      "New",
                      "Good",
                      "Very Good",
                      "Average",
                      "Poor",
                      ...(!tlOnly && isSuperAdmin ? ["Denied", "Invalid"] : []),
                      "old_reassign",
                    ].map((s) => {
                      const statusCounts = getStatusCounts();
                      return (
                        <option key={s} value={s}>
                          {s} ({statusCounts[s] || 0})
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* Stage */}
                <div className="w-full min-w-0 sm:w-auto sm:min-w-[9.5rem] sm:flex-1 sm:max-w-[12rem]">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Stage
                  </label>
                  <select
                    value={selectedStage}
                    onChange={(e) => {
                      const stage = e.target.value;
                      setSelectedStage(stage);
                      startTransition(() => {
                        router.push(
                          `${basePath}?${buildFilterParams({ stage }).toString()}`
                        );
                      });
                    }}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">All Stages</option>
                    {[
                      "New",
                      "Contacted",
                      "Interested",
                      "Demo Scheduled",
                      "Demo Completed",
                      "without GST order",
                      "Qualified",
                      "Quotation Sent",
                      "Quotation Revised",
                      "Negotiation / Follow-up",
                      "Decision Pending",
                      "Won (Order Received)",
                      "Lost",
                      "Disqualified / Invalid Lead",
                    ].map((s) => {
                      const stageCounts = getStageCounts();
                      return (
                        <option key={s} value={s}>
                          {s} ({stageCounts[s] || 0})
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* Tag */}
                <div className="w-full min-w-0 sm:w-auto sm:min-w-[9rem] sm:flex-1 sm:max-w-[12rem]">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Tag
                  </label>
                  <select
                    value={selectedTag}
                    onChange={(e) => {
                      const tag = e.target.value;
                      setSelectedTag(tag);
                      startTransition(() => {
                        router.push(
                          `${basePath}?${buildFilterParams({ tag }).toString()}`
                        );
                      });
                    }}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">All Tags</option>
                    {filterTagOptions.map((tag) => {
                      const tagCounts = getTagCounts();
                      return (
                        <option key={tag} value={tag}>
                          {tag} ({tagCounts[tag] || 0})
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* Notes language */}
                <div className="w-full min-w-0 sm:w-auto sm:min-w-[9rem] sm:flex-1 sm:max-w-[12rem]">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Notes Language
                  </label>
                  <select
                    value={selectedNotesLanguage}
                    onChange={(e) => {
                      const notes_language = e.target.value;
                      setSelectedNotesLanguage(notes_language);
                      startTransition(() => {
                        router.push(
                          `${basePath}?${buildFilterParams({ notes_language }).toString()}`
                        );
                      });
                    }}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">All Language</option>
                    {NOTES_LANGUAGE_OPTIONS.map((lang) => (
                      <option key={lang.code} value={lang.code}>
                        {lang.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Next Followup (same value as table column "Next Followup") */}
                <div className="w-full min-w-0 sm:w-auto sm:min-w-[9.5rem] sm:max-w-[11.5rem]">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Next Followup from
                  </label>
                  <TypeableDateFilterInput value={nextFromDate} onChange={setNextFromDate} placeholder="dd/mm/yyyy" className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"/>
                </div>

                <div className="w-full min-w-0 sm:w-auto sm:min-w-[9.5rem] sm:max-w-[11.5rem]">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Next Followup to
                  </label>
                  <TypeableDateFilterInput value={nextToDate} onChange={setNextToDate} placeholder="dd/mm/yyyy" className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"/>
                </div>

                <div className="w-full min-w-0 sm:w-auto sm:min-w-[9.5rem] sm:max-w-[11.5rem]">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Followed date from
                  </label>
                  <TypeableDateFilterInput
                    value={followedFromDate}
                    onChange={setFollowedFromDate}
                    placeholder="dd/mm/yyyy"
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="w-full min-w-0 sm:w-auto sm:min-w-[9.5rem] sm:max-w-[11.5rem]">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Followed date to
                  </label>
                  <TypeableDateFilterInput
                    value={followedToDate}
                    onChange={setFollowedToDate}
                    placeholder="dd/mm/yyyy"
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {/* Products / Models filter - Dropdown */}
                <div className="relative w-full min-w-0 sm:w-auto sm:min-w-[11rem] sm:max-w-xs">
                  <label className="block text-xs md:text-sm font-medium text-gray-700 mb-1">
                    Products / Models
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setShowProductsDropdown(!showProductsDropdown);
                      if (!showProductsDropdown) setProductSearch("");
                    }}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-left flex items-center justify-between hover:bg-gray-50"
                  >
                    <span>
                      {selectedModel
                        ? selectedModel.substring(0, 20) +
                          (selectedModel.length > 20 ? "..." : "")
                        : "All Products"}
                    </span>
                    <svg
                      className={`w-4 h-4 transition-transform ${
                        showProductsDropdown ? "transform rotate-180" : ""
                      }`}
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M19 14l-7 7m0 0l-7-7m7 7V3"
                      />
                    </svg>
                  </button>

                  {/* Dropdown Menu */}
                  {showProductsDropdown && (
                    <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-gray-300 rounded-md shadow-lg z-20 max-h-64 overflow-y-auto">
                      <div className="p-2 border-b border-gray-200 bg-white sticky top-0 z-10">
                        <input
                          type="text"
                          value={productSearch}
                          onChange={(e) => setProductSearch(e.target.value)}
                          placeholder="Search products..."
                          className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedModel("");
                          setShowProductsDropdown(false);
                          setProductSearch("");
                          startTransition(() => {
                            const params = new URLSearchParams();
                            if (searchTerm) params.set("search", searchTerm);
                            if (selectedEmployee)
                              params.set("employee", selectedEmployee);
                            if (selectedStatus)
                              params.set("status", selectedStatus);
                            if (selectedStage) params.set("stage", selectedStage);
                            if (selectedTag) params.set("tag", selectedTag);
                            if (nextFromDate)
                              params.set("nextFromDate", nextFromDate);
                            if (nextToDate)
                              params.set("nextToDate", nextToDate);
                            if (followedFromDate)
                              params.set("followedFromDate", followedFromDate);
                            if (followedToDate)
                              params.set("followedToDate", followedToDate);
                            router.push(`${basePath}?${params.toString()}`);
                          });
                        }}
                        className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-blue-50 border-b border-gray-200"
                      >
                        All Products
                      </button>
                      {filteredProducts.length === 0 && (
                        <div className="px-4 py-3 text-sm text-gray-500">
                          No products found
                        </div>
                      )}
                      {filteredProducts.map((product) => {
                        const displayLabel = `${product.item_code} - ${product.item_name}`;
                        return (
                          <button
                            key={product.item_code}
                            type="button"
                            onClick={() => {
                              const model = displayLabel;
                              setSelectedModel(model);
                              setShowProductsDropdown(false);
                              setProductSearch("");
                              startTransition(() => {
                                const params = new URLSearchParams();
                                if (searchTerm)
                                  params.set("search", searchTerm);
                                if (selectedEmployee)
                                  params.set("employee", selectedEmployee);
                                if (selectedStatus)
                                  params.set("status", selectedStatus);
                                if (selectedStage)
                                  params.set("stage", selectedStage);
                                if (selectedTag) params.set("tag", selectedTag);
                                if (model) params.set("model", model);
                                if (nextFromDate)
                                  params.set("nextFromDate", nextFromDate);
                                if (nextToDate)
                                  params.set("nextToDate", nextToDate);
                                if (followedFromDate)
                                  params.set(
                                    "followedFromDate",
                                    followedFromDate,
                                  );
                                if (followedToDate)
                                  params.set("followedToDate", followedToDate);
                                router.push(`${basePath}?${params.toString()}`);
                              });
                            }}
                            className={`w-full text-left px-4 py-2 text-sm border-b border-gray-100 hover:bg-blue-50 transition-colors ${
                              selectedModel === displayLabel
                                ? "bg-blue-100 text-blue-900 font-medium"
                                : "text-gray-700"
                            }`}
                          >
                            {displayLabel}
                          </button>
                        );
                      })}
                      <div className="px-4 py-2 text-xs text-gray-500 bg-gray-50 border-t border-gray-200">
                        Showing {filteredProducts.length} of {products.length}{" "}
                        products
                      </div>
                    </div>
                  )}
                </div>

                <div className="w-full min-w-0 basis-full flex flex-col gap-3 pb-0.5">
                  <div className="grid grid-cols-2 gap-2 w-full sm:flex sm:flex-wrap sm:items-center sm:gap-2">
                  <button
                    type="submit"
                    disabled={isPending}
                    className="w-full sm:w-auto px-4 py-2.5 sm:py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed touch-manipulation text-sm font-medium"
                  >
                    {isPending ? (
                      <Loader2 size={18} className="animate-spin" />
                    ) : (
                      <Search size={18} />
                    )}
                    {isPending ? "Searching..." : "Search"}
                  </button>
                  <button
                    type="button"
                    onClick={handleReset}
                    disabled={isPending}
                    className="w-full sm:w-auto px-4 py-2.5 sm:py-2 bg-gray-300 text-gray-700 rounded-md hover:bg-gray-400 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed touch-manipulation text-sm font-medium"
                  >
                    {isPending ? (
                      <Loader2 size={18} className="animate-spin" />
                    ) : (
                      <RefreshCw size={18} />
                    )}
                    Reset
                  </button>

                  {isAdmin && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleExport("excel")}
                        disabled={Boolean(exportingFormat) || isPending}
                        className="w-full sm:w-auto px-4 py-2.5 sm:py-2 bg-green-600 text-white rounded-md hover:bg-green-700 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed touch-manipulation text-sm font-medium"
                      >
                        {exportingFormat === "excel" ? (
                          <Loader2 size={18} className="animate-spin" />
                        ) : (
                          <FileSpreadsheet size={18} />
                        )}
                        Excel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleExport("pdf")}
                        disabled={Boolean(exportingFormat) || isPending}
                        className="w-full sm:w-auto px-4 py-2.5 sm:py-2 bg-red-600 text-white rounded-md hover:bg-red-700 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed touch-manipulation text-sm font-medium"
                      >
                        {exportingFormat === "pdf" ? (
                          <Loader2 size={18} className="animate-spin" />
                        ) : (
                          <FileText size={18} />
                        )}
                        PDF
                      </button>
                    </>
                  )}
                  </div>

                  <div className="flex w-full flex-col gap-3 border-t border-gray-200 pt-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3 sm:border-t-0 sm:pt-0 sm:ml-0 sm:pl-0 lg:ml-2 lg:pl-4 lg:border-t-0 lg:border-l lg:border-gray-200">
                  <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-start">
                    <label className="text-xs sm:text-sm font-medium text-gray-700 shrink-0">
                      Show TL Entries Only:
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        startTransition(() => {
                          const params = new URLSearchParams();
                          if (searchTerm) params.set("search", searchTerm);
                          if (selectedEmployee)
                            params.set("employee", selectedEmployee);
                          if (selectedStatus)
                            params.set("status", selectedStatus);
                          if (selectedStage) params.set("stage", selectedStage);
                          if (selectedTag) params.set("tag", selectedTag);
                          if (selectedModel) params.set("model", selectedModel);
                          if (nextFromDate)
                            params.set("nextFromDate", nextFromDate);
                          if (nextToDate) params.set("nextToDate", nextToDate);
                          if (followedFromDate)
                            params.set("followedFromDate", followedFromDate);
                          if (followedToDate)
                            params.set("followedToDate", followedToDate);
                          params.set("tlOnly", tlOnly ? "false" : "true");
                          router.push(`${basePath}?${params.toString()}`);
                        });
                      }}
                      disabled={isPending}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                        tlOnly ? "bg-blue-600" : "bg-gray-300"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          tlOnly ? "translate-x-6" : "translate-x-1"
                        }`}
                      />
                    </button>
                    <span
                      className={`text-xs font-semibold ${
                        tlOnly ? "text-blue-600" : "text-gray-500"
                      }`}
                    >
                      {tlOnly ? "ON" : "OFF"}
                    </span>
                  </div>

                  {isSuperAdmin && (
                    <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-start">
                      <label className="text-xs sm:text-sm font-medium text-gray-700 shrink-0">
                        Pre-Booking Only:
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          startTransition(() => {
                            const params = new URLSearchParams();
                            if (searchTerm) params.set("search", searchTerm);
                            if (selectedEmployee)
                              params.set("employee", selectedEmployee);
                            if (selectedStatus)
                              params.set("status", selectedStatus);
                            if (selectedStage) params.set("stage", selectedStage);
                            if (selectedTag) params.set("tag", selectedTag);
                            if (selectedModel) params.set("model", selectedModel);
                            if (nextFromDate)
                              params.set("nextFromDate", nextFromDate);
                            if (nextToDate) params.set("nextToDate", nextToDate);
                            if (followedFromDate)
                              params.set("followedFromDate", followedFromDate);
                            if (followedToDate)
                              params.set("followedToDate", followedToDate);
                            params.set("tlOnly", tlOnly ? "true" : "false");
                            params.set(
                              "preBookingOnly",
                              preBookingOnly ? "false" : "true"
                            );
                            router.push(`${basePath}?${params.toString()}`);
                          });
                        }}
                        disabled={isPending}
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                          preBookingOnly ? "bg-green-600" : "bg-gray-300"
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            preBookingOnly ? "translate-x-6" : "translate-x-1"
                          }`}
                        />
                      </button>
                      <span
                        className={`text-xs font-semibold ${
                          preBookingOnly ? "text-green-600" : "text-gray-500"
                        }`}
                      >
                        {preBookingOnly ? "ON" : "OFF"}
                      </span>
                    </div>
                  )}
                  </div>
                </div>
              </div>
            </form>
          </div>

          {/* Right side - Filter indicators */}
          <div className="w-full lg:w-auto grid grid-cols-4 gap-2 sm:flex sm:flex-wrap sm:justify-center lg:justify-end sm:gap-4 max-w-sm mx-auto lg:max-w-none lg:mx-0 px-1">
            {/* Total/All Filter */}
            <div
              onClick={() => handleFilterClick("all")}
              className={`flex flex-col items-center cursor-pointer transition-all duration-200 touch-manipulation ${
                activeFilter === "all" ? "sm:scale-110" : "sm:hover:scale-105"
              }`}
            >
              <div
                className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full flex items-center justify-center text-white font-bold text-xs sm:text-sm shadow-lg ${
                  activeFilter === "all"
                    ? "bg-blue-600 ring-2 ring-blue-200"
                    : "bg-gray-400 hover:bg-gray-500"
                }`}
              >
                {getFilterCounts().total}
              </div>
              <span
                className={`mt-1 text-xs font-medium ${
                  activeFilter === "all" ? "text-blue-600" : "text-gray-600"
                }`}
              >
                All
              </span>
            </div>

            {/* Upcoming Filter */}
            <div
              onClick={() => handleFilterClick("upcoming")}
              className={`flex flex-col items-center cursor-pointer transition-all duration-200 touch-manipulation ${
                activeFilter === "upcoming" ? "sm:scale-110" : "sm:hover:scale-105"
              }`}
            >
              <div
                className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full flex items-center justify-center text-white font-bold text-xs sm:text-sm shadow-lg ${
                  activeFilter === "upcoming"
                    ? "bg-green-600 ring-2 ring-green-200"
                    : "bg-gray-400 hover:bg-gray-500"
                }`}
              >
                {getFilterCounts().upcoming}
              </div>
              <span
                className={`mt-1 text-xs font-medium ${
                  activeFilter === "upcoming"
                    ? "text-green-600"
                    : "text-gray-600"
                }`}
              >
                Up
              </span>
            </div>

            {/* Due/Overdue Filter */}
            <div
              onClick={() => handleFilterClick("due")}
              className={`flex flex-col items-center cursor-pointer transition-all duration-200 touch-manipulation ${
                activeFilter === "due" ? "sm:scale-110" : "sm:hover:scale-105"
              }`}
            >
              <div
                className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full flex items-center justify-center text-white font-bold text-xs sm:text-sm shadow-lg ${
                  activeFilter === "due"
                    ? "bg-red-600 ring-2 ring-red-200"
                    : "bg-gray-400 hover:bg-gray-500"
                }`}
              >
                {getFilterCounts().due}
              </div>
              <span
                className={`mt-1 text-xs font-medium ${
                  activeFilter === "due" ? "text-red-600" : "text-gray-600"
                }`}
              >
                Due
              </span>
            </div>

            {/* Prime Filter */}
            <div
              onClick={() => handleFilterClick("prime")}
              className={`flex flex-col items-center cursor-pointer transition-all duration-200 touch-manipulation ${
                activeFilter === "prime" ? "sm:scale-110" : "sm:hover:scale-105"
              }`}
            >
              <div
                className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full flex items-center justify-center text-white font-bold text-xs sm:text-sm shadow-lg ${
                  activeFilter === "prime"
                    ? "bg-purple-600 ring-2 ring-purple-200"
                    : "bg-gray-400 hover:bg-gray-500"
                }`}
              >
                {getFilterCounts().prime}
              </div>
              <span
                className={`mt-1 text-xs font-medium ${
                  activeFilter === "prime" ? "text-purple-600" : "text-gray-600"
                }`}
              >
                Prime
              </span>
            </div>
          </div>
        </div>

        {/* Filter Description */}
        <div className="mt-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <p className="text-xs text-gray-500 text-center sm:text-left">
            {activeFilter === "all" && "Showing all customers"}
            {activeFilter === "upcoming" && "Follow-up within 3 hours"}
            {activeFilter === "due" && "Overdue follow-ups"}
            {activeFilter === "prime" && "Prime customers"}
          </p>
          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => setPreBookingModal({ isOpen: true, customerId: null, customerName: null })}
              className="w-full sm:w-auto justify-center px-4 py-2.5 sm:py-2 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-md hover:from-purple-700 hover:to-pink-700 transition-all duration-200 flex items-center gap-2 font-medium text-sm shadow-md hover:shadow-lg touch-manipulation"
            >
              <UserPlus size={18} />
              Pre-Booking
            </button>
          )}
        </div>
      </div>

      {/* Table - shows all customers, or only pre-booking customers when toggle is ON */}
      <>
        {isAdmin && viewTlOnly && isSuperAdmin ? (
          <TLCustomerFollowUpCards
            customers={getFilteredCustomers()}
            basePath={basePath}
            queryString={queryString}
            useLatestNextFollowup
          />
        ) : null}

        {/* Table */}
        <div
          className={`overflow-x-auto relative transition-opacity duration-200 ${
            isPending ? "opacity-90" : "opacity-100"
          }`}
        >
        {isPending && (
          <div className="sticky top-0 z-10 flex justify-end pointer-events-none mb-1">
            <div className="flex items-center gap-2 bg-blue-50 border border-blue-200 text-blue-800 text-xs font-medium px-3 py-1.5 rounded-full shadow-sm">
              <Loader2 size={14} className="animate-spin shrink-0" />
              Updating list…
            </div>
          </div>
        )}
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-blue-600 text-white">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider">
                Customer ID
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider">
                Name / Company / Phone
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider">
                Assigned To
              </th>
              {viewTlOnly ? (
                <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider">
                  Follow-up start date
                </th>
              ) : (
                <>
                  <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider">
                    Stage
                  </th>
                </>
              )}
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider">
                TL Score
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider">
                Multi Tag
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider">
                PB
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider">
                Next Followup
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider">
                Estimated Date
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider">
                Products/Models
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider">
                Actions
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium uppercase tracking-wider">
                Notes
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {getFilteredCustomers().length === 0 ? (
              <tr>
                <td
                  colSpan={viewTlOnly ? 11 : 12}
                  className="px-4 py-4 text-center text-gray-500"
                >
                  {activeFilter === "all"
                    ? "No customers found"
                    : `No customers found for "${activeFilter}" filter`}
                </td>
              </tr>
            ) : (
              getFilteredCustomers().map((customer) => (
                <tr key={customer.customer_id} className="hover:bg-gray-50">
                  <td className="px-4 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                    {customer.customer_id}
                  </td>
                  <td className="px-4 py-4">
                    <div className="text-sm font-medium text-gray-900 break-words max-w-xs">
                      {customer.first_name} {customer.last_name}
                    </div>
                    <div className="text-sm text-gray-500 break-words max-w-xs">
                      {customer.company}
                    </div>
                    <div className="text-sm text-gray-700 break-words max-w-xs mt-1">
                      {customer.phone}
                    </div>
                  </td>
                  <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-700">
                    {customer.lead_source || "Unassigned"}
                  </td>
                  {viewTlOnly ? (
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-700">
                      {customer.followup_start_at
                        ? formatCrmDatetimeForISTDisplay(
                            customer.followup_start_at,
                            "DD-MM-YYYY HH:mm",
                          ) || "N/A"
                        : "N/A"}
                    </td>
                  ) : (
                    <>
                      <td className="px-4 py-4 whitespace-nowrap">
                        <span className="px-2 py-1 text-xs font-semibold rounded-full bg-blue-100 text-blue-800">
                          {customer.status}
                        </span>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap">
                        <div className="w-24">
                          {renderStageProgress(customer.stage)}
                        </div>
                      </td>
                    </>
                  )}
                  <td className="px-4 py-4 whitespace-nowrap">
                    {customer.lead_quality_score ? (
                      <span
                        className={`px-2 py-1 text-xs font-semibold rounded ${getQualityScoreColor(
                          customer.lead_quality_score,
                        )}`}
                      >
                        {customer.lead_quality_score}/10
                      </span>
                    ) : (
                      <span className="text-gray-400 text-xs">N/A</span>
                    )}
                  </td>

                  <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-700">
                    <div className="flex flex-wrap gap-1">
                      {customer.multi_tag &&
                        customer.multi_tag.split(", ").map((tag, index) => (
                          <span
                            key={index}
                            className={getTlMultiTagChipClass(tag)}
                          >
                            {tag.trim()}
                          </span>
                        ))}
                      {!customer.multi_tag && (
                        <span className="text-gray-400 text-xs">No tags</span>
                      )}
                    </div>
                  </td>

                  <td className="px-4 py-4 whitespace-nowrap text-sm text-center">
                    <div className="flex justify-center">
                      <PreBookingColumn customerId={customer.customer_id} />
                    </div>
                  </td>

                  <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-700">
                    {viewTlOnly
                      ? formatCrmDatetimeForISTDisplay(
                          customer.tl_next_followup,
                          "DD-MM-YYYY HH:mm",
                        ) || "N/A"
                      : formatCrmDayjsForISTDisplay(
                          pickEffectiveNextFollowup(customer),
                          "DD-MM-YYYY HH:mm",
                        ) || "N/A"}
                  </td>
                  <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-700">
                    {customer.estimated_order_date
                      ? formatCrmDatetimeForISTDisplay(
                          customer.estimated_order_date,
                          "DD-MM-YYYY HH:mm",
                        ) || "N/A"
                      : "N/A"}
                  </td>
                  <td className="px-4 py-4 text-sm text-gray-700 max-w-[160px]">
                    {customer.tl_model ? (
                      <div className="flex flex-wrap gap-1">
                        {customer.tl_model.split(",").map((m, i) => (
                          <span
                            key={i}
                            className="inline-block px-2 py-0.5 bg-indigo-100 text-indigo-800 rounded text-xs font-medium"
                          >
                            {m.trim()}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-gray-400 text-xs">—</span>
                    )}
                  </td>
                  <td className="px-4 py-4 whitespace-nowrap text-sm font-medium">
                    <div className="flex gap-3">
                      <Link
                        href={`${basePath}/${customer.customer_id}?${queryString}`}
                        className="text-blue-600 hover:text-blue-800"
                        // target="_blank"
                        // rel="noopener noreferrer"
                        title="View Details"
                      >
                        <Eye size={18} />
                      </Link>

                      <Link
                        href={`${basePath}/${customer.customer_id}/followup?${queryString}`}
                        className="text-green-600 hover:text-green-800"
                        // target="_blank"
                        // rel="noopener noreferrer"
                        title="Add TL Followup"
                      >
                        <Edit size={18} />
                      </Link>
                      <button
                        onClick={() => setAssigningLead(customer.customer_id)}
                        className="text-purple-600 hover:text-purple-800"
                        title="Assign/Reassign Lead"
                      >
                        <UserPlus size={18} />
                      </button>
                      <button
                        className="cursor-pointer"
                        title="Latest Quotation"
                        onClick={() =>
                          fetchLatestQuotation({
                            customerId: customer.customer_id,
                          })
                        }
                      >
                        <Shield
                          size={18}
                          className="text-gray-600 hover:text-gray-800"
                        />
                      </button>
                      {isAdmin && (() => {
                        const isHidden = isLeadHiddenFromTlReport(customer);
                        const isSaving = togglingTlId === String(customer.customer_id);
                        return (
                          <button
                            type="button"
                            onClick={() => handleToggleHideFromTlReport(customer)}
                            disabled={isSaving}
                            role="switch"
                            aria-checked={isHidden}
                            title={
                              isHidden
                                ? "Show in Sales TL Report"
                                : "Remove from Sales TL Report"
                            }
                            className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 border text-[10px] font-bold transition cursor-pointer disabled:opacity-60 ${
                              isHidden
                                ? "border-rose-300 bg-rose-50 text-rose-700"
                                : "border-slate-300 bg-slate-50 text-slate-600 hover:bg-slate-100"
                            }`}
                          >
                            {isSaving ? (
                              <Loader2 size={12} className="animate-spin" />
                            ) : isHidden ? (
                              <EyeOff size={12} className="text-rose-600" />
                            ) : (
                              <Eye size={12} className="text-emerald-600" />
                            )}
                            <span
                              className={`relative inline-flex h-3.5 w-6 shrink-0 items-center rounded-full transition-colors ${
                                isHidden ? "bg-rose-600" : "bg-slate-300"
                              }`}
                            >
                              <span
                                className={`inline-block h-2.5 w-2.5 transform rounded-full bg-white shadow transition-transform ${
                                  isHidden ? "translate-x-3" : "translate-x-0.5"
                                }`}
                              />
                            </span>
                          </button>
                        );
                      })()}
                    </div>

                    {/* Assign Modal */}
                    {assigningLead === customer.customer_id && (
                      <div className="fixed inset-0 z-50 flex items-center justify-center bg-white/20 backdrop-blur-sm p-4">
                        <div className="bg-white rounded-lg p-6 max-w-md w-full">
                          <h3 className="text-lg font-semibold mb-4">
                            Assign Lead
                          </h3>
                          <select
                            value={selectedEmpForAssign}
                            onChange={(e) =>
                              setSelectedEmpForAssign(e.target.value)
                            }
                            className="w-full px-3 py-2 border border-gray-300 rounded-md mb-4"
                          >
                            <option value="">Select Employee</option>
                            {employees.map((emp) => (
                              <option key={emp.username} value={emp.username}>
                                {emp.name || emp.username}
                              </option>
                            ))}
                          </select>
                          <div className="flex gap-2">
                            <button
                              onClick={() =>
                                handleAssignLead(customer.customer_id)
                              }
                              className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
                            >
                              Assign
                            </button>
                            <button
                              onClick={() => {
                                setAssigningLead(null);
                                setSelectedEmpForAssign("");
                              }}
                              className="px-4 py-2 bg-gray-300 text-gray-700 rounded-md hover:bg-gray-400"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* // here another model  */}
                    {showQuotePopup && latestquote && (
                      <div className="fixed inset-0 z-50 flex items-center justify-center bg-white/20 backdrop-blur-sm p-4">
                        <div className="bg-white rounded-lg shadow-lg w-full max-w-md p-5 relative">
                          {/* Header */}
                          <div className="flex justify-between items-center mb-4">
                            <h2 className="text-lg font-semibold">
                              Latest Quotation
                            </h2>
                            <button
                              onClick={() => setShowQuotePopup(false)}
                              className="text-gray-500 hover:text-gray-800"
                            >
                              ✕
                            </button>
                          </div>

                          {/* Body */}
                          {latestquote.length === 0 ? (
                            <p className="text-sm text-gray-500">
                              No quotation found
                            </p>
                          ) : (
                            <div className="space-y-2 text-sm">
                              <p>
                                <b>Customer:</b> {latestquote.company_name}
                              </p>
                              <p>
                                <b>Quote No:</b> {latestquote.quote_number}
                              </p>
                              <p>
                                <b>Date:</b>{" "}
                                {dayjs(latestquote.quote_date).format(
                                  "DD-MM-YYYY",
                                )}
                              </p>
                              <p>
                                <b>Total:</b> ₹{latestquote.grand_total}
                              </p>
                              <p>
                                <b>Email:</b> {latestquote.email}
                              </p>
                              <p>
                                <b>Phone:</b> {latestquote.phone}
                              </p>
                            </div>
                          )}

                          {/* Footer */}
                          {latestquote?.quote_number && (
                            <div className="flex justify-end gap-2 mt-5">
                              <a
                                href={`/admin-dashboard/quotations/${latestquote.quote_number}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm"
                              >
                                View Quotation
                              </a>

                              <button
                                onClick={() => setShowQuotePopup(false)}
                                className="px-4 py-2 bg-gray-300 rounded hover:bg-gray-400 text-sm"
                              >
                                Close
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-4 text-sm text-gray-700">
                    {customer.tl_notes ? (
                      <div className="relative group max-w-[180px]">
                        <span className="truncate block">
                          {customer.tl_notes.split(" ").slice(0, 2).join(" ")}
                          ...
                        </span>

                        <div
                          className="absolute z-50 hidden group-hover:block
                      bg-black text-white text-xs rounded px-2 py-1
                      mt-1 max-w-xs whitespace-normal"
                        >
                          {customer.tl_notes}
                        </div>
                      </div>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="p-4 bg-gray-50 border-t border-gray-200">
        <div className="flex items-center justify-between">
          <div className="text-sm text-gray-600">
            <p>
              Showing {(viewCurrentPage - 1) * pageSize + 1} to{" "}
              {Math.min(viewCurrentPage * pageSize, viewTotalRecords)} of{" "}
              {viewTotalRecords} customers
              {isPending ? (
                <span className="ml-2 text-blue-600">(updating…)</span>
              ) : null}
            </p>
            {activeFilter !== "all" && (
              <p className="text-xs text-gray-500 mt-1">
                Filtered on page: {getFilteredCustomers().length} customers
              </p>
            )}
          </div>

          {/* Pagination Controls */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => handlePageChange(viewCurrentPage - 1)}
              disabled={viewCurrentPage === 1 || isPending}
              className="px-3 py-1 bg-white border border-gray-300 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Previous
            </button>

            <div className="flex items-center gap-1">
              {/* First page */}
              {viewCurrentPage > 3 && (
                <>
                  <button
                    onClick={() => handlePageChange(1)}
                    disabled={isPending}
                    className="px-3 py-1 bg-white border border-gray-300 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-50"
                  >
                    1
                  </button>
                  {viewCurrentPage > 4 && (
                    <span className="px-2 text-gray-500">...</span>
                  )}
                </>
              )}

              {/* Page numbers around current page */}
              {Array.from({ length: viewTotalPages }, (_, i) => i + 1)
                .filter((page) => {
                  return (
                    page === viewCurrentPage ||
                    page === viewCurrentPage - 1 ||
                    page === viewCurrentPage + 1 ||
                    page === viewCurrentPage - 2 ||
                    page === viewCurrentPage + 2
                  );
                })
                .map((page) => (
                  <button
                    key={page}
                    onClick={() => handlePageChange(page)}
                    disabled={isPending}
                    className={`px-3 py-1 border rounded-md text-sm font-medium ${
                      page === viewCurrentPage
                        ? "bg-blue-600 text-white border-blue-600"
                        : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
                    }`}
                  >
                    {page}
                  </button>
                ))}

              {/* Last page */}
              {viewCurrentPage < viewTotalPages - 2 && (
                <>
                  {viewCurrentPage < viewTotalPages - 3 && (
                    <span className="px-2 text-gray-500">...</span>
                  )}
                  <button
                    onClick={() => handlePageChange(viewTotalPages)}
                    disabled={isPending}
                    className="px-3 py-1 bg-white border border-gray-300 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-50"
                  >
                    {viewTotalPages}
                  </button>
                </>
              )}
            </div>

            <button
              onClick={() => handlePageChange(viewCurrentPage + 1)}
              disabled={viewCurrentPage === viewTotalPages || isPending}
              className="px-3 py-1 bg-white border border-gray-300 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Next
            </button>
          </div>
        </div>
      </div>
      </>

      {/* Pre-Booking Modal */}
      <PreBookingModal
        isOpen={preBookingModal.isOpen}
        onClose={() => setPreBookingModal({ isOpen: false, customerId: null, customerName: null })}
        customerId={preBookingModal.customerId}
        customerName={preBookingModal.customerName}
        onSuccess={() => {}}
      />

      <CustomerQuickViewModal
        modal={customerQuickViewModal}
        onClose={() => setCustomerQuickViewModal(null)}
        dashboardBase={quickViewDashboardBase}
      />
    </div>
  );
}
