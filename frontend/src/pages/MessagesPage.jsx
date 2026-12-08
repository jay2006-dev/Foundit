import { useEffect, useState } from "react";
import { MessageSquare, Send } from "lucide-react";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function MessagesPage() {
  const { user, showToast } = useAuth();
  const [matches, setMatches] = useState([]);
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    if (!user) return;
    api.get("/matches", { params: user.role === "admin" ? { all_matches: true } : {} }).then(({ data }) => {
      const unlocked = (Array.isArray(data) ? data : []).filter(
        (m) => m.status === "verified" || m.status === "returned"
      );
      setMatches(unlocked);
      if (unlocked.length > 0) setSelected(unlocked[0]);
    });
  }, [user?.id]);

  const loadMessages = async (matchId) => {
    if (!matchId) return;
    try {
      const { data } = await api.get(`/recovery/matches/${matchId}/messages`);
      setMessages(Array.isArray(data) ? data : []);
    } catch {
      setMessages([]);
    }
  };

  useEffect(() => {
    if (selected) loadMessages(selected.id);
  }, [selected?.id]);

  if (!user) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-xs text-[#64748B]">
        Sign in to access verified recovery conversations.
      </div>
    );
  }

  const sendMessage = async (e) => {
    e.preventDefault();
    if (!selected || !draft.trim()) return;
    try {
      await api.post(`/recovery/matches/${selected.id}/messages`, { content: draft.trim() });
      setDraft("");
      await loadMessages(selected.id);
    } catch (err) {
      showToast(err?.response?.data?.detail || "Could not send message", "error");
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      <div className="space-y-2 lg:col-span-4">
        <h1 className="text-base font-bold text-[#111827]">Conversations</h1>
        {matches.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-white p-6 text-xs text-[#64748B]">
            Messaging unlocks once ownership verification passes.
          </div>
        ) : (
          matches.map((m) => (
            <button
              key={m.id}
              onClick={() => setSelected(m)}
              className={`w-full rounded-xl border p-3.5 text-left transition ${
                selected?.id === m.id
                  ? "border-[#635BFF] bg-[#635BFF]/5"
                  : "border-[#E5E7EB] bg-white hover:border-slate-300"
              }`}
            >
              <div className="truncate text-xs font-bold text-[#111827]">
                {m.lost_item?.title} ↔ {m.found_item?.title}
              </div>
              <div className="mt-1 text-[11px] uppercase text-[#16A34A] font-semibold">{m.status}</div>
            </button>
          ))
        )}
      </div>

      <div className="lg:col-span-8">
        {selected ? (
          <div className="flex h-[520px] flex-col rounded-2xl border border-[#E5E7EB] bg-white shadow-2xs">
            <div className="flex items-center justify-between border-b border-[#E5E7EB] px-5 py-3.5">
              <div className="flex items-center gap-2 text-xs font-bold text-[#111827]">
                <MessageSquare className="h-4 w-4 text-[#635BFF]" />
                <span>{selected.found_item?.title}</span>
              </div>
              <span className="text-[11px] text-[#64748B]">{selected.found_item?.location}</span>
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto bg-[#F8FAFC] p-4">
              {messages.length === 0 ? (
                <p className="text-center text-xs text-[#64748B] mt-10">
                  No messages yet. Coordinate pickup time and handover location below.
                </p>
              ) : (
                messages.map((msg) => {
                  const mine = msg.sender_id === user.id;
                  return (
                    <div key={msg.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                      <div
                        className={`max-w-sm rounded-2xl px-4 py-2.5 text-xs shadow-2xs ${
                          mine
                            ? "bg-[#635BFF] text-white"
                            : "border border-[#E5E7EB] bg-white text-[#111827]"
                        }`}
                      >
                        <div className={`text-[10px] font-semibold ${mine ? "text-indigo-100" : "text-[#64748B]"}`}>
                          {msg.sender_name}
                        </div>
                        <div className="mt-0.5">{msg.content}</div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <form onSubmit={sendMessage} className="flex gap-2 border-t border-[#E5E7EB] p-3">
              <input
                aria-label="Message text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Coordinate pickup time and spot..."
                className="flex-1 rounded-xl border border-[#E5E7EB] px-3.5 py-2 text-xs focus:border-[#635BFF] focus:outline-none"
              />
              <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-[#635BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5249F5]">
                <Send className="h-3.5 w-3.5" aria-hidden="true" /> Send
              </button>
            </form>
          </div>
        ) : null}
      </div>
    </div>
  );
}
