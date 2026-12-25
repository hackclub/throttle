import { Suspense, type ReactNode } from "react";
import { StaffNav } from "@/components/admin/StaffNav";
import { getAdminCounts } from "@/lib/admin-counts";
import { requireReviewer } from "@/lib/auth/session";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={null}>
      <AdminFrame>{children}</AdminFrame>
    </Suspense>
  );
}

async function AdminFrame({ children }: { children: ReactNode }) {
  const user = await requireReviewer();
  if (user.role === "reviewer") return children;

  return (
    <div className="md:grid md:grid-cols-[220px_minmax(0,1fr)] md:gap-10">
      <aside className="-mx-4 mb-8 border-b border-line px-4 sm:-mx-6 sm:px-6 md:mx-0 md:mb-0 md:border-r md:border-b-0 md:px-0">
        <Suspense fallback={<StaffNav />}>
          <NavWithCounts />
        </Suspense>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

async function NavWithCounts() {
  return <StaffNav counts={await getAdminCounts()} />;
}
