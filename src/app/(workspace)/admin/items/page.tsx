import type { Metadata } from "next";
import { Suspense } from "react";
import { TableSkeleton } from "@/components/admin/AdminUI";
import { ItemList } from "@/components/items/ItemList";
import { requireAdmin } from "@/lib/auth/session";
import { listAdminItems } from "@/lib/shop-items";

export const metadata: Metadata = { title: "Shop items · Admin · Throttle" };

export default function ShopItemsPage() {
  return (
    <div className="space-y-4 pb-16">
      <h1 className="text-2xl font-bold">Shop items</h1>
      <Suspense fallback={<TableSkeleton />}>
        <Items />
      </Suspense>
    </div>
  );
}

async function Items() {
  await requireAdmin();
  return <ItemList items={await listAdminItems()} />;
}
