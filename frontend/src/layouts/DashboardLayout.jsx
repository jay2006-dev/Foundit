import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Activity,
  Bell,
  Compass,
  FilePlus2,
  FileSearch,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

const NAV_GROUPS = [
  {
    label: "Workspace",
    items: [
      { to: "/dashboard", label: "Overview", icon: LayoutDashboard },
      { to: "/discover", label: "Discover Items", icon: Compass },
      { to: "/report", label: "Report Item", icon: FilePlus2 },
      { to: "/my-reports", label: "My Reports", icon: FileSearch },
    ],
  },
  {
    label: "AI & Recovery",
    items: [
      { to: "/matches", label: "Potential Matches", icon: Sparkles },
      { to: "/verify", label: "Verification", icon: ShieldCheck },
      { to: "/claims", label: "Claims & Handover", icon: Activity },
      { to: "/messages", label: "Messages", icon: MessageSquare },
      { to: "/ai-search", label: "AI Assistant", icon: Search },
      { to: "/ai-activity", label: "AI Activity", icon: Activity },
    ],
  },
  {
    label: "Account",
    items: [
      { to: "/notifications", label: "Notifications", icon: Bell },
      { to: "/profile", label: "Profile", icon: User },
      { to: "/admin", label: "Admin Console", icon: ShieldAlert, adminOnly: true },
    ],
  },
];

export default function DashboardLayout() {
  const { user, unreadCount, demoLogin, seedDemo, logout } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const navigate = useNavigate();

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await seedDemo();
    } finally {
      setSeeding(false);
    }
  };

  const SidebarContent = ({ isMobile = false }) => (
    <div className="flex h-full flex-col bg-[#0F172A] text-slate-300">
      <div className="flex h-16 items-center justify-between border-b border-slate-800 px-4">
        <Link to="/" className="flex items-center gap-2.5 text-white">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#635BFF] text-white">
            <Sparkles className="h-4 w-4" />
          </div>
          {(!collapsed || isMobile) && (
            <span className="text-sm font-semibold tracking-tight">RecoverAI</span>
          )}
        </Link>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="text-slate-400 hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="hidden rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:block"
            title="Toggle sidebar"
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" aria-hidden="true" /> : <PanelLeftClose className="h-4 w-4" aria-hidden="true" />}
          </button>
        )}
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            {(!collapsed || isMobile) && (
              <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                {group.label}
              </div>
            )}
            <div className="space-y-0.5">
              {group.items
                .filter((item) => !item.adminOnly || user?.role === "admin")
                .map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => isMobile && setMobileOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition ${
                        isActive
                          ? "bg-[#635BFF] text-white"
                          : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
                      }`
                    }
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0" />
                      {(!collapsed || isMobile) && <span>{item.label}</span>}
                    </div>
                    {item.to === "/notifications" && unreadCount > 0 && (!collapsed || isMobile) && (
                      <span className="rounded-full bg-[#DC2626] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        {unreadCount}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="border-t border-slate-800 p-3">
        {user ? (
          <div className="flex items-center justify-between gap-2">
            {(!collapsed || isMobile) && (
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-white">{user.full_name}</div>
                <div className="truncate text-[11px] text-slate-400">{user.email}</div>
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                logout();
                navigate("/");
              }}
              aria-label="Sign out"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <Link
            to="/login"
            className="flex w-full items-center justify-center rounded-lg bg-[#635BFF] py-2 text-xs font-semibold text-white hover:bg-[#5249F5]"
          >
            {collapsed && !isMobile ? "In" : "Sign In"}
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-[#111827]">
      {/* Desktop Sidebar */}
      <aside className={`hidden shrink-0 transition-all duration-200 lg:block ${collapsed ? "w-16" : "w-60"}`}>
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div role="dialog" aria-modal="true" aria-label="Mobile navigation" className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 shadow-xl">
            <SidebarContent isMobile />
          </div>
          <button
            type="button"
            aria-label="Close navigation drawer"
            className="flex-1 bg-slate-900/50"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[#E5E7EB] bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg border border-[#E5E7EB] p-2 text-[#64748B] hover:bg-slate-50 lg:hidden"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="text-xs font-medium text-[#64748B]">
              Autonomous Item Recovery Workspace
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleSeed}
              disabled={seeding}
              className="rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#111827] hover:bg-slate-50 disabled:opacity-50"
            >
              {seeding ? "Seeding..." : "Seed Demo"}
            </button>

            <div className="hidden items-center gap-1 rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-1 sm:flex">
              {["owner", "finder", "admin"].map((role) => (
                <button
                  key={role}
                  onClick={() => demoLogin(role)}
                  className={`rounded-md px-2 py-1 text-[11px] font-semibold capitalize transition ${
                    user?.email?.startsWith(role)
                      ? "bg-[#111827] text-white"
                      : "text-[#64748B] hover:text-[#111827]"
                  }`}
                >
                  {role}
                </button>
              ))}
            </div>

            <Link
              to="/notifications"
              aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ""}`}
              className="relative rounded-lg border border-[#E5E7EB] p-2 text-[#64748B] hover:bg-slate-50 hover:text-[#111827]"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#DC2626] px-1 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
