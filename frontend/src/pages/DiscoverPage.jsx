import { useEffect, useState } from "react";
import { LayoutGrid, List, Search } from "lucide-react";
import { claimsApi, itemsApi } from "../api/services";
import DiscoverItemCard from "../components/discover/DiscoverItemCard";
import ItemDetailModal from "../components/discover/ItemDetailModal";
import { useAuth } from "../context/AuthContext";

/**
 * Searchable, filterable discovery catalog for lost and found reports.
 */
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
      let list = await itemsApi.list(params);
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
      await claimsApi.create(selectedItem.id, claimText.trim());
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

        <div className="flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-white p-1" role="group" aria-label="View layout">
          <button
            type="button"
            onClick={() => setViewMode("grid")}
            aria-label="Grid view"
            aria-pressed={viewMode === "grid"}
            className={`rounded-md p-1.5 ${viewMode === "grid" ? "bg-[#111827] text-white" : "text-[#64748B]"}`}
          >
            <LayoutGrid className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode("list")}
            aria-label="List view"
            aria-pressed={viewMode === "list"}
            className={`rounded-md p-1.5 ${viewMode === "list" ? "bg-[#111827] text-white" : "text-[#64748B]"}`}
          >
            <List className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#E5E7EB] bg-white p-3.5 shadow-2xs">
        <div className="flex rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-0.5" role="group" aria-label="Report type filter">
          {["all", "lost", "found"].map((t) => (
            <button
              type="button"
              key={t}
              onClick={() => setTypeFilter(t)}
              aria-pressed={typeFilter === t}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize transition ${
                typeFilter === t ? "bg-[#111827] text-white" : "text-[#64748B]"
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="relative flex-1 min-w-52">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#64748B]" aria-hidden="true" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && fetchItems()}
            aria-label="Search reported items"
            placeholder="Search by item name, brand, color, or location..."
            className="w-full rounded-lg border border-[#E5E7EB] py-2 pl-9 pr-3 text-xs focus:border-[#635BFF] focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by category"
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
          aria-label="Sort items"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2 text-xs text-[#111827]"
        >
          <option value="newest">Newest First</option>
          <option value="signal">Highest Signal</option>
        </select>

        <button
          type="button"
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
            <DiscoverItemCard
              key={item.id}
              item={item}
              viewMode={viewMode}
              onSelect={setSelectedItem}
            />
          ))}
        </div>
      )}

      <ItemDetailModal
        item={selectedItem}
        user={user}
        claimText={claimText}
        setClaimText={setClaimText}
        claiming={claiming}
        onClose={() => setSelectedItem(null)}
        onSubmitClaim={submitClaim}
      />
    </div>
  );
}
