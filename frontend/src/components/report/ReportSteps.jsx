import { Lock, MapPin, Sparkles, Upload, X } from "lucide-react";

export const CATEGORIES = [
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

export const LOCATIONS = [
  "Main Concourse",
  "Near Ticket Counter",
  "Central Library",
  "Library Reading Room",
  "Campus Canteen - Ground Floor",
  "Ramanujan Block - Reception",
  "Security Desk - Main Gate",
  "Parking Lot",
];

export function StepItemDetails({ form, updateField }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-[#111827]">Item Name *</label>
          <input
            value={form.title}
            onChange={(e) => updateField("title", e.target.value)}
            placeholder="e.g. Navy Blue Backpack / Silver Dell Laptop"
            className="w-full rounded-xl border border-[#E5E7EB] px-3.5 py-2 text-sm focus:border-[#635BFF] focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-[#111827]">Category</label>
          <select
            value={form.category}
            onChange={(e) => updateField("category", e.target.value)}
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
          value={form.description}
          onChange={(e) => updateField("description", e.target.value)}
          placeholder="Describe appearance, scratches, pockets, or contents..."
          className="w-full rounded-xl border border-[#E5E7EB] px-3.5 py-2 text-sm focus:border-[#635BFF] focus:outline-none"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <input
          value={form.brand}
          onChange={(e) => updateField("brand", e.target.value)}
          placeholder="Brand (e.g. Apple, Wildcraft)"
          className="rounded-xl border border-[#E5E7EB] px-3.5 py-2 text-sm"
        />
        <input
          value={form.color}
          onChange={(e) => updateField("color", e.target.value)}
          placeholder="Color (e.g. Black, Navy)"
          className="rounded-xl border border-[#E5E7EB] px-3.5 py-2 text-sm"
        />
        <input
          value={form.material}
          onChange={(e) => updateField("material", e.target.value)}
          placeholder="Material (e.g. Leather, Canvas)"
          className="rounded-xl border border-[#E5E7EB] px-3.5 py-2 text-sm"
        />
      </div>

      {form.reportType === "found" && (
        <div className="space-y-2.5 rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/5 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#111827]">
            <Lock className="h-4 w-4 text-[#F59E0B]" />
            <span>Private Distinguishing Characteristic (Vaulted for Zero-Leakage Verification)</span>
          </div>
          <input
            value={form.hiddenAttribute}
            onChange={(e) => updateField("hiddenAttribute", e.target.value)}
            placeholder="e.g. Blue airline baggage tag with initials R.S."
            className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs"
          />
          <input
            value={form.keyTerms}
            onChange={(e) => updateField("keyTerms", e.target.value)}
            placeholder="Optional comma-separated key terms (e.g. airline, baggage tag, r.s.)"
            className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs"
          />
        </div>
      )}
    </>
  );
}

export function StepPhotoUpload({ preview, analyzing, onFile, onClear, onAnalyze }) {
  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        onFile(e.dataTransfer.files?.[0]);
      }}
      className="rounded-2xl border-2 border-dashed border-[#E5E7EB] bg-[#F8FAFC] p-8 text-center"
    >
      {preview ? (
        <div className="space-y-4">
          <div className="relative mx-auto w-fit">
            <img src={preview} alt="Upload preview" className="h-52 rounded-xl border border-[#E5E7EB] object-cover" />
            <button
              type="button"
              onClick={onClear}
              className="absolute -right-2 -top-2 rounded-full bg-[#111827] p-1 text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <button
            type="button"
            onClick={onAnalyze}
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
            onChange={(e) => onFile(e.target.files?.[0])}
            className="hidden"
          />
        </label>
      )}
    </div>
  );
}

export function StepLocationTime({ form, updateField }) {
  const captureGps = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      updateField("latitude", Number(pos.coords.latitude.toFixed(6)));
      updateField("longitude", Number(pos.coords.longitude.toFixed(6)));
    });
  };

  return (
    <div className="space-y-3">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-[#111827]">Location *</label>
          <input
            list="recover-locations"
            value={form.location}
            onChange={(e) => updateField("location", e.target.value)}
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
            value={form.incidentAt}
            onChange={(e) => updateField("incidentAt", e.target.value)}
            className="w-full rounded-xl border border-[#E5E7EB] px-3.5 py-2 text-sm"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={captureGps}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-[#111827] hover:bg-slate-100"
        >
          <MapPin className="h-3.5 w-3.5 text-[#635BFF]" />
          Use Current GPS Coordinates (Optional)
        </button>
        {form.latitude && form.longitude && (
          <span className="text-[11px] text-[#16A34A] font-medium">
            GPS attached: {form.latitude}, {form.longitude}
          </span>
        )}
      </div>
    </div>
  );
}

export function StepReview({ form }) {
  return (
    <div className="space-y-3 text-xs">
      <h3 className="text-sm font-bold text-[#111827]">Review Your {form.reportType.toUpperCase()} Report</h3>
      <div className="grid gap-2 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 sm:grid-cols-2">
        <div><span className="text-[#64748B]">Title:</span> <strong>{form.title || "—"}</strong></div>
        <div><span className="text-[#64748B]">Category:</span> {form.category || "Auto-infer"}</div>
        <div><span className="text-[#64748B]">Brand / Color:</span> {form.brand || "—"} / {form.color || "—"}</div>
        <div><span className="text-[#64748B]">Location:</span> {form.location}</div>
        <div className="sm:col-span-2"><span className="text-[#64748B]">Description:</span> {form.description || "—"}</div>
        {form.reportType === "found" && form.hiddenAttribute && (
          <div className="font-medium text-[#F59E0B] sm:col-span-2">
            Vaulted verification detail attached (kept private).
          </div>
        )}
      </div>
    </div>
  );
}
