
"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import DashboardSidebar from "../components/DashboardSidebar";
import { supabase } from "@/app/lib/supabase";
import LoadingSkeleton from "@/app/components/LoadingSkeleton";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();

  const [loading, setLoading] = useState(true);
  const [sidebarHeight, setSidebarHeight] = useState<number | null>(null);

  const sidebarWrapperRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    let cancelled = false;

    const checkSuspendedUser = async () => {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
          router.push("/login");
          return;
        }

        const verified = !!user.email_confirmed_at;

        await supabase
          .from("profiles")
          .update({ email_verified: verified })
          .eq("id", user.id);

        const { data: profile } = await supabase
          .from("profiles")
          .select("suspended")
          .eq("id", user.id)
          .single();

        if (profile?.suspended) {
          await supabase.auth.signOut();
          router.push("/suspended");
          return;
        }

        if (!cancelled) {
          setLoading(false);
        }
      } catch (error) {
        console.error("Dashboard authentication error:", error);

        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void checkSuspendedUser();

    return () => {
      cancelled = true;
    };
  }, [router]);

  // Match the sidebar to the Project Overview card,
  // not to the taller Apply Safely card.
  useEffect(() => {
    if (loading || !pathname.startsWith("/dashboard/jobs/")) {
      setSidebarHeight(null);
      return;
    }

    const main = mainRef.current;
    const sidebar = sidebarWrapperRef.current;

    if (!main || !sidebar) return;

    let observer: ResizeObserver | undefined;
    let frame = 0;

    const updateHeight = () => {
      cancelAnimationFrame(frame);

      frame = requestAnimationFrame(() => {
        if (window.innerWidth <= 900) {
          setSidebarHeight(null);
          return;
        }

        const overview = main.querySelector<HTMLElement>(
          ".job-layout > .job-card:first-child"
        );

        if (!overview) {
          setSidebarHeight(null);
          return;
        }

        const mainTop = main.getBoundingClientRect().top;
        const overviewBottom = overview.getBoundingClientRect().bottom;

        setSidebarHeight(
          Math.max(0, Math.ceil(overviewBottom - mainTop))
        );
      });
    };

    updateHeight();

    observer = new ResizeObserver(updateHeight);
    observer.observe(main);

    const overview = main.querySelector<HTMLElement>(
      ".job-layout > .job-card:first-child"
    );

    const hero = main.querySelector<HTMLElement>(".job-hero");

    if (overview) observer.observe(overview);
    if (hero) observer.observe(hero);

    window.addEventListener("resize", updateHeight);

    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("resize", updateHeight);
    };
  }, [loading, pathname, children]);

  if (loading) return <LoadingSkeleton />;

  return (
    <div className="dashboard-layout">
      <div
        ref={sidebarWrapperRef}
        className="dashboard-sidebar-match"
        style={
          sidebarHeight !== null
            ? { height: `${sidebarHeight}px` }
            : undefined
        }
      >
        <DashboardSidebar />
      </div>

      <main ref={mainRef} className="dashboard-main">
        {children}
      </main>
    </div>
  );
}
