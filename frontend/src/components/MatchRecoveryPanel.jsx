import { useEffect, useState } from "react";
import { CheckCircle2, KeyRound, Lock, MessageCircle, Send, ShieldAlert, ShieldCheck, XCircle } from "lucide-react";
import api from "../api/client";

function ScoreBar({ label, value, weight }) {
  if (value === null || value === undefined) {
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-400">
        {label}: N/A (weight re-normalized)
      </div>
    );
  }
  const pct = Math.round(value * 100);
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
      <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700">
        <span>{label}</span>
        <span>
          {pct}% {weight ? <span className="text-slate-400">({Math.round(weight * 100)}% wt)</span> : null}
        </span>
      </div>
      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div className="h-full rounded-full bg-indigo-600" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export default function MatchRecoveryPanel({ user, refreshKey }) {
  const [matches, setMatches] = useState([]);
  const [selected, setSelected] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [feedback, setFeedback] = useState(null);
  const [messages, setMessages] = useState([]);
  const [msgText, setMsgText] = useState("");
  const [handover, setHandover] = useState(null);
  const [handoverLoc, setHandoverLoc] = useState("Security Desk - Main Gate");
  const [claimantOtp, setClaimantOtp] = useState(null);
  const [otpInput, setOtpInput] = useState("");
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const loadMatches = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const { data } = await api.get("/matches", { params: { all_matches: true } });
      setMatches(data);
      if (data.length > 0) {
        const current = selected ? data.find((m) => m.id === selected.id) || data[0] : data[0];
        setSelected(current);
      }
    } catch (e) {
      setError(e?.response?.data?.detail || "Failed to load matches.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMatches();
  }, [user, refreshKey]);

  const loadMatchDetails = async (match) => {
    if (!match || !user) return;
    setError(null);
    setFeedback(null);
    setClaimantOtp(null);
    try {
      const [qRes, hoRes] = await Promise.all([
        api.get(`/verification/matches/${match.id}`),
        api.get(`/recovery/handover/match/${match.id}`),
      ]);
      setQuestions(qRes.data || []);
      setHandover(hoRes.data || null);

      if (match.status === "verified" || match.status === "returned") {
        const mRes = await api.get(`/recovery/matches/${match.id}/messages`);
        setMessages(mRes.data || []);
      } else {
        setMessages([]);
      }
    } catch {
      setQuestions([]);
    }
  };

  useEffect(() => {
    if (selected) loadMatchDetails(selected);
  }, [selected?.id, selected?.status]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <h2 className="text-lg font-bold text-slate-900">Sign in to view AI Matches &amp; Verification</h2>
        <p className="mt-2 text-sm text-slate-600">
          Select <strong>Owner</strong> or <strong>Finder</strong> in the top bar to test zero-leakage verification, chat, and OTP handover.
        </p>
      </div>
    );
  }

  const startVerification = async () => {
    setError(null);
    try {
      const { data } = await api.post(`/verification/matches/${selected.id}/start`);
      setQuestions(data);
      await loadMatches();
    } catch (e) {
      setError(e?.response?.data?.detail || "Could not start verification.");
    }
  };

  const submitAnswer = async (questionId) => {
    const ans = (answers[questionId] || "").trim();
    if (!ans) return;
    setError(null);
    try {
      const { data } = await api.post(`/verification/matches/${selected.id}/answer`, {
        question_id: questionId,
        answer: ans,
      });
      setFeedback(data);
      await loadMatches();
      const updated = (await api.get(`/matches/${selected.id}`)).data;
      setSelected(updated);
      await loadMatchDetails(updated);
    } catch (e) {
      setError(e?.response?.data?.detail || "Failed to grade answer.");
    }
  };

  const sendMessage = async (e) => {
    e.preventDefault();
    if (!msgText.trim()) return;
    try {
      await api.post(`/recovery/matches/${selected.id}/messages`, { content: msgText });
      setMsgText("");
      const { data } = await api.get(`/recovery/matches/${selected.id}/messages`);
      setMessages(data);
    } catch (e) {
      setError(e?.response?.data?.detail || "Failed to send message.");
    }
  };

  const startHandover = async () => {
    setError(null);
    try {
      const { data } = await api.post("/recovery/handover/start", {
        match_id: selected.id,
        item_id: selected.found_item_id,
        handover_location: handoverLoc,
      });
      setHandover(data);
    } catch (e) {
      setError(e?.response?.data?.detail || "Failed to schedule handover.");
    }
  };

  const fetchOtp = async () => {
    setError(null);
    try {
      const { data } = await api.get(`/recovery/handover/${handover.id}/otp`);
      setClaimantOtp(data.otp);
    } catch (e) {
      setError(e?.response?.data?.detail || "Only the verified owner/claimant can view the OTP.");
    }
  };

  const verifyOtp = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      const { data } = await api.post(`/recovery/handover/${handover.id}/verify`, { otp: otpInput });
      setHandover(data);
      await loadMatches();
    } catch (e) {
      setError(e?.response?.data?.detail || "Invalid OTP code.");
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left: Matches List */}
      <div className="space-y-3 lg:col-span-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-600">
            Autonomous Matches ({matches.length})
          </h2>
          {loading && <span className="text-xs text-slate-400">Refreshing...</span>}
        </div>

        {matches.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
            No matches yet. Click <strong>Seed Demo</strong> in the top bar or submit a Lost/Found report.
          </div>
        ) : (
          matches.map((m) => (
            <button
              key={m.id}
              onClick={() => setSelected(m)}
              className={`w-full rounded-2xl border p-4 text-left transition ${
                selected?.id === m.id
                  ? "border-indigo-500 bg-indigo-50/40 shadow-sm"
                  : "border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-lg bg-emerald-600 px-2 py-0.5 text-xs font-bold text-white">
                  {Math.round(m.confidence_score * 100)}% Match
                </span>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                  {m.status} · {m.tier}
                </span>
              </div>
              <div className="mt-2 text-sm font-bold text-slate-900">
                {m.lost_item?.title} ↔ {m.found_item?.title}
              </div>
              <p className="mt-1 line-clamp-2 text-xs text-slate-500">{m.driver_explanation}</p>
            </button>
          ))
        )}
      </div>

      {/* Right: Detailed XAI + Verification + Recovery */}
      <div className="lg:col-span-8">
        {selected ? (
          <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            {/* Pair Summary */}
            <div className="grid gap-4 sm:grid-cols-2">
              {[
                { label: "LOST REPORT", item: selected.lost_item, badge: "bg-rose-100 text-rose-800" },
                { label: "FOUND ITEM", item: selected.found_item, badge: "bg-emerald-100 text-emerald-800" },
              ].map(({ label, item, badge }) => (
                <div key={label} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <span className={`rounded px-2 py-0.5 text-[10px] font-bold ${badge}`}>{label}</span>
                  <div className="mt-2 flex gap-3">
                    {item?.image_path ? (
                      <img src={item.image_path} alt={item.title} className="h-16 w-16 rounded-lg object-cover border" />
                    ) : (
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white text-[10px] text-slate-400">
                        No Photo
                      </div>
                    )}
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-bold text-slate-900">{item?.title}</h3>
                      <p className="line-clamp-2 text-xs text-slate-600">{item?.description}</p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        {item?.location} · {item?.category}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* XAI & Dynamic Weight Renormalization */}
            <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-indigo-950">
                  XAI Decision Driver: <span className="font-normal">{selected.driver_explanation}</span>
                </div>
                <span className="rounded-lg bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 border border-slate-200">
                  Legacy Keyword Baseline: {Math.round((selected.keyword_score || 0) * 100)}%
                </span>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-5">
                <ScoreBar label="Visual" value={selected.visual_score} weight={selected.weights_used?.visual} />
                <ScoreBar label="Semantic Text" value={selected.text_score} weight={selected.weights_used?.text} />
                <ScoreBar label="Location" value={selected.location_score} weight={selected.weights_used?.location} />
                <ScoreBar label="Time" value={selected.time_score} weight={selected.weights_used?.time} />
                <ScoreBar label="Attributes" value={selected.attribute_score} weight={selected.weights_used?.attributes} />
              </div>
            </div>

            {/* Zero-Leakage Ownership Verification */}
            <div className="rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Lock className="h-4 w-4 text-amber-600" />
                  <h3 className="text-sm font-bold text-slate-900">Zero-Leakage Ownership Verification</h3>
                </div>
                {questions.length === 0 && (
                  <button
                    onClick={startVerification}
                    className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                  >
                    Generate Challenge Questions
                  </button>
                )}
              </div>

              {feedback && (
                <div
                  className={`mt-3 flex items-start gap-2 rounded-xl p-3 text-xs font-medium ${
                    feedback.correct
                      ? "border border-emerald-200 bg-emerald-50 text-emerald-900"
                      : "border border-rose-200 bg-rose-50 text-rose-900"
                  }`}
                >
                  {feedback.correct ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <XCircle className="h-4 w-4 shrink-0" />}
                  <div>
                    <div className="font-bold">Decision: {feedback.decision}</div>
                    <div>{feedback.explanation}</div>
                  </div>
                </div>
              )}

              <div className="mt-3 space-y-3">
                {questions.map((q) => (
                  <div key={q.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-800">{q.question}</p>
                      {q.answered && (
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                            q.passed ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"
                          }`}
                        >
                          {q.passed ? "Verified" : "Failed / Retry"}
                        </span>
                      )}
                    </div>
                    {selected.status !== "verified" && selected.status !== "returned" && (
                      <div className="mt-2 flex gap-2">
                        <input
                          value={answers[q.id] || ""}
                          onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                          placeholder="Enter your answer (e.g. airline baggage tag with initials R.S.)"
                          className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                        />
                        <button
                          onClick={() => submitAnswer(q.id)}
                          className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                        >
                          Verify
                        </button>
                      </div>
                    )}
                    {q.latest_feedback && (
                      <p className="mt-1.5 text-[11px] text-slate-500">{q.latest_feedback}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Post-Verification: Match Chat & 6-Digit OTP Handover */}
            {(selected.status === "verified" || selected.status === "returned") && (
              <div className="grid gap-4 md:grid-cols-2">
                {/* In-app Chat (iFoundit-style) */}
                <div className="rounded-xl border border-slate-200 p-4 flex flex-col">
                  <div className="mb-2 flex items-center gap-2 text-xs font-bold text-slate-900">
                    <MessageCircle className="h-4 w-4 text-indigo-600" />
                    <span>Recovery Chat (Unlocked)</span>
                  </div>
                  <div className="flex-1 space-y-2 max-h-48 overflow-y-auto rounded-lg bg-slate-50 p-2.5">
                    {messages.length === 0 ? (
                      <p className="text-[11px] text-slate-400">No messages yet. Coordinate pickup below.</p>
                    ) : (
                      messages.map((m) => (
                        <div key={m.id} className="rounded-lg bg-white p-2 text-xs shadow-2xs border border-slate-100">
                          <span className="font-bold text-indigo-700">{m.sender_name}: </span>
                          <span className="text-slate-700">{m.content}</span>
                        </div>
                      ))
                    )}
                  </div>
                  <form onSubmit={sendMessage} className="mt-2 flex gap-2">
                    <input
                      value={msgText}
                      onChange={(e) => setMsgText(e.target.value)}
                      placeholder="Coordinate pickup time/spot..."
                      className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                    />
                    <button className="rounded-lg bg-indigo-600 p-2 text-white hover:bg-indigo-700">
                      <Send className="h-3.5 w-3.5" />
                    </button>
                  </form>
                </div>

                {/* OTP Handover & Audit Receipt (Zeteo + TRACE) */}
                <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                    <KeyRound className="h-4 w-4 text-emerald-600" />
                    <span>6-Digit OTP Handover &amp; Audit Receipt</span>
                  </div>

                  {!handover ? (
                    <div className="space-y-2">
                      <input
                        value={handoverLoc}
                        onChange={(e) => setHandoverLoc(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                        placeholder="Handover spot"
                      />
                      <button
                        onClick={startHandover}
                        className="w-full rounded-lg bg-emerald-600 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                      >
                        Schedule Handover &amp; Issue OTP
                      </button>
                    </div>
                  ) : handover.status === "completed" ? (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 space-y-1">
                      <div className="flex items-center gap-1.5 font-bold">
                        <ShieldCheck className="h-4 w-4 text-emerald-700" />
                        <span>Item Returned &amp; Receipt Signed</span>
                      </div>
                      <div>Spot: {handover.handover_location}</div>
                      <div className="break-all font-mono text-[10px] text-emerald-800">
                        Receipt SHA-256: {handover.audit_receipt_hash}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2 text-xs">
                      <div className="rounded-lg bg-slate-50 p-2 text-slate-700">
                        Scheduled at: <strong>{handover.handover_location}</strong>
                      </div>
                      {user.id === handover.claimant_id && (
                        <div>
                          <button
                            onClick={fetchOtp}
                            className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                          >
                            Show My 6-Digit Pickup OTP
                          </button>
                          {claimantOtp && (
                            <div className="mt-2 rounded-lg bg-slate-900 px-3 py-2 text-center font-mono text-lg font-bold tracking-widest text-white">
                              {claimantOtp}
                            </div>
                          )}
                        </div>
                      )}
                      {(user.id === handover.holder_id || user.role === "admin") && (
                        <form onSubmit={verifyOtp} className="flex gap-2">
                          <input
                            maxLength={6}
                            value={otpInput}
                            onChange={(e) => setOtpInput(e.target.value)}
                            placeholder="Enter 6-digit OTP"
                            className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-mono"
                          />
                          <button className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700">
                            Confirm Return
                          </button>
                        </form>
                      )}
                      {user.id !== handover.claimant_id && user.id !== handover.holder_id && (
                        <div className="flex items-center gap-1 text-[11px] text-slate-500">
                          <ShieldAlert className="h-3.5 w-3.5" />
                          Switch to Owner to view OTP or Finder to confirm handover.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
