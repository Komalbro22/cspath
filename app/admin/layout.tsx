import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { getAuthContext } from "@/lib/supabase/queries";

export const metadata: Metadata = {
  title: {
    default: "Admin Panel",
    template: "%s · Admin · CS Path",
  },
  robots: { index: false, follow: false },
};

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const ctx = await getAuthContext();
  if (!ctx) {
    redirect("/login?next=/admin");
  }
  if (
    ctx.profile.is_blocked ||
    (ctx.profile.role !== "admin" && ctx.profile.role !== "moderator")
  ) {
    redirect("/dashboard?denied=admin");
  }

  return (
    <div className="flex min-h-screen flex-col bg-bg lg:flex-row">
      <AdminSidebar role={ctx.profile.role === "moderator" ? "moderator" : "admin"} />
      <div className="flex-1 min-w-0 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </div>
    </div>
  );
}
