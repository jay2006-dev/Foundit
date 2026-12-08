import { useEffect, useState } from "react";
import { Archive, Flag, RefreshCw, RotateCcw, ShieldAlert, Trash2 } from "lucide-react";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function AdminPage() {
  const { user, showToast } = useAuth();
  const [stats, setStats] = useState(null);
  const [items, setItems] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadAdmin = async () => {
    if (!user || user.role !== "admin") {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [sRes, iRes, lRes] = await Promise.all([
        api.get("/admin/stats"),
        api.get("/admin/items"),
        api.get("/admin/audit-logs"),
      ]);
      setStats(sRes.data);
      setItems(Array.isArray(iRes.data) ? iRes.data : []);
      setLogs(Array.isArray(lRes.data) ? lRes.data : []);
    } catch (err) {
      showToast(err?.response?.data?.detail || "Failed to load admin console", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdmin();
  }, [user?.id, user?.role]);

  if (!user || user.role !== "admin") {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center">
        <ShieldAlert className="mx-auto h-8 w-8 text-[#F59E0B]" />
        <h2 className="mt-3 text-base font-bold text-[#111827]">Administrator Access Required</h2>
        <p className="mt-1 text-xs text-[#64748B]">
          Switch to the <strong>admin</strong> role in the top bar to review item moderation, desk custody, and audit logs.
        </p>
      </div>
    );
  }

  const moderate = async (itemId, action) => {
    try {
      await api.post(`/admin/items/${itemId}/moderate`, { action });
      showToast(`Action '${action}' applied to item #${itemId}`, "success");
      await loadAdmin();
    } catch (err) {
      showToast(err?.response?.data?.detail || "Moderation action failed", "error");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#111827]">Admin Moderation &amp; Custody Console</h1>
          <p className="text-xs text-[#64748B]">
            Moderate reported items, track physical security desk custody, and inspect audit logs.
          </p>
        </div>
        <button
          onClick={loadAdmin}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-semibold text-[#111827]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      {stats && (
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: "Total Items", value: stats.total_items },
            { label: "Returned", value: stats.returned_count },
            { label: "In Custody", value: stats.in_custody_count },
            { label: "Flagged", value: stats.flagged_count },
            { label: "Matches", value: stats.matches_count },
            { label: "Users", value: stats.users_count },
          ].map((c) => (
            <div key={c.label} className="rounded-xl border border-[#E5E7EB] bg-white p-4 shadow-2xs">
              <div className="text-[11px] font-medium text-[#64748B]">{c.label}</div>
              <div className="mt-1 text-xl font-bold text-[#111827]">{c.value}</div>
            </div>
          ))}
        </div>
      )}

      {/* Items Moderation & Custody */}
      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xs space-y-3">
        <h2 className="text-sm font-bold text-[#111827]">Items &amp; Desk Custody</h2>
        <div className="space-y-2.5">
          {items.map((it) => (
            <div
              key={it.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3.5 text-xs"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-[#111827]">#{it.id} {it.title}</span>
                  <span className="rounded bg-white px-2 py-0.5 text-[10px] font-semibold uppercase border border-[#E5E7EB]">
                    {it.report_type} · {it.status}
                  </span>
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                      it.moderation_status === "removed"
                        ? "bg-[#DC2626]/10 text-[#DC2626]"
                        : it.moderation_status === "flagged"
                        ? "bg-[#F59E0B]/15 text-[#F59E0B]"
                        : "bg-[#16A34A]/10 text-[#16A34A]"
                    }`}
                  >
                    {it.moderation_status || "active"}
                  </span>
                  {it.custody_status === "in_custody" && (
                    <span className="rounded bg-[#635BFF]/10 px-2 py-0.5 text-[10px] font-bold uppercase text-[#635BFF]">
                      In Desk Custody
                    </span>
                  )}
                </div>
                <div className="mt-1 text-[#64748B]">{it.location} · {it.reporter_name || "User"}</div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {it.custody_status !== "in_custody" ? (
                  <button
                    onClick={() => moderate(it.id, "custody_receive")}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 font-semibold text-[#111827] hover:bg-slate-100"
                  >
                    <Archive className="h-3.5 w-3.5 text-[#635BFF]" /> Receive Custody
                  </button>
                ) : (
                  <button
                    onClick={() => moderate(it.id, "custody_release")}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 font-semibold text-[#16A34A]"
                  >
                    Release Custody
                  </button>
                )}

                {it.moderation_status !== "flagged" && (
                  <button
                    onClick={() => moderate(it.id, "flag")}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 font-semibold text-[#F59E0B]"
                  >
                    <Flag className="h-3.5 w-3.5" /> Flag
                  </button>
                )}

                {it.moderation_status !== "active" && (
                  <button
                    onClick={() => moderate(it.id, "restore")}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 font-semibold text-[#16A34A]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Restore
                  </button>
                )}

                {it.moderation_status !== "removed" && (
                  <button
                    onClick={() => moderate(it.id, "remove")}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#DC2626] px-2.5 py-1.5 font-semibold text-white"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Audit Logs */}
      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xs space-y-2.5">
        <h2 className="text-sm font-bold text-[#111827]">Admin Audit Logs</h2>
        {logs.length === 0 ? (
          <p className="text-xs text-[#64748B]">No admin moderation actions recorded yet.</p>
        ) : (
          logs.map((l) => (
            <div key={l.id} className="flex items-center justify-between rounded-xl border border-[#E5E7EB] px-3.5 py-2 text-xs">
              <div>
                <strong>{l.admin_name}</strong> executed <code className="font-mono font-semibold">{l.action}</code> on Item #{l.target_item_id}
              </div>
              <span className="text-[11px] text-[#64748B]">{new Date(l.created_at).toLocaleString()}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
