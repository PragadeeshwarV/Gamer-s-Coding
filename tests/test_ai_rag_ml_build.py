import uuid
from fastapi.testclient import TestClient
from backend.app.main import app


def _register_user(client: TestClient, tag: str) -> str:
    email = f"{tag}-{uuid.uuid4().hex[:8]}@example.com"
    r = client.post(
        "/api/auth/register",
        json={
            "email": email,
            "password": "StrongPassword!123",
            "confirmPassword": "StrongPassword!123",
            "fullName": f"Engineer {tag}",
        },
    )
    assert r.status_code == 200, r.text
    login = client.post(
        "/api/auth/login",
        json={"email": email, "password": "StrongPassword!123"},
    )
    assert login.status_code == 200, login.text
    return login.json()["token"]


def test_rag_ingest_query_citations_and_strict_user_isolation():
    with TestClient(app) as client:
        tok_a = _register_user(client, "ragA")
        tok_b = _register_user(client, "ragB")

        hdr_a = {"Authorization": f"Bearer {tok_a}"}
        hdr_b = {"Authorization": f"Bearer {tok_b}"}

        # Ingest knowledge doc as User A
        ing = client.post(
            "/api/rag/documents",
            headers=hdr_a,
            json={
                "title": "PostgreSQL MVCC Notes",
                "sourceType": "note",
                "content": (
                    "PostgreSQL uses Multi-Version Concurrency Control (MVCC) so readers never block writers. "
                    "Each tuple stores transaction visibility timestamps xmin and xmax. "
                    "Write-Ahead Logging (WAL) appends changes sequentially before dirty buffer pages flush to disk."
                ),
            },
        )
        assert ing.status_code == 200, ing.text
        doc_id = ing.json()["document"]["id"]
        assert ing.json()["document"]["chunkCount"] >= 1

        # Query as User A -> retrieves real grounded citation & metrics
        qry_a = client.post(
            "/api/rag/query",
            headers=hdr_a,
            json={"query": "How does PostgreSQL MVCC avoid reader blocking?", "topK": 3},
        )
        assert qry_a.status_code == 200, qry_a.text
        qdata = qry_a.json()
        assert len(qdata["citations"]) >= 1
        assert qdata["citations"][0]["documentId"] == doc_id
        assert qdata["metrics"]["latencyMs"] >= 0

        # Query as User B -> MUST NOT leak User A's indexed documents
        qry_b = client.post(
            "/api/rag/query",
            headers=hdr_b,
            json={"query": "PostgreSQL MVCC xmin xmax", "topK": 3},
        )
        assert qry_b.status_code == 200
        assert qry_b.json()["citations"] == []
        assert qry_b.json()["mode"] == "rag-empty-index"

        # User B cannot delete User A's RAG document
        del_b = client.delete(f"/api/rag/documents/{doc_id}", headers=hdr_b)
        assert del_b.status_code == 404

        del_a = client.delete(f"/api/rag/documents/{doc_id}", headers=hdr_a)
        assert del_a.status_code == 200


def test_ml_analytics_simulator_build_projects_and_sqlite_sandbox():
    with TestClient(app) as client:
        tok_a = _register_user(client, "buildA")
        tok_b = _register_user(client, "buildB")
        hdr_a = {"Authorization": f"Bearer {tok_a}"}
        hdr_b = {"Authorization": f"Bearer {tok_b}"}

        # 1. Learner ML analytics snapshot
        ana = client.get("/api/analytics/learner", headers=hdr_a)
        assert ana.status_code == 200, ana.text
        assert "recommendations" in ana.json()
        assert "activitySummary" in ana.json()

        # 2. ML convergence simulation (linear regression & kmeans)
        sim1 = client.post(
            "/api/analytics/ml-lab/simulate",
            headers=hdr_a,
            json={"algorithm": "linear_regression", "learningRate": 0.08, "iterations": 10},
        )
        assert sim1.status_code == 200
        steps = sim1.json()["steps"]
        assert len(steps) == 10
        assert steps[-1]["mseLoss"] < steps[0]["mseLoss"]

        sim2 = client.post(
            "/api/analytics/ml-lab/simulate",
            headers=hdr_a,
            json={"algorithm": "kmeans", "kClusters": 2, "iterations": 6},
        )
        assert sim2.status_code == 200
        assert len(sim2.json()["steps"]) >= 1

        # 3. Ephemeral SQLite sandbox
        sql_res = client.post(
            "/api/build/sqlite-sandbox",
            headers=hdr_a,
            json={
                "setupSql": "CREATE TABLE items (id INT, name TEXT); INSERT INTO items VALUES (1, 'B-Tree');",
                "querySql": "SELECT * FROM items;",
            },
        )
        assert sql_res.status_code == 200
        assert sql_res.json()["success"] is True
        assert sql_res.json()["rows"] == [{"id": 1, "name": "B-Tree"}]

        # 4. Build project CRUD with strict user ownership
        created = client.post(
            "/api/build/projects",
            headers=hdr_a,
            json={
                "title": "Distributed Cache Spec",
                "category": "system_design",
                "summary": "LRU + WAL blueprint",
                "payload": {"tiers": 4},
            },
        )
        assert created.status_code == 200
        pid = created.json()["project"]["id"]

        list_b = client.get("/api/build/projects", headers=hdr_b)
        assert all(p["id"] != pid for p in list_b.json()["projects"])
        assert client.delete(f"/api/build/projects/{pid}", headers=hdr_b).status_code == 404
        assert client.delete(f"/api/build/projects/{pid}", headers=hdr_a).status_code == 200

        # 5. AI providers status endpoint
        prov = client.get("/api/ai/providers", headers=hdr_a)
        assert prov.status_code == 200
        assert len(prov.json()["providers"]) >= 3
