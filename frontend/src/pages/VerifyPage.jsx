import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, Lock, ShieldCheck, XCircle } from "lucide-react";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function VerifyPage() {
  const { user, showToast } = useAuth();
  const [searchParams] = useSearchParams();
  const [matches, setMatches] = useState([]);
  const [selectedMatch, setSelectedMatch] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [feedback, setFeedback] = useState(null);
  const [loading, setLoading] = useState(false);

  const loadMatches = async (preserveId = null) => {
    if (!user) return;
    const { data } = await api.get("/matches", { params: user.role === "admin" ? { all_matches: true } : {} });
    const list = Array.isArray(data) ? data : [];
    setMatches(list);
    const paramId = Number(searchParams.get("matchId"));
    const desiredId = preserveId || selectedMatch?.id || paramId;
    const target = (desiredId && list.find((m) => m.id === desiredId)) || list[0] || null;
    setSelectedMatch(target);
  };

  useEffect(() => {
    loadMatches();
  }, [user?.id]);

  const loadQuestions = async (matchId) => {
    if (!matchId) return;
    setFeedback(null);
    const { data } = await api.get(`/verification/matches/${matchId}`);
    setQuestions(Array.isArray(data) ? data : []);
  };

  useEffect(() => {
    if (selectedMatch) loadQuestions(selectedMatch.id);
  }, [selectedMatch?.id]);

  if (!user) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center">
        <p className="text-sm font-semibold text-[#111827]">Sign in to complete ownership verification</p>
      </div>
    );
  }

  const startChallenge = async () => {
    if (!selectedMatch) return;
    setLoading(true);
    try {
      const { data } = await api.post(`/verification/matches/${selectedMatch.id}/start`);
      setQuestions(data);
      await loadMatches(selectedMatch.id);
    } catch (err) {
      showToast(err?.response?.data?.detail || "Could not generate challenge questions", "error");
    } finally {
      setLoading(false);
    }
  };

  const submitAnswer = async (questionId) => {
    const answer = (answers[questionId] || "").trim();
    if (!answer) return;
    setLoading(true);
    try {
      const { data } = await api.post(`/verification/matches/${selectedMatch.id}/answer`, {
        question_id: questionId,
        answer,
      });
      setFeedback(data);
      await loadQuestions(selectedMatch.id);
      await loadMatches(selectedMatch.id);
    } catch (err) {
      showToast(err?.response?.data?.detail || "Grading failed", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="space-y-2.5 lg:col-span-4">
        <h1 className="text-base font-bold text-[#111827]">Select Match to Verify</h1>
        {matches.map((m) => (
          <button
            key={m.id}
            onClick={() => setSelectedMatch(m)}
            className={`w-full rounded-xl border p-3.5 text-left transition ${
              selectedMatch?.id === m.id
                ? "border-[#635BFF] bg-[#635BFF]/5"
                : "border-[#E5E7EB] bg-white hover:border-slate-300"
            }`}
          >
            <div className="flex items-center justify-between text-xs font-semibold">
              <span>{Math.round(m.confidence_score * 100)}% Match</span>
              <span className="uppercase text-[#64748B]">{m.status}</span>
            </div>
            <div className="mt-1 truncate text-xs font-bold text-[#111827]">
              {m.lost_item?.title} ↔ {m.found_item?.title}
            </div>
          </button>
        ))}
      </div>

      <div className="lg:col-span-8">
        {selectedMatch ? (
          <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-2xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E7EB] pb-4">
              <div className="flex items-center gap-2">
                <Lock className="h-5 w-5 text-[#F59E0B]" />
                <div>
                  <h2 className="text-sm font-bold text-[#111827]">Zero-Leakage Ownership Verification</h2>
                  <p className="text-xs text-[#64748B]">
                    Vaulted item attributes stay hidden; answer challenge questions generated from private evidence.
                  </p>
                </div>
              </div>
              {questions.length === 0 && (
                <button
                  onClick={startChallenge}
                  disabled={loading}
                  className="rounded-xl bg-[#635BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5249F5]"
                >
                  Start Verification
                </button>
              )}
            </div>

            {feedback && (
              <div
                className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs ${
                  feedback.correct
                    ? "border-[#16A34A]/30 bg-[#16A34A]/10 text-[#111827]"
                    : "border-[#DC2626]/30 bg-[#DC2626]/10 text-[#111827]"
                }`}
              >
                {feedback.correct ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" />
                ) : (
                  <XCircle className="h-4 w-4 shrink-0 text-[#DC2626]" />
                )}
                <div>
                  <div className="font-bold">Agent Decision: {feedback.decision}</div>
                  <div className="mt-0.5 text-[#64748B]">{feedback.explanation}</div>
                </div>
              </div>
            )}

            <div className="space-y-3">
              {questions.map((q, idx) => (
                <div key={q.id} className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#111827]">
                      Question {idx + 1}: {q.question}
                    </span>
                    {q.answered && (
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                          q.passed ? "bg-[#16A34A]/15 text-[#16A34A]" : "bg-[#DC2626]/15 text-[#DC2626]"
                        }`}
                      >
                        {q.passed ? "Passed" : "Retry / Failed"}
                      </span>
                    )}
                  </div>

                  {selectedMatch.status !== "verified" && selectedMatch.status !== "returned" && (
                    <div className="flex gap-2">
                      <input
                        value={answers[q.id] || ""}
                        onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                        placeholder="Provide specific identifying details..."
                        className="flex-1 rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs focus:border-[#635BFF] focus:outline-none"
                      />
                      <button
                        disabled={loading}
                        onClick={() => submitAnswer(q.id)}
                        className="rounded-xl bg-[#111827] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        Submit
                      </button>
                    </div>
                  )}
                  {q.latest_feedback && <p className="text-[11px] text-[#64748B]">{q.latest_feedback}</p>}
                </div>
              ))}
            </div>

            {selectedMatch.status === "verified" && (
              <div className="flex items-center justify-between rounded-xl border border-[#16A34A]/30 bg-[#16A34A]/5 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#16A34A]">
                  <ShieldCheck className="h-4 w-4" />
                  <span>Ownership verified! Messaging and OTP handover are unlocked.</span>
                </div>
                <div className="flex gap-2">
                  <Link to="/messages" className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-semibold">
                    Open Chat
                  </Link>
                  <Link to="/claims" className="rounded-lg bg-[#16A34A] px-3 py-1.5 text-xs font-semibold text-white">
                    Schedule Handover
                  </Link>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-[#E5E7EB] bg-white p-10 text-center text-xs text-[#64748B]">
            No matches available to verify yet.
          </div>
        )}
      </div>
    </div>
  );
}
