import { redirect } from "next/navigation";
import { getSessionPayload } from "@/lib/auth";
import TaskForm from "@/components/task/TaskForm";

export const dynamic = "force-dynamic";

export default async function SalesAddTaskPage() {
  const payload = await getSessionPayload();
  if (!payload?.username) {
    return <p className="text-red-500 p-4">❌ Unauthorized</p>;
  }

  if (String(payload.role || "").trim().toUpperCase() !== "SALES") {
    redirect("/user-dashboard/new-task");
  }

  return (
    <div className="sales-theme-card mx-auto bg-white p-8 shadow-lg rounded-2xl mt-6 border">
      <h1 className="sales-theme-accent-text text-2xl font-semibold mb-6">
        Add New Task
      </h1>
      <TaskForm username={payload.username} redirectTo="/sales-dashboard" />
    </div>
  );
}
