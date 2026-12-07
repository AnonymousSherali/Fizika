"""
Ikki xavfsizlik qoidasi:
1. Mashq banki (saytda javoblari bilan ochiq) va nazorat banki (yopiq) aralashmaydi.
2. Modellarning kutilgan natijalari faqat o'qituvchiga serverdan beriladi — ochiq saytda yo'q.
"""
from pathlib import Path

import pytest

from apps.quizzes.models import Attempt, Pool, Problem, Question

from .test_assignments import test_payload

pytestmark = pytest.mark.django_db

SITE = Path(__file__).resolve().parents[2]


def test_public_endpoints_serve_only_practice_pool(api):
    control_ids = set(Question.objects.filter(pool=Pool.NAZORAT).values_list("id", flat=True))
    assert control_ids  # conftest nazorat bankini yaratgan
    bank = api.get("/api/v1/quiz/bank/").data
    assert bank["questions"] and not {q["id"] for q in bank["questions"]} & control_ids
    control_problems = set(Problem.objects.filter(pool=Pool.NAZORAT).values_list("id", flat=True))
    assert not {p["id"] for p in bank["problems"]} & control_problems
    practice = api.get("/api/v1/quiz/practice/?count=200").data
    assert practice and not {q["id"] for q in practice} & control_ids


def test_self_started_attempt_uses_practice_pool(api, auth, student):
    # O'quvchining o'zi boshlagan test javoblarni darhol ko'rsatadi — nazorat savollari unga tushmasin
    auth(api, student)
    r = api.post("/api/v1/quiz/attempts/", {"topics": ["kepler"], "count": 30, "problems": 5}, format="json")
    assert r.status_code == 201
    att = Attempt.objects.get(pk=r.data["id"])
    pools = {it.question.pool for it in att.items.filter(question__isnull=False)}
    pools |= {it.problem.pool for it in att.items.filter(problem__isnull=False)}
    assert pools == {Pool.MASHQ}


def test_assignment_attempt_uses_control_pool(api, auth, teacher, student, classroom):
    auth(api, teacher)
    payload = test_payload(classroom, quiz_config={"topics": ["kepler"], "count": 10, "problems": 3})
    aid = api.post("/api/v1/assignments/", payload, format="json").data["id"]
    auth(api, student)
    r = api.post("/api/v1/quiz/attempts/", {"assignment_id": aid}, format="json")
    assert r.status_code == 201
    att = Attempt.objects.get(pk=r.data["id"])
    assert {it.question.pool for it in att.items.filter(question__isnull=False)} == {Pool.NAZORAT}
    # Masalalar: nazorat bankidan yoki parametrli (sonlari har urinishda yangi) mashq masalalari
    for it in att.items.filter(problem__isnull=False).select_related("problem"):
        assert it.problem.pool == Pool.NAZORAT or it.problem.params


def test_assignment_without_control_questions_explains(api, auth, teacher, student, classroom):
    Question.objects.filter(topic__key="kepler", pool=Pool.NAZORAT).update(status="archived")
    Problem.objects.filter(topic__key="kepler", pool=Pool.NAZORAT).update(status="archived")
    auth(api, teacher)
    payload = test_payload(classroom, quiz_config={"topics": ["kepler"], "count": 5, "problems": 0})
    aid = api.post("/api/v1/assignments/", payload, format="json").data["id"]
    auth(api, student)
    r = api.post("/api/v1/quiz/attempts/", {"assignment_id": aid}, format="json")
    assert r.status_code == 400 and "nazorat" in str(r.data)


def test_teacher_own_questions_default_to_control(api, auth, teacher):
    auth(api, teacher)
    q = Question.objects.filter(pool=Pool.MASHQ).first()
    r = api.post("/api/v1/quiz/questions/", {
        "topic": q.topic.key, "text_uz": "Yangi nazorat savoli?", "correct_index": 0,
        "options": [{"uz": "A"}, {"uz": "B"}, {"uz": "C"}, {"uz": "D"}]}, format="json")
    assert r.status_code == 201, r.data
    assert r.data["pool"] == Pool.NAZORAT


def test_topics_report_control_counts(api):
    t = next(x for x in api.get("/api/v1/quiz/topics/").data if x["key"] == "kepler")
    assert t["questions"] > 0 and t["control"] > 0


def test_expected_results_only_for_teacher(api, auth, teacher, student):
    assert api.get("/api/v1/simulations/mayatnik/expected/").status_code in (401, 403)
    auth(api, student)
    assert api.get("/api/v1/simulations/mayatnik/expected/").status_code == 403
    auth(api, teacher)
    rows = api.get("/api/v1/simulations/mayatnik/expected/").data
    assert rows and "2.006" in rows[0]["text"]


def test_expected_results_not_in_public_site():
    # Avval model-tools.js da TEACHER obyekti va ?oqituvchi=1 bilan istalgan o'quvchiga ochilardi
    needles = ["T ≈ 2.006 s", "λ_kr = hc/A ≈ 654 nm", "C ≈ 44.25 pF"]
    for path in SITE.rglob("*"):
        rel = path.relative_to(SITE).parts
        if not path.is_file() or rel[0] in ("backend", "node_modules", ".git", "tools") or \
                path.suffix not in (".js", ".html", ".json"):
            continue
        text = path.read_text(encoding="utf-8", errors="ignore")
        for n in needles:
            assert n not in text, f"{path}: kutilgan natija ochiq saytda"
        assert "oqituvchi=1" not in text or path.name == "model-tools.js", path  # faqat tarixiy izoh
