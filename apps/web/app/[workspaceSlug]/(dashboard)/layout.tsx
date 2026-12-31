"use client";

import { DashboardLayout } from "@chimii/views/layout";
import { ChimiiIcon } from "@chimii/ui/components/common/chimii-icon";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <DashboardLayout
      loadingIndicator={<ChimiiIcon className="size-6" />}
    >
      {children}
    </DashboardLayout>
  );
}
