// app/EmpTable.jsx
"use client";

import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import Cookies from "js-cookie";
import Link from "next/link";
import {
  LogIn,
  Key,
  Edit,
  Shield,
  UserPlus,
  X,
  ExternalLink,
  Clock,
  BadgePlus,
  Trash2,
} from "lucide-react";
import { getRoleDashboardPath } from "@/lib/getRoleDashboardPath";
import SearchableSelect from "@/components/ui/SearchableSelect";
import toast from "react-hot-toast";
import {
  getModuleTreeForEmployeeBulkUi,
  ALL_MODULE_KEYS,
  collectModuleKeysFromUiNode,
  buildModuleUiSearchIndex,
} from "@/lib/moduleAccess";
import { getModuleUrl } from "@/lib/moduleUrlMapping";
import { getRoleDefaultModuleKeys } from "@/lib/roleDefaultModuleAccess";
import { ADMIN_EMPLOYEES_RELOAD_MESSAGE } from "@/lib/employeesPageReload";
import EmployeeIframeModal from "@/components/employees/EmployeeIframeModal";
import { useEmployeeSubPageNavigation } from "@/hooks/useEmployeeSubPageNavigation";
import { useEmployeeRoleOptions } from "@/hooks/useEmployeeRoleOptions";
import { ROLE_DASHBOARD_HOME_OPTIONS } from "@/lib/employeeRoles";

function uniqueStrings(arr) {
  return [...new Set((arr || []).map((v) => String(v || "").trim()).filter(Boolean))];
}

function isSuperAdminEmployee(employee) {
  const role = String(employee?.userRole || "").trim().toUpperCase();
  const username = String(employee?.username || "").trim().toLowerCase();
  return role === "SUPERADMIN" || username === "admin";
}

function isAccountantEmployee(employee) {
  return String(employee?.userRole || "").trim().toUpperCase().includes("ACCOUNTANT");
}

function SummaryCardsAccessSwitch({ employee, enabled, saving, onToggle }) {
  if (!isAccountantEmployee(employee)) return null;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      aria-label={`Attendance, Auto check-out and Leave cards for ${employee.username}`}
      title={enabled ? "Turn off the three dashboard cards" : "Turn on the three dashboard cards"}
      disabled={saving}
      onClick={() => onToggle(employee)}
      className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 disabled:opacity-50"
    >
      <span>HR Cards</span>
      <span
        className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
          enabled ? "bg-emerald-600" : "bg-slate-300"
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
            enabled ? "translate-x-4" : "translate-x-0.5"
          }`}
        />
      </span>
      <span className={enabled ? "text-emerald-700" : "text-slate-500"}>
        {saving ? "Saving" : enabled ? "On" : "Off"}
      </span>
    </button>
  );
}

/** Global Module Access: mirrors super-admin sidebar (single row vs nested groups). */
function ModuleUiBlock({
  node,
  selected,
  disabled,
  onToggleGroup,
  onToggleChild,
  depth = 0,
}) {
  const [open, setOpen] = useState(true);
  const parentRef = useRef(null);
  const isGroup = node.kind === "group";
  const keys = isGroup ? collectModuleKeysFromUiNode(node) : [];
  const checkedCount = isGroup ? keys.filter((k) => selected.includes(k)).length : 0;
  const total = isGroup ? keys.length : 0;
  const allChecked = isGroup && total > 0 && checkedCount === total;
  const someChecked = isGroup && checkedCount > 0 && checkedCount < total;
  const noneChecked = isGroup && checkedCount === 0;

  useEffect(() => {
    if (parentRef.current && isGroup) {
      parentRef.current.indeterminate = someChecked;
    }
  }, [isGroup, someChecked]);

  if (node.kind === "single") {
    const isChecked = selected.includes(node.key);
    const url = getModuleUrl(node.key);
    return (
      <div
        id={`bulk-section-${node.id}`}
        className={`border rounded-lg overflow-hidden transition-all ${
          isChecked
            ? "border-blue-300 bg-blue-50/40"
            : "border-gray-200 bg-white"
        }`}
      >
        <div className="flex items-center gap-2 px-3 py-2.5">
          <label className="flex items-center gap-2 cursor-pointer flex-1">
            <input
              type="checkbox"
              checked={isChecked}
              onChange={(e) => !disabled && onToggleChild(node.key, e.target.checked)}
              disabled={disabled}
              className="w-4 h-4 accent-blue-600 flex-shrink-0"
            />
            <span className="text-sm font-semibold text-gray-800">{node.label}</span>
          </label>
          {url && (
            <button
              onClick={() => window.open(url, "_blank")}
              className="flex-shrink-0 text-gray-400 hover:text-blue-600 transition-colors p-1"
              title="Open module in new tab"
              type="button"
            >
              <ExternalLink size={16} />
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!isGroup || !node.children?.length) return null;

  const shellClass =
    depth === 0
      ? allChecked
        ? "border-blue-300 bg-blue-50/40"
        : noneChecked
          ? "border-gray-200 bg-white"
          : "border-amber-200 bg-amber-50/30"
      : "border-gray-200 bg-gray-50/50";

  return (
    <div
      id={`bulk-section-${node.id}`}
      className={`border rounded-lg overflow-hidden transition-all ${shellClass}`}
    >
      <div className="flex items-center justify-between px-3 py-2.5 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <input
            ref={parentRef}
            type="checkbox"
            checked={allChecked}
            onChange={() => !disabled && onToggleGroup(node)}
            disabled={disabled}
            className="w-4 h-4 accent-blue-600 flex-shrink-0 cursor-pointer disabled:cursor-not-allowed"
          />
          <span
            className={`text-sm font-semibold truncate ${depth > 0 ? "text-gray-700" : ""}`}
          >
            {node.label}
          </span>
          <span className="text-xs text-gray-400 flex-shrink-0">
            ({checkedCount}/{total})
          </span>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="text-gray-400 hover:text-gray-600 flex-shrink-0 text-xs px-1"
          title={open ? "Collapse" : "Expand"}
        >
          {open ? "▲" : "▼"}
        </button>
      </div>

      {open && (
        <div
          className={`border-t border-gray-100 px-3 pb-3 pt-2 ${
            depth > 0 ? "ml-1 border-l-2 border-gray-200 pl-3" : ""
          }`}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {node.children.map((ch) =>
              ch.kind === "group" ? (
                <div key={ch.id} className="col-span-full">
                  <ModuleUiBlock
                    node={ch}
                    selected={selected}
                    disabled={disabled}
                    onToggleGroup={onToggleGroup}
                    onToggleChild={onToggleChild}
                    depth={depth + 1}
                  />
                </div>
              ) : (
                <div
                  key={ch.key}
                  id={`bulk-module-${ch.key}`}
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md border transition-colors text-xs ${
                    selected.includes(ch.key)
                      ? "bg-blue-50 border-blue-200 text-blue-800"
                      : "bg-white border-gray-100 text-gray-500 hover:border-blue-200"
                  } ${disabled ? "opacity-60 cursor-not-allowed" : ""}`}
                >
                  <label className="flex items-center gap-2 cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={selected.includes(ch.key)}
                      onChange={(e) => !disabled && onToggleChild(ch.key, e.target.checked)}
                      disabled={disabled}
                      className="w-3.5 h-3.5 accent-blue-600 flex-shrink-0"
                    />
                    <span className="leading-tight">{ch.label}</span>
                  </label>
                  {getModuleUrl(ch.key) && (
                    <button
                      onClick={() => window.open(getModuleUrl(ch.key), "_blank")}
                      className="flex-shrink-0 text-gray-400 hover:text-blue-600 transition-colors p-0.5"
                      title="Open module in new tab"
                      type="button"
                    >
                      <ExternalLink size={14} />
                    </button>
                  )}
                </div>
              ),
            )}
          </div>
        </div>
      )}
    </div>
  );
}

const EmployeeCard = ({
  employee,
  handleImpersonateLogin,
  handleOpenReportingManagerModal,
  handleToggleLoginTimeRestriction,
  togglingTimeRestriction,
  maskEmail,
  maskNumber,
  maskStatus,
  openSubPage,
  summaryCardsAccess,
  savingSummaryCardsAccess,
  handleToggleSummaryCardsAccess,
}) => (
  <div className="bg-white shadow-md rounded-lg p-4 mb-4 border border-gray-200">
    <div className="mb-2">
      <span className="font-semibold text-gray-700">Name:</span>
      <p className="text-gray-900">{employee.username}</p>
    </div>

    <div className="mb-2">
      <span className="font-semibold text-gray-700">Email:</span>
      <p className="text-gray-600">{maskEmail(employee.email)}</p>
    </div>

    <div className="mb-2">
      <span className="font-semibold text-gray-700">Number:</span>
      <p className="text-gray-600">{maskNumber(employee.number)}</p>
    </div>

    <div className="mb-2">
      <span className="font-semibold text-gray-700">Emp ID:</span>
      <p className="text-gray-600">{employee.empId}</p>
    </div>

    <div className="mb-2">
      <span className="font-semibold text-gray-700">User Role:</span>
      <p className="text-gray-600">{employee.userRole}</p>
    </div>

    <div className="mb-4">
      <span className="font-semibold text-gray-700">Reporting Manager:</span>
      <p className="text-gray-600">{employee.reporting_manager || "-"}</p>
    </div>

    <div className="mb-4">
      <span className="font-semibold text-gray-700">Status:</span>
      <p className="text-gray-600">{maskStatus(employee.status)}</p>
    </div>

    {isAccountantEmployee(employee) && (
      <div className="mb-4">
        <SummaryCardsAccessSwitch
          employee={employee}
          enabled={summaryCardsAccess[employee.username] === 1}
          saving={savingSummaryCardsAccess === employee.username}
          onToggle={handleToggleSummaryCardsAccess}
        />
      </div>
    )}

    <div className="flex flex-wrap gap-2 sm:gap-3 justify-between items-center pt-2 border-t border-gray-100">
      <button
        onClick={() => handleImpersonateLogin(employee.empId, employee.userRole)}
        className="text-blue-600 hover:text-blue-900 font-medium flex items-center space-x-1 text-sm"
      >
        <LogIn size={16} />
        <span>Login</span>
      </button>

      <button
        onClick={() => openSubPage("password", employee.username, `Change Password — ${employee.username}`)}
        className="text-yellow-600 hover:text-yellow-900 font-medium flex items-center space-x-1 text-sm"
      >
        <Key size={16} />
        <span>Password</span>
      </button>

      <button
        onClick={() => openSubPage("quick-edit", employee.username, `Edit Employee — ${employee.username}`)}
        className="text-green-600 hover:text-green-900 font-medium flex items-center space-x-1 text-sm"
      >
        <Edit size={16} />
        <span>Edit</span>
      </button>

      <button
        onClick={() => openSubPage("ip-restrictions", employee.username, `IP Restrictions — ${employee.username}`)}
        className="text-purple-600 hover:text-purple-900 font-medium flex items-center space-x-1 text-sm"
      >
        <Shield size={16} />
        <span>IP</span>
      </button>

      <button
        onClick={() => handleOpenReportingManagerModal(employee)}
        className="text-indigo-600 hover:text-indigo-900 font-medium flex items-center space-x-1 text-sm"
        title="Add Reporting Manager"
      >
        <UserPlus size={16} />
        <span>Manager</span>
      </button>

      {!isSuperAdminEmployee(employee) && (
      <button
        onClick={() => handleToggleLoginTimeRestriction(employee)}
        disabled={togglingTimeRestriction === employee.username}
        className={`font-medium flex items-center space-x-1 text-sm disabled:opacity-50 ${
          employee.login_time_restriction_enabled === 1
            ? "text-green-600 hover:text-green-800"
            : "text-red-600 hover:text-red-800"
        }`}
        title={
          employee.login_time_restriction_enabled === 1
            ? "Login time restriction ON (07:00–20:30 IST) — click to disable"
            : "Login time restriction OFF — click to enable (07:00–20:30 IST)"
        }
      >
        <Clock size={16} />
        <span>Time</span>
      </button>
      )}

    </div>
  </div>
);

const EmpTable = ({ employees }) => {
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("active");
  const [isMobile, setIsMobile] = useState(false);
  const { iframePopup, openSubPage, closeIframe } = useEmployeeSubPageNavigation("admin-dashboard");
  const [showReportingManagerModal, setShowReportingManagerModal] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState("");
  const [selectedReportingManager, setSelectedReportingManager] = useState("");
  const [savingReportingManager, setSavingReportingManager] = useState(false);
  const [employeeList, setEmployeeList] = useState([]);
  const [showGlobalModulesModal, setShowGlobalModulesModal] = useState(false);
  const [bulkRole, setBulkRole] = useState("ACCOUNTANT");
  const [bulkOperation, setBulkOperation] = useState("REPLACE");
  const [bulkSelectedModules, setBulkSelectedModules] = useState([]);
  const [bulkRoleSelections, setBulkRoleSelections] = useState({});
  const [bulkRoleLoading, setBulkRoleLoading] = useState(false);
  const [bulkTouched, setBulkTouched] = useState(false);
  const [bulkSaving, setBulkSaving] = useState(false);
  const [bulkModuleSearch, setBulkModuleSearch] = useState("");
  const [togglingTimeRestriction, setTogglingTimeRestriction] = useState("");
  const [timeRestrictionMap, setTimeRestrictionMap] = useState({});
  const [summaryCardsAccess, setSummaryCardsAccess] = useState({});
  const [savingSummaryCardsAccess, setSavingSummaryCardsAccess] = useState("");
  const [showManageRolesModal, setShowManageRolesModal] = useState(false);
  const [roleEntries, setRoleEntries] = useState([]);
  const [newRoleName, setNewRoleName] = useState("");
  const [newRoleDashboard, setNewRoleDashboard] = useState("/user-dashboard");
  const [rolesModalLoading, setRolesModalLoading] = useState(false);
  const [rolesModalSaving, setRolesModalSaving] = useState(false);
  const bulkUserEditedRef = useRef(false);
  const router = useRouter();
  const { roles: allRoles, reload: reloadEmployeeRoles } = useEmployeeRoleOptions();

  const persistBulkSelectionForRole = useCallback((role, modules) => {
    const key = String(role || "").trim();
    if (!key) return;
    setBulkRoleSelections((prev) => ({
      ...(prev || {}),
      [key]: Array.isArray(modules) ? modules : [],
    }));
  }, []);

  const fetchRoleModulesFromDB = useCallback(async (role, { applyToSelection = false } = {}) => {
    const key = String(role || "").trim();
    if (!key) return [];
    setBulkRoleLoading(true);
    try {
      const res = await fetch(
        `/api/admin/bulk-module-access?role=${encodeURIComponent(key)}&t=${Date.now()}`,
        { cache: "no-store" },
      );
      if (!res.ok) return [];
      const data = await res.json();
      let modules = Array.isArray(data?.moduleKeys) ? data.moduleKeys : [];
      if (!modules.length) {
        modules = getRoleDefaultModuleKeys(key);
      }
      setBulkRoleSelections((prev) => ({ ...(prev || {}), [key]: modules }));
      if (applyToSelection && !bulkUserEditedRef.current) {
        setBulkSelectedModules(modules);
      }
      return modules;
    } catch {
      return [];
    } finally {
      setBulkRoleLoading(false);
    }
  }, []);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 1024);

    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    const onMessage = (event) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type !== ADMIN_EMPLOYEES_RELOAD_MESSAGE) return;
      closeIframe();
      window.location.reload();
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [closeIframe]);

  useEffect(() => {
    const map = {};
    employees.forEach((emp) => {
      map[emp.username] = emp.login_time_restriction_enabled === 0 ? 0 : 1;
    });
    setTimeRestrictionMap(map);
  }, [employees]);

  useEffect(() => {
    const map = {};
    employees.forEach((emp) => {
      map[emp.username] =
        Number(emp.empcrm_hr_summary_cards_enabled) === 1 ? 1 : 0;
    });
    setSummaryCardsAccess(map);
  }, [employees]);

  const handleToggleSummaryCardsAccess = async (employee) => {
    const username = employee?.username;
    if (!username) return;
    const enabled = summaryCardsAccess[username] !== 1;
    setSavingSummaryCardsAccess(username);
    try {
      const res = await fetch("/api/admin/accountant-hr-summary-access", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, enabled }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Could not update access");
      setSummaryCardsAccess((prev) => ({ ...prev, [username]: enabled ? 1 : 0 }));
      toast.success(
        `${username}: Attendance, Auto check-out and Leave cards turned ${enabled ? "on" : "off"}`,
      );
    } catch (error) {
      toast.error(error.message || "Could not update access");
    } finally {
      setSavingSummaryCardsAccess("");
    }
  };

  const handleToggleLoginTimeRestriction = async (employee) => {
    const username = employee?.username;
    if (!username) return;

    const current = timeRestrictionMap[username] === 1 ? 1 : 0;
    const next = current === 1 ? 0 : 1;

    setTogglingTimeRestriction(username);
    try {
      const res = await fetch("/api/employees/set-login-time-restriction", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          login_time_restriction_enabled: next,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to update login time restriction.");
      }
      setTimeRestrictionMap((prev) => ({ ...prev, [username]: next }));
      toast.success(
        next === 1
          ? `${username}: login restricted to 07:00–20:30 IST`
          : `${username}: login time restriction removed`,
      );
      window.location.reload();
    } catch (err) {
      toast.error(err.message || "Failed to update login time restriction.");
    } finally {
      setTogglingTimeRestriction("");
    }
  };

  const getEmployeeWithTimeRestriction = (employee) => ({
    ...employee,
    login_time_restriction_enabled:
      timeRestrictionMap[employee.username] === 0 ? 0 : 1,
  });

  const handleOpenReportingManagerModal = (employee) => {
    setSelectedEmployee(employee?.username || "");
    setSelectedReportingManager(employee?.reporting_manager || "");
    setEmployeeList(employees);
    setShowReportingManagerModal(true);
  };

  const handleSaveReportingManager = async () => {
    if (!selectedEmployee) {
      alert("Please select an employee.");
      return;
    }
    setSavingReportingManager(true);
    try {
      const res = await fetch("/api/employees/set-reporting-manager", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeUsername: selectedEmployee,
          reportingManagerUsername: selectedReportingManager || null,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setShowReportingManagerModal(false);
        window.location.reload();
      } else {
        alert(data.error || "Failed to update reporting manager.");
      }
    } catch (err) {
      alert("Error updating reporting manager.");
    } finally {
      setSavingReportingManager(false);
    }
  };

  const handleImpersonateLogin = async (empId, userRole) => {
    console.log("Impersonate login for empId:", empId);
    try {
      const response = await fetch("/api/impersonate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ empId }),
      });

      const data = await response.json();

      if (response.ok) {
        Cookies.set("impersonation_token", data.token, { expires: 1 / 24 });
        router.push(getRoleDashboardPath(userRole));
      } else {
        console.log("error data :", data.error);
        // alert(data.error);
      }
    } catch (error) {
      alert("Error while impersonating.");
    }
  };

  // ⭐ KPI COUNTS
  const totalEmployees = employees.length;
  const activeEmployees = employees.filter((e) => e.status == 1).length;
  const inactiveEmployees = employees.filter((e) => e.status == 0).length;

  // ⭐ FILTER + SEARCH LOGIC
  const filteredEmployees = employees.filter((employee) => {
    const matchesSearch = Object.values(employee).some((value) =>
      String(value).toLowerCase().includes(searchTerm.toLowerCase()),
    );

    const matchesStatus =
      statusFilter === "all"
        ? true
        : statusFilter === "active"
          ? employee.status == 1
          : employee.status == 0;

    return matchesSearch && matchesStatus;
  });

  const maskEmail = (email) => {
    if (!email) return "";
    const [username, domain] = email.split("@");
    const maskedUsername =
      username.slice(0, 1) + "*".repeat(username.length - 1);
    return `${maskedUsername}@${domain}`;
  };

  const maskNumber = (number) =>
    !number ? "" : "*".repeat(number.length - 4) + number.slice(-4);

  const maskStatus = (status) => (status == 1 ? "Active" : "Inactive");

  const loadRolesModalData = useCallback(async () => {
    setRolesModalLoading(true);
    try {
      const res = await fetch(`/api/admin/employee-roles?t=${Date.now()}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        toast.error("Could not load roles.");
        return;
      }
      const data = await res.json();
      setRoleEntries(
        Array.isArray(data?.entries)
          ? data.entries
          : Array.isArray(data?.custom)
            ? data.custom
            : [],
      );
      await reloadEmployeeRoles();
    } catch {
      toast.error("Could not load roles.");
    } finally {
      setRolesModalLoading(false);
    }
  }, [reloadEmployeeRoles]);

  const openManageRolesModal = async () => {
    setShowManageRolesModal(true);
    setNewRoleName("");
    setNewRoleDashboard("/user-dashboard");
    await loadRolesModalData();
  };

  const submitNewRole = async () => {
    const name = String(newRoleName || "").trim();
    if (!name) {
      toast.error("Enter a role name.");
      return;
    }
    setRolesModalSaving(true);
    try {
      const res = await fetch("/api/admin/employee-roles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roleName: name,
          dashboardPath: newRoleDashboard,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data?.message || "Failed to create role.");
        return;
      }
      toast.success(`Role "${data?.created?.roleName || name}" created.`);
      setNewRoleName("");
      setRoleEntries(
        Array.isArray(data?.entries)
          ? data.entries
          : Array.isArray(data?.custom)
            ? data.custom
            : [],
      );
      await reloadEmployeeRoles();
    } catch {
      toast.error("Failed to create role.");
    } finally {
      setRolesModalSaving(false);
    }
  };

  const deleteCustomRole = async (id, roleName) => {
    if (!window.confirm(`Delete custom role "${roleName}"?`)) return;
    setRolesModalSaving(true);
    try {
      const res = await fetch(`/api/admin/employee-roles?id=${id}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data?.message || "Could not delete role.");
        return;
      }
      toast.success("Role deleted.");
      setRoleEntries(
        Array.isArray(data?.entries)
          ? data.entries
          : Array.isArray(data?.custom)
            ? data.custom
            : [],
      );
      await reloadEmployeeRoles();
    } catch {
      toast.error("Could not delete role.");
    } finally {
      setRolesModalSaving(false);
    }
  };

  const bulkModuleTree = useMemo(
    () => getModuleTreeForEmployeeBulkUi(bulkRole),
    [bulkRole],
  );

  const bulkModuleIndex = useMemo(
    () => buildModuleUiSearchIndex(bulkModuleTree || []),
    [bulkModuleTree],
  );

  const bulkModuleSuggestions = useMemo(() => {
    const q = String(bulkModuleSearch || "").trim().toLowerCase();
    if (!q) return [];
    const hits = bulkModuleIndex.filter(
      (m) =>
        m.label.toLowerCase().includes(q) ||
        m.key.toLowerCase().includes(q) ||
        m.sectionLabel.toLowerCase().includes(q),
    );
    return hits.slice(0, 8);
  }, [bulkModuleSearch, bulkModuleIndex]);

  const scrollToBulkModule = (entry) => {
    const id =
      entry?.scrollId ||
      (entry?.key ? `bulk-module-${entry.key}` : null);
    const el = id ? document.getElementById(id) : null;
    if (el?.scrollIntoView) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  const setRoleAndResetSelection = async (role) => {
    // Persist the in-progress selection for the current role before switching.
    persistBulkSelectionForRole(bulkRole, bulkSelectedModules);
    bulkUserEditedRef.current = false;
    setBulkRole(role);
    setBulkTouched(false);
    const key = String(role || "").trim();
    const cached = bulkRoleSelections?.[key];
    if (Array.isArray(cached) && cached.length > 0) {
      setBulkSelectedModules(cached);
    } else {
      await fetchRoleModulesFromDB(role, { applyToSelection: true });
    }
  };

  const toggleBulkChild = (key, checked) => {
    bulkUserEditedRef.current = true;
    setBulkTouched(true);
    setBulkSelectedModules((prev) => {
      if (checked) {
        return prev.includes(key) ? prev : [...prev, key];
      }
      return prev.filter((k) => k !== key);
    });
  };

  const toggleBulkGroup = (node) => {
    bulkUserEditedRef.current = true;
    setBulkTouched(true);
    const keys = collectModuleKeysFromUiNode(node);
    if (keys.length === 0) return;
    setBulkSelectedModules((prev) => {
      const alreadyAllChecked = keys.every((k) => prev.includes(k));
      if (alreadyAllChecked) {
        return prev.filter((k) => !keys.includes(k));
      }
      const next = new Set(prev);
      keys.forEach((k) => next.add(k));
      return [...next];
    });
  };

  const toggleBulkAll = () => {
    bulkUserEditedRef.current = true;
    setBulkTouched(true);
    const allSelected = ALL_MODULE_KEYS.every((k) => bulkSelectedModules.includes(k));
    setBulkSelectedModules(allSelected ? [] : [...ALL_MODULE_KEYS]);
  };

  const applyDefaultModules = async () => {
    const trimmedRole = String(bulkRole || "").trim();
    if (!trimmedRole) return;
    bulkUserEditedRef.current = true;
    setBulkTouched(true);
    setBulkRoleLoading(true);
    try {
      const res = await fetch(
        `/api/admin/bulk-module-access?role=${encodeURIComponent(trimmedRole)}&defaultsOnly=1&t=${Date.now()}`,
        { cache: "no-store" },
      );
      let defaults = getRoleDefaultModuleKeys(trimmedRole);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.moduleKeys) && data.moduleKeys.length > 0) {
          defaults = data.moduleKeys;
        }
      }
      setBulkSelectedModules(defaults);
      persistBulkSelectionForRole(trimmedRole, defaults);
    } catch {
      const defaults = getRoleDefaultModuleKeys(trimmedRole);
      setBulkSelectedModules(defaults);
      persistBulkSelectionForRole(trimmedRole, defaults);
    } finally {
      setBulkRoleLoading(false);
    }
  };

  const submitBulkModules = async () => {
    const roles = [String(bulkRole || "").trim()].filter(Boolean);
    if (roles.length === 0) {
      toast.error("Select a role.");
      return;
    }
    setBulkSaving(true);
    try {
      const res = await fetch("/api/admin/bulk-module-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roles,
          operation: bulkOperation,
          moduleKeys: bulkSelectedModules,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.message || "Failed to apply module access.");
      }
      toast.success(`Applied to ${data.updated ?? 0} users`);
      const key = String(bulkRole || "").trim();
      setBulkRoleSelections((prev) => ({
        ...(prev || {}),
        [key]: [...bulkSelectedModules],
      }));
      setShowGlobalModulesModal(false);
      window.location.reload();
    } catch (e) {
      toast.error(e.message || "Failed to apply module access.");
    } finally {
      setBulkSaving(false);
    }
  };

  return (
    <div className="bg-white shadow-md rounded-lg p-4 sm:p-6 overflow-hidden">

      <EmployeeIframeModal
        open={iframePopup.open}
        url={iframePopup.url}
        title={iframePopup.title}
        pageKey={iframePopup.pageKey}
        onClose={closeIframe}
      />
      {/* ⭐ KPI SECTION */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="p-4 bg-blue-100 rounded shadow text-center">
          <h3 className="text-xl font-bold">{totalEmployees}</h3>
          <p className="text-gray-700 text-sm">Total Employees</p>
        </div>

        <div className="p-4 bg-green-100 rounded shadow text-center">
          <h3 className="text-xl font-bold">{activeEmployees}</h3>
          <p className="text-gray-700 text-sm">Active</p>
        </div>

        <div className="p-4 bg-red-100 rounded shadow text-center">
          <h3 className="text-xl font-bold">{inactiveEmployees}</h3>
          <p className="text-gray-700 text-sm">Inactive</p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row flex-wrap gap-3 sm:gap-4 mb-4">
        <Link
          href="/admin-dashboard/create-employee"
          className="text-white bg-blue-600 hover:bg-blue-700 whitespace-nowrap font-medium rounded-lg text-sm px-5 py-2.5 inline-flex items-center justify-center"
        >
          Add Employee
        </Link>
        <button
          type="button"
          onClick={() => openSubPage("global-ip-restrictions", null, "Global IP Settings")}
          className="text-white bg-red-600 hover:bg-red-700 font-medium whitespace-nowrap rounded-lg text-sm px-5 py-2.5 flex items-center justify-center space-x-2 shadow-md"
        >
          <Shield size={18} />
          <span>Global IP Settings</span>
        </button>
        <button
          type="button"
          onClick={openManageRolesModal}
          className="text-white bg-violet-600 hover:bg-violet-700 font-medium whitespace-nowrap rounded-lg text-sm px-5 py-2.5 flex items-center justify-center space-x-2 shadow-md"
        >
          <BadgePlus size={18} />
          <span>Manage Roles</span>
        </button>
        <button
          type="button"
          onClick={async () => {
            bulkUserEditedRef.current = false;
            setBulkTouched(false);
            const key = String(bulkRole || "").trim();
            const cached = bulkRoleSelections?.[key];
            setShowGlobalModulesModal(true);
            if (Array.isArray(cached) && cached.length > 0) {
              setBulkSelectedModules(cached);
            } else {
              await fetchRoleModulesFromDB(bulkRole, { applyToSelection: true });
            }
          }}
          className="text-white bg-emerald-600 hover:bg-emerald-700 font-medium whitespace-nowrap rounded-lg text-sm px-5 py-2.5 flex items-center justify-center space-x-2 shadow-md"
        >
          <span>Global Module Access</span>
        </button>
      </div>

      {showManageRolesModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-3xl w-full p-6 max-h-[90vh] overflow-auto">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-semibold text-gray-800">Manage Employee Roles</h2>
              <button
                type="button"
                onClick={() => setShowManageRolesModal(false)}
                className="text-gray-500 hover:text-gray-700 p-1"
                disabled={rolesModalSaving}
              >
                <X size={24} />
              </button>
            </div>

            <p className="text-sm text-gray-600 mb-4">
              Roles are stored in database table <code className="text-xs bg-gray-100 px-1 rounded">crm_employee_roles</code>.
              New custom roles appear in Add Employee, Quick Edit, and Global Module Access.
            </p>

            <div className="space-y-3 border rounded-lg p-4 bg-gray-50 mb-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Role name
                </label>
                <input
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value)}
                  placeholder="e.g. REGIONAL MANAGER"
                  className="w-full border rounded-md px-3 py-2 text-sm"
                  disabled={rolesModalSaving}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Dashboard home
                </label>
                <select
                  value={newRoleDashboard}
                  onChange={(e) => setNewRoleDashboard(e.target.value)}
                  className="w-full border rounded-md px-3 py-2 text-sm"
                  disabled={rolesModalSaving}
                >
                  {ROLE_DASHBOARD_HOME_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={submitNewRole}
                disabled={rolesModalSaving || rolesModalLoading}
                className="w-full py-2 bg-violet-600 text-white rounded-lg hover:bg-violet-700 disabled:opacity-50 text-sm font-medium"
              >
                {rolesModalSaving ? "Saving..." : "Create role"}
              </button>
            </div>

            <div className="text-sm font-semibold text-gray-800 mb-2">All roles</div>
            {rolesModalLoading ? (
              <p className="text-sm text-gray-500">Loading...</p>
            ) : roleEntries.length === 0 ? (
              <p className="text-sm text-gray-500">No roles in table yet.</p>
            ) : (
              <div className="border rounded-lg overflow-hidden">
                <table className="min-w-full text-sm">
                  <thead className="bg-gray-50 text-left text-gray-600">
                    <tr>
                      <th className="px-3 py-2 font-medium">Role</th>
                      <th className="px-3 py-2 font-medium">Dashboard</th>
                      <th className="px-3 py-2 font-medium">Type</th>
                      <th className="px-3 py-2 font-medium w-12" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {roleEntries.map((r) => (
                      <tr key={r.id} className="hover:bg-gray-50/80">
                        <td className="px-3 py-2 font-medium text-gray-900">{r.roleName}</td>
                        <td className="px-3 py-2 text-gray-600 text-xs">{r.dashboardPath}</td>
                        <td className="px-3 py-2">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded text-xs font-medium ${
                              r.isBuiltin
                                ? "bg-slate-100 text-slate-700"
                                : "bg-violet-100 text-violet-800"
                            }`}
                          >
                            {r.isBuiltin ? "Built-in" : "Custom"}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right">
                          {!r.isBuiltin && (
                            <button
                              type="button"
                              onClick={() => deleteCustomRole(r.id, r.roleName)}
                              disabled={rolesModalSaving}
                              className="text-red-600 hover:text-red-800 p-1 disabled:opacity-50"
                              title="Delete role"
                            >
                              <Trash2 size={18} />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {showGlobalModulesModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-3xl w-full p-6 max-h-[90vh] overflow-auto">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-semibold text-gray-800">
                Global Module Access (Role-wise)
              </h2>
              <button
                onClick={() => {
                  persistBulkSelectionForRole(bulkRole, bulkSelectedModules);
                  setShowGlobalModulesModal(false);
                }}
                className="text-gray-500 hover:text-gray-700 p-1"
                disabled={bulkSaving}
              >
                <X size={24} />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-1 space-y-3">
                <div>
                  <div className="text-sm font-semibold text-gray-800 mb-2">Roles</div>
                  <select
                    value={bulkRole}
                    onChange={(e) => setRoleAndResetSelection(e.target.value)}
                    disabled={bulkSaving || bulkRoleLoading}
                    className="w-full border rounded-md px-3 py-2 text-sm"
                  >
                    {allRoles.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                  {bulkRoleLoading && (
                    <p className="text-xs text-blue-500 mt-1">Loading from DB...</p>
                  )}
                </div>

                <div>
                  <div className="text-sm font-semibold text-gray-800 mb-2">Operation</div>
                  <select
                    value={bulkOperation}
                    onChange={(e) => setBulkOperation(e.target.value)}
                    disabled={bulkSaving}
                    className="w-full border rounded-md px-3 py-2 text-sm"
                  >
                    <option value="REPLACE">Replace (overwrite)</option>
                    <option value="MERGE">Merge (add)</option>
                    <option value="REMOVE">Remove selected</option>
                  </select>
                  <p className="text-xs text-gray-500 mt-2">
                    Role caps & restrictions will still apply.
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={toggleBulkAll}
                    disabled={bulkSaving}
                    className="text-xs font-medium px-3 py-2 rounded-md border bg-gray-50 hover:bg-gray-100"
                  >
                    Toggle All
                  </button>
                  <button
                    type="button"
                    onClick={applyDefaultModules}
                    disabled={bulkSaving || bulkRoleLoading}
                    className="text-xs font-medium px-3 py-2 rounded-md border bg-blue-50 hover:bg-blue-100 border-blue-300 text-blue-700"
                  >
                    Default
                  </button>
                  <div className="text-xs text-gray-500">
                    {bulkSelectedModules.length} selected
                  </div>
                </div>
              </div>

              <div className="lg:col-span-2">
                <div className="text-sm font-semibold text-gray-800 mb-2">
                  Modules
                </div>
                <div className="relative mb-3">
                  <input
                    value={bulkModuleSearch}
                    onChange={(e) => setBulkModuleSearch(e.target.value)}
                    placeholder="Search modules..."
                    className="w-full border rounded-md px-3 py-2 text-sm"
                    disabled={bulkSaving}
                  />
                  {bulkModuleSuggestions.length > 0 && (
                    <div className="absolute z-10 mt-1 w-full bg-white border rounded-md shadow-lg overflow-hidden">
                      {bulkModuleSuggestions.map((m) => (
                        <button
                          key={m.key}
                          type="button"
                          className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50"
                          onClick={() => {
                            setBulkModuleSearch("");
                            scrollToBulkModule(m);
                          }}
                        >
                          <div className="font-medium text-gray-800">{m.label}</div>
                          <div className="text-xs text-gray-500">{m.sectionLabel}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="space-y-3">
                  {bulkModuleTree.map((node) => (
                    <ModuleUiBlock
                      key={node.id}
                      node={node}
                      selected={bulkSelectedModules}
                      disabled={bulkSaving || bulkRoleLoading}
                      onToggleGroup={toggleBulkGroup}
                      onToggleChild={toggleBulkChild}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 mt-6">
              <button
                type="button"
                onClick={() => {
                  persistBulkSelectionForRole(bulkRole, bulkSelectedModules);
                  setShowGlobalModulesModal(false);
                }}
                disabled={bulkSaving}
                className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={submitBulkModules}
                disabled={bulkSaving}
                className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50"
              >
                {bulkSaving ? "Applying..." : "Apply to Roles"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Reporting Manager Modal */}
      {showReportingManagerModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-semibold text-gray-800">
                Add Reporting Manager
              </h2>
              <button
                onClick={() => setShowReportingManagerModal(false)}
                className="text-gray-500 hover:text-gray-700 p-1"
              >
                <X size={24} />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Employee
                </label>
                <p className="p-2 bg-gray-100 rounded-md text-gray-800 font-medium">
                  {selectedEmployee || "-"}
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Reporting Manager
                </label>
                <SearchableSelect
                  value={selectedReportingManager}
                  onChange={setSelectedReportingManager}
                  placeholder="-- Select Reporting Manager --"
                  searchPlaceholder="Search by name or role..."
                  options={[
                    { value: "", label: "-- Select Reporting Manager --" },
                    ...employeeList
                      .filter((emp) => emp.username !== selectedEmployee)
                      .map((emp) => ({
                        value: emp.username,
                        label: `${emp.username}${emp.userRole ? ` (${emp.userRole})` : ""}`,
                      })),
                  ]}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 mt-6">
              <button
                onClick={() => setShowReportingManagerModal(false)}
                className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveReportingManager}
                disabled={savingReportingManager}
                className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50"
              >
                {savingReportingManager ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ⭐ FILTERS */}
      <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 mb-4">
        <input
          type="text"
          placeholder="Search employees..."
          className="w-full sm:flex-1 p-2 border border-gray-300 rounded-md min-w-0"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
        <select
          className="p-2 border rounded-md w-full sm:w-auto min-w-[140px]"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">All</option>
          <option value="active">Active Only</option>
          <option value="inactive">Inactive Only</option>
        </select>
      </div>

      {/* VIEW */}
      {isMobile ? (
        <div className="space-y-4">
          {filteredEmployees.length ? (
            filteredEmployees.map((employee) => (
              <EmployeeCard
                key={employee.empId}
                employee={getEmployeeWithTimeRestriction(employee)}
                handleImpersonateLogin={handleImpersonateLogin}
                handleOpenReportingManagerModal={handleOpenReportingManagerModal}
                handleToggleLoginTimeRestriction={handleToggleLoginTimeRestriction}
                togglingTimeRestriction={togglingTimeRestriction}
                maskEmail={maskEmail}
                maskNumber={maskNumber}
                maskStatus={maskStatus}
                openSubPage={openSubPage}
                summaryCardsAccess={summaryCardsAccess}
                savingSummaryCardsAccess={savingSummaryCardsAccess}
                handleToggleSummaryCardsAccess={handleToggleSummaryCardsAccess}
              />
            ))
          ) : (
            <div className="text-center text-gray-500 py-4">
              No employees found.
            </div>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto -mx-4 sm:-mx-6 px-4 sm:px-6">
          <table className="min-w-[900px] w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-3 sm:px-6 py-3 text-left text-xs font-medium text-gray-600 uppercase tracking-wider whitespace-nowrap">
                  Name
                </th>
                <th className="px-3 sm:px-6 py-3 text-left text-xs font-medium text-gray-600 uppercase tracking-wider whitespace-nowrap">
                  Email
                </th>
                <th className="px-3 sm:px-6 py-3 text-left text-xs font-medium text-gray-600 uppercase tracking-wider whitespace-nowrap">
                  Number
                </th>
                <th className="px-3 sm:px-6 py-3 text-left text-xs font-medium text-gray-600 uppercase tracking-wider whitespace-nowrap">
                  Emp ID
                </th>
                <th className="px-3 sm:px-6 py-3 text-left text-xs font-medium text-gray-600 uppercase tracking-wider whitespace-nowrap">
                  Role
                </th>
                <th className="px-3 sm:px-6 py-3 text-left text-xs font-medium text-gray-600 uppercase tracking-wider whitespace-nowrap">
                  Manager
                </th>
                <th className="px-3 sm:px-6 py-3 text-left text-xs font-medium text-gray-600 uppercase tracking-wider whitespace-nowrap">
                  Status
                </th>
                <th className="px-3 sm:px-6 py-3 text-left text-xs font-medium text-gray-600 uppercase tracking-wider whitespace-nowrap">
                  Actions
                </th>
              </tr>
            </thead>

            <tbody className="bg-white divide-y divide-gray-200">
              {filteredEmployees.length ? (
                filteredEmployees.map((employee) => {
                  const emp = getEmployeeWithTimeRestriction(employee);
                  return (
                  <tr key={employee.empId} className="hover:bg-gray-50">
                    <td className="px-3 sm:px-6 py-3 sm:py-4 text-sm">{employee.username}</td>
                    <td className="px-3 sm:px-6 py-3 sm:py-4 text-sm">{maskEmail(employee.email)}</td>
                    <td className="px-3 sm:px-6 py-3 sm:py-4 text-sm">{maskNumber(employee.number)}</td>
                    <td className="px-3 sm:px-6 py-3 sm:py-4 text-sm">{employee.empId}</td>
                    <td className="px-3 sm:px-6 py-3 sm:py-4 text-sm">{employee.userRole}</td>
                    <td className="px-3 sm:px-6 py-3 sm:py-4 text-sm">
                      {employee.reporting_manager || "-"}
                    </td>
                    <td className="px-3 sm:px-6 py-3 sm:py-4 text-sm">{maskStatus(employee.status)}</td>
                    <td className="px-3 sm:px-6 py-3 sm:py-4">
                      <div className="flex flex-wrap gap-2 sm:gap-4">
                        <SummaryCardsAccessSwitch
                          employee={employee}
                          enabled={summaryCardsAccess[employee.username] === 1}
                          saving={savingSummaryCardsAccess === employee.username}
                          onToggle={handleToggleSummaryCardsAccess}
                        />
                        <button
                          onClick={() =>
                            handleImpersonateLogin(employee.empId, employee.userRole)
                          }
                          className="text-blue-600"
                        >
                          <LogIn size={20} />
                        </button>

                        <button
                          onClick={() => openSubPage("password", employee.username, `Change Password — ${employee.username}`)}
                          className="text-yellow-600 hover:text-yellow-800"
                          title="Change Password"
                        >
                          <Key size={20} />
                        </button>

                        <button
                          onClick={() => openSubPage("quick-edit", employee.username, `Edit Employee — ${employee.username}`)}
                          className="text-green-600 hover:text-green-800"
                          title="Edit Employee"
                        >
                          <Edit size={22} />
                        </button>

                        <button
                          onClick={() => openSubPage("ip-restrictions", employee.username, `IP Restrictions — ${employee.username}`)}
                          className="text-purple-600 hover:text-purple-800"
                          title="IP Restriction Settings"
                        >
                          <Shield size={20} />
                        </button>

                        <button
                          onClick={() => handleOpenReportingManagerModal(employee)}
                          className="text-indigo-600 hover:text-indigo-800"
                          title="Add Reporting Manager"
                        >
                          <UserPlus size={20} />
                        </button>

                        {!isSuperAdminEmployee(employee) && (
                        <button
                          onClick={() => handleToggleLoginTimeRestriction(employee)}
                          disabled={togglingTimeRestriction === employee.username}
                          className={`disabled:opacity-50 ${
                            emp.login_time_restriction_enabled === 1
                              ? "text-green-600 hover:text-green-800"
                              : "text-red-600 hover:text-red-800"
                          }`}
                          title={
                            emp.login_time_restriction_enabled === 1
                              ? "Login time restriction ON (07:00–20:30 IST) — click to disable"
                              : "Login time restriction OFF — click to enable (07:00–20:30 IST)"
                          }
                        >
                          <Clock size={20} />
                        </button>
                        )}
                      </div>
                    </td>
                  </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="8" className="text-center py-4 text-gray-500">
                    No employees found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default EmpTable;
