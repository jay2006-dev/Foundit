import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, ShieldCheck, Sparkles } from "lucide-react";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";

function SignalRow({ label, score, weight }) {
  if (score === null || score === undefined) {
    return (
      <div className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-2 text-[11px] text-[#64748B]">
        {label}: Not available (weight re-normalized)
      </div>
    );
  }
  const pct = Math.round(score * 100);
  return (
    <div className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-2">
      <div className="flex items-center justify-between text-[11px] font-semibold text-[#111827]">
        <span>{label}</span>
        <span>
          {pct}% {weight ? <span className="font-normal text-[#64748B]">({Math.round(weight * 100)}% wt)</span> : ""}
        </span>
      </div>
      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div className="h-full rounded-full bg-[#635BFF]" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export default function MatchesPage() {
  const { user, showToast } = useAuth();
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    api
      .get("/matches", { params: user.role === "admin" ? { all_matches: true } : {} })
      .then(({ data }) => setMatches(Array.isArray(data) ? data : []))
      .catch((err) => showToast(err?.response?.data?.detail || "Failed to load matches", "error"))
      .finally(() => setLoading(false));
  }, [user?.id]);

  if (!user) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center">
        <h2 className="text-base font-bold text-[#111827]">Sign in to inspect AI Matches</h2>
        <p className="mt-1 text-xs text-[#64748B]">Use the quick demo login in the top bar or sign in.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-[#111827]">AI Match Discovery</h1>
        <p className="text-xs text-[#64748B]">
          Side-by-side comparison with real backend confidence scores, dynamic weight renormalization, and explainable drivers.
        </p>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-56 animate-pulse rounded-2xl border border-[#E5E7EB] bg-white" />
          ))}
        </div>
      ) : matches.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#E5E7EB] bg-white p-10 text-center text-xs text-[#64748B]">
          No potential matches found yet. Submit a report or click <strong>Seed Demo</strong>.
        </div>
      ) : (
        <div className="space-y-5">
          {matches.map((m) => (
            <div key={m.id} className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xs space-y-4">
              {/* Match Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="rounded-lg bg-[#16A34A] px-2.5 py-1 text-xs font-bold text-white">
                    {Math.round(m.confidence_score * 100)}% Similarity
                  </span>
                  <span className="rounded-md bg-[#635BFF]/10 px-2 py-0.5 text-[11px] font-semibold uppercase text-[#635BFF]">
                    {m.tier}
                  </span>
                  <span className="rounded-md border border-[#E5E7EB] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-semibold uppercase text-[#64748B]">
                    {m.status}
                  </span>
                </div>
                <span className="text-[11px] text-[#64748B]">
                  Legacy Keyword Baseline: <strong>{Math.round((m.keyword_score || 0) * 100)}%</strong>
                </span>
              </div>

              {/* Side-by-side Lost vs Found */}
              <div className="grid gap-4 md:grid-cols-2">
                {[
                  { tag: "LOST ITEM", item: m.lost_item, badge: "bg-[#DC2626]/10 text-[#DC2626]" },
                  { tag: "FOUND ITEM", item: m.found_item, badge: "bg-[#16A34A]/10 text-[#16A34A]" },
                ].map(({ tag, item, badge }) => (
                  <div key={tag} className="flex gap-3.5 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3.5">
                    {item?.image_path ? (
                      <img src={item.image_path} alt={item.title} className="h-20 w-20 shrink-0 rounded-lg object-cover border border-[#E5E7EB]" />
                    ) : (
                      <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg border border-dashed border-[#E5E7EB] bg-white text-[10px] text-[#64748B]">
                        No Photo
                      </div>
                    )}
                    <div className="min-w-0">
                      <span className={`rounded px-2 py-0.5 text-[10px] font-bold ${badge}`}>{tag}</span>
                      <h3 className="mt-1.5 truncate text-sm font-semibold text-[#111827]">{item?.title}</h3>
                      <p className="mt-0.5 line-clamp-2 text-xs text-[#64748B]">{item?.description}</p>
                      <p className="mt-1 text-[11px] text-[#64748B]">{item?.location} · {item?.category}</p>
                    </div>
                  </div>
                ))}
              </div>

              {/* XAI Driver + Breakdown */}
              <div className="rounded-xl border border-[#635BFF]/20 bg-[#635BFF]/5 p-3.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#111827]">
                  <Sparkles className="h-4 w-4 text-[#635BFF]" />
                  <span>{m.driver_explanation}</span>
                </div>
                <div className="mt-3 grid gap-2 sm:grid-cols-5">
                  <SignalRow label="Visual" score={m.visual_score} weight={m.weights_used?.visual} />
                  <SignalRow label="Description" score={m.text_score} weight={m.weights_used?.text} />
                  <SignalRow label="Location" score={m.location_score} weight={m.weights_used?.location} />
                  <SignalRow label="Time" score={m.time_score} weight={m.weights_used?.time} />
                  <SignalRow label="Attributes" score={m.attribute_score} weight={m.weights_used?.attributes} />
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-wrap justify-end gap-2">
                {m.status === "verified" || m.status === "returned" ? (
                  <Link
                    to="/claims"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A34A] px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Manage Handover &amp; OTP <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                ) : (
                  <button
                    onClick={() => navigate(`/verify?matchId=${m.id}`)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#635BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5249F5]"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Verify Ownership
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
