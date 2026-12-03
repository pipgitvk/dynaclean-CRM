"use client";

import { formatCrmDateOnly } from "@/lib/crmDateFormat";
import TypeableDateFilterInput from "@/components/ui/TypeableDateFilterInput";
import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

const PAGE_SIZE = 50;

export default function EmployeeLeadsTable() {
    const [leads, setLeads] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [searchTerm, setSearchTerm] = useState("");
    const [filterStage, setFilterStage] = useState("all");
    const [filterCampaign, setFilterCampaign] = useState("all");
    const [filterCreatedBy, setFilterCreatedBy] = useState("all");
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");
    const [page, setPage] = useState(1);

    const router = useRouter();
    const searchParams = useSearchParams();

    useEffect(() => {
        const campaign = searchParams.get("campaign");
        fetchLeads(campaign);
    }, [searchParams]);

    // Reset to page 1 whenever any filter changes
    useEffect(() => {
        setPage(1);
    }, [searchTerm, filterStage, filterCampaign, filterCreatedBy, startDate, endDate]);

    const fetchLeads = async (campaign) => {
        try {
            setLoading(true);
            const url = campaign
                ? `/api/employee-leads?campaign=${campaign}`
                : "/api/employee-leads";
            const response = await fetch(url);
            const result = await response.json();

            if (result.success) {
                setLeads(result.data);
            } else {
                setError(result.error || "Failed to fetch leads");
            }
        } catch (err) {
            console.error("Error fetching leads:", err);
            setError("An error occurred while fetching leads");
        } finally {
            setLoading(false);
        }
    };

    const getStageColor = (stage) => {
        const colors = {
            "Customer Created": "bg-blue-100 text-blue-800",
            "Quotation Created": "bg-yellow-100 text-yellow-800",
            "Order Created": "bg-purple-100 text-purple-800",
            "Order Processed": "bg-green-100 text-green-800",
        };
        return colors[stage] || "bg-gray-100 text-gray-800";
    };

    // Unique filter options — computed once per leads load
    const uniqueCampaigns = useMemo(
        () => [...new Set(leads.map((l) => l.lead_campaign).filter(Boolean))],
        [leads],
    );
    const uniqueCreators = useMemo(
        () => [...new Set(leads.map((l) => l.created_by).filter(Boolean))],
        [leads],
    );

    // All filtered rows (no slicing yet — needed for KPIs)
    const filteredLeads = useMemo(() => {
        const term = searchTerm.toLowerCase();
        return leads.filter((lead) => {
            if (term) {
                const hit =
                    lead.first_name?.toLowerCase().includes(term) ||
                    lead.last_name?.toLowerCase().includes(term) ||
                    lead.company?.toLowerCase().includes(term) ||
                    lead.email?.toLowerCase().includes(term) ||
                    lead.phone?.includes(searchTerm);
                if (!hit) return false;
            }

            if (filterStage !== "all") {
                if (filterStage === "Quotation Created") {
                    if (!["Quotation Created", "Order Created", "Order Processed"].includes(lead.current_stage)) return false;
                } else if (filterStage === "Order Created") {
                    if (!["Order Created", "Order Processed"].includes(lead.current_stage)) return false;
                } else {
                    if (lead.current_stage !== filterStage) return false;
                }
            }

            if (filterCampaign !== "all" && lead.lead_campaign !== filterCampaign) return false;
            if (filterCreatedBy !== "all" && lead.created_by !== filterCreatedBy) return false;

            if (startDate || endDate) {
                const leadDate = lead.date_created ? new Date(lead.date_created) : null;
                if (!leadDate) return false;
                if (startDate && leadDate < new Date(startDate)) return false;
                if (endDate && leadDate >= new Date(new Date(endDate).getTime() + 86400000)) return false;
            }

            return true;
        });
    }, [leads, searchTerm, filterStage, filterCampaign, filterCreatedBy, startDate, endDate]);

    // KPIs over all filtered rows
    const totalLeads = useMemo(
        () => new Set(filteredLeads.map((l) => l.customer_id)).size,
        [filteredLeads],
    );
    const quotationsCreated = useMemo(
        () => filteredLeads.filter((l) => l.quote_number).length,
        [filteredLeads],
    );
    const ordersCreated = useMemo(
        () => filteredLeads.filter((l) => l.order_id && l.account_status === 1).length,
        [filteredLeads],
    );
    const ordersProcessed = useMemo(
        () => filteredLeads.filter((l) => l.order_id && l.account_status === 1 && l.dispatch_status === 1).length,
        [filteredLeads],
    );
    const conversionRatio = totalLeads > 0 ? (ordersCreated / totalLeads) * 100 : 0;

    // Only the current page's rows go to the DOM
    const totalPages = Math.max(1, Math.ceil(filteredLeads.length / PAGE_SIZE));
    const pagedLeads = useMemo(() => {
        const start = (page - 1) * PAGE_SIZE;
        return filteredLeads.slice(start, start + PAGE_SIZE);
    }, [filteredLeads, page]);

    if (loading) {
        return (
            <div className="flex justify-center items-center py-12">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500" />
            </div>
        );
    }

    if (error) {
        return (
            <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded">
                <p className="font-semibold">Error</p>
                <p>{error}</p>
            </div>
        );
    }

    return (
        <div className="space-y-4">
            {/* Filters */}
            <div className="flex flex-col md:flex-row gap-4 mb-6">
                <div className="flex-1">
                    <input
                        type="text"
                        placeholder="Search by name, company, email, or phone..."
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>
                <div>
                    <select
                        className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        value={filterStage}
                        onChange={(e) => setFilterStage(e.target.value)}
                    >
                        <option value="all">All Stages</option>
                        <option value="Customer Created">Customer Created</option>
                        <option value="Quotation Created">Quotation Created</option>
                        <option value="Order Created">Order Created</option>
                        <option value="Order Processed">Order Processed</option>
                    </select>
                </div>
                <div>
                    <select
                        className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        value={filterCampaign}
                        onChange={(e) => setFilterCampaign(e.target.value)}
                    >
                        <option value="all">All Campaigns</option>
                        {uniqueCampaigns.map((campaign) => (
                            <option key={campaign} value={campaign}>
                                {campaign}
                            </option>
                        ))}
                    </select>
                </div>
                <div>
                    <select
                        className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        value={filterCreatedBy}
                        onChange={(e) => setFilterCreatedBy(e.target.value)}
                    >
                        <option value="all">All Creators</option>
                        {uniqueCreators.map((creator) => (
                            <option key={creator} value={creator}>
                                {creator}
                            </option>
                        ))}
                    </select>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                    <TypeableDateFilterInput
                        value={startDate}
                        onChange={setStartDate}
                        className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                    <TypeableDateFilterInput
                        value={endDate}
                        onChange={setEndDate}
                        className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                </div>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
                <button className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-left" onClick={() => setFilterStage("all")}>
                    <p className="text-sm text-gray-600">Total Leads</p>
                    <p className="text-2xl font-bold text-blue-700">{totalLeads}</p>
                </button>
                <button className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 text-left" onClick={() => setFilterStage("Quotation Created")}>
                    <p className="text-sm text-gray-600">Quotations Created</p>
                    <p className="text-2xl font-bold text-yellow-700">{quotationsCreated}</p>
                </button>
                <button className="bg-purple-50 border border-purple-200 rounded-lg p-4 text-left" onClick={() => setFilterStage("Order Created")}>
                    <p className="text-sm text-gray-600">Orders Created</p>
                    <p className="text-2xl font-bold text-purple-700">{ordersCreated}</p>
                    <p className="text-xs text-gray-600 mt-1">Conversion: {conversionRatio.toFixed(1)}%</p>
                </button>
                <button className="bg-green-50 border border-green-200 rounded-lg p-4 text-left" onClick={() => setFilterStage("Order Processed")}>
                    <p className="text-sm text-gray-600">Orders Processed</p>
                    <p className="text-2xl font-bold text-green-700">{ordersProcessed}</p>
                </button>
            </div>

            {/* Results count */}
            <div className="flex items-center justify-between text-sm text-gray-600 mb-2">
                <span>
                    Showing {filteredLeads.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}–
                    {Math.min(page * PAGE_SIZE, filteredLeads.length)} of {filteredLeads.length} leads
                </span>
                {totalPages > 1 && (
                    <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
                )}
            </div>

            {/* Table: mobile cards + desktop table */}
            <div className="space-y-4">
                {/* Mobile cards */}
                <div className="md:hidden space-y-3">
                    {pagedLeads.length === 0 ? (
                        <div className="px-4 py-8 text-center text-gray-500 bg-white rounded-lg border">
                            No leads found
                        </div>
                    ) : (
                        pagedLeads.map((lead) => {
                            const isOrderProcessed = lead.order_processed === 1;
                            return (
                                <div
                                    key={`${lead.customer_id}-${lead.quote_number || "no-quote"}`}
                                    className="bg-white border rounded-lg p-4 shadow-sm cursor-pointer"
                                    onClick={() =>
                                        router.push(`/user-dashboard/view-customer/${lead.customer_id}`)
                                    }
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <div className="font-semibold text-gray-900">
                                                {lead.first_name} {lead.last_name}
                                            </div>
                                            <div className="text-xs text-gray-500 break-all">{lead.email}</div>
                                        </div>
                                        <span className={`px-2 py-1 rounded-full text-[10px] font-semibold ${getStageColor(lead.current_stage)}`}>
                                            {lead.current_stage}
                                        </span>
                                    </div>
                                    <div className="mt-2 text-xs text-gray-700 space-y-1">
                                        <div className="flex justify-between">
                                            <span className="font-medium">Company:</span>
                                            <span className="ml-2 text-right">{lead.company || "-"}</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="font-medium">Phone:</span>
                                            <span className="ml-2 text-right">{lead.phone || "-"}</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="font-medium">Campaign:</span>
                                            <span className="ml-2 text-right">{lead.lead_campaign || "-"}</span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="font-medium">Created By:</span>
                                            <span className="ml-2 text-right">{lead.created_by || "-"}</span>
                                        </div>
                                    </div>
                                    <div className="mt-3 border-t pt-2 text-xs text-gray-700 space-y-1">
                                        <div className="flex justify-between">
                                            <span className="font-medium">Quotation:</span>
                                            <span className="ml-2 text-right">
                                                {lead.quote_number
                                                    ? `${lead.quote_number} (${lead.quote_date ? formatCrmDateOnly(lead.quote_date) : "-"})`
                                                    : "-"}
                                            </span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="font-medium">Order:</span>
                                            <span className="ml-2 text-right">
                                                {lead.order_id
                                                    ? `${lead.invoice_number || lead.order_id} (${lead.invoice_date ? formatCrmDateOnly(lead.invoice_date) : "-"})`
                                                    : "-"}
                                            </span>
                                        </div>
                                        <div className="flex justify-between items-center">
                                            <span className="font-medium">Processed:</span>
                                            <span className="ml-2">
                                                {isOrderProcessed ? (
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-green-100 text-green-800">✓ Yes</span>
                                                ) : (
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-gray-100 text-gray-600">✗ No</span>
                                                )}
                                            </span>
                                        </div>
                                        <div className="flex justify-between">
                                            <span className="font-medium">Date Created:</span>
                                            <span className="ml-2 text-right">
                                                {lead.date_created ? formatCrmDateOnly(lead.date_created) : "-"}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>

                {/* Desktop table */}
                <div className="hidden md:block overflow-x-auto">
                    <table className="min-w-full bg-white border border-gray-200 rounded-lg">
                        <thead className="bg-gray-50">
                            <tr>
                                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Customer Name</th>
                                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Company</th>
                                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Contact</th>
                                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Campaign</th>
                                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Current Stage</th>
                                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Quotation</th>
                                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Order</th>
                                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Order Processed</th>
                                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Created By</th>
                                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date Created</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200">
                            {pagedLeads.length === 0 ? (
                                <tr>
                                    <td colSpan="10" className="px-4 py-8 text-center text-gray-500">
                                        No leads found
                                    </td>
                                </tr>
                            ) : (
                                pagedLeads.map((lead) => {
                                    const isOrderProcessed = lead.order_processed === 1;
                                    return (
                                        <tr
                                            key={`${lead.customer_id}-${lead.quote_number || "no-quote"}`}
                                            className="hover:bg-gray-50 cursor-pointer"
                                            onClick={() =>
                                                router.push(`/user-dashboard/view-customer/${lead.customer_id}`)
                                            }
                                        >
                                            <td className="px-4 py-3 text-sm max-w-xs">
                                                <div className="font-medium text-gray-900 break-words">
                                                    {lead.first_name} {lead.last_name}
                                                </div>
                                                <div className="text-gray-500 text-xs break-all">{lead.email}</div>
                                            </td>
                                            <td className="px-4 py-3 text-sm text-gray-900 max-w-xs break-words">
                                                {lead.company || "-"}
                                            </td>
                                            <td className="px-4 py-3 text-sm text-gray-900">
                                                {lead.phone || "-"}
                                            </td>
                                            <td className="px-4 py-3 text-sm text-gray-700">
                                                {lead.lead_campaign || "-"}
                                            </td>
                                            <td className="px-4 py-3 text-sm">
                                                <span className={`px-2 py-1 rounded-full text-xs font-semibold ${getStageColor(lead.current_stage)}`}>
                                                    {lead.current_stage}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 text-sm">
                                                {lead.quote_number ? (
                                                    <div>
                                                        <div className="font-medium text-gray-900">{lead.quote_number}</div>
                                                        <div className="text-gray-500 text-xs">
                                                            {lead.quote_date ? formatCrmDateOnly(lead.quote_date) : "-"}
                                                        </div>
                                                        <div className="text-gray-600 text-xs">
                                                            ₹{lead.quotation_amount?.toLocaleString() || "0"}
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <span className="text-gray-400">-</span>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-sm">
                                                {lead.order_id ? (
                                                    <div>
                                                        <div className="font-medium text-gray-900">
                                                            {lead.invoice_number || lead.order_id}
                                                        </div>
                                                        <div className="text-gray-500 text-xs">
                                                            {lead.invoice_date ? formatCrmDateOnly(lead.invoice_date) : "-"}
                                                        </div>
                                                        <div className="text-gray-600 text-xs">
                                                            ₹{lead.order_amount?.toLocaleString() || "0"}
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <span className="text-gray-400">-</span>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-sm text-center">
                                                {isOrderProcessed ? (
                                                    <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold bg-green-100 text-green-800">
                                                        ✓ Yes
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold bg-gray-100 text-gray-600">
                                                        ✗ No
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-sm text-gray-900">
                                                {lead.created_by || "-"}
                                            </td>
                                            <td className="px-4 py-3 text-sm text-gray-500">
                                                {lead.date_created ? formatCrmDateOnly(lead.date_created) : "-"}
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Bottom pagination */}
            {totalPages > 1 && (
                <div className="flex justify-center pt-2">
                    <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
                </div>
            )}
        </div>
    );
}

// ---------------------------------------------------------------------------
// Pagination component
// ---------------------------------------------------------------------------
function Pagination({ page, totalPages, onPageChange }) {
    const delta = 2;
    const pages = [];

    // Always show first page
    pages.push(1);

    const rangeStart = Math.max(2, page - delta);
    const rangeEnd = Math.min(totalPages - 1, page + delta);

    if (rangeStart > 2) pages.push("...");
    for (let i = rangeStart; i <= rangeEnd; i++) pages.push(i);
    if (rangeEnd < totalPages - 1) pages.push("...");

    // Always show last page
    if (totalPages > 1) pages.push(totalPages);

    return (
        <div className="flex items-center gap-1">
            <button
                onClick={() => onPageChange(page - 1)}
                disabled={page === 1}
                className="px-2 py-1 text-sm rounded border border-gray-300 disabled:opacity-40 hover:bg-gray-100"
            >
                ‹
            </button>
            {pages.map((p, i) =>
                p === "..." ? (
                    <span key={`ellipsis-${i}`} className="px-2 py-1 text-sm text-gray-400">…</span>
                ) : (
                    <button
                        key={p}
                        onClick={() => onPageChange(p)}
                        className={`px-2.5 py-1 text-sm rounded border ${
                            p === page
                                ? "bg-blue-600 text-white border-blue-600"
                                : "border-gray-300 hover:bg-gray-100"
                        }`}
                    >
                        {p}
                    </button>
                ),
            )}
            <button
                onClick={() => onPageChange(page + 1)}
                disabled={page === totalPages}
                className="px-2 py-1 text-sm rounded border border-gray-300 disabled:opacity-40 hover:bg-gray-100"
            >
                ›
            </button>
        </div>
    );
}
