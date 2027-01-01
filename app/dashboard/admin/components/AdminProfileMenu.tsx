
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/app/lib/supabase";

export default function AdminProfileMenu() {
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [fullName, setFullName] = useState("Admin");

  useEffect(() => {
    async function loadProfile() {
      const { data: authData } = await supabase.auth.getUser();
      const user = authData.user;

      if (!user) return;

      const { data, error } = await supabase
        .from("profiles")
        .select("full_name, avatar_url")
        .eq("id", user.id)
        .maybeSingle();

      if (error) {
        console.error("Admin profile loading error:", error);
      }

      setFullName(
        data?.full_name ||
        user.user_metadata?.full_name ||
        user.email?.split("@")[0] ||
        "Admin"
      );

      setAvatarUrl(data?.avatar_url || null);
    }

    void loadProfile();
  }, []);

  const initials = fullName
    .trim()
    .split(/\s+/)
    .map((part) => part.charAt(0))
    .slice(0, 2)
    .join("")
    .toUpperCase();

  async function logout() {
    setOpen(false);
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  function navigate(path: string) {
    setOpen(false);
    router.push(path);
  }

  return (
    <div className="admin-profile-menu">
      <button
        type="button"
        className="admin-profile-trigger"
        onClick={() => setOpen((previous) => !previous)}
        aria-label="Toggle admin profile menu"
        aria-expanded={open}
      >
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt="Admin profile"
            className="admin-profile-avatar"
          />
        ) : (
          <span className="admin-profile-avatar admin-profile-initials">
            {initials || "A"}
          </span>
        )}

        <span className="admin-profile-name">Admin</span>
        <span className="admin-profile-chevron">
          {open ? "▲" : "▼"}
        </span>
      </button>

      {open && (
        <div className="dark-card admin-profile-dropdown">

          <div className="admin-profile-heading">
            {fullName}
          </div>

          <button
            type="button"
            onClick={() => navigate("/dashboard/profile")}
          >
            My Profile
          </button>

          <button
            type="button"
            onClick={() => navigate("/dashboard/admin/settings")}
          >
            Settings
          </button>

          <button type="button">
            Security
          </button>

          <button type="button">
            Theme
          </button>

          <button
            type="button"
            className="admin-profile-logout"
            onClick={logout}
          >
            Logout
          </button>

        </div>
      )}
    </div>
  );
}
