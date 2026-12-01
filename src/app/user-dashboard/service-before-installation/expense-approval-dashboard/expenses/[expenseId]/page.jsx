import ServiceBeforeInstallationExpenseViewPage from "@/components/ServiceBeforeInstallation/ServiceBeforeInstallationExpenseViewPage";

export default function Page({ params }) {
  return (
    <ServiceBeforeInstallationExpenseViewPage
      dashboardBase="user-dashboard"
      params={params}
    />
  );
}