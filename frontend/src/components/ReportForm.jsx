import { useState } from "react";
import { Lock, Sparkles, Upload } from "lucide-react";
import api from "../api/client";

const CATEGORIES = [
  "",
  "Electronics",
  "Wallet / Money",
  "ID / Cards",
  "Keys",
  "Bags",
  "Water Bottles",
  "Clothing / Accessories",
  "Books / Stationery",
  "Documents",
  "Other",
];

const LOCATIONS = [
  "Main Concourse",
  "Near Ticket Counter",
  "Central Library",
  "Library Reading Room",
  "Campus Canteen - Ground Floor",
  "Ramanujan Block - Reception",
  "Security Desk - Main Gate",
  "Parking Lot",
];

export default function ReportForm({ user, onCreated }) {
  const [reportType, setReportType] = useState("lost");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [color, setColor] = useState("");
  const [brand, setBrand] = useState("");
  const [material, setMaterial] = useState("");
  const [location, setLocation] = useState(LOCATIONS[0]);
  const [incidentAt, setIncidentAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [hiddenAttribute, setHiddenAttribute] = useState("");
  const [keyTerms, setKeyTerms] = useState("");
  const [imageFile, setImageFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Sign in to report a lost or found item</h2>
        <p className="mt-2 text-sm text-slate-600">
          Use the quick role switcher in the top bar (<strong>Owner</strong> or <strong>Finder</strong>) or sign in to submit a report.
        </p>
      </div>
    );
  }

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    setPreview(URL.createObjectURL(file));
  };

  const handleAnalyzePhoto = async () => {
    if (!imageFile) return;
    setAnalyzing(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("image", imageFile);
      const { data } = await api.post("/items/analyze-image", fd);
      if (data.success && data.data) {
        if (data.data.suggested_title && !title) setTitle(data.data.suggested_title);
        if (data.data.category) setCategory(data.data.category);
        if (data.data.color) setColor(data.data.color);
        if (data.data.brand) setBrand(data.data.brand);
        if (data.data.material) setMaterial(data.data.material);
        if (data.data.description && !description) setDescription(data.data.description);
      } else {
        setError(data.message || "AI photo auto-fill unavailable.");
      }
    } catch (err) {
      setError(err?.response?.data?.detail || "Photo analysis failed.");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setResult(null);
    try {
      const fd = new FormData();
      fd.append("report_type", reportType);
      fd.append("title", title);
      fd.append("description", description);
      fd.append("location", location);
      if (category) fd.append("category", category);
      if (color) fd.append("color", color);
      if (brand) fd.append("brand", brand);
      if (material) fd.append("material", material);
      if (incidentAt) fd.append("incident_at", new Date(incidentAt).toISOString());
      if (reportType === "found" && hiddenAttribute) fd.append("hidden_attribute", hiddenAttribute);
      if (reportType === "found" && keyTerms) fd.append("key_terms", keyTerms);
      if (imageFile) fd.append("image", imageFile);

      const { data } = await api.post("/items", fd);
      setResult(data);
      setTitle("");
      setDescription("");
      setColor("");
      setBrand("");
      setMaterial("");
      setHiddenAttribute("");
      setKeyTerms("");
      setImageFile(null);
      setPreview(null);
      if (onCreated) onCreated(data);
    } catch (err) {
      setError(err?.response?.data?.detail || "Failed to submit report.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Report Lost or Found Item</h2>
          <p className="text-xs text-slate-500">
            Submitting triggers the LangGraph workflow: ReportAnalysisAgent → MatchingAgent → VerificationAgent → NotificationAgent
          </p>
        </div>

        <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-1">
          {["lost", "found"].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setReportType(t)}
              className={`rounded-lg px-4 py-1.5 text-xs font-bold uppercase transition ${
                reportType === t
                  ? t === "lost"
                    ? "bg-rose-600 text-white"
                    : "bg-emerald-600 text-white"
                  : "text-slate-600"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      {result && (
        <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
          <div className="font-bold">
            Report #{result.item.id} logged (Trace: <code className="font-mono">{result.trace_id}</code>)
          </div>
          <div className="mt-1">
            Completeness: <strong>{Math.round(result.item.completeness_score * 100)}%</strong> ·{" "}
            Autonomous matches found: <strong>{result.matches_found}</strong>
            {result.auto_verified_matches?.length > 0 && (
              <span> · Auto-verification started on match #{result.auto_verified_matches.join(", #")}</span>
            )}
          </div>
          {result.suggestion && <div className="mt-1 text-amber-800">{result.suggestion}</div>}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
              <Upload className="h-4 w-4 text-indigo-600" />
              <span>{imageFile ? imageFile.name : "Upload item photo (optional — dynamic weight renormalization handles missing photos)"}</span>
              <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
            </label>
            {imageFile && (
              <button
                type="button"
                onClick={handleAnalyzePhoto}
                disabled={analyzing}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {analyzing ? "Extracting..." : "AI Auto-Fill from Photo"}
              </button>
            )}
          </div>
          {preview && (
            <img src={preview} alt="Preview" className="mt-3 h-36 rounded-xl border border-slate-200 object-cover" />
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Item Title *</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Black Leather Wallet / Navy Backpack"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Category (leave blank for AI inference)</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c || "Auto-infer via ReportAnalysisAgent"}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Description *</label>
          <textarea
            required
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe appearance, scratches, pockets, or contents..."
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Color</label>
            <input
              value={color}
              onChange={(e) => setColor(e.target.value)}
              placeholder="e.g. Navy, Silver"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Brand</label>
            <input
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder="e.g. Dell, Wildcraft"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Material</label>
            <input
              value={material}
              onChange={(e) => setMaterial(e.target.value)}
              placeholder="e.g. Canvas, Leather"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Location *</label>
            <input
              required
              list="campus-locations"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
            <datalist id="campus-locations">
              {LOCATIONS.map((loc) => (
                <option key={loc} value={loc} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Incident Date &amp; Time</label>
            <input
              type="datetime-local"
              value={incidentAt}
              onChange={(e) => setIncidentAt(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        {reportType === "found" && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
              <Lock className="h-4 w-4" />
              <span>TRACE Zero-Leakage Vaulted Detail (Never shown publicly)</span>
            </div>
            <input
              value={hiddenAttribute}
              onChange={(e) => setHiddenAttribute(e.target.value)}
              placeholder="Private identifying detail (e.g. Blue airline baggage tag with initials R.S.)"
              className="w-full rounded-xl border border-amber-200 bg-white px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
            />
            <input
              value={keyTerms}
              onChange={(e) => setKeyTerms(e.target.value)}
              placeholder="Optional comma-separated key terms (e.g. airline, baggage tag, r.s.)"
              className="w-full rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs focus:border-amber-500 focus:outline-none"
            />
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
        >
          {submitting ? "Running Multi-Agent Pipeline..." : `Submit ${reportType.toUpperCase()} Report`}
        </button>
      </form>
    </div>
  );
}
