import { requireSuperAdminForServiceBeforeInstallation } from "@/lib/serviceBeforeInstallationAccess";
import ServiceBeforeInstallationMachineReportsLoader from "@/components/ServiceBeforeInstallation/ServiceBeforeInstallationMachineReportsLoader";

export default async function MachineReportsRoutePage({ dashboardBase }) {
  await requireSuperAdminForServiceBeforeInstallation(`/${dashboardBase}`);
  return <ServiceBeforeInstallationMachineReportsLoader dashboardBase={dashboardBase} />;
}