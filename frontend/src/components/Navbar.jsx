import { Bell, Bot, Compass, MessageSquare, PlusCircle, ShieldCheck, Sparkles, UserCheck } from "lucide-react";

export default function Navbar({
  activeTab,
  setActiveTab,
  user,
  unreadCount,
  onDemoLogin,
  onLogout,
  onSeedDemo,
  seeding,
}) {
  const navItems = [
    { id: "browse", label: "Feed", icon: Compass },
    { id: "report", label: "Report Item", icon: PlusCircle },
    { id: "matches", label: "Matches & Recovery", icon: ShieldCheck },
    { id: "chat", label: "AI Search", icon: MessageSquare },
    { id: "agents", label: "Agent Activity", icon: Bot },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-slate-900">FoundIt AI</h1>
            <p className="text-[11px] text-slate-500">Agentic Multimodal Lost &amp; Found</p>
          </div>
        </div>

        <nav className="flex flex-wrap items-center gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                  active
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <button
            onClick={onSeedDemo}
            disabled={seeding}
            className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
            title="Seed sample Lost & Found items and run LangGraph agents"
          >
            {seeding ? "Seeding..." : "Seed Demo"}
          </button>

          {user && (
            <button
              onClick={() => setActiveTab("notifications")}
              className="relative rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
              title="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </button>
          )}

          <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
            {["owner", "finder", "admin"].map((roleKey) => {
              const isSelected = user?.email?.startsWith(roleKey);
              return (
                <button
                  key={roleKey}
                  onClick={() => onDemoLogin(roleKey)}
                  className={`rounded-lg px-2 py-1 text-[11px] font-semibold capitalize transition ${
                    isSelected
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:bg-white hover:text-slate-900"
                  }`}
                >
                  {roleKey}
                </button>
              );
            })}
          </div>

          {user ? (
            <div className="hidden items-center gap-2 sm:flex">
              <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700">
                <UserCheck className="h-3.5 w-3.5" />
                {user.full_name.split(" ")[0]}
              </span>
              <button
                onClick={onLogout}
                className="text-xs font-medium text-slate-500 hover:text-slate-900"
              >
                Sign out
              </button>
            </div>
          ) : (
            <button
              onClick={() => setActiveTab("auth")}
              className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Sign in
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
