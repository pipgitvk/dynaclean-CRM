import { requireSuperAdminForServiceBeforeInstallation } from "@/lib/serviceBeforeInstallationAccess";
import SerialReportsListPage from "@/components/ServiceBeforeInstallation/SerialReportsListPage";

export default async function SerialReportsRoutePage({ dashboardBase }) {
  await requireSuperAdminForServiceBeforeInstallation(`/${dashboardBase}`);
  return <SerialReportsListPage dashboardBase={dashboardBase} />;
}