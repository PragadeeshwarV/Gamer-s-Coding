from __future__ import annotations

import json
from typing import Any, Dict, Optional
import httpx
from google import genai
from google.genai import types as genai_types

from ..core.config import settings
from .ai_tutor import resolve_gemini_api_key, resolve_gemini_model

DOMAIN_TOPICS: Dict[str, Dict[str, Any]] = {
    "artificial intelligence": {
        "id": "ai",
        "title": "Artificial Intelligence & Neural Networks",
        "visualTheme": "neural_net",
        "simpleExplanation": "Artificial Intelligence teaches computers to recognize patterns from examples instead of following rigid hand-written rules. Inside a neural network, tiny math units called neurons pass weighted signals forward to make a prediction.",
        "realWorldAnalogy": "Like learning to recognize cats after seeing 100 cat photos—your brain strengthens the clues (whiskers, ears) that matter most.",
        "keySteps": [
            "1. Input neurons receive raw numbers (like pixel brightness or house size).",
            "2. Connections multiply each signal by a learned weight.",
            "3. Hidden neurons combine signals and light up when patterns match.",
            "4. Output neuron produces the final prediction (e.g., 94% Cat).",
        ],
        "miniCode": "inputs = [0.8, 0.4]\nweights = [0.6, 0.9]\nscore = inputs[0] * weights[0] + inputs[1] * weights[1]\nprediction = 'Match' if score > 0.7 else 'No Match'\nprint('AI Score:', round(score, 2), '->', prediction)",
        "checkQuestion": {
            "question": "How does a neural network improve its predictions over time?",
            "options": [
                "By adjusting connection weights after comparing predictions to real answers",
                "By deleting all input data",
                "By guessing random words forever",
            ],
            "correctIndex": 0,
            "explanation": "Training adjusts the weights on connections so accurate patterns light up stronger!",
        },
        "nextTopics": ["Dynamic Programming", "Graphs", "Python"],
    },
    "networking": {
        "id": "networking",
        "title": "Computer Networking & Data Packets",
        "visualTheme": "network",
        "simpleExplanation": "Networking is how devices talk to each other. Large messages are broken into tiny envelopes called **packets** that travel from your device through routers to a server and come back with your requested page or data.",
        "realWorldAnalogy": "Like sending a 10-page comic book by mailing numbered postcards—each postcard travels through post offices (routers) and gets reassembled in order at your friend’s house.",
        "keySteps": [
            "1. Your browser (Client) sends a small request packet (GET /lesson).",
            "2. Routers read the destination IP address and forward the packet.",
            "3. The Server receives the request and prepares a JSON or HTML response.",
            "4. Response packets travel back and render on your screen.",
        ],
        "miniCode": "packet = {'from': 'Client', 'to': 'Server', 'path': ['Router-1', 'Router-2']}\nfor hop in packet['path']:\n    print('Packet passed through:', hop)\nprint('Delivered to:', packet['to'])",
        "checkQuestion": {
            "question": "Why does the internet split big files into small packets?",
            "options": [
                "So data can travel reliably across routers and reassemble cleanly even if one packet retries",
                "Because computers cannot store more than 1 word",
                "To make cables glow",
            ],
            "correctIndex": 0,
            "explanation": "Small packets share network roads efficiently and allow only missing pieces to be resent!",
        },
        "nextTopics": ["Web Development", "Databases", "Graphs"],
    },
    "databases": {
        "id": "databases",
        "title": "Databases & SQL Tables",
        "visualTheme": "database",
        "simpleExplanation": "A database stores information permanently inside organized tables (rows and columns)—like a super-powered spreadsheet that thousands of users can query cleanly using SQL.",
        "realWorldAnalogy": "A school gradebook where each student is a row and columns hold Name, Subject, and Score.",
        "keySteps": [
            "1. CREATE TABLE defines the column names and types.",
            "2. INSERT adds new rows (records) into the table.",
            "3. SELECT + WHERE filters and returns only matching rows.",
        ],
        "miniCode": "students = [{'name': 'Aarav', 'score': 92}, {'name': 'Maya', 'score': 78}]\nhigh_scorers = [s['name'] for s in students if s['score'] >= 90]\nprint('Matching rows:', high_scorers)",
        "checkQuestion": {
            "question": "In a database table, what does a single row represent?",
            "options": [
                "One complete record (like one student or one order)",
                "The title of the database",
                "A CSS color rule",
            ],
            "correctIndex": 0,
            "explanation": "Columns describe attributes (Name, Score), while each row holds one full item/record!",
        },
        "nextTopics": ["Hash Tables", "Binary Search Trees", "Web Development"],
    },
    "operating systems": {
        "id": "os",
        "title": "Operating Systems & Process Scheduling",
        "visualTheme": "os_scheduler",
        "simpleExplanation": "An Operating System (OS) is the traffic manager of your computer. When many apps run at once, the OS places tasks (**processes**) into a scheduling queue and gives each one quick turns on the CPU.",
        "realWorldAnalogy": "Like a chef cooking 3 orders by stirring soup for 10 seconds, flipping a pancake, then checking the oven so every dish finishes smoothly.",
        "keySteps": [
            "1. Programs waiting for CPU time wait in the Ready Queue.",
            "2. The OS Scheduler picks the next process (e.g., Round Robin).",
            "3. The CPU executes a short time slice for that process.",
            "4. Unfinished processes rotate back to the queue until Done!",
        ],
        "miniCode": "queue = ['MusicApp', 'Browser', 'Compiler']\nfor turn in range(3):\n    current = queue.pop(0)\n    print('CPU running:', current)\n    queue.append(current)",
        "checkQuestion": {
            "question": "Why does an Operating System switch rapidly between apps on the CPU?",
            "options": [
                "So multiple programs feel like they are running smoothly at the same time",
                "To erase the hard drive",
                "Because the CPU forgets variables every second",
            ],
            "correctIndex": 0,
            "explanation": "Fast time-slicing lets one or a few CPU cores keep dozens of apps responsive!",
        },
        "nextTopics": ["Queues", "Stacks", "Networking"],
    },
    "web development": {
        "id": "web",
        "title": "Web Development (HTML, CSS & JavaScript)",
        "visualTheme": "web_assembly",
        "simpleExplanation": "Every webpage is built from three teamwork layers: **HTML** builds the structure (headings, cards, buttons), **CSS** adds colors and spacing, and **JavaScript** makes buttons and animations respond when you click.",
        "realWorldAnalogy": "Building a house: HTML is the bricks & rooms, CSS is the paint & furniture, and JavaScript is the electricity & doorbells.",
        "keySteps": [
            "1. Browser reads HTML tags to build the page layout boxes.",
            "2. CSS rules paint backgrounds, fonts, padding, and borders.",
            "3. JavaScript listens for clicks and updates the page live.",
        ],
        "miniCode": "elements = ['<header>Title</header>', '<div class=\"card\">Lesson</div>', '<button>Start</button>']\nfor el in elements:\n    print('Assembled:', el)",
        "checkQuestion": {
            "question": "Which web language is responsible for colors, spacing, and visual styling?",
            "options": ["CSS", "SQL", "C"],
            "correctIndex": 0,
            "explanation": "CSS (Cascading Style Sheets) controls colors, layout, fonts, and spacing.",
        },
        "nextTopics": ["Databases", "Networking", "Variables"],
    },
}


async def generate_topic_guide(topic: str, level: str = "beginner", provider: str = "offline", api_key: Optional[str] = None) -> Dict[str, Any]:
    raw = topic.strip()
    low = raw.lower()

    for key, data in DOMAIN_TOPICS.items():
        if key in low or low in key:
            return {**data, "source": "curated"}

    if "neural" in low or "machine learning" in low or low == "ai":
        return {**DOMAIN_TOPICS["artificial intelligence"], "source": "curated"}
    if "network" in low or "internet" in low or "http" in low or "packet" in low:
        return {**DOMAIN_TOPICS["networking"], "source": "curated"}
    if "sql" in low or "database" in low or "table" in low:
        return {**DOMAIN_TOPICS["databases"], "source": "curated"}
    if "operating" in low or "process" in low or "scheduler" in low or low == "os":
        return {**DOMAIN_TOPICS["operating systems"], "source": "curated"}
    if "web" in low or "html" in low or "css" in low or "frontend" in low:
        return {**DOMAIN_TOPICS["web development"], "source": "curated"}

    # Gemini or OpenAI enrichment for arbitrary custom topics when configured
    gemini_key = resolve_gemini_api_key(api_key)
    if provider in ("gemini", "auto") and gemini_key:
        try:
            target_model = resolve_gemini_model()
            client = genai.Client(api_key=gemini_key, http_options=genai_types.HttpOptions(timeout=15000))
            resp = await client.aio.models.generate_content(
                model=target_model,
                contents=f"Teach the programming or computer science topic '{raw}' to a {level} learner.",
                config=genai_types.GenerateContentConfig(
                    system_instruction=(
                        "Return strict JSON with keys: title, simpleExplanation, realWorldAnalogy, "
                        "keySteps (array of 3-4 concise strings), miniCode (short runnable Python snippet <= 6 lines), "
                        "checkQuestion ({question, options (3 strings), correctIndex (0), explanation}). "
                        "Keep explanations warm, simple English, beginner-friendly, and free of markdown wrappers around JSON."
                    ),
                    response_mime_type="application/json",
                    temperature=0.4,
                ),
            )
            parsed = json.loads((resp.text or "").strip())
            parsed["id"] = low.replace(" ", "-")
            parsed["visualTheme"] = "custom_flow"
            parsed["nextTopics"] = ["Variables", "Loops", "Binary Trees"]
            parsed["source"] = "gemini"
            return parsed
        except Exception:
            pass

    if provider == "openai" and (api_key or settings.openai_api_key):
        key = api_key or settings.openai_api_key
        try:
            async with httpx.AsyncClient(timeout=12.0) as client:
                resp = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json"},
                    json={
                        "model": "gpt-4o-mini",
                        "messages": [
                            {
                                "role": "system",
                                "content": "Return strict JSON with keys: title, simpleExplanation, realWorldAnalogy, keySteps (array of 3-4 strings), miniCode (short runnable Python snippet <= 6 lines), checkQuestion ({question, options (3 strings), correctIndex (0), explanation}). Keep language warm and beginner-friendly.",
                            },
                            {"role": "user", "content": f"Teach '{raw}' at {level} level."},
                        ],
                        "response_format": {"type": "json_object"},
                    },
                )
                resp.raise_for_status()
                parsed = json.loads(resp.json()["choices"][0]["message"]["content"])
                parsed["id"] = low.replace(" ", "-")
                parsed["visualTheme"] = "custom_flow"
                parsed["nextTopics"] = ["Variables", "Loops", "Binary Trees"]
                parsed["source"] = "openai"
                return parsed
        except Exception:
            pass

    # Deterministic structured breakdown for ANY custom topic offline
    clean_title = raw.title() if raw else "Programming Concept"
    return {
        "id": low.replace(" ", "-") or "custom-topic",
        "title": clean_title,
        "visualTheme": "custom_flow",
        "simpleExplanation": (
            f"**{clean_title}** can be understood in three calm ideas: what information enters, what rule transforms it step by step, and what result comes out. "
            "Whenever you learn a new tech topic, focus on the real-world job it solves before memorizing syntax!"
        ),
        "realWorldAnalogy": f"Imagine explaining {clean_title} to a friend using a simple recipe: clear ingredients (input), clear steps (process), and a finished dish (output).",
        "keySteps": [
            f"1. Define what problem {clean_title} solves in one plain sentence.",
            "2. Trace a tiny 2- or 3-item example by hand.",
            "3. Run a small Python snippet and watch each variable update live.",
        ],
        "miniCode": f"topic = {json.dumps(clean_title)}\nsteps = ['Understand Input', 'Trace Logic', 'Verify Output']\nfor i, s in enumerate(steps, 1):\n    print(topic, 'Step', i, ':', s)",
        "checkQuestion": {
            "question": f"What is the best first step when learning {clean_title}?",
            "options": [
                "Understand the problem it solves with a tiny real-world example first",
                "Memorize 500 lines of syntax without running anything",
                "Skip straight to complex edge cases",
            ],
            "correctIndex": 0,
            "explanation": "Starting with a small concrete example builds real intuition that lasts!",
        },
        "nextTopics": ["Variables", "Loops", "Binary Trees"],
        "source": "offline-structured",
    }
