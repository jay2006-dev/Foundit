import hashlib
import io
import math
import os
import re
from typing import Dict, List, Optional

import numpy as np
from PIL import Image

from app.services.llm_client import embed_text_with_gemini

# Synonym expansion for lightweight semantic matching even offline
SEMANTIC_SYNONYMS: Dict[str, List[str]] = {
    "backpack": ["rucksack", "knapsack", "bag", "schoolbag", "daypack"],
    "rucksack": ["backpack", "bag", "pack"],
    "navy": ["blue", "dark blue"],
    "blue": ["navy", "azure", "cobalt"],
    "crimson": ["red", "maroon"],
    "maroon": ["red", "burgundy"],
    "laptop": ["notebook", "macbook", "computer", "ultrabook"],
    "notebook": ["laptop", "journal", "diary"],
    "earbuds": ["airpods", "headphones", "earphones", "headset"],
    "headphones": ["earphones", "earbuds", "headset"],
    "wallet": ["purse", "billfold", "cardholder"],
    "bottle": ["flask", "hydroflask", "tumbler", "thermos"],
    "flask": ["bottle", "thermos", "tumbler"],
    "grey": ["gray", "silver", "charcoal"],
    "gray": ["grey", "silver", "charcoal"],
    "silver": ["grey", "gray", "metallic"],
    "id": ["card", "badge", "identity", "license"],
    "keys": ["keychain", "keyring", "fob"],
    "watch": ["smartwatch", "timepiece", "wristband"],
}

_LOCAL_DIM = 384


def build_item_text(fields: dict) -> str:
    parts = [
        f"Title: {fields.get('title', '')}",
        f"Category: {fields.get('category', '')}",
        f"Color: {fields.get('color', '')}",
        f"Brand: {fields.get('brand', '')}",
        f"Material: {fields.get('material', '')}",
        f"Location: {fields.get('location', '')}",
        f"Description: {fields.get('description', '')}",
    ]
    return ". ".join(p for p in parts if not p.endswith(": ") and not p.endswith(": None"))


def _local_semantic_text_embedding(text: str, dim: int = _LOCAL_DIM) -> List[float]:
    """
    Deterministic L2-normalized semantic projection using word tokens,
    synonym expansion, and character trigrams (works 100% offline in <1ms).
    """
    vec = np.zeros(dim, dtype=np.float32)
    tokens = re.findall(r"[a-z0-9]+", (text or "").lower())
    if not tokens:
        return vec.tolist()

    def add_feature(feat: str, weight: float):
        digest = hashlib.sha256(feat.encode("utf-8")).digest()
        idx = int.from_bytes(digest[:4], "big") % dim
        sign = 1.0 if (digest[4] & 1) == 0 else -1.0
        vec[idx] += sign * weight

    for tok in tokens:
        add_feature(f"w:{tok}", 1.5)
        for syn in SEMANTIC_SYNONYMS.get(tok, []):
            add_feature(f"w:{syn}", 0.9)
        if len(tok) >= 3:
            for i in range(len(tok) - 2):
                add_feature(f"tri:{tok[i:i+3]}", 0.4)

    for i in range(len(tokens) - 1):
        add_feature(f"bi:{tokens[i]}_{tokens[i+1]}", 1.0)

    norm = float(np.linalg.norm(vec))
    if norm > 0:
        vec /= norm
    return vec.tolist()


def embed_text(text: str) -> List[float]:
    cleaned = (text or "").strip()
    if not cleaned:
        return [0.0] * _LOCAL_DIM

    # Try Gemini embedding if configured; fall back cleanly to local semantic hash
    gemini_vec = embed_text_with_gemini(cleaned)
    if gemini_vec and len(gemini_vec) > 0:
        arr = np.asarray(gemini_vec, dtype=np.float32)
        norm = float(np.linalg.norm(arr))
        if norm > 0:
            arr /= norm
        return arr.tolist()

    return _local_semantic_text_embedding(cleaned)


def _embed_pil_image(img: Image.Image) -> List[float]:
    img = img.convert("RGB").resize((128, 128))
    arr = np.asarray(img, dtype=np.float32) / 255.0

    features: List[float] = []
    for ch in range(3):
        hist, _ = np.histogram(arr[:, :, ch], bins=16, range=(0.0, 1.0))
        features.extend(hist.astype(np.float32).tolist())

    hsv = np.asarray(img.convert("HSV"), dtype=np.float32) / 255.0
    h_hist, _ = np.histogram(hsv[:, :, 0], bins=16, range=(0.0, 1.0))
    s_hist, _ = np.histogram(hsv[:, :, 1], bins=8, range=(0.0, 1.0))
    features.extend(h_hist.astype(np.float32).tolist())
    features.extend(s_hist.astype(np.float32).tolist())

    for qy in (0, 64):
        for qx in (0, 64):
            patch = arr[qy:qy + 64, qx:qx + 64]
            features.extend(patch.mean(axis=(0, 1)).tolist())
            features.extend(patch.std(axis=(0, 1)).tolist())

    gray = arr.mean(axis=2)
    gx = np.abs(np.diff(gray, axis=1))
    gy = np.abs(np.diff(gray, axis=0))
    ex_hist, _ = np.histogram(gx, bins=16, range=(0.0, 0.5))
    ey_hist, _ = np.histogram(gy, bins=16, range=(0.0, 0.5))
    features.extend(ex_hist.astype(np.float32).tolist())
    features.extend(ey_hist.astype(np.float32).tolist())

    vec = np.asarray(features, dtype=np.float32)
    norm = float(np.linalg.norm(vec))
    if norm > 0:
        vec /= norm
    return vec.tolist()


def embed_image_bytes(image_bytes: Optional[bytes]) -> Optional[List[float]]:
    if not image_bytes:
        return None
    try:
        img = Image.open(io.BytesIO(image_bytes))
        return _embed_pil_image(img)
    except Exception:
        return None


def embed_image(image_path: Optional[str]) -> Optional[List[float]]:
    """
    Generate an L2-normalized visual descriptor vector for an image path.
    """
    if not image_path or not os.path.exists(image_path):
        return None
    try:
        img = Image.open(image_path)
        return _embed_pil_image(img)
    except Exception:
        return None


def cosine_similarity(v1: Optional[List[float]], v2: Optional[List[float]]) -> Optional[float]:
    if not v1 or not v2:
        return None
    if len(v1) != len(v2):
        # Fallback if embeddings came from different backends (e.g., seeded vs Gemini)
        return None
    a = np.asarray(v1, dtype=np.float32)
    b = np.asarray(v2, dtype=np.float32)
    na = float(np.linalg.norm(a))
    nb = float(np.linalg.norm(b))
    if na == 0 or nb == 0:
        return None
    sim = float(np.dot(a, b) / (na * nb))
    return round(max(0.0, min(1.0, sim)), 4)
