import { CheckCircle2 } from "lucide-react";

/**
 * Shared 6-digit OTP verification and cryptographic receipt panel for active handovers.
 */
export default function OtpHandoverBox({
  handover,
  currentUser,
  revealedOtp,
  otpInput,
  onOtpInputChange,
  onFetchOtp,
  onVerifyOtp,
  labelPrefix = "Pickup Spot",
}) {
  if (!handover) return null;

  if (handover.status === "completed") {
    return (
      <div className="space-y-1 rounded-xl border border-[#16A34A]/30 bg-[#16A34A]/5 p-3.5 text-xs">
        <div className="flex items-center gap-1.5 font-bold text-[#16A34A]">
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          <span>Item Returned &amp; Cryptographic Receipt Issued</span>
        </div>
        <div className="text-[#64748B]">Location: {handover.handover_location}</div>
        <div className="break-all font-mono text-[10px] text-[#111827]">
          SHA-256 Receipt: {handover.audit_receipt_hash}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 text-xs">
      <div>
        {labelPrefix}: <strong>{handover.handover_location}</strong>
      </div>

      {currentUser?.id === handover.claimant_id && onFetchOtp && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onFetchOtp(handover.id)}
            className="rounded-lg border border-[#635BFF]/30 bg-white px-3 py-1.5 font-semibold text-[#635BFF]"
          >
            Show My 6-Digit Pickup OTP
          </button>
          {revealedOtp && (
            <span className="rounded-lg bg-[#111827] px-3 py-1.5 font-mono text-sm font-bold tracking-widest text-white">
              {revealedOtp}
            </span>
          )}
        </div>
      )}

      {(currentUser?.id === handover.holder_id || currentUser?.role === "admin" || !onFetchOtp) && (
        <form onSubmit={onVerifyOtp} className="flex flex-wrap gap-2">
          <input
            maxLength={6}
            value={otpInput || ""}
            onChange={(e) => onOtpInputChange(e.target.value)}
            aria-label="Enter 6-digit handover OTP from claimant"
            placeholder="Enter 6-digit OTP from claimant"
            className="w-56 rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 font-mono text-xs"
          />
          <button
            type="submit"
            className="rounded-xl bg-[#16A34A] px-4 py-2 font-semibold text-white hover:bg-[#15803D]"
          >
            Confirm Return
          </button>
        </form>
      )}
    </div>
  );
}
