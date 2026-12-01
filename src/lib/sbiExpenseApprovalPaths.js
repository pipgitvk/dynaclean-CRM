/** URL helpers for SBI expense approval dashboard (isolated from legacy /expenses routes). */

const SEGMENT = "service-before-installation/expense-approval-dashboard";

export function sbiExpenseApprovalDashboardPath(dashboardBase) {
  return `/${dashboardBase}/${SEGMENT}`;
}

export function sbiExpenseApprovalExpensesBase(dashboardBase) {
  return `${sbiExpenseApprovalDashboardPath(dashboardBase)}/expenses`;
}

export function sbiExpenseApprovalViewPath(dashboardBase, expenseId) {
  return `${sbiExpenseApprovalExpensesBase(dashboardBase)}/${expenseId}`;
}

export function sbiExpenseApprovalEditPath(dashboardBase, expenseId) {
  return `${sbiExpenseApprovalExpensesBase(dashboardBase)}/${expenseId}/edit`;
}