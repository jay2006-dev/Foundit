import { useEffect, useState } from "react";
import { Bot, RefreshCw } from "lucide-react";
import api from "../api/client";

const AGENT_COLORS = {
  ReportAnalysisAgent: "bg-sky-100 text-sky-800 border-sky-200",
  MatchingAgent: "bg-indigo-100 text-indigo-800 border-indigo-200",
  VerificationAgent: "bg-amber-100 text-amber-800 border-amber-200",
  NotificationAgent: "bg-emerald-100 text-emerald-800 border-emerald-200",
  Agent: "bg-slate-100 text-slate-800 border-slate-200",
};

export default function AgentActivityView({ refreshKey }) {
  const [logs, setLogs] = useState([]);
  const [filter, setFilter] = useState("");
  const [loading, setLoading] = useState(false);

  const loadLogs = async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/agents/activity", {
        params: filter ? { agent_name: filter } : {},
      });
      setLogs(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, [filter, refreshKey]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2.5">
          <Bot className="h-5 w-5 text-indigo-600" />
          <div>
            <h2 className="text-sm font-bold text-slate-900">LangGraph Multi-Agent Decision Log</h2>
            <p className="text-xs text-slate-500">
              Every autonomous branch decision, confidence score, and reasoning persisted to <code>agent_decisions</code>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {["", "ReportAnalysisAgent", "MatchingAgent", "VerificationAgent", "NotificationAgent"].map((name) => (
            <button
              key={name || "all"}
              onClick={() => setFilter(name)}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                filter === name
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
              }`}
            >
              {name || "All Agents"}
            </button>
          ))}
          <button
            onClick={loadLogs}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      <div className="space-y-2.5">
        {logs.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
            No agent decisions logged yet. Click <strong>Seed Demo</strong> or submit an item report.
          </div>
        ) : (
          logs.map((d) => (
            <div key={d.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                      AGENT_COLORS[d.agent_name] || AGENT_COLORS.Agent
                    }`}
                  >
                    {d.agent_name}
                  </span>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-800">
                    {d.decision}
                  </span>
                  {d.confidence !== null && d.confidence !== undefined && (
                    <span className="text-[11px] font-semibold text-indigo-700">
                      conf: {Math.round(d.confidence * 100)}%
                    </span>
                  )}
                </div>
                <span className="font-mono text-[10px] text-slate-400">
                  {d.trace_id} · {new Date(d.created_at).toLocaleTimeString()}
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-700">{d.reasoning}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
