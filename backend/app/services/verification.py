import re
from typing import Any, Dict, List, Optional

from rapidfuzz import fuzz

from app.services.llm_client import generate_json

ZERO_LEAKAGE_TEMPLATES = [
    "Does this item have any specific tags, stickers, engravings, or distinguishing markings?",
    "Can you describe any unique scratches, damage, or internal contents inside the item?",
    "What specific personal detail or customization would prove this item belongs to you?",
]

STOPWORDS = {
    "a", "an", "the", "and", "or", "in", "on", "at", "to", "for", "with", "of",
    "by", "is", "it", "its", "has", "have", "small", "very", "there", "some", "inside",
}

BLOCKED_CONTEXT_WORDS = {"where", "location", "found", "date", "time", "reporter", "finder"}

QUESTION_SYSTEM_PROMPT = """You help verify rightful ownership of a found item WITHOUT leaking private details.
You are given the LOST report and the FOUND report (including a private vaulted hidden_attribute).
Generate {n} concise challenge question(s) that:
1. Ask about permanent or non-public characteristics (e.g., tags, initials, stickers, serial numbers, scratches, contents, brand).
2. NEVER reveal the answer or ask where/when the finder found it.
3. Have a concrete ground_truth string and comma-separated key_terms.

Return ONLY a JSON array of objects:
[{"question": "...", "ground_truth": "...", "key_terms": "term1, term2"}]"""

GRADING_SYSTEM_PROMPT = """You verify ownership of a lost item by comparing the claimant's answer against the ground truth.
Be lenient about phrasing, synonyms, and word order, but strict about actual facts.
Return ONLY valid JSON:
{"correct": true/false, "confidence": 0.0-1.0, "explanation": "short reason"}"""


def extract_key_terms(hidden_attribute: str, pre_tagged_terms: Optional[str] = None) -> List[str]:
    if pre_tagged_terms and pre_tagged_terms.strip():
        terms = [t.strip().lower() for t in pre_tagged_terms.split(",") if t.strip()]
        if terms:
            return terms

    cleaned = re.sub(r"[^\w\s.]", " ", (hidden_attribute or "").lower())
    words = [w.strip(".") for w in cleaned.split() if len(w.strip(".")) >= 2 and w.lower() not in STOPWORDS]
    unique: List[str] = []
    for w in words:
        if w and w not in unique:
            unique.append(w)
    return unique[:5] if unique else ["verified"]


def generate_zero_leakage_questions(
    lost_report: Dict[str, Any],
    found_report: Dict[str, Any],
    n: int = 2,
) -> List[Dict[str, str]]:
    hidden = (found_report.get("hidden_attribute") or "").strip()
    pre_terms = found_report.get("key_terms") or ""

    # Try LLM generation first
    prompt = QUESTION_SYSTEM_PROMPT.replace("{n}", str(n))
    user_prompt = f"LOST REPORT:\n{lost_report}\n\nFOUND REPORT:\n{found_report}"
    llm_res = generate_json(prompt, user_prompt)

    questions: List[Dict[str, str]] = []
    if isinstance(llm_res, list):
        for q in llm_res:
            if isinstance(q, dict) and q.get("question"):
                q_lower = q["question"].lower()
                # Zero-leakage guard: ensure none of the secret key terms appear in the question!
                secret_terms = extract_key_terms(hidden, pre_terms) if hidden else []
                leaked = any(len(t) > 2 and t in q_lower for t in secret_terms)
                blocked = any(bw in q_lower for bw in BLOCKED_CONTEXT_WORDS)
                if not leaked and not blocked:
                    questions.append({
                        "question": str(q["question"]).strip(),
                        "ground_truth": str(q.get("ground_truth") or hidden or found_report.get("description", "")),
                        "key_terms": str(q.get("key_terms") or pre_terms),
                    })

    # Always ensure the vaulted hidden attribute is tested with zero leakage if LLM skipped or failed
    if hidden and (not questions or len(questions) < 1):
        idx = (len(hidden) + len(found_report.get("description", ""))) % len(ZERO_LEAKAGE_TEMPLATES)
        questions.insert(0, {
            "question": ZERO_LEAKAGE_TEMPLATES[idx],
            "ground_truth": hidden,
            "key_terms": pre_terms or ", ".join(extract_key_terms(hidden)),
        })

    # Add secondary non-leaking attribute question if n > 1 and found report has details missing from lost
    if len(questions) < n and found_report.get("brand") and not lost_report.get("brand"):
        questions.append({
            "question": "What brand or manufacturer is printed on the item?",
            "ground_truth": str(found_report["brand"]),
            "key_terms": str(found_report["brand"]).lower(),
        })
    if len(questions) < n and found_report.get("color") and not lost_report.get("color"):
        questions.append({
            "question": "What is the primary color of the item?",
            "ground_truth": str(found_report["color"]),
            "key_terms": str(found_report["color"]).lower(),
        })
    if not questions:
        desc = str(found_report.get("description") or found_report.get("title") or "")
        questions.append({
            "question": "Please describe one unique identifying feature, marking, or detail of your item.",
            "ground_truth": desc,
            "key_terms": ", ".join(extract_key_terms(desc)),
        })

    return questions[:n]


def grade_verification_answer(
    question: str,
    ground_truth: str,
    claimant_answer: str,
    key_terms: Optional[str] = None,
) -> Dict[str, Any]:
    answer_clean = (claimant_answer or "").strip().lower()
    if not answer_clean:
        return {
            "correct": False,
            "confidence": 0.95,
            "matched_terms": [],
            "explanation": "No answer was provided.",
        }

    # 1. Deterministic key-term check (TRACE anti-fraud core)
    expected_terms = extract_key_terms(ground_truth, key_terms)
    matched: List[str] = []
    for term in expected_terms:
        norm_term = term.replace(".", "")
        norm_ans = answer_clean.replace(".", "")
        if term in answer_clean or (norm_term and norm_term in norm_ans):
            matched.append(term)

    # Compare content tokens (excluding stopwords) so shared filler words like "on" or "the" don't inflate similarity
    ans_tokens = [w for w in re.findall(r"[a-z0-9]+", answer_clean) if w not in STOPWORDS]
    gt_tokens = [w for w in re.findall(r"[a-z0-9]+", (ground_truth or "").lower()) if w not in STOPWORDS]
    fuzzy_sim = (
        fuzz.token_set_ratio(" ".join(ans_tokens), " ".join(gt_tokens)) / 100.0
        if ans_tokens and gt_tokens
        else 0.0
    )

    # High-confidence deterministic match
    if len(matched) >= max(1, min(2, len(expected_terms))) or fuzzy_sim >= 0.78:
        return {
            "correct": True,
            "confidence": round(max(0.88, fuzzy_sim), 2),
            "matched_terms": matched,
            "explanation": f"Verified matching distinctive details ({', '.join(matched) if matched else 'semantic match'}).",
        }

    # 2. Try LLM semantic grading for phrasing/synonyms
    llm_grade = generate_json(
        GRADING_SYSTEM_PROMPT,
        f"Question: {question}\nGround truth: {ground_truth}\nClaimant answer: {claimant_answer}",
    )
    if isinstance(llm_grade, dict) and "correct" in llm_grade:
        return {
            "correct": bool(llm_grade["correct"]),
            "confidence": float(llm_grade.get("confidence", 0.7)),
            "matched_terms": matched,
            "explanation": str(llm_grade.get("explanation") or "Evaluated semantically."),
        }

    # 3. Deterministic fallback when LLM unavailable
    if matched:
        return {
            "correct": True,
            "confidence": 0.72,
            "matched_terms": matched,
            "explanation": f"Matched key detail(s): {', '.join(matched)}.",
        }

    # Borderline vs confident rejection
    conf = 0.45 if fuzzy_sim >= 0.40 else 0.85
    return {
        "correct": False,
        "confidence": conf,
        "matched_terms": [],
        "explanation": "Submitted answer did not match the vaulted distinguishing details.",
    }
