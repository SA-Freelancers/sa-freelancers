
"use client";

import { useState } from "react";

type Notification = {
  id: number;
  title: string;
  time: string;
};

export default function NotificationBell() {
  const [open, setOpen] = useState(false);

  // Existing sample notifications retained.
  const notifications: Notification[] = [
    { id: 1, title: "New freelancer registered", time: "3 min ago" },
    { id: 2, title: "New job posted", time: "15 min ago" },
    { id: 3, title: "Payment completed", time: "42 min ago" },
    { id: 4, title: "Review submitted", time: "1 hour ago" },
  ];

  return (
    <div className="admin-notification-menu">
      <button
        type="button"
        className="admin-notification-trigger"
        onClick={() => setOpen((previous) => !previous)}
        aria-label={`Notifications: ${notifications.length} unread`}
        aria-expanded={open}
      >
        <svg
          width="23"
          height="23"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
          <path d="M10 21h4" />
        </svg>

        <span className="admin-notification-badge">
          {notifications.length}
        </span>
      </button>

      {open && (
        <div className="dark-card admin-notification-dropdown">
          <h3>Notifications</h3>

          {notifications.map((notification) => (
            <div
              key={notification.id}
              className="admin-notification-item"
            >
              <div>{notification.title}</div>
              <small>{notification.time}</small>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
