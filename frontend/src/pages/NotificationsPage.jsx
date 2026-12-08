import { Bell, Check } from "lucide-react";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function NotificationsPage() {
  const { user, notifications, refreshNotifications } = useAuth();

  if (!user) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-xs text-[#64748B]">
        Sign in to view notifications.
      </div>
    );
  }

  const markRead = async (id) => {
    await api.post(`/notifications/${id}/read`);
    await refreshNotifications();
  };

  const markAllRead = async () => {
    await api.post("/notifications/read-all");
    await refreshNotifications();
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-[#111827]">Notifications</h1>
          <p className="text-xs text-[#64748B]">Real-time updates from Matching, Verification, and Recovery agents.</p>
        </div>
        <button
          onClick={markAllRead}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-semibold text-[#635BFF] hover:bg-slate-50"
        >
          <Check className="h-3.5 w-3.5" /> Mark all read
        </button>
      </div>

      {notifications.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E5E7EB] bg-white p-10 text-center text-xs text-[#64748B]">
          No notifications yet.
        </div>
      ) : (
        <div className="space-y-2.5">
          {notifications.map((n) => (
            <div
              key={n.id}
              onClick={() => !n.is_read && markRead(n.id)}
              className={`cursor-pointer rounded-xl border p-4 transition ${
                n.is_read
                  ? "border-[#E5E7EB] bg-white"
                  : "border-[#635BFF]/30 bg-[#635BFF]/5"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#111827]">
                  <Bell className="h-3.5 w-3.5 text-[#635BFF]" />
                  <span>{n.title}</span>
                </div>
                <span
                  className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                    n.urgency === "high"
                      ? "bg-[#DC2626]/10 text-[#DC2626]"
                      : "bg-slate-100 text-[#64748B]"
                  }`}
                >
                  {n.urgency}
                </span>
              </div>
              <p className="mt-1 text-xs text-[#64748B]">{n.message}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
