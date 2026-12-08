import { useEffect } from "react";
import { ShieldCheck, X } from "lucide-react";

/**
 * Accessible modal dialog for inspecting an item and submitting a direct ownership claim.
 */
export default function ItemDetailModal({
  item,
  user,
  claimText,
  setClaimText,
  claiming,
  onClose,
  onSubmitClaim,
}) {
  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  if (!item) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="item-detail-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-2xs"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between border-b border-[#E5E7EB] pb-3">
          <div>
            <span className="text-[10px] font-bold uppercase text-[#635BFF]">
              {item.report_type} · {item.category || "Uncategorized"}
            </span>
            <h2 id="item-detail-modal-title" className="text-base font-bold text-[#111827]">
              {item.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close item details"
            className="rounded-lg p-1 text-[#64748B] hover:text-[#111827]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {item.image_path && (
          <img
            src={item.image_path}
            alt={item.title}
            className="mt-4 h-48 w-full rounded-xl border border-[#E5E7EB] object-cover"
          />
        )}

        <p className="mt-3 text-xs leading-relaxed text-[#64748B]">{item.description}</p>

        <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3 text-xs">
          <div><span className="text-[#64748B]">Location:</span> {item.location}</div>
          <div><span className="text-[#64748B]">Color:</span> {item.color || "—"}</div>
          <div><span className="text-[#64748B]">Brand:</span> {item.brand || "—"}</div>
          <div><span className="text-[#64748B]">Signal:</span> {Math.round(item.completeness_score * 100)}%</div>
        </div>

        {user && user.id !== item.user_id && item.status !== "returned" && (
          <form onSubmit={onSubmitClaim} className="mt-4 space-y-3 border-t border-[#E5E7EB] pt-4">
            <label htmlFor="direct-claim-message" className="block text-xs font-semibold text-[#111827]">
              Submit Direct Ownership Claim
            </label>
            <textarea
              id="direct-claim-message"
              required
              rows={3}
              value={claimText}
              onChange={(e) => setClaimText(e.target.value)}
              placeholder="Describe unique marks, stickers, serial numbers, or contents..."
              className="w-full rounded-xl border border-[#E5E7EB] p-3 text-xs focus:border-[#635BFF] focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[#E5E7EB] px-3.5 py-2 text-xs font-semibold text-[#111827]"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={claiming}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#635BFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5249F5] disabled:opacity-50"
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {claiming ? "Submitting..." : "Submit Claim"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
