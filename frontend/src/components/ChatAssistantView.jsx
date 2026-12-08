import { useState } from "react";
import { Search, Sparkles } from "lucide-react";
import api from "../api/client";

export default function ChatAssistantView() {
  const [query, setQuery] = useState("");
  const [reportType, setReportType] = useState("found");
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState(null);

  const runSearch = async (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    try {
      const { data } = await api.post("/chat/query", { query, report_type: reportType });
      setResponse(data);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <Sparkles className="h-5 w-5 text-indigo-600" />
          <span>Natural-Language Lost &amp; Found Assistant</span>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Describe what you lost or found in plain English (e.g., &ldquo;I lost my grey Dell laptop near the library today&rdquo;).
        </p>

        <form onSubmit={runSearch} className="mt-4 flex flex-wrap gap-2">
          <select
            value={reportType}
            onChange={(e) => setReportType(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700"
          >
            <option value="found">Search Found Items</option>
            <option value="lost">Search Lost Reports</option>
          </select>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Describe your item, color, brand, and where you lost it..."
            className="flex-1 min-w-56 rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
          <button
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            <Search className="h-4 w-4" />
            {loading ? "Searching..." : "Search"}
          </button>
        </form>
      </div>

      {response && (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="rounded-xl bg-indigo-50 p-3.5 text-sm font-medium text-indigo-950">
            {response.reply}
          </div>

          <div className="space-y-3">
            {response.results.map((r) => (
              <div
                key={r.item.id}
                className="flex flex-col gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3">
                  {r.item.image_path ? (
                    <img src={r.item.image_path} alt={r.item.title} className="h-14 w-14 rounded-lg object-cover border" />
                  ) : (
                    <div className="flex h-14 w-14 items-center justify-center rounded-lg bg-slate-100 text-[10px] text-slate-400">
                      No Photo
                    </div>
                  )}
                  <div>
                    <div className="text-sm font-bold text-slate-900">{r.item.title}</div>
                    <div className="text-xs text-slate-600">{r.item.description}</div>
                    <div className="mt-1 text-[11px] text-slate-500">
                      {r.item.location} · {r.driver_explanation}
                    </div>
                  </div>
                </div>
                <span className="self-start rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white">
                  {Math.round(r.confidence_score * 100)}% Match
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
