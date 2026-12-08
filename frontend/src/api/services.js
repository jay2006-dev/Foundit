import api from "./client";

/** Item discovery, AI image analysis, and report submission endpoints. */
export const itemsApi = {
  /** Fetch public or user-owned item reports matching optional filters. */
  async list(params = {}) {
    const { data } = await api.get("/items", { params });
    return Array.isArray(data) ? data : [];
  },
  /** Submit a new lost/found report (multipart FormData). */
  async create(formData) {
    const { data } = await api.post("/items", formData);
    return data;
  },
  /** Analyze an uploaded image with the vision pipeline. */
  async analyzeImage(formData) {
    const { data } = await api.post("/items/analyze-image", formData);
    return data;
  },
};

/** Direct ownership claims endpoints. */
export const claimsApi = {
  /** Submit a direct ownership claim against an item report. */
  async create(targetItemId, message) {
    const { data } = await api.post("/claims", {
      target_item_id: targetItemId,
      message,
    });
    return data;
  },
  /** List claims attached to a specific item report. */
  async listForItem(itemId) {
    const { data } = await api.get(`/claims/item/${itemId}`);
    return Array.isArray(data) ? data : [];
  },
  /** Approve or reject an incoming claim ("approve" | "reject"). */
  async resolve(claimId, action) {
    const { data } = await api.post(`/claims/${claimId}/${action}`);
    return data;
  },
};

/** Potential matches & AI orchestration endpoints. */
export const matchesApi = {
  /** List matches visible to the current user (or all for admin). */
  async list(isAdmin = false) {
    const { data } = await api.get("/matches", {
      params: isAdmin ? { all_matches: true } : {},
    });
    return Array.isArray(data) ? data : [];
  },
};

/** Handover scheduling and 6-digit OTP verification endpoints. */
export const recoveryApi = {
  /** Retrieve handover metadata for a match, if scheduled. */
  async getHandoverForMatch(matchId) {
    const { data } = await api.get(`/recovery/handover/match/${matchId}`);
    return data;
  },
  /** Retrieve handover metadata for a direct claim item, if scheduled. */
  async getHandoverForItem(itemId) {
    const { data } = await api.get(`/recovery/handover/item/${itemId}`);
    return data;
  },
  /** Schedule a physical handover and generate a 6-digit SHA-256 OTP. */
  async startHandover(payload) {
    const { data } = await api.post("/recovery/handover/start", payload);
    return data;
  },
  /** Fetch the plaintext 6-digit OTP (claimant-only authorization). */
  async getOtp(handoverId) {
    const { data } = await api.get(`/recovery/handover/${handoverId}/otp`);
    return data;
  },
  /** Verify the claimant's 6-digit OTP and sign the return audit receipt. */
  async verifyOtp(handoverId, otp) {
    const { data } = await api.post(`/recovery/handover/${handoverId}/verify`, { otp });
    return data;
  },
};
