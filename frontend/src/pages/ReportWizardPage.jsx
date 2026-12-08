import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, CheckCircle2 } from "lucide-react";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";
import {
  LOCATIONS,
  StepItemDetails,
  StepLocationTime,
  StepPhotoUpload,
  StepReview,
} from "../components/report/ReportSteps";

const initialForm = () => ({
  reportType: "lost",
  title: "",
  category: "",
  description: "",
  brand: "",
  color: "",
  material: "",
  location: LOCATIONS[0],
  latitude: null,
  longitude: null,
  incidentAt: new Date().toISOString().slice(0, 16),
  hiddenAttribute: "",
  keyTerms: "",
});

export default function ReportWizardPage() {
  const { user, showToast } = useAuth();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(initialForm);
  const [imageFile, setImageFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);

  const updateField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  if (!user) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center shadow-2xs">
        <h2 className="text-base font-bold text-[#111827]">Authentication Required</h2>
        <p className="mt-1 text-xs text-[#64748B]">
          Sign in or select a quick demo role in the top bar before submitting a report.
        </p>
        <Link to="/login" className="mt-4 inline-block rounded-xl bg-[#635BFF] px-4 py-2 text-xs font-semibold text-white">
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
        setForm((prev) => ({
          ...prev,
          title: prev.title || data.data.suggested_title || "",
          category: data.data.category || prev.category,
          color: data.data.color || prev.color,
          brand: data.data.brand || prev.brand,
          material: data.data.material || prev.material,
          description: prev.description || data.data.description || "",
        }));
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
    if (!form.title.trim() || !form.description.trim() || !form.location.trim()) {
      showToast("Title, description, and location are required", "error");
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("report_type", form.reportType);
      fd.append("title", form.title.trim());
      fd.append("description", form.description.trim());
      fd.append("location", form.location.trim());
      if (form.latitude !== null && form.longitude !== null) {
        fd.append("latitude", String(form.latitude));
        fd.append("longitude", String(form.longitude));
      }
      if (form.category) fd.append("category", form.category);
      if (form.color) fd.append("color", form.color);
      if (form.brand) fd.append("brand", form.brand);
      if (form.material) fd.append("material", form.material);
      if (form.incidentAt) fd.append("incident_at", new Date(form.incidentAt).toISOString());
      if (form.reportType === "found" && form.hiddenAttribute) fd.append("hidden_attribute", form.hiddenAttribute);
      if (form.reportType === "found" && form.keyTerms) fd.append("key_terms", form.keyTerms);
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
            <div className="font-semibold text-[#635BFF]">
              Auto-verification initiated on Match #{result.auto_verified_matches.join(", #")}
            </div>
          )}
          {result.suggestion && <div className="text-[#F59E0B]">{result.suggestion}</div>}
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link to="/matches" className="rounded-xl bg-[#635BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5249F5]">
            View Matches
          </Link>
          <Link to="/ai-activity" className="rounded-xl border border-[#E5E7EB] px-4 py-2 text-xs font-semibold text-[#111827]">
            Inspect Agent Decisions
          </Link>
          <button
            onClick={() => {
              setResult(null);
              setStep(1);
              setForm(initialForm());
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
              onClick={() => updateField("reportType", t)}
              className={`rounded-lg px-4 py-1.5 text-xs font-bold uppercase ${
                form.reportType === t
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

      <div className="grid grid-cols-4 gap-2">
        {["1. Item Details", "2. Photograph", "3. Location & Time", "4. Review"].map((label, idx) => (
          <button
            key={label}
            type="button"
            onClick={() => setStep(idx + 1)}
            className={`rounded-lg border px-3 py-2 text-left text-[11px] font-semibold transition ${
              step === idx + 1
                ? "border-[#635BFF] bg-[#635BFF]/5 text-[#635BFF]"
                : step > idx + 1
                ? "border-[#16A34A]/30 bg-[#16A34A]/5 text-[#16A34A]"
                : "border-[#E5E7EB] bg-white text-[#64748B]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-2xs">
        {step === 1 && <StepItemDetails form={form} updateField={updateField} />}
        {step === 2 && (
          <StepPhotoUpload
            preview={preview}
            analyzing={analyzing}
            onFile={handleFile}
            onClear={() => {
              setImageFile(null);
              setPreview(null);
            }}
            onAnalyze={handleAnalyzePhoto}
          />
        )}
        {step === 3 && <StepLocationTime form={form} updateField={updateField} />}
        {step === 4 && <StepReview form={form} />}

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
                if (step === 1 && (!form.title.trim() || !form.description.trim())) {
                  showToast("Please enter an item name and description first", "error");
                  return;
                }
                if (step === 3 && !form.location.trim()) {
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
