"use client";

import TypeableDateFilterInput from "@/components/ui/TypeableDateFilterInput";
import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import MultiInvoiceLinkModal from "@/app/user-dashboard/invoices/MultiInvoiceLinkModal";
import ExcelJS from "exceljs";

const InvoiceEditModal = dynamic(() => import("@/app/admin-dashboard/invoices/InvoiceEditModal"), { ssr: false });

export default function InvoiceTable() {
  const getMonthStartEnd = () => {
    const now = new Date();
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return { firstDay, lastDay };
  };

  const formatDateForInput = (date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  };

  const { firstDay: firstDayOfMonth, lastDay: lastDayOfMonth } = getMonthStartEnd();

  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState(formatDateForInput(firstDayOfMonth));
  const [toDate, setToDate] = useState(formatDateForInput(lastDayOfMonth));
  const [invoiceTypeFilter, setInvoiceTypeFilter] = useState("");

  // Single page — fetch all records
  const [currentPage] = useState(1);
  const limit = 10000;
  const [meta, setMeta] = useState({
    page: 1,
    limit: 10000,
    total: 0,
    totalPages: 1,
  });

  // Sorting
  const [sortBy, setSortBy] = useState("created_at");
  const [sortOrder, setSortOrder] = useState("desc");
  const [fetchError, setFetchError] = useState(null);
  const [editId, setEditId] = useState(null);
  const [isExporting, setIsExporting] = useState(false);
  
  // Link payment modal
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [selectedInvoiceIds, setSelectedInvoiceIds] = useState(new Set());
  const [selectedInvoices, setSelectedInvoices] = useState([]);
  const [reconciling, setReconciling] = useState(false);

  // Excel export functions
  const fetchAllDataForExport = async () => {
    const params = new URLSearchParams();
    params.append("page", 1);
    params.append("limit", 100000); // Large limit to get all data
    params.append("sort", sortBy);
    params.append("order", sortOrder);

    if (fromDate) params.append("fromDate", fromDate);
    if (toDate) params.append("toDate", toDate);
    if (search) params.append("search", search);
    if (invoiceTypeFilter) params.append("invoiceType", invoiceTypeFilter);

    try {
      const res = await fetch(`/api/invoice-table?${params.toString()}`);
      const response = await res.json();

      if (response.success) {
        return response.data || [];
      } else {
        throw new Error(response.detail || response.error || "Failed to load invoices");
      }
    } catch (err) {
      console.error("Fetch invoices for export failed:", err);
      throw err;
    }
  };

  const handleExportToExcel = async () => {
    setIsExporting(true);
    try {
      const allInvoices = await fetchAllDataForExport();

      if (allInvoices.length === 0) {
        alert("No data to export");
        return;
      }

      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet("Invoices");

      // Define columns for main invoice data
      worksheet.columns = [
        { header: "ID", key: "id", width: 10 },
        { header: "Invoice Number", key: "invoice_number", width: 25 },
        { header: "GSTIN No", key: "gst_number", width: 20 },
        { header: "Created By", key: "employee_name", width: 20 },
        { header: "Buyer Name", key: "buyer_name", width: 30 },
        { header: "Order Date", key: "order_date", width: 15 },
        { header: "Tax Amount", key: "tax_amount", width: 15 },
        { header: "Grand Total", key: "grand_total", width: 15 },
        { header: "Created At", key: "created_at", width: 20 },
        { header: "Item Code", key: "item_code", width: 15 },
        { header: "Item Name", key: "item_name", width: 30 },
        { header: "HSN", key: "hsn_code", width: 15 },
        { header: "Quantity", key: "quantity", width: 12 },
        { header: "Taxable Value", key: "taxable_value", width: 15 },
        { header: "CGST", key: "cgst_amount", width: 12 },
        { header: "SGST", key: "sgst_amount", width: 12 },
        { header: "IGST", key: "igst_amount", width: 12 },
        { header: "Price Per Unit", key: "price_per_unit", width: 15 },
        { header: "Image URL", key: "imageUrl", width: 40 },
      ];

      // Style the header row
      worksheet.getRow(1).font = { bold: true, size: 12 };
      worksheet.getRow(1).fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFE0E0E0" },
      };

      // Add data rows - flatten items into rows
      allInvoices.forEach((invoice) => {
        if (invoice.items && invoice.items.length > 0) {
          // Add a row for each item
          invoice.items.forEach((item, index) => {
            worksheet.addRow({
              id: index === 0 ? invoice.id : "",
              invoice_number: index === 0 ? invoice.invoice_number : "",
              gst_number: index === 0 ? (invoice.gst_number || "") : "",
              employee_name: index === 0 ? (invoice.employee_name || "") : "",
              buyer_name: index === 0 ? invoice.buyer_name : "",
              order_date: index === 0 ? (invoice.order_date ? new Date(invoice.order_date).toLocaleDateString("en-IN") : "") : "",
              tax_amount: index === 0 ? invoice.tax_amount : "",
              grand_total: index === 0 ? invoice.grand_total : "",
              created_at: index === 0 ? (invoice.created_at ? new Date(invoice.created_at).toLocaleString("en-IN") : "") : "",
              item_code: item.product_code || "",
              item_name: item.item_name || "",
              hsn_code: item.hsn_code || "",
              quantity: item.quantity || 0,
              taxable_value: item.taxable_value || 0,
              cgst_amount: item.cgst_amount || 0,
              sgst_amount: item.sgst_amount || 0,
              igst_amount: item.igst_amount || 0,
              price_per_unit: item.price_per_unit || 0,
              imageUrl: item.imageUrl || "",
            });
          });
        } else {
          // Add a row for invoice without items
          worksheet.addRow({
            id: invoice.id,
            invoice_number: invoice.invoice_number,
            gst_number: invoice.gst_number || "",
            employee_name: invoice.employee_name || "",
            buyer_name: invoice.buyer_name,
            order_date: invoice.order_date ? new Date(invoice.order_date).toLocaleDateString("en-IN") : "",
            tax_amount: invoice.tax_amount,
            grand_total: invoice.grand_total,
            created_at: invoice.created_at ? new Date(invoice.created_at).toLocaleString("en-IN") : "",
            item_code: "",
            item_name: "",
            hsn_code: "",
            quantity: 0,
            taxable_value: 0,
            cgst_amount: 0,
            sgst_amount: 0,
            igst_amount: 0,
            price_per_unit: 0,
            imageUrl: "",
          });
        }
      });

      // Generate buffer
      const buffer = await workbook.xlsx.writeBuffer();

      // Create download link
      const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `invoices_${fromDate || "all"}_${toDate || "all"}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Export error:", error);
      alert("Failed to export data. Please try again.");
    } finally {
      setIsExporting(false);
    }
  };

  const fetchData = async () => {
    setLoading(true);

    const params = new URLSearchParams();
    params.append("page", currentPage);
    params.append("limit", limit);
    params.append("sort", sortBy);
    params.append("order", sortOrder);

    if (fromDate) params.append("fromDate", fromDate);
    if (toDate) params.append("toDate", toDate);
    if (search) params.append("search", search);
    if (invoiceTypeFilter) params.append("invoiceType", invoiceTypeFilter);

    try {
      setFetchError(null);
      const res = await fetch(`/api/invoice-table?${params.toString()}`);
      const response = await res.json();
      console.log("response data :", response);

      if (response.success) {
        let data = response.data || [];
        
        // Group invoices by parent_id and sort so parent appears first, then children
        const grouped = {};
        
        // First pass: organize by parent
        data.forEach(invoice => {
          if (invoice.parent_id) {
            // This is a child
            if (!grouped[invoice.parent_id]) {
              grouped[invoice.parent_id] = { parent: null, children: [] };
            }
            grouped[invoice.parent_id].children.push(invoice);
          } else {
            // This is a standalone or parent
            if (!grouped[invoice.id]) {
              grouped[invoice.id] = { parent: null, children: [] };
            }
            grouped[invoice.id].parent = invoice;
          }
        });

        // Calculate per invoice linked amount (for display only)
        data.forEach(inv => {
          inv.totalLinkedAmount = inv.linkedStatements?.reduce(
            (sum, stmt) => sum + Number(stmt.amount || 0),
            0
          ) || 0;
        });

        // Build final sorted array: parent followed by its children
        const sortedData = [];
        const processedIds = new Set();

        // Sort groups by parent id
        const groupIds = Object.keys(grouped)
          .map(Number)
          .sort((a, b) => b - a); // Descending order (highest first)

        groupIds.forEach(parentId => {
          const group = grouped[parentId];
          if (group.parent && !processedIds.has(group.parent.id)) {
            sortedData.push(group.parent);
            processedIds.add(group.parent.id);
          }
          // Add children sorted by id (ascending)
          group.children.sort((a, b) => a.id - b.id).forEach(child => {
            if (!processedIds.has(child.id)) {
              sortedData.push(child);
              processedIds.add(child.id);
            }
          });
        });

        setInvoices(sortedData);
        setMeta(response.meta);
      } else {
        setInvoices([]);
        setFetchError(response.detail || response.error || "Failed to load invoices");
      }
    } catch (err) {
      console.error("Fetch invoices failed:", err);
      setInvoices([]);
      setFetchError(err?.message || "Failed to load invoices");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [fromDate, toDate, sortBy, sortOrder, invoiceTypeFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      fetchData();
    }, 500);
    return () => clearTimeout(t);
  }, [search]);

  const handleReset = () => {
    const { firstDay, lastDay } = getMonthStartEnd();
    setSearch("");
    setFromDate(formatDateForInput(firstDay));
    setToDate(formatDateForInput(lastDay));
    setInvoiceTypeFilter("");
    setSortBy("created_at");
    setSortOrder("desc");
    setFetchError(null);
  };

  const handleSort = (column) => {
    if (sortBy === column) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortBy(column);
      setSortOrder("desc");
    }
  };

  const handleSelectInvoice = (invoiceId) => {
    const newSelected = new Set(selectedInvoiceIds);
    const clickedInvoice = invoices.find(inv => inv.id === invoiceId);
    
    if (!clickedInvoice) return;
    
    if (newSelected.has(invoiceId)) {
      // Deselect this invoice
      newSelected.delete(invoiceId);
      
      // If it's a parent, deselect all its children
      if (!clickedInvoice.parent_id) {
        invoices.forEach(inv => {
          if (inv.parent_id === invoiceId) {
            newSelected.delete(inv.id);
          }
        });
      } else {
        // If it's a child, deselect parent AND all sibling children
        const parentId = clickedInvoice.parent_id;
        invoices.forEach(inv => {
          if (inv.parent_id === parentId || inv.id === parentId) {
            newSelected.delete(inv.id);
          }
        });
      }
    } else {
      // Select this invoice
      newSelected.add(invoiceId);
      
      // If it's a parent, auto-select all its children
      if (!clickedInvoice.parent_id) {
        invoices.forEach(inv => {
          if (inv.parent_id === invoiceId) {
            newSelected.add(inv.id);
          }
        });
      } else {
        // If it's a child, auto-select parent AND all sibling children
        const parentId = clickedInvoice.parent_id;
        newSelected.add(parentId);
        invoices.forEach(inv => {
          if (inv.parent_id === parentId) {
            newSelected.add(inv.id);
          }
        });
      }
    }
    
    setSelectedInvoiceIds(newSelected);
    
    // Update selected invoices data
    const selected = invoices.filter(inv => newSelected.has(inv.id));
    setSelectedInvoices(selected);
  };

  const handleLinkPaymentClick = () => {
    if (selectedInvoiceIds.size === 0) return;
    setShowLinkModal(true);
  };

  const handleReconcileLinkedPayments = async (scope) => {
    const runAll = scope === "all";
    if (
      !window.confirm(
        runAll
          ? "Purani linked payments ko invoice + order + statements par sync karega. Continue?"
          : "Selected invoice(s) ki linked payment dubara sync hogi. Continue?",
      )
    ) {
      return;
    }
    setReconciling(true);
    try {
      if (runAll) {
        const res = await fetch("/api/invoices/reconcile-linked-payments", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ all: true }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Reconcile failed");
        window.alert(data.message || "Done");
      } else {
        // Cancelled / performa invoices reconcile nahi hote — inhe skip karo
        // taaki baaki batch ek failure par ruk na jaye.
        const isReconcilable = (inv) =>
          inv.type !== "performa" &&
          String(inv.status || "").trim().toUpperCase() !== "CANCELLED";
        const eligible = selectedInvoices.filter(isReconcilable);
        const skippedCount = selectedInvoices.length - eligible.length;

        const nums = [
          ...new Set(
            eligible
              .map((i) => String(i.invoice_number || "").trim())
              .filter(Boolean),
          ),
        ];
        if (!nums.length) {
          window.alert(
            skippedCount
              ? "Cancelled/performa invoices reconcile nahi hote. Koi eligible invoice select karein."
              : "Select at least one invoice with invoice number.",
          );
          return;
        }
        const messages = [];
        const errors = [];
        for (const invoice_number of nums) {
          const res = await fetch("/api/invoices/reconcile-linked-payments", {
            method: "POST",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ invoice_number }),
          });
          const data = await res.json();
          if (!res.ok) {
            errors.push(`${invoice_number}: ${data.error || res.status}`);
            continue;
          }
          messages.push(data.message || invoice_number);
        }
        let summary = messages.join("\n");
        if (skippedCount) {
          summary += `${summary ? "\n\n" : ""}Skipped ${skippedCount} cancelled/performa invoice(s).`;
        }
        if (errors.length) {
          summary += `${summary ? "\n\n" : ""}Failed:\n${errors.join("\n")}`;
        }
        window.alert(summary || "Done");
      }
      fetchData();
    } catch (err) {
      window.alert(err.message || "Reconcile failed");
    } finally {
      setReconciling(false);
    }
  };

  const SortIcon = ({ column }) =>
    sortBy !== column ? (
      <span className="ml-1 text-gray-400">↕</span>
    ) : sortOrder === "asc" ? (
      <span className="ml-1">↑</span>
    ) : (
      <span className="ml-1">↓</span>
    );

  // State to track expanded invoices for showing linked statements
  const [expandedInvoiceId, setExpandedInvoiceId] = useState(null);

  return (
    <div className="bg-white rounded shadow p-4">
      {/* Filters and Link Payment Button */}
      <div className="flex flex-col md:flex-row justify-between gap-3 mb-4">
        <div className="flex flex-col sm:flex-row gap-2">
          <button
            onClick={handleReset}
            className="bg-gray-600 text-white px-3 py-1 rounded hover:bg-gray-700"
          >
            Reset
          </button>
          <TypeableDateFilterInput value={fromDate} onChange={setFromDate} className="border px-3 py-1 rounded"/>
          <TypeableDateFilterInput value={toDate} onChange={setToDate} className="border px-3 py-1 rounded"/>
          <select
            value={invoiceTypeFilter}
            onChange={(e) => setInvoiceTypeFilter(e.target.value)}
            className="border px-3 py-1 rounded"
          >
            <option value="">All Types</option>
            <option value="tax">Tax Invoice</option>
            <option value="performa">Performa Invoice</option>
          </select>
          <button
            onClick={handleExportToExcel}
            disabled={isExporting}
            className="bg-green-600 text-white px-3 py-1 rounded hover:bg-green-700 disabled:bg-gray-400 disabled:cursor-not-allowed"
          >
            {isExporting ? "Exporting..." : "Export Excel"}
          </button>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 items-center">
          <input
            type="text"
            placeholder="Search by invoice or buyer..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="border px-3 py-1 rounded w-full md:w-64"
          />
          {selectedInvoiceIds.size > 0 && (
            <>
              <button
                type="button"
                onClick={() => handleReconcileLinkedPayments("selected")}
                disabled={reconciling}
                className="px-3 py-1 rounded whitespace-nowrap text-sm bg-amber-100 text-amber-900 border border-amber-400 hover:bg-amber-200 disabled:opacity-50"
              >
                Sync selected ({selectedInvoiceIds.size})
              </button>
              <button
                onClick={handleLinkPaymentClick}
                className="bg-blue-600 text-white px-4 py-1 rounded hover:bg-blue-700 whitespace-nowrap font-semibold"
              >
                Link Payment ({selectedInvoiceIds.size})
              </button>
            </>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto hidden md:block border rounded">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-100">
            <tr>
              <th className="px-4 py-2 w-12"></th>
              <th className="px-4 py-2 w-12">
                <input
                  type="checkbox"
                  checked={selectedInvoiceIds.size > 0 && selectedInvoiceIds.size === invoices.length && invoices.length > 0}
                  onChange={(e) => {
                    if (e.target.checked) {
                      const newSet = new Set(invoices.map(inv => inv.id));
                      setSelectedInvoiceIds(newSet);
                      setSelectedInvoices(invoices);
                    } else {
                      setSelectedInvoiceIds(new Set());
                      setSelectedInvoices([]);
                    }
                  }}
                  className="w-4 h-4 cursor-pointer"
                />
              </th>
              <th
                onClick={() => handleSort("invoice_number")}
                className="px-4 py-2 cursor-pointer"
              >
                Invoice No <SortIcon column="invoice_number" />
              </th>
              <th className="px-4 py-2">Buyer</th>
              <th className="px-4 py-2">Employee</th>
              <th
                onClick={() => handleSort("order_date")}
                className="px-4 py-2 cursor-pointer"
              >
                Order Date <SortIcon column="order_date" />
              </th>
              <th className="px-4 py-2">Type</th>
              <th className="px-4 py-2">Tax</th>
              <th className="px-4 py-2">Grand Total</th>
              <th className="px-4 py-2">Balance Amount</th>
              <th
                onClick={() => handleSort("created_at")}
                className="px-4 py-2 cursor-pointer"
              >
                Created <SortIcon column="created_at" />
              </th>
              <th className="px-4 py-2 text-center">Action</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan="12" className="text-center py-4">
                  Loading...
                </td>
              </tr>
            ) : fetchError ? (
              <tr>
                <td colSpan="12" className="text-center py-6 text-red-600">
                  {fetchError}
                </td>
              </tr>
            ) : invoices.length ? (
              invoices.map((i) => (
                <React.Fragment key={i.id}>
                  <tr className={`border-t hover:bg-gray-50 ${selectedInvoiceIds.has(i.id) ? 'bg-blue-50' : ''}`}>
                    <td className="px-4 py-2 w-12">
                      {i.linkedStatements && i.linkedStatements.length > 0 && (
                        <button
                          onClick={() => setExpandedInvoiceId(expandedInvoiceId === i.id ? null : i.id)}
                          className="text-gray-600 hover:text-blue-600"
                        >
                          {expandedInvoiceId === i.id ? '▼' : '▶'}
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-2 w-12">
                      <input
                        type="checkbox"
                        checked={selectedInvoiceIds.has(i.id)}
                        onChange={() => handleSelectInvoice(i.id)}
                        className="w-4 h-4 cursor-pointer"
                      />
                    </td>
                    <td className="px-4 py-2 font-medium">
                      {i.parent_id && (
                        <span className="text-gray-400 mr-2">└─</span>
                      )}
                      {i.invoice_number}
                      {!i.parent_id && invoices.some(inv => inv.parent_id === i.id) && (
                        <span className="text-xs bg-blue-100 text-blue-700 ml-2 px-2 py-0.5 rounded">Parent</span>
                      )}
                      {i.linkedStatements && i.linkedStatements.length > 0 && (
                        <span className="text-xs bg-green-100 text-green-700 ml-2 px-2 py-0.5 rounded">
                          {i.linkedStatements.length} Linked Payment{i.linkedStatements.length > 1 ? 's' : ''}
                        </span>
                      )}
                    </td>
                    <td className={`px-4 py-2 ${i.parent_id ? 'pl-8' : ''}`}>{i.buyer_name}</td>
                    <td className={`px-4 py-2 ${i.parent_id ? 'pl-8' : ''}`}>{i.employee_name || "-"}</td>
                    <td className="px-4 py-2">
                      {new Date(i.order_date).toLocaleDateString("en-IN")}
                    </td>
                    <td className="px-4 py-2">
                      <span className={`px-3 py-1 rounded text-sm font-semibold ${
                        i.type === 'performa' 
                          ? 'bg-purple-100 text-purple-800' 
                          : 'bg-blue-100 text-blue-800'
                      }`}>
                        {i.type === 'performa' ? 'Performa Invoice' : 'Tax Invoice'}
                      </span>
                    </td>
                    <td className="px-4 py-2">
                      ₹{Number(i.tax_amount).toLocaleString("en-IN")}
                    </td>
                    <td className="px-4 py-2 font-semibold">
                      ₹{Number(i.grand_total).toLocaleString("en-IN")}
                    </td>
                    <td className="px-4 py-2 font-semibold">
                      <span className={Number(i.balance_amount) > 0 ? 'text-red-600' : 'text-green-600'}>
                        ₹{Number(i.balance_amount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                      </span>
                      {i.totalLinkedAmount > 0 && (
                        <div className="text-xs text-gray-500">
                          (-₹{Number(i.totalLinkedAmount).toLocaleString("en-IN", { minimumFractionDigits: 2 })})
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-2">
                      {new Date(i.created_at).toLocaleDateString("en-IN")}
                    </td>
                    <td className="px-4 py-2 text-center">
                      <div className="flex flex-wrap items-center justify-center gap-1.5">
                        <Link
                          href={`/accounts-dashboard/invoices/${encodeURIComponent(i.invoice_number)}`}
                          className="bg-green-600 text-white px-3 py-1 rounded inline-block"
                        >
                          View
                        </Link>
                        <button
                          type="button"
                          onClick={() => setEditId(i.id)}
                          className="bg-blue-600 text-white px-3 py-1 rounded hover:bg-blue-700"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            // If already have a link modal open with these invoices selected
                            if (selectedInvoiceIds.size > 0) {
                              // Open with all selected invoices
                              setShowLinkModal(true);
                            } else {
                              // First time - select this invoice and find related ones
                              const newSelected = new Set([i.id]);
                              setSelectedInvoiceIds(newSelected);
                              setSelectedInvoices([i]);
                              setShowLinkModal(true);
                            }
                          }}
                          disabled={selectedInvoiceIds.size > 0 && !selectedInvoiceIds.has(i.id)}
                          className={`text-white px-3 py-1 rounded ${
                            selectedInvoiceIds.size > 0 && !selectedInvoiceIds.has(i.id)
                              ? 'bg-gray-400 cursor-not-allowed opacity-50'
                              : 'bg-purple-600 hover:bg-purple-700'
                          }`}
                          title={selectedInvoiceIds.size > 0 && !selectedInvoiceIds.has(i.id) ? 'Disabled: These invoices are linked to a payment' : ''}
                        >
                          Link Payment
                        </button>
                      </div>
                    </td>
                  </tr>
                  {expandedInvoiceId === i.id && i.linkedStatements && i.linkedStatements.length > 0 && (
                    <tr>
                      <td colSpan="12" className="px-8 py-4 bg-gray-50">
                        <div className="flex justify-between items-center mb-3">
                          <h4 className="font-semibold text-gray-700">Linked Payments:</h4>
                          <div className="text-right">
                            <span className="text-sm text-gray-600">Total Linked: </span>
                            <span className="text-lg font-bold text-red-600">
                              ₹{Number(i.totalLinkedAmount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                            </span>
                          </div>
                        </div>
                        <div className="overflow-x-auto">
                          <table className="min-w-full text-sm border rounded">
                            <thead className="bg-gray-200">
                              <tr>
                                <th className="px-4 py-2 text-left">ID</th>
                                <th className="px-4 py-2 text-left">Trans ID</th>
                                <th className="px-4 py-2 text-left">Date</th>
                                <th className="px-4 py-2 text-left">Description</th>
                                <th className="px-4 py-2 text-right">Amount</th>
                                <th className="px-4 py-2 text-left">Status</th>
                              </tr>
                            </thead>
                            <tbody>
                              {i.linkedStatements.map((stmt) => (
                                <tr key={stmt.id} className="border-t">
                                  <td className="px-4 py-2">{stmt.id}</td>
                                  <td className="px-4 py-2 font-mono">{stmt.trans_id || "-"}</td>
                                  <td className="px-4 py-2">
                                    {stmt.date ? new Date(stmt.date).toLocaleDateString("en-IN") : "-"}
                                  </td>
                                  <td className="px-4 py-2 max-w-xs truncate" title={stmt.description}>
                                    {stmt.description || "-"}
                                  </td>
                                  <td className="px-4 py-2 text-right font-semibold text-red-600">
                                    ₹{Number(stmt.amount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                                  </td>
                                  <td className="px-4 py-2">
                                    <span className={`px-2 py-1 rounded text-xs font-medium ${
                                      stmt.invoice_status === "Settled" 
                                        ? "bg-green-100 text-green-800" 
                                        : stmt.invoice_status === "Partial Paid" 
                                          ? "bg-yellow-100 text-yellow-800" 
                                          : "bg-gray-100 text-gray-800"
                                    }`}>
                                      {stmt.invoice_status || "Unsettled"}
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))
            ) : (
              <tr>
                <td colSpan="12" className="text-center py-6 text-gray-500">
                  No invoices found
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {editId != null && (
        <InvoiceEditModal
          open
          invoiceId={editId}
          onClose={() => setEditId(null)}
          onSaved={fetchData}
          viewHrefBase="/accounts-dashboard/invoices"
        />
      )}

      {showLinkModal && (
        <MultiInvoiceLinkModal
          isOpen={showLinkModal}
          closeModal={() => {
            setShowLinkModal(false);
            setSelectedInvoiceIds(new Set());
            setSelectedInvoices([]);
          }}
          selectedInvoiceIds={selectedInvoiceIds}
          selectedGrandTotal={selectedInvoices.reduce((sum, inv) => sum + Number(inv.grand_total || 0), 0)}
          invoices={invoices}
          onLinkSuccess={() => {
            fetchData();
          }}
        />
      )}
    </div>
  );
}
