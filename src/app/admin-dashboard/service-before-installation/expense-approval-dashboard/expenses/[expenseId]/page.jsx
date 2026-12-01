import ServiceBeforeInstallationExpenseViewPage from "@/components/ServiceBeforeInstallation/ServiceBeforeInstallationExpenseViewPage";

export default function Page({ params }) {
  return (
    <ServiceBeforeInstallationExpenseViewPage
      dashboardBase="admin-dashboard"
      params={params}
    />
  );
}