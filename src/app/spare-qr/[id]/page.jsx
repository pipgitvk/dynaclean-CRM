import SpareQrView from "./SpareQrView";
import { getSpareQrById } from "@/lib/spareQrData";
import { getSessionPayload } from "@/lib/auth";
import { redirect } from "next/navigation";
import { PackageX, ShieldAlert } from "lucide-react";

export const dynamic = "force-dynamic";

const ALLOWED_ROLES = new Set(["SUPERADMIN", "ADMIN", "WAREHOUSE INCHARGE"]);

export async function generateMetadata({ params }) {
  const resolved = await params;
  const spare = await getSpareQrById(resolved?.id).catch(() => null);
  if (!spare) {
    return { title: "Spare Not Found" };
  }
  return {
    title: `${spare.item_name} (ID: ${spare.spare_id}) | Spare Details`,
  };
}

export default async function SpareQrPage({ params }) {
  const session = await getSessionPayload();
  if (!session) {
    redirect("/login");
  }
  const roleNorm = String(session.role ?? "").trim().toUpperCase();
  if (!ALLOWED_ROLES.has(roleNorm)) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm max-w-sm w-full p-8 text-center">
          <div className="mx-auto w-14 h-14 rounded-full bg-amber-50 flex items-center justify-center mb-4">
            <ShieldAlert className="w-7 h-7 text-amber-600" />
          </div>
          <h1 className="text-xl font-bold text-slate-800 mb-2">
            Access Denied
          </h1>
          <p className="text-sm text-slate-500">
            This spare QR page can only be accessed inside CRM by Superadmin, Admin, or Warehouse Incharge.
          </p>
        </div>
      </div>
    );
  }

  const resolved = await params;
  const spare = await getSpareQrById(resolved?.id).catch(() => null);

  if (!spare) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm max-w-sm w-full p-8 text-center">
          <div className="mx-auto w-14 h-14 rounded-full bg-red-50 flex items-center justify-center mb-4">
            <PackageX className="w-7 h-7 text-red-500" />
          </div>
          <h1 className="text-xl font-bold text-slate-800 mb-2">
            Spare Not Found
          </h1>
          <p className="text-sm text-slate-500">
            No spare part exists for ID{" "}
            <span className="font-semibold text-slate-700">
              {String(resolved?.id ?? "")}
            </span>
            . Please verify the QR label and try again.
          </p>
        </div>
      </div>
    );
  }

  return <SpareQrView initialSpare={spare} />;
}
