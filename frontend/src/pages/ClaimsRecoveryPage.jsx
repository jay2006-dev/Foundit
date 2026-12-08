import { useEffect, useState } from "react";
import { CheckCircle2, KeyRound, ShieldCheck } from "lucide-react";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";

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
    const [mRes, itemsRes] = await Promise.all([
      api.get("/matches", { params: user.role === "admin" ? { all_matches: true } : {} }),
      api.get("/items", { params: { mine: true } }),
    ]);
    const matchList = Array.isArray(mRes.data) ? mRes.data : [];
    setMatches(matchList);
    const mine = Array.isArray(itemsRes.data) ? itemsRes.data : [];
    setMyItems(mine);

    const hoMap = {};
    for (const m of matchList) {
      if (m.status === "verified" || m.status === "returned") {
        const { data } = await api.get(`/recovery/handover/match/${m.id}`);
        if (data) hoMap[m.id] = data;
      }
    }
    setHandovers(hoMap);

    const claimMap = {};
    const itemHoMap = {};
    for (const it of mine) {
      const { data } = await api.get(`/claims/item/${it.id}`);
      if (Array.isArray(data) && data.length > 0) {
        claimMap[it.id] = data;
        if (data.some((c) => c.status === "approved")) {
          const hoRes = await api.get(`/recovery/handover/item/${it.id}`);
          if (hoRes.data) itemHoMap[it.id] = hoRes.data;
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
      const location = spots[match.id] || "Security Desk - Main Gate";
      const { data } = await api.post("/recovery/handover/start", {
        match_id: match.id,
        item_id: match.found_item_id,
        handover_location: location,
      });
      setHandovers((p) => ({ ...p, [match.id]: data }));
      showToast("Handover scheduled & 6-digit OTP issued", "success");
    } catch (err) {
      showToast(err?.response?.data?.detail || "Failed to start handover", "error");
    }
  };

  const fetchOtp = async (handoverId) => {
    try {
      const { data } = await api.get(`/recovery/handover/${handoverId}/otp`);
      setOtps((p) => ({ ...p, [handoverId]: data.otp }));
    } catch (err) {
      showToast(err?.response?.data?.detail || "Only the verified owner can view the OTP", "error");
    }
  };

  const verifyOtp = async (e, handoverId, matchId) => {
    e.preventDefault();
    try {
      const { data } = await api.post(`/recovery/handover/${handoverId}/verify`, {
        otp: otpInputs[handoverId] || "",
      });
      setHandovers((p) => ({ ...p, [matchId]: data }));
      showToast("Handover verified! Audit receipt signed.", "success");
      await loadData();
    } catch (err) {
      showToast(err?.response?.data?.detail || "Invalid 6-digit OTP", "error");
    }
  };

  const startDirectClaimHandover = async (claim, itemId) => {
    try {
      const location = spots[`claim-${claim.id}`] || "Security Desk - Main Gate";
      const { data } = await api.post("/recovery/handover/start", {
        claim_id: claim.id,
        item_id: itemId,
        handover_location: location,
      });
      setItemHandovers((p) => ({ ...p, [itemId]: data }));
      showToast("Direct-claim handover scheduled & 6-digit OTP issued", "success");
    } catch (err) {
      showToast(err?.response?.data?.detail || "Failed to schedule handover", "error");
    }
  };

  const resolveClaim = async (claimId, action) => {
    try {
      await api.post(`/claims/${claimId}/${action}`);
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
              <div key={m.id} className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-2xs space-y-3">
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
                      className="flex-1 min-w-52 rounded-xl border border-[#E5E7EB] px-3 py-2 text-xs"
                    />
                    <button
                      onClick={() => startHandover(m)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#635BFF] px-4 py-2 text-xs font-semibold text-white"
                    >
                      <KeyRound className="h-3.5 w-3.5" /> Schedule Handover &amp; Issue OTP
                    </button>
                  </div>
                ) : ho.status === "completed" ? (
                  <div className="rounded-xl border border-[#16A34A]/30 bg-[#16A34A]/5 p-3.5 text-xs space-y-1">
                    <div className="flex items-center gap-1.5 font-bold text-[#16A34A]">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Item Returned &amp; Cryptographic Receipt Issued</span>
                    </div>
                    <div className="text-[#64748B]">Location: {ho.handover_location}</div>
                    <div className="break-all font-mono text-[10px] text-[#111827]">
                      SHA-256 Receipt: {ho.audit_receipt_hash}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-4 text-xs">
                    <div>Pickup Spot: <strong>{ho.handover_location}</strong></div>
                    {user.id === ho.claimant_id && (
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          onClick={() => fetchOtp(ho.id)}
                          className="rounded-lg border border-[#635BFF]/30 bg-white px-3 py-1.5 font-semibold text-[#635BFF]"
                        >
                          Show My 6-Digit Pickup OTP
                        </button>
                        {otps[ho.id] && (
                          <span className="rounded-lg bg-[#111827] px-3 py-1.5 font-mono text-sm font-bold tracking-widest text-white">
                            {otps[ho.id]}
                          </span>
                        )}
                      </div>
                    )}
                    {(user.id === ho.holder_id || user.role === "admin") && (
                      <form onSubmit={(e) => verifyOtp(e, ho.id, m.id)} className="flex gap-2">
                        <input
                          maxLength={6}
                          value={otpInputs[ho.id] || ""}
                          onChange={(e) => setOtpInputs({ ...otpInputs, [ho.id]: e.target.value })}
                          placeholder="Enter 6-digit OTP from claimant"
                          className="w-56 rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 font-mono text-xs"
                        />
                        <button className="rounded-xl bg-[#16A34A] px-4 py-2 font-semibold text-white">
                          Confirm Return
                        </button>
                      </form>
                    )}
                  </div>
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
              <div key={it.id} className="rounded-2xl border border-[#E5E7EB] bg-white p-5 space-y-3">
                <div className="text-sm font-bold text-[#111827]">{it.title}</div>
                {claimsByItem[it.id].map((c) => (
                  <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F8FAFC] p-3 text-xs border border-[#E5E7EB]">
                    <div>
                      <div className="font-semibold text-[#111827]">{c.claimant_name}</div>
                      <div className="text-[#64748B]">{c.message}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded px-2 py-0.5 text-[10px] font-bold uppercase text-[#64748B]">{c.status}</span>
                      {c.status === "pending" && (
                        <>
                          <button
                            onClick={() => resolveClaim(c.id, "approve")}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#16A34A] px-3 py-1.5 font-semibold text-white"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" /> Approve
                          </button>
                          <button
                            onClick={() => resolveClaim(c.id, "reject")}
                            className="rounded-lg bg-[#DC2626] px-3 py-1.5 font-semibold text-white"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      {c.status === "approved" && !itemHandovers[it.id] && (
                        <button
                          onClick={() => startDirectClaimHandover(c, it.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#635BFF] px-3 py-1.5 font-semibold text-white"
                        >
                          <KeyRound className="h-3.5 w-3.5" /> Schedule Handover
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {itemHandovers[it.id] && (
                  <div className="rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3 text-xs space-y-2">
                    <div>
                      Direct Claim Handover ({itemHandovers[it.id].status}) at{" "}
                      <strong>{itemHandovers[it.id].handover_location}</strong>
                    </div>
                    {itemHandovers[it.id].status === "completed" ? (
                      <div className="break-all font-mono text-[10px] text-[#16A34A]">
                        SHA-256 Receipt: {itemHandovers[it.id].audit_receipt_hash}
                      </div>
                    ) : (
                      <form
                        onSubmit={(e) => verifyOtp(e, itemHandovers[it.id].id, `item-${it.id}`)}
                        className="flex gap-2"
                      >
                        <input
                          maxLength={6}
                          value={otpInputs[itemHandovers[it.id].id] || ""}
                          onChange={(e) =>
                            setOtpInputs({ ...otpInputs, [itemHandovers[it.id].id]: e.target.value })
                          }
                          placeholder="Enter 6-digit OTP from claimant"
                          className="w-56 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 font-mono text-xs"
                        />
                        <button className="rounded-lg bg-[#16A34A] px-3 py-1.5 font-semibold text-white">
                          Confirm Return
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </div>
            ))
        )}
      </div>
    </div>
  );
}
