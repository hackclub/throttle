import { Suspense, type ReactNode } from "react";
import { StaffNav } from "@/components/admin/StaffNav";
import { getAdminCounts } from "@/lib/admin-counts";
import { requireReviewer } from "@/lib/auth/session";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div data-wide>
      <Suspense fallback={null}>
        <AdminFrame>{children}</AdminFrame>
      </Suspense>
    </div>
  );
}

async function AdminFrame({ children }: { children: ReactNode }) {
  const user = await requireReviewer();
  if (user.role === "reviewer") return children;

  return (
    <div className="md:grid md:grid-cols-[15rem_minmax(0,1fr)] md:gap-8">
      {/* The negative margins cancel the page's padding, so it touches the header and the left edge. */}
      <aside className="-mx-4 -mt-8 mb-8 border-b border-line bg-white px-4 sm:-mx-6 sm:px-6 md:mr-0 md:-mb-8 md:min-h-[calc(100dvh-3.5rem)] md:border-r md:border-b-0 md:px-3">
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
