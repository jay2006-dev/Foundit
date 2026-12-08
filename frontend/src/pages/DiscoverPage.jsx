import { useEffect, useState } from "react";
import { LayoutGrid, List, Lock, MapPin, Search, ShieldCheck, X } from "lucide-react";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function DiscoverPage({ mineOnly = false }) {
  const { user, showToast } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState("grid");
  const [typeFilter, setTypeFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("newest");
  const [selectedItem, setSelectedItem] = useState(null);
  const [claimText, setClaimText] = useState("");
  const [claiming, setClaiming] = useState(false);

  const fetchItems = async () => {
    if (mineOnly && !user) {
      setItems([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const params = {};
      if (typeFilter !== "all") params.report_type = typeFilter;
      if (categoryFilter) params.category = categoryFilter;
      if (search.trim()) params.search = search.trim();
      if (mineOnly) params.mine = true;
      const { data } = await api.get("/items", { params });
      let list = Array.isArray(data) ? data : [];
      if (sortBy === "signal") {
        list = [...list].sort((a, b) => b.completeness_score - a.completeness_score);
      }
      setItems(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItems();
  }, [typeFilter, categoryFilter, sortBy, mineOnly, user?.id]);

  const categories = Array.from(new Set(items.map((i) => i.category).filter(Boolean)));

  const submitClaim = async (e) => {
    e.preventDefault();
    if (!selectedItem || !claimText.trim()) return;
    setClaiming(true);
    try {
      await api.post("/claims", {
        target_item_id: selectedItem.id,
        message: claimText.trim(),
      });
      showToast("Ownership claim submitted to reporter", "success");
      setClaimText("");
      setSelectedItem(null);
    } catch (err) {
      showToast(err?.response?.data?.detail || "Could not submit claim", "error");
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#111827]">
            {mineOnly ? "My Reports" : "Discover Items"}
          </h1>
          <p className="text-xs text-[#64748B]">
            {mineOnly
              ? "Lost and found reports submitted from your account."
              : "Browse verified lost and found reports with image-first discovery."}
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white p-1">
          <button
            onClick={() => setViewMode("grid")}
            className={`rounded-md p-1.5 ${viewMode === "grid" ? "bg-[#111827] text-white" : "text-[#64748B]"}`}
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
          <button
            onClick={() => setViewMode("list")}
            className={`rounded-md p-1.5 ${viewMode === "list" ? "bg-[#111827] text-white" : "text-[#64748B]"}`}
          >
            <List className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#E5E7EB] bg-white p-3.5 shadow-2xs">
        <div className="flex rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-0.5">
          {["all", "lost", "found"].map((t) => (
            <button
              key={t}
              onClick={() => setTypeFilter(t)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize transition ${
                typeFilter === t ? "bg-[#111827] text-white" : "text-[#64748B]"
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="relative flex-1 min-w-52">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#64748B]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && fetchItems()}
            placeholder="Search by item name, brand, color, or location..."
            className="w-full rounded-lg border border-[#E5E7EB] py-2 pl-9 pr-3 text-xs focus:border-[#635BFF] focus:outline-none"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-[#111827]"
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-[#111827]"
        >
          <option value="newest">Newest First</option>
          <option value="signal">Highest Signal</option>
        </select>

        <button
          onClick={fetchItems}
          className="rounded-lg bg-[#635BFF] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#5249F5]"
        >
          Apply
        </button>
      </div>

      {/* Items Display */}
      {mineOnly && !user ? (
        <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-white p-12 text-center">
          <p className="text-sm font-semibold text-[#111827]">Sign in to view your reports</p>
          <p className="mt-1 text-xs text-[#64748B]">Select a demo role in the top bar or sign in to manage your items.</p>
        </div>
      ) : loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-64 animate-pulse rounded-xl border border-[#E5E7EB] bg-white" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-white p-12 text-center">
          <p className="text-sm font-semibold text-[#111827]">No items match these filters</p>
          <p className="mt-1 text-xs text-[#64748B]">Try clearing your search or click Seed Demo in the header.</p>
        </div>
      ) : (
        <div className={viewMode === "grid" ? "grid gap-4 sm:grid-cols-2 lg:grid-cols-3" : "space-y-3"}>
          {items.map((item) => (
            <div
              key={item.id}
              onClick={() => setSelectedItem(item)}
              className={`cursor-pointer rounded-xl border border-[#E5E7EB] bg-white p-4 shadow-2xs transition hover:border-[#635BFF]/50 ${
                viewMode === "list" ? "flex items-center gap-4" : "flex flex-col justify-between"
              }`}
            >
              <div className={viewMode === "list" ? "flex flex-1 items-center gap-4" : ""}>
                {item.image_path ? (
                  <img
                    src={item.image_path}
                    alt={item.title}
                    className={
                      viewMode === "list"
                        ? "h-20 w-20 shrink-0 rounded-lg object-cover border border-[#E5E7EB]"
                        : "h-44 w-full rounded-lg object-cover border border-[#E5E7EB]"
                    }
                  />
                ) : (
                  <div
                    className={`flex items-center justify-center rounded-lg border border-dashed border-[#E5E7EB] bg-[#F8FAFC] text-xs text-[#64748B] ${
                      viewMode === "list" ? "h-20 w-20 shrink-0" : "h-44 w-full"
                    }`}
                  >
                    No Photo
                  </div>
                )}

                <div className={viewMode === "list" ? "min-w-0 flex-1" : "mt-3"}>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        item.report_type === "lost"
                          ? "bg-[#DC2626]/10 text-[#DC2626]"
                          : "bg-[#16A34A]/10 text-[#16A34A]"
                      }`}
                    >
                      {item.report_type}
                    </span>
                    <span className="text-[11px] font-medium text-[#64748B] uppercase">{item.status}</span>
                  </div>

                  <h3 className="mt-2 truncate text-sm font-semibold text-[#111827]">{item.title}</h3>
                  <p className="mt-1 line-clamp-2 text-xs text-[#64748B]">{item.description}</p>

                  <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-[#64748B]">
                    <span className="inline-flex items-center gap-1 rounded bg-[#F8FAFC] px-2 py-0.5 border border-[#E5E7EB]">
                      <MapPin className="h-3 w-3" /> {item.location}
                    </span>
                    {item.category && (
                      <span className="rounded bg-[#F8FAFC] px-2 py-0.5 border border-[#E5E7EB]">
                        {item.category}
                      </span>
                    )}
                    {item.has_hidden_attribute && (
                      <span className="inline-flex items-center gap-1 rounded bg-[#F59E0B]/10 px-2 py-0.5 text-[#F59E0B]">
                        <Lock className="h-3 w-3" /> Vaulted
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Detail & Claim Modal */}
      {selectedItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-2xs">
          <div className="w-full max-w-lg rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-[#E5E7EB] pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase text-[#635BFF]">
                  {selectedItem.report_type} · {selectedItem.category || "Uncategorized"}
                </span>
                <h2 className="text-base font-bold text-[#111827]">{selectedItem.title}</h2>
              </div>
              <button onClick={() => setSelectedItem(null)} className="text-[#64748B] hover:text-[#111827]">
                <X className="h-5 w-5" />
              </button>
            </div>

            {selectedItem.image_path && (
              <img
                src={selectedItem.image_path}
                alt={selectedItem.title}
                className="mt-4 h-48 w-full rounded-xl object-cover border border-[#E5E7EB]"
              />
            )}

            <p className="mt-3 text-xs leading-relaxed text-[#64748B]">{selectedItem.description}</p>

            <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-[#F8FAFC] p-3 text-xs border border-[#E5E7EB]">
              <div><span className="text-[#64748B]">Location:</span> {selectedItem.location}</div>
              <div><span className="text-[#64748B]">Color:</span> {selectedItem.color || "—"}</div>
              <div><span className="text-[#64748B]">Brand:</span> {selectedItem.brand || "—"}</div>
              <div><span className="text-[#64748B]">Signal:</span> {Math.round(selectedItem.completeness_score * 100)}%</div>
            </div>

            {user && user.id !== selectedItem.user_id && selectedItem.status !== "returned" && (
              <form onSubmit={submitClaim} className="mt-4 space-y-3 border-t border-[#E5E7EB] pt-4">
                <label className="block text-xs font-semibold text-[#111827]">
                  Submit Direct Ownership Claim
                </label>
                <textarea
                  required
                  rows={3}
                  value={claimText}
                  onChange={(e) => setClaimText(e.target.value)}
                  placeholder="Describe unique marks, stickers, serial numbers, or contents..."
                  className="w-full rounded-xl border border-[#E5E7EB] p-3 text-xs focus:border-[#635BFF] focus:outline-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedItem(null)}
                    className="rounded-lg border border-[#E5E7EB] px-3.5 py-2 text-xs font-semibold text-[#111827]"
                  >
                    Close
                  </button>
                  <button
                    disabled={claiming}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#635BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5249F5] disabled:opacity-50"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {claiming ? "Submitting..." : "Submit Claim"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
