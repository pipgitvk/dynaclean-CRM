"use client";

import CustomerIdSearchField from "@/components/Customers/CustomerIdSearchField";
import { useUser } from "@/context/UserContext";
import { mustScopeGemL1CustomersToAssignee } from "@/lib/roleKeyUtils";
import GemCustomerSearchSelect from "@/components/gem-crm/GemCustomerSearchSelect";
import {
  IdCard,
  Building2,
  User,
  Phone,
  Mail,
} from "lucide-react";

/**
 * Department block on GEM bid add/edit: search customer OR fill every field manually.
 *
 * Optional `inputClassName` / `iconClassName` allow callers (e.g. the golden-themed
 * create bid page) to restyle the inputs. When omitted, the component falls back to
 * its original default styling.
 */
export default function GemBidDepartmentSection({
  customerId = "",
  deptCompany = "",
  deptClientName = "",
  deptContact = "",
  deptEmail = "",
  deptDesignation = "",
  clientNameLabel = "Client Name",
  onCustomerIdChange,
  onCustomerSelect,
  onFieldChange,
  inputClassName,
  iconClassName = "text-slate-400",
  /** When true, hide customer search — fill Customer ID and department fields manually. */
  manualCustomerOnly = false,
  /** When true, company and person name are mandatory (labels show * and inputs get required). */
  requireAll = false,
  /** When true, designation, contact, and email are also mandatory. Default follows requireAll. */
  requireDeptContactFields = undefined,
  /**
   * When true, search is powered by the dedicated `gem_customers` table.
   * The manual Customer ID input is hidden and the picked customer auto-fills fields.
   */
  gemCustomerSearch = false,
  selectedGemCustomer = null,
  onGemCustomerSelect,
  onGemCustomerClear,
}) {
  const { user } = useUser();
  const scopeOwnCustomers = mustScopeGemL1CustomersToAssignee(user?.userRole);
  const requireDeptExtras =
    requireDeptContactFields !== undefined ? requireDeptContactFields : requireAll;
  const requiredMark = requireAll ? (
    <span className="ml-0.5 text-amber-600">*</span>
  ) : null;
  const deptExtraRequiredMark = requireDeptExtras ? (
    <span className="ml-0.5 text-amber-600">*</span>
  ) : null;
  const themed = Boolean(inputClassName);
  const wrapperCls = themed
    ? inputClassName
    : "w-full rounded-lg border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-blue-500";
  const inputCls = (extra = "") =>
    themed ? `${inputClassName} ${extra}`.trim() : wrapperCls;

  const labelCls = themed
    ? "mb-1 block text-xs font-semibold text-slate-600"
    : "mb-1 block text-sm font-medium text-gray-700";

  const IconWrap = ({ icon: Icon }) =>
    themed ? (
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2">
        <Icon className={`h-4 w-4 ${iconClassName}`} />
      </span>
    ) : null;

  return (
    <div
      className={
        themed
          ? "mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2"
          : "md:col-span-2 rounded-lg border border-slate-100 bg-slate-50/80 p-4"
      }
    >
      {!themed && (
        <>
          <p className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-600">
            Department (Company name)
          </p>
          <p className="mb-3 text-xs text-slate-500">
            {manualCustomerOnly
              ? "Enter customer ID (optional) and department details manually."
              : "Search customer to auto-fill, or enter customer ID and department details manually below."}
          </p>
        </>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {gemCustomerSearch ? (
          <div className={themed ? "sm:col-span-2" : "md:col-span-2"}>
            <GemCustomerSearchSelect
              label="Search Customer"
              selected={selectedGemCustomer}
              onSelect={onGemCustomerSelect}
              onClear={onGemCustomerClear}
              inputClassName={inputClassName}
              labelClassName={labelCls}
              iconClassName={iconClassName}
            />
          </div>
        ) : !manualCustomerOnly ? (
          <div className={themed ? "sm:col-span-2" : "md:col-span-2"}>
            <CustomerIdSearchField
              label={themed ? "Search Customer" : "Search customer"}
              customerId={customerId}
              commitCustomerIdOn="select"
              placeholder="Search by ID, name, company, phone..."
              scopeOwn={scopeOwnCustomers}
              helperText={
                scopeOwnCustomers
                  ? "Only CRM customers assigned to you (GEM lead, lead source, assignment, or follow-up)."
                  : ""
              }
              onCustomerIdChange={onCustomerIdChange}
              onCustomerSelect={onCustomerSelect}
              inputClassName={inputClassName}
              iconClassName={iconClassName}
            />
          </div>
        ) : null}
        {!gemCustomerSearch ? (
          <div>
            <label className={labelCls}>
              {requireAll ? "Customer ID" : "Customer ID (Optional)"}
              {requiredMark}
            </label>
            <div className="relative">
              <IconWrap icon={IdCard} />
              <input
                type="text"
                name="customer_id"
                value={customerId}
                onChange={onFieldChange}
                placeholder={themed ? "Enter customer ID" : "Type manually if not linked from search"}
                className={inputCls(themed ? "pl-9" : "")}
                required={requireAll}
              />
            </div>
          </div>
        ) : null}
        <div>
          <label className={labelCls}>
            Company Name
            {requiredMark}
          </label>
          <div className="relative">
            <IconWrap icon={Building2} />
            <input
              type="text"
              name="dept_company"
              value={deptCompany}
              onChange={onFieldChange}
              placeholder={themed ? "Enter company name" : "Manual or from customer search"}
              className={inputCls(themed ? "pl-9" : "")}
              required={requireAll}
            />
          </div>
        </div>
        <div>
          <label className={labelCls}>
            {clientNameLabel}
            {requiredMark}
          </label>
          <div className="relative">
            <IconWrap icon={User} />
            <input
              type="text"
              name="dept_client_name"
              value={deptClientName}
              onChange={onFieldChange}
              placeholder={themed ? "Enter client name" : "Manual or from customer search"}
              className={inputCls(themed ? "pl-9" : "")}
              required={requireAll}
            />
          </div>
        </div>
        <div>
          <label className={labelCls}>
            Designation
            {deptExtraRequiredMark}
          </label>
          <div className="relative">
            <IconWrap icon={User} />
            <input
              type="text"
              name="dept_designation"
              value={deptDesignation}
              onChange={onFieldChange}
              placeholder={themed ? "Enter designation" : "e.g. Manager"}
              className={inputCls(themed ? "pl-9" : "")}
              required={requireDeptExtras}
            />
          </div>
        </div>
        <div>
          <label className={labelCls}>
            Contact
            {deptExtraRequiredMark}
          </label>
          <div className="relative">
            <IconWrap icon={Phone} />
            <input
              type="text"
              name="dept_contact"
              value={deptContact}
              onChange={onFieldChange}
              placeholder={themed ? "Enter phone or other contact" : "Phone or other contact"}
              className={inputCls(themed ? "pl-9" : "")}
              required={requireDeptExtras}
            />
          </div>
        </div>
        <div className={themed ? "sm:col-span-2" : ""}>
          <label className={labelCls}>
            Email
            {deptExtraRequiredMark}
          </label>
          <div className="relative">
            <IconWrap icon={Mail} />
            <input
              type="email"
              name="dept_email"
              value={deptEmail}
              onChange={onFieldChange}
              placeholder={themed ? "Enter email address" : "Manual or from customer search"}
              className={inputCls(themed ? "pl-9" : "")}
              required={requireDeptExtras}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
