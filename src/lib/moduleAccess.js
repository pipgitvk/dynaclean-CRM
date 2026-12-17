import {
  ADMIN_EMPLOYEE_CRM_MODULES,
  isAccountantGrantableEmpModuleKey,
} from "@/lib/adminEmployeeCrmModules";
import { getRoleDefaultModuleKeys } from "@/lib/roleDefaultModuleAccess";
import {
  HR_ADMIN_EMPLOYEE_CRM_MODULE_KEYS,
  HR_ONLY_MODULE_KEYS,
  isHrEmployeeCrmRole,
  isHrOperationsKeyDuplicatedInAdminEmployeeCrm,
  shouldHideEmployeesGroupLeafForHrRole,
  stripHrOnlyModulesForNonHrRoles,
} from "@/lib/hrEmployeeCrmAccess";
import { adminCrmModuleKeyAllowed } from "@/lib/empCrmMenuModuleAccess";
import { normalizeRoleKey } from "@/lib/roleKeyUtils";

const ADMIN_EMPLOYEE_CRM_MODULE_TREE_CHILDREN = ADMIN_EMPLOYEE_CRM_MODULES.map(
  (m) => ({ key: m.key, label: m.label }),
);

const ADMIN_EMPLOYEE_CRM_UI_LEAVES = ADMIN_EMPLOYEE_CRM_MODULES.map((m) => ({
  kind: "leaf",
  key: m.key,
  label: m.label,
}));

export const MODULE_TREE = [
  {
    key: "dashboard",
    label: "Dashboard",
    children: [
      { key: "dashboard-home", label: "Dashboard Home" },
      { key: "daily-report", label: "Daily Report" },
      { key: "lead-reports", label: "Lead Reports" },
      { key: "quotations-report", label: "Quotations Report" },
      { key: "order-report", label: "Order Report" },
      { key: "demo-followups", label: "Demo Followups" },
      { key: "item-wise-sales", label: "Item Wise Sales" },
      { key: "customer-payment-behavior", label: "Customer Payment Behavior" },
      { key: "lead-distribution", label: "Lead Distribution" },
      { key: "orders-process", label: "Order Process" },
      { key: "orders-delay", label: "Delay Delivery" },
      { key: "estimate-delivery", label: "Estimate Delivery" },
      { key: "bulk-reassign", label: "Bulk Reassign Leads" },
      { key: "my-leads", label: "My Leads" },
      { key: "dm-fresh-leads", label: "24h Fresh Leads (DM)" },
      { key: "task-manager", label: "Task Manager" },
      { key: "demo-details", label: "Demo Details" },
      { key: "schedule-visits", label: "Schedule Visits" },
      { key: "attendance-details", label: "Attendance details" },
      { key: "regularization-approvals", label: "Overtime" },
      { key: "fast-card", label: "Fast Card" },
    ],
  },
  {
    key: "leads-manage-hub",
    label: "Leads Manage",
    children: [{ key: "leads-manage", label: "Leads Manage" }],
  },
  {
    key: "tl-management",
    label: "Leads Management",
    children: [
      { key: "tl-customers", label: "TL Customers" },
      { key: "add-customer", label: "Add Customer" },
      { key: "view-customers", label: "View Customers" },
      { key: "quotations", label: "Quotations" },
      { key: "invoices", label: "Invoices" },
      { key: "performa-invoices", label: "Performa Invoices" },
      { key: "credit-notes", label: "Credit Notes" },
      { key: "ads-management", label: "Ads Management" },
      { key: "meta-backfill", label: "Meta Backfill" },
    ],
  },
  {
    key: "digital-marketing",
    label: "DM",
    children: [
      { key: "keywords-management", label: "Keywords Management" },
      { key: "backlinks-management", label: "Backlinks Management" },
      { key: "backlinks-excel-data", label: "Backlinks Excel Data" },
      { key: "meta-credentials-add", label: "Meta Credentials Add" },
    ],
  },
  {
    key: "leads-management",
    label: "Leads Management",
    children: [
      { key: "leads-upload", label: "Leads Upload" },
      { key: "denied-leads", label: "Denied Leads" },
      { key: "ads-management", label: "Ads Management" },
      { key: "meta-backfill", label: "Meta Backfill" },
      { key: "meta-credentials-add", label: "Meta Leads Forms" },
    ],
  },
  {
    key: "targets",
    label: "Targets",
    children: [
      { key: "prospects-view", label: "Prospect" },
      { key: "prospects-add", label: "Add Prospect (Manual)" },
      { key: "prospects-new", label: "New Prospect" },
      { key: "hr-designation-targets", label: "HR Targets" },
      { key: "sales-target", label: "Sales Target" },
      { key: "sales-incentive", label: "Incentive" },
    ],
  },
  {
    key: "service-before-installation-hub",
    label: "All Service After Sales",
    children: [
      { key: "service-before-installation", label: "All Service After Sales" },
    ],
  },
  {
    key: "service-after-sales",
    label: "Service & After-Sales",
    children: [
      { key: "warranty-console", label: "Register Product" },
      { key: "registered-products", label: "Registered Products" },
      { key: "service-followups", label: "Machine Follow-ups" },
      { key: "service-support-report", label: "Service Support Report" },
      { key: "warranty-map", label: "Map View" },
      { key: "service-records", label: "Service Records" },
      { key: "upcoming-installations", label: "Upcoming Installations" },
      { key: "service-map", label: "Service Map" },
      { key: "amc-cmc", label: "AMC/CMC Management" },
      { key: "return-products", label: "Return Products" },
      { key: "third-party-engineers", label: "Third Party Service Engineers" },
    ],
  },
  {
    key: "products",
    label: "Products & inventory",
    children: [
      { key: "parties", label: "Parties" },
      { key: "purchase-products", label: "Purchase Billings" },
      { key: "product-stock", label: "Product Stock" },
      { key: "product-accessories", label: "Product Accessories" },
      { key: "purchase-direct-in", label: "Purchase – Direct In" },
      { key: "purchase-request", label: "Purchase – Generate Request" },
      { key: "purchase-warehouse-in", label: "Purchase – Warehouse In" },
      { key: "purchases", label: "Purchases" },
      { key: "purchase-ledger", label: "Purchase Ledger" },
      { key: "spare-parts", label: "Spare Parts" },
      { key: "spare-direct-in", label: "Spare – Direct In" },
      { key: "spare-request", label: "Spare – Generate Request" },
      { key: "spare-warehouse-in", label: "Spare – Warehouse In" },
      { key: "spare-purchases", label: "Spare – Purchases" },
      { key: "production-status", label: "Production Status" },
      { key: "bom-list", label: "BOM List" },
    ],
  },
  {
    key: "employee",
    label: "Employees",
    children: [
      { key: "employee-list", label: "Employee List" },
      { key: "employee-crm", label: "Employee CRM" },
      { key: "attendance-log", label: "All Attendance details" },
      { key: "attendance-sheet", label: "Attendance Sheet" },
      { key: "salary-sheet", label: "Salary Sheet" },
      { key: "salary-slips", label: "Salary Slips" },
    ],
  },
  {
    key: "payments",
    label: "Accounting",
    children: [
      { key: "payment-pending", label: "Payment Pending" },
      { key: "payment-deductions", label: "Deductions" },
      { key: "manual-payments", label: "Manual Payments" },
      { key: "expenses", label: "Expense" },
      { key: "view-expenses", label: "View Expenses" },
      { key: "dd-management", label: "DD Management" },
      { key: "other-income", label: "Other Income", icon: "📈" },
      { key: "import-billing", label: "Billing" },
      { key: "ledger", label: "Ledger" },
      { key: "bank-management", label: "Bank Management" },
      { key: "party-payments", label: "Party Payments" },
    ],
  },
  {
    key: "tally-payments",
    label: "Main Expenses",
    children: [
      { key: "client-expenses", label: "Main Expenses" },
      { key: "delivery-challan", label: "Delivery Challan" },
      { key: "statements", label: "Statements" },
    ],
  },
  {
    key: "documents",
    label: "Resource Center",
    children: [
      { key: "company-documents", label: "Company Documents" },
      { key: "blog", label: "Blog" },
      { key: "qa-approval", label: "Q&A Approval" },
      { key: "qa", label: "Q&A" },
      { key: "email-templates", label: "Email Templates" },
      { key: "holidays", label: "Holidays" },
      { key: "installation-videos", label: "Installation Videos" },
      { key: "installation-videos-manage", label: "Manage Video Links" },
      { key: "assets", label: "Assets" },
    ],
  },
  {
    key: "import-crm",
    label: "Import CRM",
    children: [
      { key: "import-agents", label: "Agents" },
      { key: "import-suppliers", label: "Suppliers" },
      { key: "import-shipments", label: "Shipments" },
      { key: "import-quote-submissions", label: "Quote Submissions" },
      { key: "import-award-followups", label: "Award Follow-ups" },
    ],
  },
  {
    key: "gem-crm-support-hub",
    label: "GEM Support",
    children: [{ key: "gem-crm-support", label: "GEM Support" }],
  },
  {
    key: "gem-crm",
    label: "GEM CRM",
    children: [
      { key: "gem-crm-dashboard", label: "Dashboard" },
      { key: "gem-crm-bids", label: "Bids" },
      { key: "gem-crm-reports", label: "Reports" },
    ],
  },
  {
    key: "hr-admin-employee-crm",
    label: "Admin Employee CRM",
    children: ADMIN_EMPLOYEE_CRM_MODULE_TREE_CHILDREN,
  },
  {
    key: "hr-operations",
    label: "HR Operations",
    children: [
      { key: "attendance-rules", label: "Attendance Rules" },
      { key: "hiring-process", label: "Hiring Process" },
      { key: "final-profile-approval", label: "Final Profile Approval" },
      { key: "hr-daily-report", label: "HR Daily Report" },
      { key: "salary-management", label: "Salary Management" },
      { key: "salary-sheet", label: "Salary Sheet" },
      { key: "add-paid-leaves", label: "Add Paid Leaves" },
      { key: "paid-leave-ledger", label: "Paid Leave Ledger" },
    ],
  },
];

/** Child keys not shown in super-admin sidebar → grouped under “Others” in bulk module UI */
export const MODULE_CHILD_KEYS_OTHERS_ONLY = new Set(["attendance-log"]);

/**
 * Super-admin sidebar mirror for Global Module Access UI.
 * - kind "single": one module key, no nested list (like Dashboard / Leads Management in sidebar).
 * - kind "group": expandable; children are "leaf" rows or nested "group" (e.g. Procurement).
 */
export const SUPERADMIN_MODULE_UI_NODES = [
  {
    kind: "group",
    id: "dashboard",
    label: "Dashboard",
    children: [
      { kind: "leaf", key: "dashboard-home", label: "Dashboard" },
      { kind: "leaf", key: "task-manager", label: "Task Manager" },
      { kind: "leaf", key: "fast-card", label: "Fast Card" },
      { kind: "leaf", key: "attendance-details", label: "Attendance details" },
      { kind: "leaf", key: "regularization-approvals", label: "Overtime" },
      { kind: "leaf", key: "schedule-visits", label: "Schedule Visits" },
    ],
  },
  {
    kind: "group",
    id: "tl-management",
    label: "Leads Management",
    children: [
      { kind: "leaf", key: "tl-customers", label: "TL Customers" },
      { kind: "leaf", key: "add-customer", label: "Add Customer" },
      { kind: "leaf", key: "view-customers", label: "View Customers" },
      { kind: "leaf", key: "my-leads", label: "My Leads" },
      { kind: "leaf", key: "dm-fresh-leads", label: "24h Fresh Leads (DM)" },
      { kind: "leaf", key: "lead-distribution", label: "Lead Distribution" },
      { kind: "leaf", key: "bulk-reassign", label: "Bulk Reassign Leads" },
      { kind: "leaf", key: "ads-management", label: "Ads Management" },
      { kind: "leaf", key: "meta-backfill", label: "Meta Backfill" },
    ],
  },
  {
    kind: "group",
    id: "reports",
    label: "Reports",
    children: [
      { kind: "leaf", key: "daily-report", label: "Daily Report" },
      { kind: "leaf", key: "lead-reports", label: "Lead Reports" },
      { kind: "leaf", key: "quotations-report", label: "Quotations Report" },
      { kind: "leaf", key: "order-report", label: "Order Report" },
      { kind: "leaf", key: "item-wise-sales", label: "Item Wise Sales" },
      { kind: "leaf", key: "customer-payment-behavior", label: "Customer Payment Behavior" },
    ],
  },
  {
    kind: "group",
    id: "leads-manage",
    label: "Leads Manage",
    children: [{ kind: "leaf", key: "leads-manage", label: "Leads Manage Hub" }],
  },
  {
    kind: "group",
    id: "leads-management",
    label: "Leads Management",
    children: [
      { kind: "leaf", key: "add-customer", label: "Add Customer" },
      { kind: "leaf", key: "view-customers", label: "View Customers" },
      { kind: "leaf", key: "my-leads", label: "My Leads" },
      { kind: "leaf", key: "dm-fresh-leads", label: "24h Fresh Leads (DM)" },
      { kind: "leaf", key: "lead-distribution", label: "Lead Distribution" },
      { kind: "leaf", key: "bulk-reassign", label: "Bulk Reassign Leads" },
      { kind: "leaf", key: "leads-upload", label: "Leads Upload" },
      { kind: "leaf", key: "denied-leads", label: "Denied Leads" },
      { kind: "leaf", key: "ads-management", label: "Ads Management" },
      { kind: "leaf", key: "meta-backfill", label: "Meta Backfill" },
      { kind: "leaf", key: "meta-credentials-add", label: "Meta Leads Forms" },
    ],
  },
  {
    kind: "group",
    id: "digital-marketing",
    label: "DM",
    children: [
      { kind: "leaf", key: "keywords-management", label: "Keywords Management" },
      { kind: "leaf", key: "backlinks-management", label: "Backlinks Management" },
      { kind: "leaf", key: "backlinks-excel-data", label: "Backlinks Excel Data" },
      { kind: "leaf", key: "meta-credentials-add", label: "Meta Credentials Add" },
    ],
  },
  {
    kind: "group",
    id: "activities",
    label: "Activities",
    children: [
      { kind: "leaf", key: "demo-followups", label: "Demo Followups" },
      { kind: "leaf", key: "demo-details", label: "Demo Details" },
      { kind: "leaf", key: "schedule-visits", label: "Schedule Visits" },
    ],
  },
  {
    kind: "group",
    id: "sales",
    label: "Sales",
    children: [
      { kind: "leaf", key: "quotations", label: "Quotation" },
      { kind: "leaf", key: "invoices", label: "Invoices" },
      { kind: "leaf", key: "performa-invoices", label: "Performa Invoices" },
      { kind: "leaf", key: "orders-process", label: "Order Process" },
      { kind: "leaf", key: "orders-delay", label: "Delay Delivery" },
      { kind: "leaf", key: "estimate-delivery", label: "Estimate Delivery" },
      { kind: "leaf", key: "party-payments", label: "Party Payments" },
      { kind: "leaf", key: "credit-notes", label: "Credit Notes" },
    ],
  },
  {
    kind: "single",
    id: "service-before-installation",
    key: "service-before-installation",
    label: "All Service After Sales",
  },
  {
    kind: "group",
    id: "service-after-sales",
    label: "Service & After-Sales",
    children: [
      { kind: "leaf", key: "warranty-console", label: "Register Product" },
      { kind: "leaf", key: "registered-products", label: "Registered Products" },
      { kind: "leaf", key: "service-followups", label: "Machine Follow-ups" },
      { kind: "leaf", key: "service-support-report", label: "Service Support Report" },
      { kind: "leaf", key: "service-records", label: "Service History" },
      { kind: "leaf", key: "upcoming-installations", label: "Upcoming Installations" },
      { kind: "leaf", key: "service-map", label: "Service Map" },
      { kind: "leaf", key: "warranty-map", label: "Map View" },
      { kind: "leaf", key: "amc-cmc", label: "AMC/CMC Management" },
      { kind: "leaf", key: "return-products", label: "Return Products" },
      { kind: "leaf", key: "third-party-engineers", label: "Third Party Service Engineers" },
    ],
  },
  {
    kind: "group",
    id: "products-inventory",
    label: "Products & Inventory",
    children: [
      { kind: "leaf", key: "product-stock", label: "Products" },
      { kind: "leaf", key: "product-accessories", label: "Product Accessories" },
      { kind: "leaf", key: "spare-parts", label: "Spare Parts" },
    ],
  },
  {
    kind: "group",
    id: "procurement",
    label: "Procurement",
    children: [
      { kind: "leaf", key: "parties", label: "Parties" },
      { kind: "leaf", key: "purchase-products", label: "Purchase Billings" },
      {
        kind: "group",
        id: "purchase-products",
        label: "Purchase – Products",
        children: [
          { kind: "leaf", key: "purchase-direct-in", label: "Direct In" },
          { kind: "leaf", key: "purchase-request", label: "Generate Request" },
          { kind: "leaf", key: "purchase-warehouse-in", label: "Warehouse In" },
          { kind: "leaf", key: "purchases", label: "Purchases" },
          { kind: "leaf", key: "purchase-ledger", label: "Purchase Ledger" },
        ],
      },
      {
        kind: "group",
        id: "purchase-spares",
        label: "Purchase – Spares",
        children: [
          { kind: "leaf", key: "spare-direct-in", label: "Direct In" },
          { kind: "leaf", key: "spare-request", label: "Generate Request" },
          { kind: "leaf", key: "spare-warehouse-in", label: "Warehouse In" },
          { kind: "leaf", key: "spare-purchases", label: "Purchases" },
        ],
      },
    ],
  },
  {
    kind: "group",
    id: "production",
    label: "Production",
    children: [
      { kind: "leaf", key: "production-status", label: "Production Status" },
      { kind: "leaf", key: "bom-list", label: "BOM List" },
    ],
  },
  {
    kind: "group",
    id: "accounting",
    label: "Accounting",
    children: [
      { kind: "leaf", key: "payment-pending", label: "Payment Pending" },
      { kind: "leaf", key: "payment-deductions", label: "Deductions" },
      { kind: "leaf", key: "manual-payments", label: "Manual Payments" },
      { kind: "leaf", key: "expenses", label: "Expense" },
      { kind: "leaf", key: "view-expenses", label: "View Expenses" },
      { kind: "leaf", key: "dd-management", label: "DD Management" },
      { kind: "leaf", key: "other-income", label: "📈 Other Income" },
      { kind: "leaf", key: "import-billing", label: "Billing" },
      { kind: "leaf", key: "ledger", label: "Ledger" },
      { kind: "leaf", key: "bank-management", label: "Bank Management" },
      { kind: "leaf", key: "party-payments", label: "Party Payments" },
    ],
  },
  {
    kind: "group",
    id: "tally-payments",
    label: "Main Expenses",
    children: [
      { kind: "leaf", key: "client-expenses", label: "Main Expenses" },
      { kind: "leaf", key: "delivery-challan", label: "Delivery Challan" },
      { kind: "leaf", key: "statements", label: "Statements" },
    ],
  },
  {
    kind: "group",
    id: "employees",
    label: "Employees",
    children: [
      { kind: "leaf", key: "employee-list", label: "Employee list" },
      { kind: "leaf", key: "employee-crm", label: "Employee CRM" },
      { kind: "leaf", key: "attendance-sheet", label: "Attendance Sheet" },
      { kind: "leaf", key: "salary-sheet", label: "Salary Sheet" },
      { kind: "leaf", key: "salary-slips", label: "Salary Slips" },
    ],
  },
  {
    kind: "group",
    id: "hr-admin-employee-crm",
    label: "Admin Employee CRM",
    children: ADMIN_EMPLOYEE_CRM_UI_LEAVES,
  },
  {
    kind: "group",
    id: "hr-operations",
    label: "HR Operations",
    children: [
      { kind: "leaf", key: "attendance-rules", label: "Attendance Rules" },
      { kind: "leaf", key: "hiring-process", label: "Hiring Process" },
      { kind: "leaf", key: "final-profile-approval", label: "Final Profile Approval" },
      { kind: "leaf", key: "hr-daily-report", label: "HR Daily Report" },
      { kind: "leaf", key: "salary-management", label: "Salary Management" },
      { kind: "leaf", key: "salary-sheet", label: "Salary Sheet" },
      { kind: "leaf", key: "salary-slips", label: "Salary Slips" },
      { kind: "leaf", key: "add-paid-leaves", label: "Add Paid Leaves" },
      { kind: "leaf", key: "paid-leave-ledger", label: "Paid Leave Ledger" },
    ],
  },
  {
    kind: "group",
    id: "targets",
    label: "Targets",
    children: [
      { kind: "leaf", key: "prospects-view", label: "Prospect" },
      { kind: "leaf", key: "prospects-add", label: "Add Prospect (Manual)" },
      { kind: "leaf", key: "prospects-new", label: "New Prospect" },
      { kind: "leaf", key: "hr-designation-targets", label: "HR Targets" },
      { kind: "leaf", key: "sales-target", label: "Sales Target" },
      { kind: "leaf", key: "sales-incentive", label: "Incentive" },
    ],
  },
  {
    kind: "group",
    id: "import-crm",
    label: "Import CRM",
    children: [
      { kind: "leaf", key: "import-suppliers", label: "Suppliers" },
      { kind: "leaf", key: "import-shipments", label: "Shipments" },
      { kind: "leaf", key: "import-agents", label: "Agents" },
      { kind: "leaf", key: "import-quote-submissions", label: "Quote Submissions" },
      { kind: "leaf", key: "import-award-followups", label: "Award Follow-ups" },
    ],
  },
  {
    kind: "single",
    id: "gem-crm-support",
    key: "gem-crm-support",
    label: "GEM Support",
  },
  {
    kind: "group",
    id: "gem-crm",
    label: "GEM CRM",
    children: [
      { kind: "leaf", key: "gem-crm-dashboard", label: "Dashboard" },
      { kind: "leaf", key: "gem-crm-bids", label: "Bids" },
      { kind: "leaf", key: "gem-crm-reports", label: "Reports" },
    ],
  },
  {
    kind: "group",
    id: "resource-center",
    label: "Resource Center",
    children: [
      { kind: "leaf", key: "company-documents", label: "Company Documents" },
      { kind: "leaf", key: "blog", label: "Blog" },
      { kind: "leaf", key: "qa", label: "Q&A" },
      { kind: "leaf", key: "qa-approval", label: "Q&A Approval" },
      { kind: "leaf", key: "email-templates", label: "Email Templates" },
      { kind: "leaf", key: "holidays", label: "Holidays" },
      { kind: "leaf", key: "installation-videos", label: "Installation Videos" },
      { kind: "leaf", key: "installation-videos-manage", label: "Manage Video Links" },
      { kind: "leaf", key: "assets", label: "Assets" },
    ],
  },
];

function findLabelForModuleKey(key) {
  const k = String(key || "").trim();
  for (const sec of MODULE_TREE) {
    if (sec.key === k) return sec.label;
    for (const c of sec.children) {
      if (c.key === k) return c.label;
    }
  }
  return k;
}

/** All leaf module keys under a UI node (for parent checkbox toggle). */
export function collectModuleKeysFromUiNode(node) {
  if (!node) return [];
  if (node.kind === "single" || node.kind === "leaf") return [node.key];
  if (node.kind === "group" && node.children?.length) {
    return node.children.flatMap(collectModuleKeysFromUiNode);
  }
  return [];
}

function flattenModuleUiSearchIndex(nodes, ancestorLabel, out) {
  for (const node of nodes || []) {
    if (node.kind === "single") {
      out.push({
        key: node.key,
        label: node.label,
        sectionKey: node.id,
        sectionLabel: node.label,
        scrollId: `bulk-section-${node.id}`,
      });
    } else if (node.kind === "leaf") {
      out.push({
        key: node.key,
        label: node.label,
        sectionKey: ancestorLabel || "modules",
        sectionLabel: ancestorLabel || "",
        scrollId: `bulk-module-${node.key}`,
      });
    } else if (node.kind === "group") {
      flattenModuleUiSearchIndex(node.children, node.label, out);
    }
  }
}

export function buildModuleUiSearchIndex(uiNodes) {
  const out = [];
  flattenModuleUiSearchIndex(uiNodes, "", out);
  return out.filter((x) => x.key && x.label);
}

/**
 * Full UI tree for Global Module Access: super-admin sidebar layout + “Others” at the end.
 */
function filterModuleUiNodesForRole(nodes, roleKey, parentGroupId = "") {
  const hrRole = isHrEmployeeCrmRole(roleKey);
  const out = [];
  for (const node of nodes || []) {
    if (node.kind === "leaf") {
      if (
        HR_ONLY_MODULE_KEYS.includes(node.key) &&
        !hrRole &&
        !isAccountantGrantableEmpModuleKey(node.key, roleKey)
      ) {
        continue;
      }
      if (
        hrRole &&
        parentGroupId === "employees" &&
        shouldHideEmployeesGroupLeafForHrRole(node.key)
      ) {
        continue;
      }
      if (
        hrRole &&
        parentGroupId === "hr-operations" &&
        isHrOperationsKeyDuplicatedInAdminEmployeeCrm(node.key)
      ) {
        continue;
      }
      if (
        !hrRole &&
        parentGroupId === "hr-operations" &&
        isAccountantGrantableEmpModuleKey(node.key, roleKey)
      ) {
        continue;
      }
      if (
        !hrRole &&
        parentGroupId === "hr-admin-employee-crm" &&
        isAccountantGrantableEmpModuleKey(node.key, roleKey)
      ) {
        continue;
      }
      out.push(node);
      continue;
    }
    if (node.kind === "single") {
      if (
        HR_ONLY_MODULE_KEYS.includes(node.key) &&
        !hrRole &&
        !isAccountantGrantableEmpModuleKey(node.key, roleKey)
      ) {
        continue;
      }
      out.push(node);
      continue;
    }
    if (node.kind === "group") {
      const children = filterModuleUiNodesForRole(
        node.children,
        roleKey,
        node.id,
      );
      if (!children.length) continue;
      out.push({ ...node, children });
    }
  }
  return out;
}

export function getModuleTreeForEmployeeBulkUi(roleKey) {
  const othersLeaves = [];
  for (const k of MODULE_CHILD_KEYS_OTHERS_ONLY) {
    othersLeaves.push({
      kind: "leaf",
      key: k,
      label: findLabelForModuleKey(k),
    });
  }
  othersLeaves.sort((a, b) => a.label.localeCompare(b.label));
  const othersGroup =
    othersLeaves.length > 0
      ? [
          {
            kind: "group",
            id: "others",
            label: "Others",
            children: othersLeaves,
          },
        ]
      : [];
  const tree = [...SUPERADMIN_MODULE_UI_NODES, ...othersGroup];
  if (!roleKey) return tree;
  return filterModuleUiNodesForRole(tree, roleKey);
}

/** Flat list of ALL keys (parent + children) */
export const ALL_MODULE_KEYS = MODULE_TREE.flatMap((parent) => [
  parent.key,
  ...(parent.children || []).map((c) => c.key),
]);

/** Just the top-level (section) keys */
export const TOP_LEVEL_KEYS = MODULE_TREE.map((m) => m.key);

const TOP_LEVEL_KEY_SET = new Set(TOP_LEVEL_KEYS);

/** Parent section keys (e.g. "dashboard") must not unlock every child in the sidebar. */
export function stripParentSectionKeys(keys) {
  if (!Array.isArray(keys)) return [];
  return keys.filter((k) => !TOP_LEVEL_KEY_SET.has(k));
}

function containsParentSectionKeys(keys) {
  return Array.isArray(keys) && keys.some((k) => TOP_LEVEL_KEY_SET.has(k));
}

/** Child keys that belong to a given parent section key */
export function getChildKeys(parentKey) {
  if (parentKey === "others") {
    return [...MODULE_CHILD_KEYS_OTHERS_ONLY];
  }
  const section = MODULE_TREE.find((m) => m.key === parentKey);
  return section ? section.children.map((c) => c.key) : [];
}

/**
 * Map legacy DB keys → current keys (after renames / merges).
 */
export function normalizeModuleAccessKeys(keys) {
  if (!Array.isArray(keys)) return keys;
  const known = new Set(ALL_MODULE_KEYS);
  const out = new Set();
  for (const k of keys) {
    const key = String(k ?? "").trim();
    if (!key) continue;
    if (key === "targets-monitor") {
      out.add("sales-target");
      continue;
    }
    if (key === "targets-assign") {
      continue;
    }
    if (key === "prospects") {
      out.add("targets");
      continue;
    }
    out.add(key);
  }
  return [...out].filter((k) => known.has(k));
}

/**
 * Parse the raw DB value of module_access (ignores role — use resolveModuleAccess for enforcement).
 *
 * NULL / undefined / empty-string → ALL keys (legacy callers that expect “unset = full list”).
 * "[]" → explicitly no access.
 */
export function parseModuleAccess(raw) {
  if (raw === null || raw === undefined || raw === "") {
    return [...ALL_MODULE_KEYS];
  }
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (Array.isArray(parsed)) {
      if (parsed.length === 0) return [];
      return normalizeModuleAccessKeys(parsed);
    }
    return [...ALL_MODULE_KEYS];
  } catch {
    return [...ALL_MODULE_KEYS];
  }
}

const FULL_GRANT_BYPASS_ROLES = new Set(["SUPERADMIN", "EA", "DIRECTOR"]);

function isFullModuleGrant(keys) {
  if (!Array.isArray(keys) || keys.length < ALL_MODULE_KEYS.length) return false;
  const set = new Set(keys);
  return ALL_MODULE_KEYS.every((k) => set.has(k));
}

/** Near-full grants saved before module renames — still a legacy leak. */
function isLegacyLeakGrant(keys) {
  if (!Array.isArray(keys) || keys.length === 0) return false;
  if (containsParentSectionKeys(keys)) return true;
  if (isFullModuleGrant(keys)) return true;
  const threshold = Math.max(
    40,
    ALL_MODULE_KEYS.length - 8,
    Math.floor(ALL_MODULE_KEYS.length * 0.92),
  );
  return keys.length >= threshold;
}

function finalizeResolvedModuleAccess(normalized, role) {
  const leafKeys = stripParentSectionKeys(normalized);
  if (shouldCollapseLegacyLeak(role) && isLegacyLeakGrant(normalized)) {
    if (leafKeys.length > 0 && leafKeys.length <= 24 && !isFullModuleGrant(leafKeys)) {
      return leafKeys;
    }
    const defaults = resolveUnsetModuleAccess(role);
    const defaultSet = new Set(defaults);
    const extras = leafKeys.filter((k) => !defaultSet.has(k));
    return [...defaults, ...extras];
  }
  return leafKeys;
}

function shouldCollapseLegacyLeak(role) {
  const roleKey = normalizeRoleKey(role);
  return roleKey && !FULL_GRANT_BYPASS_ROLES.has(roleKey);
}

function resolveUnsetModuleAccess(role) {
  const defaults = getRoleDefaultModuleKeys(role);
  const keys =
    defaults.length > 0 ? normalizeModuleAccessKeys(defaults) : [];
  return keys;
}

/**
 * Read module_access from DB without role-based rewriting.
 * null/empty column → null (unset). "[]" → []. Otherwise normalized leaf keys.
 */
export function parseStoredModuleAccess(raw) {
  if (raw === null || raw === undefined || raw === "") return null;
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (Array.isArray(parsed)) {
      if (parsed.length === 0) return [];
      return normalizeModuleAccessKeys(parsed);
    }
  } catch {
    // fall through
  }
  return null;
}

/** For edit UI: unset → role defaults; explicit DB array → exact saved keys. */
export function getModuleAccessForDisplay(raw, role) {
  const stored = parseStoredModuleAccess(raw);
  if (stored === null) return resolveUnsetModuleAccess(role);
  return stripParentSectionKeys(stored);
}

/**
 * Effective module_access for sidebar / route guards.
 * NULL in DB → role default preset.
 * Explicit JSON array → exactly those modules (Global Module Access / Quick Edit).
 * Near-full legacy grant → role defaults for non-SUPERADMIN roles.
 */
export function resolveModuleAccess(raw, role) {
  if (raw === null || raw === undefined || raw === "") {
    return resolveUnsetModuleAccess(role);
  }
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (Array.isArray(parsed)) {
      if (parsed.length === 0) return [];
      const normalized = normalizeModuleAccessKeys(parsed);
      return finalizeResolvedModuleAccess(normalized, role);
    }
    return resolveUnsetModuleAccess(role);
  } catch {
    return resolveUnsetModuleAccess(role);
  }
}

/**
 * Keys removed here are stripped from non-SUPERADMIN module_access (legacy guard).
 * Attendance rules & final profile approval are grantable via Global module access to HR/admin;
 * route-level auth remains on each page.
 */
export const SUPERADMIN_ONLY_MODULE_KEYS = new Set();

/**
 * Enforce SUPERADMIN-only modules at the module_access level.
 * @param {string[]|null|undefined} allowedKeys
 * @param {string} role
 */
export function applySuperadminOnlyModuleRestrictions(allowedKeys, role) {
  const r = String(role ?? "").trim().toUpperCase();
  if (r === "SUPERADMIN" || r === "DIRECTOR") return allowedKeys ?? null;
  if (!allowedKeys) return allowedKeys ?? null;
  return allowedKeys.filter((k) => !SUPERADMIN_ONLY_MODULE_KEYS.has(k));
}

/**
 * Role-specific deny lists (even if module_access contains the key).
 * Global Module Access / Quick Edit selections are the source of truth — no stripping here.
 */
function stripLeadDistributionForNonScbSales(allowedKeys, role) {
  if (!Array.isArray(allowedKeys)) return allowedKeys;
  const roleKey =
    normalizeRoleKey(role) || String(role || "").trim().toUpperCase();
  if (roleKey === "SALES CUM BACKOFFICE") return allowedKeys;
  if (roleKey.includes("SALES")) {
    return allowedKeys.filter((k) => k !== "lead-distribution");
  }
  return allowedKeys;
}

export function applyRoleDenyModuleRestrictions(allowedKeys, role) {
  if (!allowedKeys) return allowedKeys ?? null;
  const afterHr = stripHrOnlyModulesForNonHrRoles(allowedKeys, role);
  return stripLeadDistributionForNonScbSales(afterHr, role);
}

/**
 * Back-compat export: historically this applied a per-role "max allowed" cap.
 * Requirement changed: admins must be able to grant more OR fewer modules than presets,
 * so this is now a no-op.
 */
export function applyRoleMaxAllowedModuleRestrictions(allowedKeys) {
  return allowedKeys ?? null;
}

/**
 * Back-compat export: returns null (no hard cap).
 * @returns {null}
 */
export function getRoleMaxAllowedModuleKeys() {
  return null;
}

/**
 * Check whether a sidebar section should be visible given the allowed keys array.
 * A section is accessible if:
 *   - allowedKeys is null (= all allowed), OR
 *   - the section's own key is in allowedKeys, OR
 *   - at least one of the section's child keys is in allowedKeys.
 */
export function isSectionAllowed(sectionKey, allowedKeys) {
  if (!allowedKeys) return true;
  if (allowedKeys.includes(sectionKey)) return true;
  const childKeys = getChildKeys(sectionKey);
  return childKeys.some((k) => allowedKeys.includes(k));
}

/**
 * Whether a leaf module key is allowed — exact key match only.
 * (Parent section keys do not auto-unlock all children.)
 */
export function isModuleKeyAllowed(moduleKey, allowedKeys) {
  if (!allowedKeys) return true;
  const key = String(moduleKey || "").trim();
  if (!key) return false;
  if (allowedKeys.includes(key)) return true;
  return adminCrmModuleKeyAllowed(key, allowedKeys);
}
