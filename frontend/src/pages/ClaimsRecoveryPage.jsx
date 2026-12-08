import { useEffect, useState } from "react";
import { KeyRound, ShieldCheck } from "lucide-react";
import { claimsApi, itemsApi, matchesApi, recoveryApi } from "../api/services";
import OtpHandoverBox from "../components/recovery/OtpHandoverBox";
import { useAuth } from "../context/AuthContext";

/**
 * Manages verified match handovers, direct ownership claims, and 6-digit OTP confirmation.
 */
export default function ClaimsRecoveryPage() {
  const { user, showToast } = useAuth();
  const [matches, setMatches] = useState([]);
  const [myItems, setMyItems] = useState([]);
  const [claimsByItem, setClaimsByItem] = useState({});
  const [itemHandovers, setItemHandovers] = useState({});
  const [handovers, setHandovers] = useState({});
  const [otps, setOtps] = useState({});
  const [otpInputs, setOtpInputs] = useState({});
  const [spots, setSpots] = useState({});

  const loadData = async () => {
    if (!user) return;
    const [matchList, mine] = await Promise.all([
      matchesApi.list(user.role === "admin"),
      itemsApi.list({ mine: true }),
    ]);
    setMatches(matchList);
    setMyItems(mine);

    const hoMap = {};
    for (const m of matchList) {
      if (m.status === "verified" || m.status === "returned") {
        const data = await recoveryApi.getHandoverForMatch(m.id);
        if (data) hoMap[m.id] = data;
      }
    }
    setHandovers(hoMap);

    const claimMap = {};
    const itemHoMap = {};
    for (const it of mine) {
      const claimList = await claimsApi.listForItem(it.id);
      if (claimList.length > 0) {
        claimMap[it.id] = claimList;
        if (claimList.some((c) => c.status === "approved")) {
          const hoData = await recoveryApi.getHandoverForItem(it.id);
          if (hoData) itemHoMap[it.id] = hoData;
        }
      }
    }
    setClaimsByItem(claimMap);
    setItemHandovers(itemHoMap);
  };

  useEffect(() => {
    loadData();
  }, [user?.id]);

  if (!user) {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-xs text-[#64748B]">
        Sign in to manage claims, handovers, and 6-digit OTP verification.
      </div>
    );
  }

  const startHandover = async (match) => {
    try {
      const handoverLocation = spots[match.id] || "Security Desk - Main Gate";
      const data = await recoveryApi.startHandover({
        match_id: match.id,
        item_id: match.found_item_id,
        handover_location: handoverLocation,
      });
      setHandovers((p) => ({ ...p, [match.id]: data }));
      showToast("Handover scheduled & 6-digit OTP issued", "success");
    } catch (err) {
      showToast(err?.response?.data?.detail || "Failed to start handover", "error");
    }
  };

  const fetchOtp = async (handoverId) => {
    try {
      const data = await recoveryApi.getOtp(handoverId);
      setOtps((p) => ({ ...p, [handoverId]: data.otp }));
    } catch (err) {
      showToast(err?.response?.data?.detail || "Only the verified owner can view the OTP", "error");
    }
  };

  const verifyOtp = async (e, handoverId, matchId) => {
    e.preventDefault();
    try {
      const data = await recoveryApi.verifyOtp(handoverId, otpInputs[handoverId] || "");
      setHandovers((p) => ({ ...p, [matchId]: data }));
      showToast("Handover verified! Audit receipt signed.", "success");
      await loadData();
    } catch (err) {
      showToast(err?.response?.data?.detail || "Invalid 6-digit OTP", "error");
    }
  };

  const startDirectClaimHandover = async (claim, itemId) => {
    try {
      const handoverLocation = spots[`claim-${claim.id}`] || "Security Desk - Main Gate";
      const data = await recoveryApi.startHandover({
        claim_id: claim.id,
        item_id: itemId,
        handover_location: handoverLocation,
      });
      setItemHandovers((p) => ({ ...p, [itemId]: data }));
      showToast("Direct-claim handover scheduled & 6-digit OTP issued", "success");
    } catch (err) {
      showToast(err?.response?.data?.detail || "Failed to schedule handover", "error");
    }
  };

  const resolveClaim = async (claimId, action) => {
    try {
      await claimsApi.resolve(claimId, action);
      showToast(`Claim ${action}d`, "success");
      await loadData();
    } catch (err) {
      showToast(err?.response?.data?.detail || "Failed to update claim", "error");
    }
  };

  const verifiedMatches = matches.filter((m) => m.status === "verified" || m.status === "returned");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#111827]">Claims &amp; Physical Recovery</h1>
        <p className="text-xs text-[#64748B]">
          Manage incoming direct claims, schedule safe handovers, and confirm returns with 6-digit OTPs.
        </p>
      </div>

      {/* Verified Matches -> Handover */}
      <div className="space-y-4">
        <h2 className="text-sm font-bold text-[#111827]">Verified Matches Ready for Handover</h2>
        {verifiedMatches.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-white p-6 text-xs text-[#64748B]">
            No verified matches yet. Complete ownership verification first.
          </div>
        ) : (
          verifiedMatches.map((m) => {
            const ho = handovers[m.id];
            return (
              <div key={m.id} className="space-y-3 rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-bold text-[#111827]">
                    {m.lost_item?.title} ↔ {m.found_item?.title}
                  </div>
                  <span className="rounded-md bg-[#16A34A]/10 px-2.5 py-0.5 text-[11px] font-bold uppercase text-[#16A34A]">
                    {ho ? ho.status : "verified"}
                  </span>
                </div>

                {!ho ? (
                  <div className="flex flex-wrap gap-2">
                    <input
                      value={spots[m.id] || "Security Desk - Main Gate"}
                      onChange={(e) => setSpots({ ...spots, [m.id]: e.target.value })}
                      aria-label="Handover pickup location"
                      className="flex-1 min-w-52 rounded-xl border border-[#E5E7EB] px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => startHandover(m)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#635BFF] px-4 py-2 text-xs font-semibold text-white"
                    >
                      <KeyRound className="h-3.5 w-3.5" aria-hidden="true" /> Schedule Handover &amp; Issue OTP
                    </button>
                  </div>
                ) : (
                  <OtpHandoverBox
                    handover={ho}
                    currentUser={user}
                    revealedOtp={otps[ho.id]}
                    otpInput={otpInputs[ho.id]}
                    onOtpInputChange={(val) => setOtpInputs({ ...otpInputs, [ho.id]: val })}
                    onFetchOtp={fetchOtp}
                    onVerifyOtp={(e) => verifyOtp(e, ho.id, m.id)}
                  />
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Incoming Direct Claims on My Reports */}
      <div className="space-y-3">
        <h2 className="text-sm font-bold text-[#111827]">Incoming Direct Claims on Your Reports</h2>
        {Object.keys(claimsByItem).length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-white p-6 text-xs text-[#64748B]">
            No incoming direct claims on your reported items.
          </div>
        ) : (
          myItems
            .filter((it) => claimsByItem[it.id])
            .map((it) => (
              <div key={it.id} className="space-y-3 rounded-2xl border border-[#E5E7EB] bg-white p-5">
                <div className="text-sm font-bold text-[#111827]">{it.title}</div>
                {claimsByItem[it.id].map((c) => (
                  <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3 text-xs">
                    <div>
                      <div className="font-semibold text-[#111827]">{c.claimant_name}</div>
                      <div className="text-[#64748B]">{c.message}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded px-2 py-0.5 text-[10px] font-bold uppercase text-[#64748B]">{c.status}</span>
                      {c.status === "pending" && (
                        <>
                          <button
                            type="button"
                            onClick={() => resolveClaim(c.id, "approve")}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#16A34A] px-3 py-1.5 font-semibold text-white"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => resolveClaim(c.id, "reject")}
                            className="rounded-lg bg-[#DC2626] px-3 py-1.5 font-semibold text-white"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {c.status === "approved" && !itemHandovers[it.id] && (
                        <button
                          type="button"
                          onClick={() => startDirectClaimHandover(c, it.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#635BFF] px-3 py-1.5 font-semibold text-white"
                        >
                          <KeyRound className="h-3.5 w-3.5" aria-hidden="true" /> Schedule Handover
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {itemHandovers[it.id] && (
                  <OtpHandoverBox
                    handover={itemHandovers[it.id]}
                    currentUser={user}
                    otpInput={otpInputs[itemHandovers[it.id].id]}
                    onOtpInputChange={(val) =>
                      setOtpInputs({ ...otpInputs, [itemHandovers[it.id].id]: val })
                    }
                    onVerifyOtp={(e) => verifyOtp(e, itemHandovers[it.id].id, `item-${it.id}`)}
                    labelPrefix="Direct Claim Handover"
                  />
                )}
              </div>
            ))
        )}
      </div>
    </div>
  );
}
