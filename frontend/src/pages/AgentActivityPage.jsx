import { useEffect, useState } from "react";
import { Activity, Bot, RefreshCw } from "lucide-react";
import api from "../api/client";

const AGENT_BADGES = {
  ReportAnalysisAgent: "bg-sky-50 text-sky-700 border-sky-200",
  MatchingAgent: "bg-[#635BFF]/10 text-[#635BFF] border-[#635BFF]/20",
  VerificationAgent: "bg-[#F59E0B]/10 text-[#F59E0B] border-[#F59E0B]/20",
  NotificationAgent: "bg-[#16A34A]/10 text-[#16A34A] border-[#16A34A]/20",
  Agent: "bg-slate-100 text-slate-700 border-[#E5E7EB]",
};

export default function AgentActivityPage() {
  const [logs, setLogs] = useState([]);
  const [filter, setFilter] = useState("");
  const [loading, setLoading] = useState(true);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/agents/activity", {
        params: filter ? { agent_name: filter } : {},
      });
      setLogs(Array.isArray(data) ? data : []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [filter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#111827]">AI Agent Activity</h1>
          <p className="text-xs text-[#64748B]">
            Real autonomous execution logs, branch decisions, confidence scores, and reasoning from <code>agent_decisions</code>.
          </p>
        </div>

        <button
          onClick={fetchLogs}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2 text-xs font-semibold text-[#111827] hover:bg-slate-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      {/* Agent Filters */}
      <div className="flex flex-wrap gap-2">
        {["", "ReportAnalysisAgent", "MatchingAgent", "VerificationAgent", "NotificationAgent"].map((name) => (
          <button
            key={name || "all"}
            onClick={() => setFilter(name)}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
              filter === name
                ? "bg-[#111827] text-white"
                : "border border-[#E5E7EB] bg-white text-[#64748B] hover:text-[#111827]"
            }`}
          >
            {name || "All Agents"}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl border border-[#E5E7EB] bg-white" />
          ))}
        </div>
      ) : logs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E5E7EB] bg-white p-10 text-center text-xs text-[#64748B]">
          No agent execution events recorded yet. Submit a report or click <strong>Seed Demo</strong>.
        </div>
      ) : (
        <div className="space-y-3">
          {logs.map((d) => (
            <div key={d.id} className="rounded-xl border border-[#E5E7EB] bg-white p-4 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Bot className="h-4 w-4 text-[#635BFF]" />
                  <span className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${AGENT_BADGES[d.agent_name] || AGENT_BADGES.Agent}`}>
                    {d.agent_name}
                  </span>
                  <span className="rounded-md bg-[#F8FAFC] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#111827] border border-[#E5E7EB]">
                    {d.decision}
                  </span>
                  {d.confidence !== null && d.confidence !== undefined && (
                    <span className="text-[11px] font-semibold text-[#635BFF]">
                      Confidence: {Math.round(d.confidence * 100)}%
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 font-mono text-[10px] text-[#64748B]">
                  <Activity className="h-3 w-3" />
                  <span>{d.trace_id}</span>
                  <span>·</span>
                  <span>{new Date(d.created_at).toLocaleString()}</span>
                </div>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#64748B]">{d.reasoning}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
