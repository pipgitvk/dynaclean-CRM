"use client";

import CustomerIdSearchField from "@/components/Customers/CustomerIdSearchField";

/**
 * Department block on GEM bid add/edit: search customer OR fill every field manually.
 */
export default function GemBidDepartmentSection({
  customerId = "",
  deptCompany = "",
  deptClientName = "",
  deptContact = "",
  deptEmail = "",
  onCustomerIdChange,
  onCustomerSelect,
  onFieldChange,
}) {
  return (
    <div className="md:col-span-2 rounded-lg border border-slate-100 bg-slate-50/80 p-4">
      <p className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-600">
        Department (Company name)
      </p>
      <p className="mb-3 text-xs text-slate-500">
        Search customer to auto-fill, or enter customer ID and department details manually below.
      </p>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="md:col-span-2">
          <CustomerIdSearchField
            label="Search customer"
            customerId={customerId}
            commitCustomerIdOn="select"
            placeholder="Search by ID, name, company, phone…"
            helperText=""
            onCustomerIdChange={onCustomerIdChange}
            onCustomerSelect={onCustomerSelect}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">
            Customer ID (optional)
          </label>
          <input
            type="text"
            name="customer_id"
            value={customerId}
            onChange={onFieldChange}
            placeholder="Type manually if not linked from search"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Company name</label>
          <input
            type="text"
            name="dept_company"
            value={deptCompany}
            onChange={onFieldChange}
            placeholder="Manual or from customer search"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Client name</label>
          <input
            type="text"
            name="dept_client_name"
            value={deptClientName}
            onChange={onFieldChange}
            placeholder="Manual or from customer search"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Contact</label>
          <input
            type="text"
            name="dept_contact"
            value={deptContact}
            onChange={onFieldChange}
            placeholder="Phone or other contact"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Mail ID</label>
          <input
            type="email"
            name="dept_email"
            value={deptEmail}
            onChange={onFieldChange}
            placeholder="Manual or from customer search"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>
    </div>
  );
}