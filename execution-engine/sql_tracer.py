"""
Deterministic Sandboxed SQL Execution & Visual Table Tracer.
Uses Python's built-in sqlite3 in-memory database with a strict authorizer
so learners can run CREATE, INSERT, SELECT, UPDATE, DELETE and watch tables animate.
"""

from __future__ import annotations

import json
import re
import sqlite3
import sys
import time
from typing import Any, Dict, List, Optional, Tuple


def _split_sql_with_lines(sql: str) -> List[Tuple[int, str]]:
    """Split SQL statements while preserving the starting 1-based line number of each statement."""
    statements: List[Tuple[int, str]] = []
    buf: List[str] = []
    start_line = 1
    in_single = False
    in_double = False
    in_line_comment = False
    line = 1
    i = 0
    n = len(sql)

    while i < n:
        ch = sql[i]
        nxt = sql[i + 1] if i + 1 < n else ""

        if in_line_comment:
            if ch == "\n":
                in_line_comment = False
                line += 1
            i += 1
            continue

        if not in_single and not in_double and ch == "-" and nxt == "-":
            in_line_comment = True
            i += 2
            continue

        if ch == "'" and not in_double:
            in_single = not in_single
        elif ch == '"' and not in_single:
            in_double = not in_double

        if not buf and not ch.isspace():
            start_line = line

        if ch == ";" and not in_single and not in_double:
            stmt = "".join(buf).strip()
            if stmt:
                statements.append((start_line, stmt))
            buf = []
        else:
            buf.append(ch)

        if ch == "\n":
            line += 1
        i += 1

    trailing = "".join(buf).strip()
    if trailing:
        statements.append((start_line, trailing))
    return statements


def _snapshot_tables(conn: sqlite3.Connection) -> List[Dict[str, Any]]:
    cur = conn.cursor()
    cur.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY rowid"
    )
    table_names = [r[0] for r in cur.fetchall()]
    tables: List[Dict[str, Any]] = []
    for tname in table_names:
        cur.execute(f'PRAGMA table_info("{tname}")')
        cols = [row[1] for row in cur.fetchall()]
        cur.execute(f'SELECT * FROM "{tname}" LIMIT 50')
        rows = [[cell for cell in row] for row in cur.fetchall()]
        tables.append(
            {
                "name": tname,
                "columns": cols,
                "rows": rows,
                "highlightedRowIndices": [],
            }
        )
    return tables


def _friendly_sql_error(msg: str) -> Tuple[str, str]:
    low = msg.lower()
    if "no such table" in low:
        return (
            f"SQL could not find that table ({msg}). Make sure you ran CREATE TABLE first!",
            "Check the table spelling or add a CREATE TABLE statement before inserting/selecting.",
        )
    if "no such column" in low:
        return (
            f"SQL could not find that column ({msg}).",
            "Check the column names defined in your CREATE TABLE statement.",
        )
    if "syntax error" in low:
        return (
            f"SQL grammar error ({msg}). Common causes are missing commas, unclosed quotes, or missing semicolons.",
            "Double-check SQL keywords (SELECT ... FROM ... WHERE ...) and quote strings with single quotes `'...'`.",
        )
    return (
        f"SQL execution error: {msg}",
        "Verify your table schema, column types, and statement syntax.",
    )


def run_sql_trace(source: str) -> Dict[str, Any]:
    start = time.perf_counter()
    events: List[Dict[str, Any]] = []
    stdout: List[str] = []

    if not source.strip():
        return {
            "success": False,
            "language": "sql",
            "executionMode": "sqlite_memory",
            "capabilityNote": "Live In-Memory SQLite Engine",
            "totalSteps": 0,
            "events": [],
            "callGraph": {"nodes": [], "edges": []},
            "complexityEstimate": {"time": "O(1)", "space": "O(1)", "rationale": "Empty SQL input."},
            "detectedConcepts": [],
            "error": {
                "errorType": "EmptyInputError",
                "message": "No SQL statements provided.",
                "line": 1,
                "friendlyExplanation": "Write at least one SQL statement like CREATE TABLE or SELECT.",
                "suggestedFix": "Try the SQL Tables & Queries example.",
            },
            "executionTimeMs": 0.0,
        }

    conn = sqlite3.connect(":memory:")

    def authorizer(action, arg1, arg2, db_name, source_name):
        # Allow standard table/query operations in memory; deny ATTACH/PRAGMA write
        if action in (sqlite3.SQLITE_ATTACH, sqlite3.SQLITE_DETACH):
            return sqlite3.SQLITE_DENY
        return sqlite3.SQLITE_OK

    conn.set_authorizer(authorizer)
    stmts = _split_sql_with_lines(source)
    detected = {"sql"}

    for idx, (lineno, stmt) in enumerate(stmts):
        first_word = (stmt.split()[0].upper() if stmt.split() else "OTHER")
        op = first_word if first_word in ("CREATE", "INSERT", "SELECT", "UPDATE", "DELETE") else "OTHER"

        try:
            cur = conn.cursor()
            cur.execute(stmt)
            result_cols: Optional[List[str]] = None
            result_rows: Optional[List[List[Any]]] = None
            row_count = 0

            if cur.description:
                result_cols = [d[0] for d in cur.description]
                result_rows = [[c for c in r] for r in cur.fetchall()[:50]]
                row_count = len(result_rows)
                stdout.append(
                    f"Query returned {row_count} row(s): {', '.join(result_cols)}"
                )
            else:
                conn.commit()
                row_count = max(0, cur.rowcount)
                if op == "INSERT":
                    stdout.append(f"Inserted {row_count or 1} row.")
                elif op == "CREATE":
                    stdout.append("Created table in database.")
                elif op in ("UPDATE", "DELETE"):
                    stdout.append(f"{op.title()} affected {row_count} row(s).")

            tables = _snapshot_tables(conn)

            # Highlight newly inserted or matched rows if simple SELECT/INSERT
            if op == "INSERT" and tables:
                last_tbl = tables[-1]
                if last_tbl["rows"]:
                    last_tbl["highlightedRowIndices"] = [len(last_tbl["rows"]) - 1]
            elif op == "SELECT" and result_rows and tables:
                res_set = {tuple(str(x) for x in r) for r in result_rows}
                for t in tables:
                    if t["name"].lower() in stmt.lower():
                        hl = []
                        for r_i, row in enumerate(t["rows"]):
                            if any(
                                all(str(cell) in [str(x) for x in row] for cell in r)
                                for r in result_rows
                            ):
                                # Match by shared values
                                if any(set(str(x) for x in r).issubset(set(str(y) for y in row)) for r in res_set):
                                    hl.append(r_i)
                        t["highlightedRowIndices"] = hl

            if op == "CREATE":
                beginner = f"Created a new database table on line {lineno} so we can store structured rows."
                sound = "create"
            elif op == "INSERT":
                beginner = f"Inserted a new row of data into the table (line {lineno})."
                sound = "update"
            elif op == "SELECT":
                beginner = f"Ran a SELECT query (line {lineno}) and found {row_count} matching row(s)."
                sound = "branch_true"
            elif op == "UPDATE":
                beginner = f"Updated {row_count} matching row(s) in the table (line {lineno})."
                sound = "update"
            elif op == "DELETE":
                beginner = f"Deleted {row_count} matching row(s) from the table (line {lineno})."
                sound = "branch_false"
            else:
                beginner = f"Executed SQL statement on line {lineno}."
                sound = "update"

            events.append(
                {
                    "stepIndex": len(events),
                    "eventType": "sql_query",
                    "line": lineno,
                    "codeLine": stmt.splitlines()[0][:110],
                    "timestampMs": round((time.perf_counter() - start) * 1000, 2),
                    "explanation": {
                        "beginner": beginner,
                        "intermediate": f"SQL {op}: {stmt.splitlines()[0]}",
                        "advanced": f"SQLite executed `{op}` ({row_count} rows).",
                    },
                    "conceptTag": "sql",
                    "stack": [
                        {
                            "frameId": "frame_0_sql",
                            "functionName": "database",
                            "line": lineno,
                            "depth": 0,
                            "args": {},
                            "locals": [
                                {
                                    "name": t["name"],
                                    "value": f"{len(t['rows'])} rows",
                                    "displayValue": f"{len(t['rows'])} rows × {len(t['columns'])} cols",
                                    "typeName": "Table",
                                    "scope": "database",
                                }
                                for t in tables
                            ],
                            "isActive": True,
                        }
                    ],
                    "heap": [],
                    "linkedLists": [],
                    "stdout": list(stdout),
                    "changedVariables": [t["name"] for t in tables],
                    "sqlDetail": {
                        "statement": stmt,
                        "operation": op,
                        "tables": tables,
                        "resultColumns": result_cols,
                        "resultRows": result_rows,
                        "rowCount": row_count,
                    },
                    "animationMetadata": {
                        "durationMs": 1500,
                        "emphasis": "highlight",
                        "soundCue": sound,
                    },
                }
            )
        except sqlite3.Error as exc:
            friendly, fix = _friendly_sql_error(str(exc))
            err = {
                "errorType": "SQLError",
                "message": str(exc),
                "line": lineno,
                "friendlyExplanation": friendly,
                "suggestedFix": fix,
            }
            events.append(
                {
                    "stepIndex": len(events),
                    "eventType": "error",
                    "line": lineno,
                    "codeLine": stmt.splitlines()[0][:110],
                    "timestampMs": round((time.perf_counter() - start) * 1000, 2),
                    "explanation": {
                        "beginner": friendly,
                        "intermediate": str(exc),
                        "advanced": f"SQLite Error: {exc}",
                    },
                    "conceptTag": "error",
                    "stack": [],
                    "heap": [],
                    "linkedLists": [],
                    "stdout": list(stdout),
                    "changedVariables": [],
                    "errorDetail": err,
                    "animationMetadata": {"durationMs": 1500, "emphasis": "crash", "soundCue": "error"},
                }
            )
            conn.close()
            return {
                "success": False,
                "language": "sql",
                "executionMode": "sqlite_memory",
                "capabilityNote": "Live In-Memory SQLite Engine",
                "limitations": "Uses SQLite SQL dialect in memory; vendor-specific stored procedures are not supported.",
                "totalSteps": len(events),
                "events": events,
                "callGraph": {"nodes": [{"id": "database", "label": "SQLite Engine", "calls": 1, "maxDepth": 1}], "edges": []},
                "complexityEstimate": {"time": "O(n)", "space": "O(n)", "rationale": "Table scan/filter in memory."},
                "detectedConcepts": sorted(detected | {"error"}),
                "error": err,
                "executionTimeMs": round((time.perf_counter() - start) * 1000, 2),
            }

    if events:
        last = events[-1]
        events.append(
            {
                "stepIndex": len(events),
                "eventType": "program_end",
                "line": last["line"],
                "codeLine": "",
                "timestampMs": round((time.perf_counter() - start) * 1000, 2),
                "explanation": {
                    "beginner": "All SQL queries finished running! Inspect your tables and query results above.",
                    "intermediate": f"Executed {len(stmts)} SQL statement(s).",
                    "advanced": "SQLite session committed cleanly.",
                },
                "conceptTag": "sql",
                "stack": last["stack"],
                "heap": [],
                "linkedLists": [],
                "stdout": list(stdout),
                "changedVariables": [],
                "sqlDetail": last.get("sqlDetail"),
                "animationMetadata": {"durationMs": 1300, "emphasis": "return", "soundCue": "complete"},
            }
        )

    conn.close()
    return {
        "success": True,
        "language": "sql",
        "executionMode": "sqlite_memory",
        "capabilityNote": "Live In-Memory SQLite Engine",
        "limitations": "Uses SQLite SQL dialect in memory; vendor-specific stored procedures are not supported.",
        "totalSteps": len(events),
        "events": events,
        "callGraph": {"nodes": [{"id": "database", "label": "SQLite Engine", "calls": len(stmts), "maxDepth": 1}], "edges": []},
        "complexityEstimate": {"time": "O(n)", "space": "O(n)", "rationale": "In-memory relational table operations."},
        "detectedConcepts": sorted(detected),
        "error": None,
        "executionTimeMs": round((time.perf_counter() - start) * 1000, 2),
    }


if __name__ == "__main__":
    raw = sys.stdin.read()
    try:
        payload = json.loads(raw)
        src = payload.get("code", raw)
    except Exception:
        src = raw
    sys.stdout.write(json.dumps(run_sql_trace(src)))
