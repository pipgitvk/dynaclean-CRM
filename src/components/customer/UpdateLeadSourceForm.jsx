"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { canManageCustomerLeadReassignRole, normalizeRoleKey } from "@/lib/roleKeyUtils";
import { salesLeadSourcesDiffer, trimSalesUsername } from "@/lib/salesLeadSourceOptions";
import { withEmbedQuery } from "@/lib/dashboardEmbed";

function trimLeadSource(value) {
  return trimSalesUsername(value);
}

export default function UpdateLeadSourceForm({
  initialData,
  leadSources,
  serviceEmployees = [],
  gemEmployees = [],
  userRole,
  dashboardBase = "admin-dashboard",
  onlyLeadSource = false,
}) {
  const router = useRouter();
  const [currentLeadSource, setCurrentLeadSource] = useState(
    trimLeadSource(initialData.lead_source),
  );
  const [selectedLeadSource, setSelectedLeadSource] = useState(
    trimLeadSource(initialData.lead_source),
  );
  const [selectedServiceLeadSource, setSelectedServiceLeadSource] = useState(
    initialData.service_lead_source || ""
  );
  const [selectedGemEmployee, setSelectedGemEmployee] = useState(
    initialData.gem_lead_source || ""
  );
  const [isUpdating, setIsUpdating] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");

  useEffect(() => {
    const next = trimLeadSource(initialData.lead_source);
    setCurrentLeadSource(next);
    setSelectedLeadSource(next);
  }, [initialData.customer_id, initialData.lead_source]);

  useEffect(() => {
    setSelectedServiceLeadSource(initialData.service_lead_source || "");
  }, [initialData.service_lead_source]);

  useEffect(() => {
    setSelectedGemEmployee(initialData.gem_lead_source || "");
  }, [initialData.gem_lead_source]);

  const roleKey = normalizeRoleKey(userRole);
  const canReassignLeads = canManageCustomerLeadReassignRole(userRole);
  const isSalesCumBackoffice = roleKey === "SALES CUM BACKOFFICE";
  const canManageGemAssignment =
    canReassignLeads || roleKey === "EA";
  const canManageServiceLeadSource =
    canReassignLeads ||
    roleKey === "SERVICE SUPPORT" ||
    roleKey === "SERVICE HEAD" ||
    roleKey === "EA";

  const handleUpdate = async (e) => {
    e.preventDefault();
    setIsUpdating(true);
    setStatusMessage("");

    try {
      const requestBody = {};
      const salesReassignAllowed =
        onlyLeadSource ||
        (canReassignLeads && !(roleKey === "SERVICE SUPPORT" || roleKey === "SERVICE HEAD"));
      const nextLead = trimLeadSource(selectedLeadSource);
      const salesChanged =
        salesReassignAllowed && salesLeadSourcesDiffer(nextLead, currentLeadSource);
      const nextService = trimLeadSource(selectedServiceLeadSource);
      const prevService = trimLeadSource(initialData.service_lead_source);
      const serviceChanged = !onlyLeadSource && nextService !== prevService;
      const nextGem = trimLeadSource(selectedGemEmployee);
      const prevGem = trimLeadSource(initialData.gem_lead_source);
      const gemChanged =
        !onlyLeadSource && canManageGemAssignment && nextGem !== prevGem;

      if (salesChanged) {
        if (!nextLead) {
          setStatusMessage("❌ Please select a salesperson to assign.");
          setIsUpdating(false);
          return;
        }
        requestBody.lead_source = nextLead;
      }

      if (serviceChanged) {
        requestBody.service_lead_source = nextService;
      }

      if (gemChanged) {
        requestBody.gem_lead_source = nextGem;
      }

      if (!salesChanged && !serviceChanged && !gemChanged) {
        setStatusMessage("❌ No change — pick a different sales, service, or GEM assignee.");
        setIsUpdating(false);
        return;
      }

      const response = await fetch(
        `/api/customers/${initialData.customer_id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(requestBody),
        }
      );

      const result = await response.json();

      if (response.ok) {
        const savedLead =
          result.customer?.lead_source ??
          (requestBody.lead_source !== undefined ? requestBody.lead_source : currentLeadSource);
        if (savedLead !== undefined) {
          const trimmed = trimLeadSource(savedLead);
          setCurrentLeadSource(trimmed);
          setSelectedLeadSource(trimmed);
        }
        if (result.customer?.service_lead_source !== undefined) {
          setSelectedServiceLeadSource(result.customer.service_lead_source || "");
        }
        if (result.customer?.gem_lead_source !== undefined) {
          setSelectedGemEmployee(result.customer.gem_lead_source || "");
        }
        setStatusMessage("✅ Lead source updated successfully!");
        const viewPath = `/${dashboardBase}/view-customer/${initialData.customer_id}`;
        const inEmbed =
          typeof window !== "undefined" && window.self !== window.top;
        router.push(inEmbed ? withEmbedQuery(viewPath) : viewPath);
        router.refresh();
      } else {
        setStatusMessage(
          `❌ Error: ${result.error || "Failed to update lead source."}`
        );
      }
    } catch (error) {
      console.error("Failed to update lead source:", error);
      setStatusMessage("❌ Network error. Please try again.");
    } finally {
      setIsUpdating(false);
    }
  };


  return (
    <div className="space-y-6">
      {!onlyLeadSource && (
        <div className="bg-gray-50 p-4 rounded-md">
          <p className="font-semibold text-lg mb-1">
            Current Lead Source:{" "}
            <span className="font-normal">{currentLeadSource || "—"}</span>
          </p>
          <p className="text-sm text-gray-600">
            Current Service Lead Source:{" "}
            <span className="font-medium text-gray-800">
              {trimLeadSource(selectedServiceLeadSource) || "—"}
            </span>
          </p>
        </div>
      )}

      <form onSubmit={handleUpdate} className="space-y-4">
        <>
          {(onlyLeadSource || (canReassignLeads && !(roleKey === "SERVICE SUPPORT" || roleKey === "SERVICE HEAD"))) && (
            <div>
              <label
                htmlFor="lead_source_select"
                className="block text-sm font-medium text-gray-700"
              >
                Select New Lead Source
              </label>
              <select
                id="lead_source_select"
                name="lead_source"
                value={selectedLeadSource}
                onChange={(e) => setSelectedLeadSource(trimLeadSource(e.target.value))}
                className="mt-1 block w-full rounded-md border border-gray-300 py-2 pl-3 pr-10 text-base focus:border-indigo-500 focus:outline-none focus:ring-indigo-500 sm:text-sm"
              >
                <option value="">Select salesperson</option>
                {Array.from(
                  new Set(
                    [...(leadSources || []), currentLeadSource, selectedLeadSource]
                      .map(trimLeadSource)
                      .filter(Boolean),
                  ),
                ).map((source) => (
                  <option key={source} value={source}>
                    {source}
                  </option>
                ))}
              </select>
            </div>
          )}
          {!onlyLeadSource && canManageServiceLeadSource && (
            <div>
              <label
                htmlFor="service_lead_source_select"
                className="block text-sm font-medium text-gray-700"
              >
                Select Service Lead Source
              </label>
              <select
                id="service_lead_source_select"
                name="service_lead_source"
                value={selectedServiceLeadSource}
                onChange={(e) => setSelectedServiceLeadSource(e.target.value)}
                className="mt-1 block w-full pl-3 pr-10 py-2 text-base border-gray-300 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm rounded-md"
              >
                <option value="">Select</option>
                {serviceEmployees.map((employee, index) => (
                  <option key={index} value={employee}>
                    {employee}
                  </option>
                ))}
              </select>
            </div>
          )}
          
          {!onlyLeadSource && canManageGemAssignment && gemEmployees.length > 0 && (
            <div>
              <label
                htmlFor="gem_employee_select"
                className="block text-sm font-medium text-gray-700"
              >
                Assign Lead to GEM Employee
              </label>
              <select
                id="gem_employee_select"
                name="gem_employee"
                value={selectedGemEmployee}
                onChange={(e) => setSelectedGemEmployee(e.target.value)}
                className="mt-1 block w-full pl-3 pr-10 py-2 text-base border-gray-300 focus:outline-none focus:ring-purple-500 focus:border-purple-500 sm:text-sm rounded-md"
              >
                <option value="">Select GEM Employee</option>
                {gemEmployees.map((employee, index) => (
                  <option key={index} value={employee}>
                    {employee}
                  </option>
                ))}
              </select>
            </div>
          )}
        </>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isUpdating}
            className={`px-4 py-2 rounded-md text-white font-semibold transition-colors duration-200 ${
              isUpdating
                ? "bg-gray-400 cursor-not-allowed"
                : "bg-blue-600 hover:bg-blue-700"
            }`}
          >
            {isUpdating ? "Saving..." : "Save lead source"}
          </button>
        </div>
      </form>

      {statusMessage && (
        <p
          className={`mt-4 text-center font-semibold ${
            statusMessage.includes("✅") ? "text-green-600" : "text-red-600"
          }`}
        >
          {statusMessage}
        </p>
      )}
    </div>
  );
}
