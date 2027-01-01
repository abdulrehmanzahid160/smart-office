"""Connects the web page to the Python agents (whole team).

The page only draws. Every decision is made by the Python files.
The server runs on this computer only and needs no internet.
"""
import json
import os
import random
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import full_day
import task2_cleaning as t2
import task3_delivery as t3
import task4_schedule as t4
import task5_game as t5
import task6_big_data as t6b
import task6_predict as t6
import task7_confusion as t7
from office import PEAS, ROOMS, SHARED_DATA, TEAM, Office, random_office

WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), "web")
TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
         ".css": "text/css; charset=utf-8", ".woff2": "font/woff2"}


def short(history):
    """Keep only what the page needs: position, dirt and reason."""
    return [{"pos": pos, "dirt": sorted(dirt), "why": why} for pos, dirt, why in history]


# ---- one function for each request -------------------------------------
EXTRA_RULES = [("before", "E", "D"), ("not_at", "A", 9), ("until", "C", 9)]


def start(_):
    return {"office": Office().to_dict(), "rooms": ROOMS, "peas": PEAS, "shared": SHARED_DATA,
            "team": TEAM, "slots": t4.SLOTS, "deliveries": t4.DELIVERIES,
            "game": {"pos": t5.START[0], "dirt": sorted(t5.START[1]), "rounds": t5.ROUNDS, "limit": t5.LIMIT},
            "rules": [{"rule": r, "text": t4.rule_text(r)} for r in t4.RULES],
            "big": {"room_type": ROOMS, "room_size": t6b.SIZES, "weather": t6b.WEATHER,
                    "day": t6b.DAYS, "meeting": ["no", "yes"]},
            "extra": [{"rule": r, "text": t4.rule_text(r)} for r in EXTRA_RULES]}


def new_office(_):
    return random_office(random.randrange(10 ** 6)).to_dict()


def check(q):
    return Office.from_dict(q["office"]).problem()


def clean(q):
    office = Office.from_dict(q["office"])
    reflex, model = t2.run_reflex(office), t2.run_model_based(office)
    return {"reflex": {"steps": reflex["steps"], "clean": reflex["clean"],
                       "history": short(reflex["history"])},
            "model": {"steps": model["steps"], "sure": model["sure_at"],
                      "history": short(model["history"])}}


def deliver(q):
    office = Office.from_dict(q["office"])
    return {"bfs": t3.deliver_all(office, t3.bfs), "astar": t3.deliver_all(office, t3.astar)}


def schedule(q):
    office = Office.from_dict(q["office"])
    rules = [tuple(r) for r in q["rules"]]
    plain, tries1, trace1 = t4.solve_plain(rules)
    smart, tries2, trace2 = t4.solve_smart(rules)
    plan, steps = t4.best_plan(office, rules)
    return {"plain": {"plan": plain, "tries": tries1, "trace": trace1},
            "smart": {"plan": smart, "tries": tries2, "trace": trace2},
            "best": plan, "steps": steps, "valid": len(t4.all_plans(rules))}


def game(q):
    """Best move for the cleaner or the mess maker."""
    state = (tuple(q["pos"]), frozenset(tuple(c) for c in q["dirt"]))
    depth = max(1, min(6, int(q["depth"])))
    cleaner = q["turn"] == "cleaner"
    move, _, slow = t5.choose(state, depth, cleaner, pruning=False)
    same, _, fast = t5.choose(state, depth, cleaner, pruning=True)
    answer = {"move": move, "same": move == same, "minimax": slow, "alphabeta": fast}
    if cleaner:                         # what the robot was thinking, for the picture
        answer.update(options=t5.think(state)["options"], plan=t5.best_line(state))
    return answer


def predict(q):
    record = q["record"]
    return {"knn": t6.predict_room("KNN", record), "tree": t6.predict_room("Decision Tree", record),
            "nearest": t6.explain_knn(record), "questions": t6.explain_tree(record)}


def models(_):
    data, result = t6.train(), {}
    rows = data["rows"].loc[data["test_rows"]].to_dict("records")
    for name in ("KNN", "Decision Tree"):
        said = [str(p) for p in data["predicted"][name]]
        box = t7.confusion(data["actual"], said)
        result[name] = {"said": said, "box": box, "read": t7.read_it(box), **t7.measures(box)}
    return {"rows": rows, "models": result, "accuracy": data["accuracy"], "splits": t6.cross_check()}


LOCK = threading.Lock()                 # so the slow tests do not run twice


def big(_):
    with LOCK:
        return t6b.results()


def train_early():
    """Do the slow work in the background while the home page is open."""
    t6.cross_check()
    t6b.train_big()
    big(None)


def day(q):
    result = full_day.run_day(random.randrange(1000), Office.from_dict(q["office"]))
    cleaning = result["cleaning"]
    return {"office": result["office"].to_dict(), "records": result["records"],
            "predicted": result["predicted"], "really": result["really"],
            "history": short(cleaning["history"]), "clean_steps": cleaning["steps"],
            "plan": result["plan"], "walk": result["walk"]}


def route(q):
    path, explored = t3.astar(Office.from_dict(q["office"]), tuple(q["from"]), tuple(q["to"]))
    return {"path": path, "explored": explored}


ACTIONS = {
    "start": start, "new_office": new_office, "check": check, "clean": clean, "deliver": deliver,
    "schedule": schedule, "game": game, "predict": predict, "models": models, "day": day,
    "route": route, "big": big, "vote": lambda q: t6b.vote(q["record"]),
    "clean_many": lambda q: t2.compare_many(),
    "deliver_many": lambda q: t3.compare_many(),
    "depths": lambda q: t5.compare_depths(),
    "many_games": lambda q: t5.compare_players(),
    "sharing": lambda q: full_day.does_sharing_help(),
}


class Handler(BaseHTTPRequestHandler):
    def reply(self, code, kind, body):
        self.send_response(code)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        """Send a file from the web folder."""
        name = self.path.split("?")[0].lstrip("/") or "index.html"
        path = os.path.realpath(os.path.join(WEB, name))
        kind = TYPES.get(os.path.splitext(path)[1])
        if kind and path.startswith(os.path.realpath(WEB) + os.sep) and os.path.isfile(path):
            with open(path, "rb") as file:
                self.reply(200, kind, file.read())
        else:
            self.reply(404, "text/plain", b"not found")

    def do_POST(self):
        """Run an agent and send back its answer as JSON."""
        action = ACTIONS.get(self.path.replace("/api/", "", 1))
        if not action:
            return self.reply(404, "text/plain", b"not found")
        size = int(self.headers.get("Content-Length", 0))
        question = json.loads(self.rfile.read(size) or b"{}")
        self.reply(200, "application/json", json.dumps(action(question)).encode())

    def log_message(self, *args):
        pass                            # keep the black window quiet


class Server(ThreadingHTTPServer):
    request_queue_size = 64             # the page asks for many files at once


def make_server(port=0):
    return Server(("127.0.0.1", port), Handler)
