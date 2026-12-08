import json
import re
from typing import Any, Dict, Optional

from app.config import settings

_genai_client = None


def _get_client():
    global _genai_client
    if _genai_client is not None:
        return _genai_client
    if not settings.gemini_api_key:
        return None
    try:
        from google import genai
        _genai_client = genai.Client(api_key=settings.gemini_api_key)
        return _genai_client
    except Exception:
        return None


def _extract_json(text: str) -> Any:
    cleaned = (text or "").strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
    cleaned = re.sub(r"\s*```$", "", cleaned)
    try:
        return json.loads(cleaned)
    except Exception:
        match = re.search(r"(\{.*\}|\[.*\])", cleaned, re.DOTALL)
        if match:
            return json.loads(match.group(1))
        raise ValueError("No valid JSON found in LLM response")


def generate_text(system_prompt: str, user_prompt: str) -> Optional[str]:
    client = _get_client()
    if client is None:
        return None
    try:
        resp = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=f"{system_prompt}\n\n{user_prompt}",
        )
        return (resp.text or "").strip() or None
    except Exception:
        return None


def generate_json(system_prompt: str, user_prompt: str) -> Optional[Any]:
    raw = generate_text(system_prompt, user_prompt)
    if not raw:
        return None
    try:
        return _extract_json(raw)
    except Exception:
        return None


def analyze_image_bytes(image_bytes: bytes, mime_type: str = "image/jpeg") -> Optional[Dict[str, Any]]:
    client = _get_client()
    if client is None:
        return None
    prompt = """Analyze this lost/found item image and extract structured attributes.
Return ONLY valid JSON with these exact keys:
{
  "suggested_title": "short 2-5 word title",
  "category": "one of Electronics, Wallet / Money, ID / Cards, Keys, Bags, Water Bottles, Clothing / Accessories, Books / Stationery, Documents, Other",
  "color": "primary color",
  "brand": "brand name or null",
  "material": "material or null",
  "description": "concise 1-2 sentence visual description",
  "distinguishing_features": "visible stickers, marks, or unique details or null"
}"""
    try:
        from google.genai import types
        resp = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=[
                types.Part.from_bytes(data=image_bytes, mime_type=mime_type),
                prompt,
            ],
        )
        data = _extract_json(resp.text or "")
        return data if isinstance(data, dict) else None
    except Exception:
        return None


def embed_text_with_gemini(text: str) -> Optional[list[float]]:
    client = _get_client()
    if client is None or not text.strip():
        return None
    try:
        resp = client.models.embed_content(
            model="gemini-embedding-001",
            contents=text,
        )
        if resp and resp.embeddings:
            return list(resp.embeddings[0].values)
    except Exception:
        return None
    return None
