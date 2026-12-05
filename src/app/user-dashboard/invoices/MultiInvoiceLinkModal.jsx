"use client";

import { formatCrmDateOnly } from "@/lib/crmDateFormat";

import TypeableDateFilterInput from "@/components/ui/TypeableDateFilterInput";
import React, { useEffect, useState, useMemo } from "react";
import { Search } from "lucide-react";
import { toast } from "react-hot-toast";

const MultiInvoiceLinkModal = ({
  isOpen,
  closeModal,
  selectedInvoiceIds,
  selectedInvoices: selectedInvoicesProp = [],
  selectedGrandTotal,
  invoices,
  onLinkSuccess,
}) => {
  const [statements, setStatements] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [selectedStatementIds, setSelectedStatementIds] = useState(new Set());
  const [initialLinkedStatementIds, setInitialLinkedStatementIds] = useState(new Set());
  const [initialLinkedTotal, setInitialLinkedTotal] = useState(0);
  const [saving, setSaving] = useState(false);
  const [showOnlyLinked, setShowOnlyLinked] = useState(true);
  const [invoiceApplyById, setInvoiceApplyById] = useState({});
  const [applySplitTouched, setApplySplitTouched] = useState(false);
  
  const getLinkedKeys = (stmt) => {
    const raw = stmt?.linked_purchase_ids;
    if (raw == null || String(raw).trim() === "") return [];
    let arr = null;
    try {
      const parsed = JSON.parse(String(raw));
      if (Array.isArray(parsed)) arr = parsed;
    } catch {
      arr = String(raw).split(",").map(s => s.trim()).filter(Boolean);
    }
    const keys = [];
    for (const v of arr) {
      if (v == null) continue;
      const s = String(v).trim().toUpperCase();
      if (!s) continue;
      if (/^(IP|PP|PS|SP)\d+$/.test(s)) {
        keys.push(s);
      } else if (/^\d+$/.test(s)) {
        keys.push(`IP${s}`);
      }
    }
    return keys;
  };
  
  const getOneYearAgo = () => {
    const now = new Date();
    const oneYearAgo = new Date(now.getFullYear() - 1, now.getMonth(), 1);
    return oneYearAgo.toISOString().split('T')[0];
  };
  
  const getCurrentMonthEnd = () => {
    const now = new Date();
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return lastDay.toISOString().split('T')[0];
  };
  
  const [stmtStartDate, setStmtStartDate] = useState(getOneYearAgo());
  const [stmtEndDate, setStmtEndDate] = useState(getCurrentMonthEnd());

  const selectedInvoicesList = useMemo(() => {
    const byId = new Map();
    (selectedInvoicesProp || []).forEach((p) => {
      if (selectedInvoiceIds.has(Number(p.id))) {
        byId.set(Number(p.id), p);
      }
    });
    for (const id of selectedInvoiceIds) {
      const numId = Number(id);
      if (!byId.has(numId)) {
        const inv = invoices.find((p) => Number(p.id) === numId);
        if (inv) byId.set(numId, inv);
      }
    }
    return Array.from(byId.values()).sort((a, b) => a.id - b.id);
  }, [selectedInvoicesProp, invoices, selectedInvoiceIds]);

  const totalBalanceDue = useMemo(() => {
    return selectedInvoicesList.reduce((sum, inv) => {
      const balance = Number(inv.balance_amount);
      if (Number.isFinite(balance)) return sum + Math.max(0, balance);
      const gt = Number(inv.grand_total || 0);
      const paid = Number(inv.amount_paid || 0);
      return sum + Math.max(0, gt - paid);
    }, 0);
  }, [selectedInvoicesList]);

  const buildAutoApplySplit = (paymentTotal) => {
    let remaining = Math.max(0, Number(paymentTotal) || 0);
    const sorted = [...selectedInvoicesList].sort((a, b) => a.id - b.id);
    const next = {};
    for (const inv of sorted) {
      const balance = Number(inv.balance_amount);
      const balanceDue = Number.isFinite(balance)
        ? Math.max(0, balance)
        : Math.max(0, Number(inv.grand_total || 0) - Number(inv.amount_paid || 0));
      const apply = Math.min(balanceDue, remaining);
      next[inv.id] = apply;
      remaining -= apply;
    }
    return next;
  };

  useEffect(() => {
    if (!isOpen) return;
    setStatements([]);
    setSearch("");
    setShowOnlyLinked(true);
    setInvoiceApplyById({});
    setApplySplitTouched(false);
    // Initialize selected statements with those already linked to our selected invoices
    const initialSelected = new Set();
    const initialLinked = new Set();
    setStmtStartDate(getOneYearAgo());
    setStmtEndDate(getCurrentMonthEnd());
    let cancelled = false;
    setLoading(true);
    fetch("/api/statements", { credentials: "include" })
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        const rows = Array.isArray(data?.statements) ? data.statements : [];
        setStatements(rows);
        
        const selectedInvoiceKeys = new Set(selectedInvoicesList.map(p => `IP${p.id}`));
        const selectedInvoiceNumbers = new Set(selectedInvoicesList.map(p => p.invoice_number));
        
        // Auto-select statements already linked to selected invoices (by ID or number)
        let initialLinkedTotalVal = 0;
        rows.forEach(stmt => {
          const linkedKeys = getLinkedKeys(stmt);
          const isLinkedById = linkedKeys.some(key => selectedInvoiceKeys.has(key));
          const isLinkedByNumber = stmt.invoice_number && selectedInvoiceNumbers.has(stmt.invoice_number);
          const isLinkedToSelected = isLinkedById || isLinkedByNumber;
          if (isLinkedToSelected) {
            initialSelected.add(stmt.id);
            initialLinked.add(stmt.id);
            initialLinkedTotalVal += Number(stmt.amount || 0);
          }
        });
        setSelectedStatementIds(initialSelected);
        setInitialLinkedStatementIds(initialLinked);
        setInitialLinkedTotal(initialLinkedTotalVal);
      })
      .catch(() => {
        if (!cancelled) toast.error("Failed to load statements");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, selectedInvoiceIds, selectedInvoicesList]);

  const eligibleStatements = useMemo(() => {
    const q = search.trim().toLowerCase();
    const isUnsettled = (s) =>
      (String(s.invoice_status || "").trim() === "Unsettled") ||
      (!s.invoice_status && !s.client_expense_id);
    const isCredit = (s) => String(s.type || "").trim() === "Credit";

    const selectedInvoiceKeys = new Set(selectedInvoicesList.map(p => `IP${p.id}`));
    const selectedInvoiceNumbers = new Set(selectedInvoicesList.map(p => p.invoice_number));

    let rows = statements.filter((s) => {
      const isCredit = (s) => String(s.type || "").trim() === "Credit";
      const linked = getLinkedKeys(s);
      const isLinkedById = linked.some(key => selectedInvoiceKeys.has(key));
      const isLinkedByNumber = s.invoice_number && selectedInvoiceNumbers.has(s.invoice_number);
      const isLinkedToSelected = isLinkedById || isLinkedByNumber;

      if (showOnlyLinked) {
        return isLinkedToSelected;
      }

      // ALWAYS show selected statements OR statements linked to selected invoices
      if (selectedStatementIds.has(s.id) || isLinkedToSelected) {
        // Date filter for these statements too, to keep consistency
        if (stmtStartDate && stmtEndDate) {
          const stmtDate = new Date(s.date);
          const start = new Date(stmtStartDate);
          const end = new Date(stmtEndDate);
          end.setHours(23, 59, 59, 999);
          if (stmtDate < start || stmtDate > end) {
            // But wait, if it's linked or selected, maybe we should ignore date filter?
            // Let's not apply date filter for linked/selected statements!
            // So just return true here
          }
        }
        return true;
      }
      
      // For other statements: Show ONLY Credit type statements that are unsettled
      if (!isCredit(s)) return false;
      if (!isUnsettled(s)) return false;
      
      // Check if statement is unsettled and not linked to any invoice
      if (isUnsettled(s) && linked.length === 0) {
        // Date filter
        if (stmtStartDate && stmtEndDate) {
          const stmtDate = new Date(s.date);
          const start = new Date(stmtStartDate);
          const end = new Date(stmtEndDate);
          end.setHours(23, 59, 59, 999);
          if (stmtDate < start || stmtDate > end) {
            return false;
          }
        }
        return true;
      }
      return false;
    });

    // Sort: selected statements first
    rows.sort((a, b) => {
      const aSelected = selectedStatementIds.has(a.id) ? 0 : 1;
      const bSelected = selectedStatementIds.has(b.id) ? 0 : 1;
      if (aSelected !== bSelected) return aSelected - bSelected;
      return a.id - b.id;
    });

    if (q) {
      rows = rows.filter((s) => {
        const id = String(s.id ?? "").toLowerCase();
        const transId = String(s.trans_id ?? "").toLowerCase();
        const desc = String(s.description ?? "").toLowerCase();
        const amount = String(s.amount ?? "").toLowerCase();
        const linked = String(s.linked_purchase_ids ?? "").toLowerCase();
        
        return id.includes(q) || transId.includes(q) || desc.includes(q) || amount.includes(q) || linked.includes(q);
      });
    }

    return rows;
  }, [statements, search, stmtStartDate, stmtEndDate, selectedStatementIds, selectedInvoicesList, showOnlyLinked]);

  const { totalSelectedAmount, statementDistribution, selectedGroups, remainingAmount, totalNewSelectedAmount } = useMemo(() => {
    const selectedStatementsList = statements.filter(s => selectedStatementIds.has(s.id)).sort((a, b) => a.id - b.id);
    const newSelectedStatementsList = selectedStatementsList.filter(s => !initialLinkedStatementIds.has(s.id));

    // Now, process selected statements distribution!
    const distribution = {};
    let totalSelectedAmountVal = 0;
    let totalNewSelectedAmountVal = 0;

    selectedStatementsList.forEach(s => {
      const stmtAmount = Number(s.amount || 0);
      distribution[s.id] = {
        applied: stmtAmount,
        remaining: 0
      };
      totalSelectedAmountVal += stmtAmount;
      if (!initialLinkedStatementIds.has(s.id)) {
        totalNewSelectedAmountVal += stmtAmount;
      }
    });

    // Group selected statements by trans_id for top section display
    const groups = {};
    statements.forEach(s => {
      if (selectedStatementIds.has(s.id)) {
        const key = s.trans_id || `_id_${s.id}`;
        if (!groups[key]) {
          groups[key] = {
            trans_id: s.trans_id,
            totalAmount: 0,
            totalApplied: 0
          };
        }
        groups[key].totalAmount += Number(s.amount || 0);
        groups[key].totalApplied += distribution[s.id]?.applied || 0;
      }
    });

    // Remaining to select is the total balance due on the selected invoices.
    // totalBalanceDue already accounts for all payments (including already-linked statements),
    // so we must NOT subtract initialLinkedTotal again.
    const maxAllowedToSelect = Math.max(0, totalBalanceDue);
    // Remaining amount is maxAllowedToSelect - totalNewSelectedAmountVal
    const remaining = Math.max(0, maxAllowedToSelect - totalNewSelectedAmountVal);

    return {
      totalSelectedAmount: totalSelectedAmountVal,
      totalNewSelectedAmount: totalNewSelectedAmountVal,
      statementDistribution: distribution,
      selectedGroups: groups,
      remainingAmount: remaining
    };
  }, [statements, selectedStatementIds, selectedGrandTotal, initialLinkedTotal, initialLinkedStatementIds]);

  const showManualPaymentSplit =
    selectedInvoicesList.length > 1 && totalNewSelectedAmount > 0;

  useEffect(() => {
    if (!isOpen) return;
    if (selectedInvoicesList.length <= 1 || totalNewSelectedAmount <= 0) {
      setInvoiceApplyById({});
      return;
    }
    if (!applySplitTouched) {
      setInvoiceApplyById(buildAutoApplySplit(totalNewSelectedAmount));
      return;
    }
    setInvoiceApplyById((prev) => {
      const assigned = selectedInvoicesList.reduce(
        (s, inv) => s + Number(prev[inv.id] || 0),
        0,
      );
      if (assigned <= totalNewSelectedAmount + 0.02) return prev;
      return buildAutoApplySplit(totalNewSelectedAmount);
    });
  }, [
    isOpen,
    applySplitTouched,
    totalNewSelectedAmount,
    selectedInvoicesList,
  ]);

  const manualSplitAssignedTotal = useMemo(
    () =>
      selectedInvoicesList.reduce(
        (sum, inv) => sum + Number(invoiceApplyById[inv.id] || 0),
        0,
      ),
    [selectedInvoicesList, invoiceApplyById],
  );

  const handleApplyAmountChange = (invoiceId, rawValue) => {
    setApplySplitTouched(true);
    const parsed = rawValue === "" ? "" : Math.max(0, Number(rawValue) || 0);
    setInvoiceApplyById((prev) => ({
      ...prev,
      [invoiceId]: parsed,
    }));
  };

  const handleResetAutoSplit = () => {
    setApplySplitTouched(false);
    setInvoiceApplyById(buildAutoApplySplit(totalNewSelectedAmount));
  };

  const handleSelectStatement = (id) => {
    const statement = statements.find((s) => s.id === id);
    if (!statement) return;

    const isInitiallyLinked = initialLinkedStatementIds.has(id);

    setSelectedStatementIds(prev => {
      const newSet = new Set(prev);
      if (newSet.has(id)) {
        newSet.delete(id);
      } else {
        // Calculate current new total (only non-initial linked statements)
        let currentNewTotal = 0;
        prev.forEach(sid => {
          if (!initialLinkedStatementIds.has(sid)) {
            const s = statements.find(ss => ss.id === sid);
            if (s) currentNewTotal += Number(s.amount || 0);
          }
        });
        
        const statementAmount = Number(statement.amount || 0);
        // totalBalanceDue already reflects all payments (including already-linked statements),
        // so it is the maximum NEW amount that can be selected. Do not subtract initialLinkedTotal again.
        const maxAllowedToSelect = Math.max(0, totalBalanceDue);

        // If it's not initially linked, check if adding it would exceed max allowed
        if (!isInitiallyLinked) {
          const newTotal = currentNewTotal + statementAmount;
          if (newTotal > maxAllowedToSelect + 0.01) {
            toast.error(`Cannot select this statement! Adding this would exceed remaining balance of ₹${maxAllowedToSelect.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`);
            return prev;
          }
        }
        
        newSet.add(id);
      }
      return newSet;
    });
  };

  const handleSave = async () => {
    if (showManualPaymentSplit) {
      const splitPayload = {};
      for (const inv of selectedInvoicesList) {
        splitPayload[inv.id] = Number(invoiceApplyById[inv.id] || 0);
      }
      if (manualSplitAssignedTotal > totalNewSelectedAmount + 0.02) {
        toast.error(
          `Total applied (₹${manualSplitAssignedTotal.toLocaleString("en-IN", { minimumFractionDigits: 2 })}) cannot exceed selected payment (₹${totalNewSelectedAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}).`,
        );
        return;
      }
      if (manualSplitAssignedTotal <= 0 && totalNewSelectedAmount > 0) {
        toast.error("Enter an apply amount on at least one invoice.");
        return;
      }
      for (const inv of selectedInvoicesList) {
        const apply = Number(invoiceApplyById[inv.id] || 0);
        const balanceDue = (() => {
          const balance = Number(inv.balance_amount);
          if (Number.isFinite(balance)) return Math.max(0, balance);
          return Math.max(0, Number(inv.grand_total || 0) - Number(inv.amount_paid || 0));
        })();
        if (apply > balanceDue + 0.02) {
          toast.error(
            `Invoice #${inv.id}: apply amount cannot exceed balance (₹${balanceDue.toLocaleString("en-IN", { minimumFractionDigits: 2 })}).`,
          );
          return;
        }
      }
    }

    try {
      setSaving(true);
      const payload = {
        invoice_ids: Array.from(selectedInvoiceIds),
        statement_ids: Array.from(selectedStatementIds),
        initial_linked_statement_ids: Array.from(initialLinkedStatementIds),
      };
      if (showManualPaymentSplit) {
        payload.invoice_payment_increment_split = Object.fromEntries(
          selectedInvoicesList.map((inv) => [
            inv.id,
            Number(invoiceApplyById[inv.id] || 0),
          ]),
        );
      }
      const response = await fetch(`/api/statements/invoices-bulk-link`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        toast.success("Payments updated successfully to all selected invoices!");
        closeModal();
        if (onLinkSuccess) onLinkSuccess();
      } else {
        const errorData = await response.json();
        toast.error(errorData.error || "Failed to update payments");
      }
    } catch (err) {
      console.error("Save error:", err);
      toast.error("An error occurred while saving");
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/60" onClick={closeModal}>
      <div className="bg-white rounded-lg shadow-xl w-full max-w-7xl p-6 max-h-[85vh] overflow-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-lg font-semibold">Link Payment to Selected Invoices</h3>
            <div className="text-xs text-gray-500 mt-1">
              Multiple invoices: per-invoice apply cannot exceed payment; partial apply is allowed.
            </div>
            {/* Invoice Summary - Prominent Display */}
            <div className="mt-3 p-3 bg-gradient-to-r from-blue-50 to-green-50 rounded-md border-2 border-blue-300">
              <div className="grid grid-cols-5 gap-4 text-sm">
                <div className="text-center">
                  <span className="text-gray-600 block text-xs font-semibold">Total Invoice Amount</span>
                  <span className="text-xl font-bold text-blue-700">₹{selectedGrandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                </div>
                <div className="text-center">
                  <span className="text-gray-600 block text-xs font-semibold">Already Linked</span>
                  <span className="text-xl font-bold text-green-700">₹{initialLinkedTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                </div>
                <div className="text-center">
                  <span className="text-gray-600 block text-xs font-semibold">Newly Selected</span>
                  <span className="text-xl font-bold text-purple-700">₹{totalNewSelectedAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                </div>
                <div className="text-center border-l-2 border-r-2 border-gray-300">
                  <span className="text-gray-600 block text-xs font-semibold">Remaining to Select</span>
                  <span className={`text-xl font-bold ${remainingAmount > 0 ? 'text-green-700' : 'text-red-600'}`}>₹{remainingAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                </div>
                <div className="text-center">
                  <span className="text-gray-600 block text-xs font-semibold">Selected Invoices</span>
                  <span className="text-xl font-bold text-indigo-700">{selectedInvoiceIds.size}</span>
                </div>
              </div>
            </div>
            {/* Selected Invoices Details */}
            <div className="mt-3 p-3 bg-blue-50 rounded-md border border-blue-200">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <h4 className="text-sm font-semibold text-gray-700">
                  Selected Invoices ({selectedInvoiceIds.size})
                </h4>
                {showManualPaymentSplit && (
                  <button
                    type="button"
                    onClick={handleResetAutoSplit}
                    className="text-xs px-2 py-1 rounded border border-blue-300 bg-white text-blue-700 hover:bg-blue-100"
                  >
                    Auto split payment
                  </button>
                )}
              </div>
              {totalBalanceDue > 0 && totalBalanceDue + 0.02 < selectedGrandTotal && (
                <p className="text-xs text-amber-800 mb-2">
                  Total balance due ₹{totalBalanceDue.toLocaleString("en-IN", { minimumFractionDigits: 2 })} —
                  If payment is less than total balance, set how much to apply on each invoice.
                </p>
              )}
              <div className="overflow-x-auto max-h-56 overflow-y-auto">
                <table className="min-w-full text-xs">
                  <thead>
                    <tr className="text-left text-gray-600 border-b border-blue-200">
                      <th className="pb-1 pr-3 font-semibold">Invoice</th>
                      <th className="pb-1 pr-3 font-semibold text-right">Grand total</th>
                      <th className="pb-1 pr-3 font-semibold text-right">Balance</th>
                      {showManualPaymentSplit && (
                        <th className="pb-1 pr-3 font-semibold text-right">Apply from payment (₹)</th>
                      )}
                      <th className="pb-1 font-semibold text-right">Balance after</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedInvoicesList.map((p) => {
                      const balanceDue = (() => {
                        const balance = Number(p.balance_amount);
                        if (Number.isFinite(balance)) return Math.max(0, balance);
                        return Math.max(0, Number(p.grand_total || 0) - Number(p.amount_paid || 0));
                      })();
                      const apply = Number(invoiceApplyById[p.id] || 0);
                      const afterBalance = showManualPaymentSplit
                        ? Math.max(0, balanceDue - apply)
                        : balanceDue;
                      return (
                        <tr key={p.id} className="border-b border-blue-100/80">
                          <td className="py-1.5 pr-3 font-medium text-gray-800">#{p.id}</td>
                          <td className="py-1.5 pr-3 text-right text-gray-700">
                            ₹{Number(p.grand_total || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-1.5 pr-3 text-right font-medium text-red-700">
                            ₹{balanceDue.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                          </td>
                          {showManualPaymentSplit && (
                            <td className="py-1.5 pr-3 text-right">
                              <input
                                type="number"
                                min={0}
                                step="0.01"
                                max={balanceDue}
                                value={invoiceApplyById[p.id] ?? ""}
                                onChange={(e) => handleApplyAmountChange(p.id, e.target.value)}
                                className="w-28 border border-blue-300 rounded px-2 py-1 text-right text-gray-800"
                              />
                            </td>
                          )}
                          <td className="py-1.5 text-right font-semibold text-green-800">
                            ₹{afterBalance.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  {showManualPaymentSplit && (
                    <tfoot>
                      <tr className="border-t border-blue-300">
                        <td colSpan={3} className="pt-1.5 text-right pr-3 font-semibold text-gray-700">
                          Applied total (≤ payment)
                        </td>
                        <td
                          className={`pt-1.5 pr-3 text-right font-bold ${
                            manualSplitAssignedTotal > totalNewSelectedAmount + 0.02
                              ? "text-red-700"
                              : "text-indigo-800"
                          }`}
                        >
                          ₹{manualSplitAssignedTotal.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                        </td>
                        <td className="pt-1.5 text-right text-gray-600">
                          / ₹{totalNewSelectedAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })} selected
                          {manualSplitAssignedTotal + 0.02 < totalNewSelectedAmount && (
                            <span className="block text-amber-700 text-[10px]">
                              Partial apply — remaining payment stays unallocated on invoices
                            </span>
                          )}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
            {/* Currently Linked Statements */}
            {initialLinkedStatementIds.size > 0 && (
              <div className="mt-3 p-3 bg-green-50 rounded-md border border-green-300">
                <h4 className="text-sm font-semibold text-green-800 mb-2 flex items-center gap-1">
                  <span>✓</span> Currently Linked Statements ({initialLinkedStatementIds.size})
                </h4>
                <div className="overflow-x-auto">
                  <table className="min-w-full text-xs">
                    <thead>
                      <tr className="text-left text-gray-600 border-b border-green-200">
                        <th className="pb-1 pr-3 font-semibold">ID</th>
                        <th className="pb-1 pr-3 font-semibold">Trans ID</th>
                        <th className="pb-1 pr-3 font-semibold">Date</th>
                        <th className="pb-1 pr-3 font-semibold">Description</th>
                        <th className="pb-1 pr-3 font-semibold text-right">Amount</th>
                        <th className="pb-1 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {statements
                        .filter(s => initialLinkedStatementIds.has(s.id))
                        .sort((a, b) => a.id - b.id)
                        .map(s => {
                          const stillSelected = selectedStatementIds.has(s.id);
                          return (
                            <tr key={s.id} className={`border-b border-green-100 ${!stillSelected ? 'opacity-60' : ''}`}>
                              <td className="py-1 pr-3 font-medium text-gray-600">#{s.id}</td>
                              <td className="py-1 pr-3 font-mono text-gray-500">{s.trans_id || '—'}</td>
                              <td className="py-1 pr-3 text-gray-600 whitespace-nowrap">
                                {s.date ? new Date(s.date).toLocaleDateString('en-IN') : '—'}
                              </td>
                              <td className="py-1 pr-3 text-gray-600 max-w-[220px] truncate" title={s.description || ''}>
                                {s.description || '—'}
                              </td>
                              <td className="py-1 pr-3 font-bold text-red-600 text-right whitespace-nowrap">
                                ₹{Number(s.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                              </td>
                              <td className="py-1">
                                {stillSelected ? (
                                  <span className="inline-block px-1.5 py-0.5 bg-green-100 text-green-700 rounded text-xs font-medium">Linked</span>
                                ) : (
                                  <span className="inline-block px-1.5 py-0.5 bg-red-100 text-red-600 rounded text-xs font-medium">Will Unlink</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-green-300">
                        <td colSpan={4} className="pt-1.5 text-xs font-semibold text-gray-600 text-right pr-3">Total Linked:</td>
                        <td className="pt-1.5 font-bold text-red-700 text-right pr-3 whitespace-nowrap text-xs">
                          ₹{statements
                            .filter(s => initialLinkedStatementIds.has(s.id))
                            .reduce((sum, s) => sum + Number(s.amount || 0), 0)
                            .toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td></td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            )}

            {/* Show grouped totals for selected payments */}
            {Object.keys(selectedGroups).length > 0 && (
              <div className="mt-3 p-2 bg-gray-50 rounded-md">
                <h4 className="text-xs font-semibold text-gray-700 mb-1">Payment Details:</h4>
                {Object.values(selectedGroups).map((group, index) => (
                  <div key={index} className="text-xs flex items-center gap-2">
                    <span className="text-gray-600">
                      {group.trans_id ? `Trans ID: ${group.trans_id}` : `Statement ID: ${index + 1}`}
                    </span>
                    <span className="text-red-600">
                      Amount: ₹{group.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                    <span className="text-green-700">
                      Settled: ₹{group.totalApplied.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <button onClick={closeModal} className="text-gray-500 hover:text-gray-700 text-xl">✕</button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="flex gap-2 items-center">
            <div className="relative">
              <Search className="absolute left-2 top-2.5 h-4 w-4 text-gray-500" />
              <input
                type="text"
                placeholder="Search statement..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 pr-3 py-1.5 border rounded-md text-sm w-72 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <TypeableDateFilterInput value={stmtStartDate} onChange={setStmtStartDate} className="px-3 py-1.5 border rounded-md text-sm"/>
            <span className="text-gray-500">to</span>
            <TypeableDateFilterInput value={stmtEndDate} onChange={setStmtEndDate} className="px-3 py-1.5 border rounded-md text-sm"/>
            <label className="flex items-center gap-2 text-sm text-gray-700 whitespace-nowrap">
              <input
                type="checkbox"
                checked={showOnlyLinked}
                onChange={(e) => setShowOnlyLinked(e.target.checked)}
                className="w-4 h-4 cursor-pointer"
              />
              Linked payments only
            </label>
          </div>
          <div className="text-xs text-gray-600 font-medium">
            {loading ? "Loading..." : `Showing ${eligibleStatements.length} statement(s)`}
          </div>
        </div>

        <div className="border rounded-lg overflow-hidden shadow-sm">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-100 text-left">
              <tr>
                <th className="p-3 border-b font-semibold text-gray-700">Select</th>
                <th className="p-3 border-b font-semibold text-gray-700">ID</th>
                <th className="p-3 border-b font-semibold text-gray-700">Trans ID</th>
                <th className="p-3 border-b font-semibold text-gray-700">Date</th>
                <th className="p-3 border-b font-semibold text-gray-700">Description</th>
                <th className="p-3 border-b font-semibold text-gray-700">Amount</th>
                <th className="p-3 border-b font-semibold text-gray-700">Applied</th>
                <th className="p-3 border-b font-semibold text-gray-700">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {loading ? (
                <tr>
                  <td colSpan={8} className="p-10 text-center text-gray-500">
                    <div className="flex flex-col items-center gap-2">
                      <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
                      <span>Loading statements...</span>
                    </div>
                  </td>
                </tr>
              ) : eligibleStatements.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-10 text-center text-gray-500">
                    {showOnlyLinked ? "No linked payments for this invoice" : "No matching unsettled statements found"}
                  </td>
                </tr>
              ) : (
                eligibleStatements.map((s) => {
                  const isSelected = selectedStatementIds.has(s.id);
                  const distribution = statementDistribution[s.id];
                  const linkedKeys = getLinkedKeys(s);
                  const isInitiallyLinked = initialLinkedStatementIds.has(s.id);
                  
                  // Build reference display
                  const referenceDisplay = (() => {
                    const refs = [];
                    
                    // Add linked purchase IDs
                    linkedKeys.forEach(key => {
                      refs.push(key);
                    });
                    
                    // Add invoice number if exists
                    if (s.invoice_number) {
                      refs.push(`INV${s.invoice_number}`);
                    }
                    
                    // Add DD ID if exists
                    if (s.dd_id) {
                      refs.push(`DD${s.dd_id}`);
                    }
                    
                    // Add expense ID if exists
                    if (s.client_expense_id) {
                      refs.push(`EXP${s.client_expense_id}`);
                    }
                    
                    return refs.length > 0 ? refs.join(', ') : '—';
                  })();
                  
                  return (
                    <tr key={s.id} className={`hover:bg-gray-50 transition-colors ${isSelected ? 'bg-blue-50' : ''}`}>
                      <td className="p-3">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleSelectStatement(s.id)}
                          className="w-4 h-4 cursor-pointer"
                        />
                      </td>
                      <td className="p-3 font-medium text-gray-600">#{s.id}</td>
                      <td className="p-3 font-mono text-xs text-gray-500">{s.trans_id || "—"}</td>
                      <td className="p-3 text-gray-600">{s.date ? formatCrmDateOnly(s.date) : "—"}</td>
                      <td className="p-3 max-w-[400px] truncate text-gray-600" title={s.description || ""}>{s.description || "—"}</td>
                      <td className="p-3 font-bold text-red-600">₹{Number(s.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                      <td className="p-3 font-medium text-green-700">
                        {isSelected ? `₹${distribution?.applied?.toLocaleString('en-IN', { minimumFractionDigits: 2 }) || '0.00'}` : '—'}
                      </td>
                      <td className="p-3">
                        {isInitiallyLinked && !isSelected && (
                          <button
                            onClick={() => handleSelectStatement(s.id)}
                            className="px-2 py-1 text-xs bg-red-600 text-white rounded hover:bg-red-700 font-medium"
                            title="Unlink this payment from the selected invoices"
                          >
                            Unlink
                          </button>
                        )}
                        {!isInitiallyLinked && (
                          <span className="text-xs text-gray-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button
            onClick={closeModal}
            className="px-3 py-1.5 rounded border"
            disabled={saving}
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-3 py-1.5 rounded bg-blue-600 text-white disabled:opacity-50"
          >
            {saving ? "Updating..." : "Update Payments"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default MultiInvoiceLinkModal;
