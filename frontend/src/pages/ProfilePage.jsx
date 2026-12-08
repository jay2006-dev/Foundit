import { User } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function ProfilePage() {
  const { user, logout } = useAuth();

  if (!user) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-xs text-[#64748B]">
        Sign in to view your account details.
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-2xs space-y-4">
      <div className="flex items-center gap-3 border-b border-[#E5E7EB] pb-4">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#635BFF]/10 text-[#635BFF]">
          <User className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-base font-bold text-[#111827]">{user.full_name}</h1>
          <p className="text-xs text-[#64748B]">{user.email}</p>
        </div>
      </div>

      <div className="grid gap-3 text-xs sm:grid-cols-2">
        <div className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3">
          <div className="text-[#64748B]">Account Role</div>
          <div className="mt-0.5 font-semibold uppercase text-[#111827]">{user.role}</div>
        </div>
        <div className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3">
          <div className="text-[#64748B]">Member Since</div>
          <div className="mt-0.5 font-semibold text-[#111827]">
            {new Date(user.created_at).toLocaleDateString()}
          </div>
        </div>
      </div>

      <button
        onClick={logout}
        className="rounded-xl border border-[#E5E7EB] px-4 py-2 text-xs font-semibold text-[#DC2626] hover:bg-rose-50"
      >
        Sign Out
      </button>
    </div>
  );
}
