import { useState } from "react";
import { Search, Sparkles } from "lucide-react";
import api from "../api/client";

export default function AISearchPage() {
  const [query, setQuery] = useState("");
  const [reportType, setReportType] = useState("found");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    try {
      const { data } = await api.post("/chat/query", { query: query.trim(), report_type: reportType });
      setResult(data);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-2xs">
        <div className="flex items-center gap-2 text-sm font-bold text-[#111827]">
          <Sparkles className="h-5 w-5 text-[#635BFF]" />
          <span>AI Recovery Assistant</span>
        </div>
        <p className="mt-1 text-xs text-[#64748B]">
          Describe what you lost or found in natural language (e.g., &ldquo;I lost my grey Dell laptop near the library&rdquo;).
        </p>

        <form onSubmit={handleSearch} className="mt-4 flex flex-wrap gap-2">
          <select
            aria-label="Search report type"
            value={reportType}
            onChange={(e) => setReportType(e.target.value)}
            className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#111827]"
          >
            <option value="found">Search Found Items</option>
            <option value="lost">Search Lost Reports</option>
          </select>
          <input
            aria-label="Describe lost or found item"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Describe item, color, brand, and location..."
            className="flex-1 min-w-56 rounded-xl border border-[#E5E7EB] px-3.5 py-2 text-xs focus:border-[#635BFF] focus:outline-none"
          />
          <button
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#635BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5249F5]"
          >
            <Search className="h-4 w-4" />
            {loading ? "Searching..." : "Ask AI"}
          </button>
        </form>
      </div>

      {result && (
        <div className="space-y-3 rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-2xs">
          <div className="rounded-xl bg-[#635BFF]/10 p-3.5 text-xs font-medium text-[#111827]">
            {result.reply}
          </div>

          <div className="space-y-3">
            {result.results?.map((r) => (
              <div
                key={r.item.id}
                className="flex flex-col gap-3 rounded-xl border border-[#E5E7EB] p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3">
                  {r.item.image_path ? (
                    <img src={r.item.image_path} alt={r.item.title} className="h-14 w-14 rounded-lg object-cover border border-[#E5E7EB]" />
                  ) : (
                    <div className="flex h-14 w-14 items-center justify-center rounded-lg bg-[#F8FAFC] text-[10px] text-[#64748B] border border-[#E5E7EB]">
                      No Photo
                    </div>
                  )}
                  <div>
                    <div className="text-sm font-semibold text-[#111827]">{r.item.title}</div>
                    <div className="text-xs text-[#64748B]">{r.item.description}</div>
                    <div className="mt-1 text-[11px] text-[#64748B]">
                      {r.item.location} · {r.driver_explanation}
                    </div>
                  </div>
                </div>
                <span className="self-start rounded-lg bg-[#16A34A] px-2.5 py-1 text-xs font-bold text-white">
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
