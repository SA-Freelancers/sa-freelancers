
"use client";

import NotificationBell from "./NotificationBell";
import AdminProfileMenu from "./AdminProfileMenu";

export default function DashboardHeader() {
  return (
    <section className="dark-card admin-dashboard-header">
      <div className="admin-dashboard-header-content">

        {/* LEFT SIDE */}
        <div className="admin-dashboard-heading">
          <h1>Admin Dashboard</h1>

          <p>
            Monitor and manage the entire Freelance Hub SA platform.
          </p>
        </div>

        {/* RIGHT SIDE */}
        <div className="admin-dashboard-controls">

          <input
            type="text"
            placeholder="Search users, jobs, clients..."
            aria-label="Search users, jobs and clients"
            className="admin-dashboard-search"
          />

          <NotificationBell />

          <AdminProfileMenu />

        </div>

      </div>
    </section>
  );
}
