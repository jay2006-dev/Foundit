import { useEffect, useState } from "react";
import { Check, CheckCircle2, Lock, MapPin, Search, ShieldCheck, X } from "lucide-react";
import api from "./api/client";
import Navbar from "./components/Navbar";
import ReportForm from "./components/ReportForm";
import MatchRecoveryPanel from "./components/MatchRecoveryPanel";
import AgentActivityView from "./components/AgentActivityView";
import ChatAssistantView from "./components/ChatAssistantView";

export default function App() {
  const [activeTab, setActiveTab] = useState("browse");
  const [user, setUser] = useState(null);
  const [items, setItems] = useState([]);
  const [typeFilter, setTypeFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [notifications, setNotifications] = useState([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [seeding, setSeeding] = useState(false);

  // Direct Claim modal state (Zeteo-style)
  const [claimTarget, setClaimTarget] = useState(null);
  const [claimMessage, setClaimMessage] = useState("");
  const [claimFeedback, setClaimFeedback] = useState(null);
  const [itemClaims, setItemClaims] = useState({});

  // Auth form state
  const [isSignup, setIsSignup] = useState(false);
  const [authName, setAuthName] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authError, setAuthError] = useState(null);

  const loadUser = async () => {
    const token = localStorage.getItem("foundit_token");
    if (!token) return;
    try {
      const { data } = await api.get("/auth/me");
      setUser(data);
    } catch {
      localStorage.removeItem("foundit_token");
      setUser(null);
    }
  };

  const loadItems = async () => {
    const params = {};
    if (typeFilter !== "all") params.report_type = typeFilter;
    if (search.trim()) params.search = search.trim();
    const { data } = await api.get("/items", { params });
    setItems(data);
  };

  const loadNotifications = async () => {
    if (!localStorage.getItem("foundit_token")) {
      setNotifications([]);
      return;
    }
    try {
      const { data } = await api.get("/notifications");
      setNotifications(data);
    } catch {
      setNotifications([]);
    }
  };

  useEffect(() => {
    loadUser();
  }, []);

  useEffect(() => {
    loadItems();
    loadNotifications();
  }, [typeFilter, refreshKey, user?.id]);

  const handleDemoLogin = async (roleKey) => {
    try {
      const { data } = await api.post(`/auth/demo-login/${roleKey}`);
      localStorage.setItem("foundit_token", data.access_token);
      setUser(data.user);
      setRefreshKey((k) => k + 1);
      if (activeTab === "auth") setActiveTab("browse");
    } catch {
      await handleSeedDemo();
      const { data } = await api.post(`/auth/demo-login/${roleKey}`);
      localStorage.setItem("foundit_token", data.access_token);
      setUser(data.user);
      setRefreshKey((k) => k + 1);
    }
  };

  const handleSeedDemo = async () => {
    setSeeding(true);
    try {
      await api.post("/demo/seed");
      if (!user) {
        const { data } = await api.post("/auth/demo-login/owner");
        localStorage.setItem("foundit_token", data.access_token);
        setUser(data.user);
      }
      setRefreshKey((k) => k + 1);
    } finally {
      setSeeding(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("foundit_token");
    setUser(null);
    setNotifications([]);
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthError(null);
    try {
      const endpoint = isSignup ? "/auth/signup" : "/auth/login";
      const payload = isSignup
        ? { full_name: authName, email: authEmail, password: authPassword }
        : { email: authEmail, password: authPassword };
      const { data } = await api.post(endpoint, payload);
      localStorage.setItem("foundit_token", data.access_token);
      setUser(data.user);
      setActiveTab("browse");
      setRefreshKey((k) => k + 1);
    } catch (err) {
      setAuthError(err?.response?.data?.detail || "Authentication failed.");
    }
  };

  const submitDirectClaim = async (e) => {
    e.preventDefault();
    if (!claimTarget) return;
    setClaimFeedback(null);
    try {
      await api.post("/claims", {
        target_item_id: claimTarget.id,
        message: claimMessage,
      });
      setClaimFeedback("Direct claim submitted! The reporter has been notified.");
      setClaimMessage("");
      setRefreshKey((k) => k + 1);
    } catch (err) {
      setClaimFeedback(err?.response?.data?.detail || "Failed to submit claim.");
    }
  };

  const loadClaimsForItem = async (itemId) => {
    const { data } = await api.get(`/claims/item/${itemId}`);
    setItemClaims((prev) => ({ ...prev, [itemId]: data }));
  };

  const resolveClaim = async (claimId, action, itemId) => {
    await api.post(`/claims/${claimId}/${action}`);
    await loadClaimsForItem(itemId);
    setRefreshKey((k) => k + 1);
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        user={user}
        unreadCount={unreadCount}
        onDemoLogin={handleDemoLogin}
        onLogout={handleLogout}
        onSeedDemo={handleSeedDemo}
        seeding={seeding}
      />

      <main className="mx-auto max-w-7xl px-4 py-6">
        {/* BROWSE / FEED */}
        {activeTab === "browse" && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-center gap-2">
                {["all", "lost", "found"].map((t) => (
                  <button
                    key={t}
                    onClick={() => setTypeFilter(t)}
                    className={`rounded-xl px-3.5 py-1.5 text-xs font-bold uppercase transition ${
                      typeFilter === t
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <div className="flex flex-1 max-w-md items-center gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && loadItems()}
                    placeholder="Search title, color, brand, location..."
                    className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-xs focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <button
                  onClick={loadItems}
                  className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  Filter
                </button>
              </div>
            </div>

            {items.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
                <h2 className="text-base font-bold text-slate-900">No reports yet</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Click <strong>Seed Demo</strong> in the top bar to populate benchmark Lost &amp; Found pairs and watch the LangGraph agents work.
                </p>
                <button
                  onClick={handleSeedDemo}
                  className="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
                >
                  Seed Demo Data Now
                </button>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((item) => {
                  const isMine = user && user.id === item.user_id;
                  const claims = itemClaims[item.id];
                  return (
                    <div
                      key={item.id}
                      className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-indigo-200"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                              item.report_type === "lost"
                                ? "bg-rose-100 text-rose-800"
                                : "bg-emerald-100 text-emerald-800"
                            }`}
                          >
                            {item.report_type}
                          </span>
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                            {item.status}
                          </span>
                        </div>

                        {item.image_path ? (
                          <img
                            src={item.image_path}
                            alt={item.title}
                            className="mt-3 h-40 w-full rounded-xl border border-slate-100 object-cover"
                          />
                        ) : (
                          <div className="mt-3 flex h-40 w-full items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-xs text-slate-400">
                            No Photo (Renormalized Matching)
                          </div>
                        )}

                        <h3 className="mt-3 text-sm font-bold text-slate-900">{item.title}</h3>
                        <p className="mt-1 line-clamp-2 text-xs text-slate-600">{item.description}</p>

                        <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] text-slate-500">
                          <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5">
                            <MapPin className="h-3 w-3" /> {item.location}
                          </span>
                          {item.category && (
                            <span className="rounded bg-slate-100 px-2 py-0.5">{item.category}</span>
                          )}
                          {item.has_hidden_attribute && (
                            <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 text-amber-800 border border-amber-200">
                              <Lock className="h-3 w-3" /> Vaulted Check
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                        <span className="text-[11px] text-slate-400">
                          Signal: {Math.round(item.completeness_score * 100)}%
                        </span>
                        {user && !isMine && item.status !== "returned" && (
                          <button
                            onClick={() => {
                              setClaimTarget(item);
                              setClaimFeedback(null);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                            Direct Claim
                          </button>
                        )}
                        {isMine && (
                          <button
                            onClick={() => loadClaimsForItem(item.id)}
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            View Claims
                          </button>
                        )}
                      </div>

                      {claims && claims.length > 0 && (
                        <div className="mt-3 space-y-2 border-t border-slate-100 pt-2">
                          {claims.map((c) => (
                            <div key={c.id} className="rounded-lg bg-slate-50 p-2 text-xs">
                              <div className="font-semibold text-slate-800">
                                {c.claimant_name}: <span className="font-normal">{c.message}</span>
                              </div>
                              <div className="mt-1 flex items-center justify-between">
                                <span className="text-[10px] uppercase text-slate-500">{c.status}</span>
                                {c.status === "pending" && (
                                  <div className="flex gap-1">
                                    <button
                                      onClick={() => resolveClaim(c.id, "approve", item.id)}
                                      className="rounded bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white"
                                    >
                                      Approve
                                    </button>
                                    <button
                                      onClick={() => resolveClaim(c.id, "reject", item.id)}
                                      className="rounded bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white"
                                    >
                                      Reject
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === "report" && (
          <ReportForm
            user={user}
            onCreated={() => {
              setRefreshKey((k) => k + 1);
            }}
          />
        )}

        {activeTab === "matches" && <MatchRecoveryPanel user={user} refreshKey={refreshKey} />}

        {activeTab === "chat" && <ChatAssistantView />}

        {activeTab === "agents" && <AgentActivityView refreshKey={refreshKey} />}

        {/* NOTIFICATIONS */}
        {activeTab === "notifications" && (
          <div className="mx-auto max-w-2xl space-y-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Notifications</h2>
              <button
                onClick={async () => {
                  await api.post("/notifications/read-all");
                  loadNotifications();
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800"
              >
                <Check className="h-3.5 w-3.5" /> Mark all read
              </button>
            </div>
            {notifications.length === 0 ? (
              <p className="text-xs text-slate-500">No notifications yet.</p>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className={`rounded-xl border p-3.5 text-xs ${
                    n.is_read ? "border-slate-200 bg-white" : "border-indigo-200 bg-indigo-50/50"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">{n.title}</span>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                        n.urgency === "high" ? "bg-rose-100 text-rose-800" : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      {n.urgency}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-600">{n.message}</p>
                </div>
              ))
            )}
          </div>
        )}

        {/* AUTH */}
        {activeTab === "auth" && (
          <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900">{isSignup ? "Create Account" : "Sign In"}</h2>
            {authError && (
              <div className="mt-3 rounded-xl bg-rose-50 p-3 text-xs font-medium text-rose-700">{authError}</div>
            )}
            <form onSubmit={handleAuthSubmit} className="mt-4 space-y-3">
              {isSignup && (
                <input
                  required
                  value={authName}
                  onChange={(e) => setAuthName(e.target.value)}
                  placeholder="Full Name"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              )}
              <input
                required
                type="email"
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                placeholder="Email address"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                required
                type="password"
                value={authPassword}
                onChange={(e) => setAuthPassword(e.target.value)}
                placeholder="Password"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <button className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-700">
                {isSignup ? "Sign Up" : "Sign In"}
              </button>
            </form>
            <button
              onClick={() => setIsSignup(!isSignup)}
              className="mt-3 w-full text-center text-xs font-semibold text-indigo-600"
            >
              {isSignup ? "Already have an account? Sign In" : "Need an account? Sign Up"}
            </button>
          </div>
        )}
      </main>

      {/* Direct Claim Modal */}
      {claimTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-2xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Direct Ownership Claim</h3>
                <p className="text-xs text-slate-500">Item: {claimTarget.title}</p>
              </div>
              <button onClick={() => setClaimTarget(null)} className="text-slate-400 hover:text-slate-700">
                <X className="h-4 w-4" />
              </button>
            </div>
            {claimFeedback && (
              <div className="mt-3 flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{claimFeedback}</span>
              </div>
            )}
            <form onSubmit={submitDirectClaim} className="mt-4 space-y-3">
              <textarea
                required
                rows={3}
                value={claimMessage}
                onChange={(e) => setClaimMessage(e.target.value)}
                placeholder="Describe unique marks, contents, stickers, or serial details..."
                className="w-full rounded-xl border border-slate-200 p-3 text-xs focus:border-indigo-500 focus:outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setClaimTarget(null)}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"
                >
                  Close
                </button>
                <button className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-indigo-700">
                  Submit Claim
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
