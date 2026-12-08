import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, ArrowRight, Bot, CheckCircle2, Compass, FilePlus2, Sparkles } from "lucide-react";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function OverviewPage() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [matches, setMatches] = useState([]);
  const [decisions, setDecisions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    async function load() {
      setLoading(true);
      try {
        const [itemsRes, agentsRes, matchesRes] = await Promise.all([
          api.get("/items"),
          api.get("/agents/activity", { params: { limit: 6 } }),
          user ? api.get("/matches", { params: user.role === "admin" ? { all_matches: true } : {} }) : Promise.resolve({ data: [] }),
        ]);
        if (!mounted) return;
        setItems(Array.isArray(itemsRes.data) ? itemsRes.data : []);
        setDecisions(Array.isArray(agentsRes.data) ? agentsRes.data : []);
        setMatches(Array.isArray(matchesRes.data) ? matchesRes.data : []);
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => {
      mounted = false;
    };
  }, [user?.id]);

  const lostCount = items.filter((i) => i.report_type === "lost").length;
  const foundCount = items.filter((i) => i.report_type === "found").length;
  const recoveredCount = items.filter((i) => i.status === "returned").length;

  const stats = [
    { label: "Lost Reports", value: lostCount, tone: "text-[#DC2626]" },
    { label: "Found Reports", value: foundCount, tone: "text-[#111827]" },
    { label: "AI Matches", value: user ? matches.length : "Sign in", tone: "text-[#635BFF]" },
    { label: "Verified Recoveries", value: recoveredCount, tone: "text-[#16A34A]" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#111827]">Recovery Overview</h1>
          <p className="text-xs text-[#64748B]">
            Real-time metrics and autonomous agent decisions from your workspace.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            to="/report"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#635BFF] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#5249F5]"
          >
            <FilePlus2 className="h-4 w-4" /> Report Item
          </Link>
          <Link
            to="/discover"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-semibold text-[#111827] hover:bg-slate-50"
          >
            <Compass className="h-4 w-4" /> Discover
          </Link>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-2xs">
            <div className="text-xs font-medium text-[#64748B]">{s.label}</div>
            {loading ? (
              <div className="mt-2 h-7 w-16 animate-pulse rounded bg-slate-200" />
            ) : (
              <div className={`mt-1.5 text-2xl font-bold ${s.tone}`}>{s.value}</div>
            )}
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Recent Matches */}
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-2xs lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#111827]">
              <Sparkles className="h-4 w-4 text-[#635BFF]" />
              <span>Recent AI Matches</span>
            </div>
            <Link to="/matches" className="inline-flex items-center gap-1 text-xs font-semibold text-[#635BFF]">
              View all <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {!user ? (
            <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-[#F8FAFC] p-6 text-center text-xs text-[#64748B]">
              Sign in or pick a demo role in the top bar to view personalized match scores and verification flows.
            </div>
          ) : matches.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-[#F8FAFC] p-6 text-center text-xs text-[#64748B]">
              No matches yet. Submit a report or click <strong>Seed Demo</strong>.
            </div>
          ) : (
            <div className="space-y-3">
              {matches.slice(0, 4).map((m) => (
                <Link
                  key={m.id}
                  to="/matches"
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3 transition hover:border-[#635BFF]/40"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-[#111827]">
                      {m.lost_item?.title} ↔ {m.found_item?.title}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-[#64748B]">{m.driver_explanation}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="rounded-md bg-[#16A34A]/10 px-2 py-0.5 text-xs font-bold text-[#16A34A]">
                      {Math.round(m.confidence_score * 100)}%
                    </span>
                    <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-semibold uppercase text-[#64748B] border border-[#E5E7EB]">
                      {m.status}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Agent Activity Summary */}
        <div className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-2xs lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#111827]">
              <Bot className="h-4 w-4 text-[#635BFF]" />
              <span>AI Agent Timeline</span>
            </div>
            <Link to="/ai-activity" className="inline-flex items-center gap-1 text-xs font-semibold text-[#635BFF]">
              Full log <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {decisions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-[#F8FAFC] p-6 text-center text-xs text-[#64748B]">
              No agent decisions recorded yet.
            </div>
          ) : (
            <div className="space-y-3">
              {decisions.slice(0, 5).map((d) => (
                <div key={d.id} className="flex items-start gap-2.5 border-l-2 border-[#635BFF]/30 pl-3">
                  <Activity className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#635BFF]" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="font-semibold text-[#111827]">{d.agent_name}</span>
                      <span className="rounded bg-[#F8FAFC] px-1.5 py-0.5 font-mono text-[10px] text-[#64748B] border border-[#E5E7EB]">
                        {d.decision}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-[#64748B]">{d.reasoning}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Reports */}
      <div className="rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-2xs">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#111827]">
            <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
            <span>Recent Reports</span>
          </div>
          <Link to="/discover" className="text-xs font-semibold text-[#635BFF]">
            Browse all
          </Link>
        </div>

        {items.length === 0 ? (
          <div className="text-xs text-[#64748B]">No reports submitted yet.</div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {items.slice(0, 6).map((item) => (
              <div key={item.id} className="flex items-center gap-3 rounded-xl border border-[#E5E7EB] p-3">
                {item.image_path ? (
                  <img src={item.image_path} alt={item.title} className="h-12 w-12 rounded-lg object-cover border border-[#E5E7EB]" />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-[#F8FAFC] text-[10px] text-[#64748B] border border-[#E5E7EB]">
                    No img
                  </div>
                )}
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-[#111827]">{item.title}</div>
                  <div className="mt-0.5 truncate text-[11px] text-[#64748B]">
                    {item.report_type.toUpperCase()} · {item.location}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
