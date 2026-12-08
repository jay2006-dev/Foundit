import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, CheckCircle2, Lock, Sparkles, Upload, X } from "lucide-react";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";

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

export default function ReportWizardPage() {
  const { user, showToast } = useAuth();
  const [step, setStep] = useState(1);
  const [reportType, setReportType] = useState("lost");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [brand, setBrand] = useState("");
  const [color, setColor] = useState("");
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

  if (!user) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center shadow-2xs">
        <h2 className="text-base font-bold text-[#111827]">Authentication Required</h2>
        <p className="mt-1 text-xs text-[#64748B]">
          Sign in or select a quick demo role in the top bar before submitting a report.
        </p>
        <Link
          to="/login"
          className="mt-4 inline-block rounded-xl bg-[#635BFF] px-4 py-2 text-xs font-semibold text-white"
        >
          Sign In
        </Link>
      </div>
    );
  }

  const handleFile = (file) => {
    if (!file) return;
    setImageFile(file);
    setPreview(URL.createObjectURL(file));
  };

  const handleAnalyzePhoto = async () => {
    if (!imageFile) return;
    setAnalyzing(true);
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
        showToast("Attributes extracted from photo", "success");
      } else {
        showToast(data.message || "AI photo extraction unavailable", "info");
      }
    } catch (err) {
      showToast(err?.response?.data?.detail || "Photo analysis failed", "error");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSubmit = async () => {
    if (!title.trim() || !description.trim() || !location.trim()) {
      showToast("Title, description, and location are required", "error");
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("report_type", reportType);
      fd.append("title", title.trim());
      fd.append("description", description.trim());
      fd.append("location", location.trim());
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
      showToast("Report submitted & processed by AI agents", "success");
    } catch (err) {
      showToast(err?.response?.data?.detail || "Failed to submit report", "error");
    } finally {
      setSubmitting(false);
    }
  };

  if (result) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-[#E5E7EB] bg-white p-8 shadow-2xs">
        <div className="flex items-center gap-3 text-[#16A34A]">
          <CheckCircle2 className="h-6 w-6" />
          <h2 className="text-lg font-bold text-[#111827]">Report Logged &amp; Analyzed</h2>
        </div>

        <div className="mt-4 space-y-2 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 text-xs">
          <div>Trace ID: <code className="font-mono font-semibold">{result.trace_id}</code></div>
          <div>Completeness Score: <strong>{Math.round(result.item.completeness_score * 100)}%</strong></div>
          <div>Autonomous Matches Found: <strong>{result.matches_found}</strong></div>
          {result.auto_verified_matches?.length > 0 && (
            <div className="text-[#635BFF] font-semibold">
              Auto-verification initiated on Match #{result.auto_verified_matches.join(", #")}
            </div>
          )}
          {result.suggestion && <div className="text-[#F59E0B]">{result.suggestion}</div>}
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            to="/matches"
            className="rounded-xl bg-[#635BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5249F5]"
          >
            View Matches
          </Link>
          <Link
            to="/ai-activity"
            className="rounded-xl border border-[#E5E7EB] px-4 py-2 text-xs font-semibold text-[#111827]"
          >
            Inspect Agent Decisions
          </Link>
          <button
            onClick={() => {
              setResult(null);
              setStep(1);
              setTitle("");
              setDescription("");
              setImageFile(null);
              setPreview(null);
            }}
            className="rounded-xl border border-[#E5E7EB] px-4 py-2 text-xs font-semibold text-[#64748B]"
          >
            Report Another
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#111827]">Report Lost or Found Item</h1>
          <p className="text-xs text-[#64748B]">Step {step} of 4 · Backed by multi-agent multimodal matching</p>
        </div>
        <div className="flex rounded-xl border border-[#E5E7EB] bg-white p-1">
          {["lost", "found"].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setReportType(t)}
              className={`rounded-lg px-4 py-1.5 text-xs font-bold uppercase ${
                reportType === t
                  ? t === "lost"
                    ? "bg-[#DC2626] text-white"
                    : "bg-[#16A34A] text-white"
                  : "text-[#64748B]"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-4 gap-2">
        {["1. Item Details", "2. Photograph", "3. Location & Time", "4. Review"].map((label, idx) => {
          const active = step === idx + 1;
          const done = step > idx + 1;
          return (
            <button
              key={label}
              type="button"
              onClick={() => setStep(idx + 1)}
              className={`rounded-lg border px-3 py-2 text-left text-[11px] font-semibold transition ${
                active
                  ? "border-[#635BFF] bg-[#635BFF]/5 text-[#635BFF]"
                  : done
                  ? "border-[#16A34A]/30 bg-[#16A34A]/5 text-[#16A34A]"
                  : "border-[#E5E7EB] bg-white text-[#64748B]"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-2xs space-y-4">
        {step === 1 && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#111827]">Item Name *</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Navy Blue Backpack / Silver Dell Laptop"
                  className="w-full rounded-xl border border-[#E5E7EB] px-3.5 py-2 text-sm focus:border-[#635BFF] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#111827]">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2 text-sm"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c || "Auto-infer via ReportAnalysisAgent"}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#111827]">Description *</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe appearance, scratches, pockets, or contents..."
                className="w-full rounded-xl border border-[#E5E7EB] px-3.5 py-2 text-sm focus:border-[#635BFF] focus:outline-none"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <input
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="Brand (e.g. Apple, Wildcraft)"
                className="rounded-xl border border-[#E5E7EB] px-3.5 py-2 text-sm"
              />
              <input
                value={color}
                onChange={(e) => setColor(e.target.value)}
                placeholder="Color (e.g. Black, Navy)"
                className="rounded-xl border border-[#E5E7EB] px-3.5 py-2 text-sm"
              />
              <input
                value={material}
                onChange={(e) => setMaterial(e.target.value)}
                placeholder="Material (e.g. Leather, Canvas)"
                className="rounded-xl border border-[#E5E7EB] px-3.5 py-2 text-sm"
              />
            </div>

            {reportType === "found" && (
              <div className="rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/5 p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#111827]">
                  <Lock className="h-4 w-4 text-[#F59E0B]" />
                  <span>Private Distinguishing Characteristic (Vaulted for Zero-Leakage Verification)</span>
                </div>
                <input
                  value={hiddenAttribute}
                  onChange={(e) => setHiddenAttribute(e.target.value)}
                  placeholder="e.g. Blue airline baggage tag with initials R.S."
                  className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs"
                />
                <input
                  value={keyTerms}
                  onChange={(e) => setKeyTerms(e.target.value)}
                  placeholder="Optional comma-separated key terms (e.g. airline, baggage tag, r.s.)"
                  className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs"
                />
              </div>
            )}
          </>
        )}

        {step === 2 && (
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleFile(e.dataTransfer.files?.[0]);
            }}
            className="rounded-2xl border-2 border-dashed border-[#E5E7EB] bg-[#F8FAFC] p-8 text-center"
          >
            {preview ? (
              <div className="space-y-4">
                <div className="relative mx-auto w-fit">
                  <img src={preview} alt="Upload preview" className="h-52 rounded-xl object-cover border border-[#E5E7EB]" />
                  <button
                    type="button"
                    onClick={() => {
                      setImageFile(null);
                      setPreview(null);
                    }}
                    className="absolute -right-2 -top-2 rounded-full bg-[#111827] p-1 text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleAnalyzePhoto}
                  disabled={analyzing}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#635BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5249F5] disabled:opacity-50"
                >
                  <Sparkles className="h-4 w-4" />
                  {analyzing ? "Extracting Attributes..." : "AI Auto-Fill Details from Photo"}
                </button>
              </div>
            ) : (
              <label className="flex cursor-pointer flex-col items-center gap-2">
                <Upload className="h-8 w-8 text-[#635BFF]" />
                <span className="text-sm font-semibold text-[#111827]">Drag &amp; drop a photo or click to browse</span>
                <span className="text-xs text-[#64748B]">
                  Optional — dynamic weight renormalization handles reports without photos.
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleFile(e.target.files?.[0])}
                  className="hidden"
                />
              </label>
            )}
          </div>
        )}

        {step === 3 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#111827]">Location *</label>
              <input
                list="recover-locations"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full rounded-xl border border-[#E5E7EB] px-3.5 py-2 text-sm"
              />
              <datalist id="recover-locations">
                {LOCATIONS.map((loc) => (
                  <option key={loc} value={loc} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#111827]">Date &amp; Time</label>
              <input
                type="datetime-local"
                value={incidentAt}
                onChange={(e) => setIncidentAt(e.target.value)}
                className="w-full rounded-xl border border-[#E5E7EB] px-3.5 py-2 text-sm"
              />
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-3 text-xs">
            <h3 className="text-sm font-bold text-[#111827]">Review Your {reportType.toUpperCase()} Report</h3>
            <div className="grid gap-2 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 sm:grid-cols-2">
              <div><span className="text-[#64748B]">Title:</span> <strong>{title || "—"}</strong></div>
              <div><span className="text-[#64748B]">Category:</span> {category || "Auto-infer"}</div>
              <div><span className="text-[#64748B]">Brand / Color:</span> {brand || "—"} / {color || "—"}</div>
              <div><span className="text-[#64748B]">Location:</span> {location}</div>
              <div className="sm:col-span-2"><span className="text-[#64748B]">Description:</span> {description || "—"}</div>
              {reportType === "found" && hiddenAttribute && (
                <div className="sm:col-span-2 text-[#F59E0B] font-medium">
                  Vaulted verification detail attached (kept private).
                </div>
              )}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-[#E5E7EB] pt-4">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => s - 1)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] px-4 py-2 text-xs font-semibold text-[#111827] disabled:opacity-40"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </button>

          {step < 4 ? (
            <button
              type="button"
              onClick={() => {
                if (step === 1 && (!title.trim() || !description.trim())) {
                  showToast("Please enter an item name and description first", "error");
                  return;
                }
                if (step === 3 && !location.trim()) {
                  showToast("Please enter a location", "error");
                  return;
                }
                setStep((s) => s + 1);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#635BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5249F5]"
            >
              Next <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmit}
              className="rounded-xl bg-[#16A34A] px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {submitting ? "Submitting to AI Agents..." : "Submit Report"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
