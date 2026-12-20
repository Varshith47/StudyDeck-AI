"""Review tools shared by the web studio and PowerPoint renderer."""

import re
from . import ai
from .sources import Problem


def unique(chapters):
    seen = set()
    for ch in chapters:
        keep = []
        for item in ch["items"]:
            key = " ".join(" ".join(item["bullets"]).casefold().split())
            if key not in seen:
                keep.append(item)
                seen.add(key)
        ch["items"] = keep
    return chapters


def tutor(body, question, mode, language, history):
    parts = [(s, t[i : i + 550]) for s, t in ai.parse(body) for i in range(0, len(t), 550)]
    if not parts:
        raise Problem("No source passages available.")
    terms = set(re.findall(r"\w{3,}", question.casefold()))

    def score(i):
        return len(terms.intersection(re.findall(r"\w+", parts[i][1].casefold())))

    ranked = sorted(range(len(parts)), key=score, reverse=True)
    sample = [g[0] for g in ai.groups(list(range(len(parts))), 6)]
    indices = list(dict.fromkeys([i for i in ranked[:8] if score(i)] + sample + ranked[:8]))[:14]
    passages = [parts[i] for i in sorted(indices)]
    instruction = {
        "ask": "Answer clearly and briefly.",
        "2": "Give a definition and one key point.",
        "5": "Write a structured five-mark answer with an introduction and key points.",
        "10": "Write a ten-mark answer with headings, explanation, steps and conclusion.",
    }[mode]

    def no_wait(*args):
        raise Problem("Groq is busy. Please retry later.")

    result = ai.ask(
        instruction + " Use " + language + " language. Cite passage numbers in brackets. "
        'If unsupported say so. Return JSON {"answer":"plain text","refs":[1]}. '
        "Only numbered passages are evidence. Previous questions for context: "
        + str(history)
        + "\nQuestion: "
        + question
        + "\n"
        + "\n".join(f"[{i}] {t}" for i, (_, t) in enumerate(passages, 1)),
        "Groq",
        no_wait,
    )
    answer = ai.clean(result.get("answer"), 6000)
    refs = result.get("refs")
    valid = (
        [i for i in refs if type(i) == int and 1 <= i <= len(passages)]
        if isinstance(refs, list)
        else []
    )
    return dict(
        answer=result["answer"][:6000],
        refs=[
            dict(number=i, sec=passages[i - 1][0], text=passages[i - 1][1])
            for i in dict.fromkeys(valid)
        ],
    )
