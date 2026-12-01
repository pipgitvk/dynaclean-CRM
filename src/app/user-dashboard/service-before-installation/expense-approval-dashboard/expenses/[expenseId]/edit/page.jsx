import ServiceBeforeInstallationExpenseEditPage from "@/components/ServiceBeforeInstallation/ServiceBeforeInstallationExpenseEditPage";

export default function Page({ params }) {
  return (
    <ServiceBeforeInstallationExpenseEditPage
      dashboardBase="user-dashboard"
      params={params}
    />
  );
}