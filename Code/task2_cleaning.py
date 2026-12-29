"""Task 2 (Student 1): simple reflex agent and model-based agent.

One move = 1 step and one clean = 1 step.
"""
import random
from collections import deque
from itertools import permutations

from office import Office, random_office, room_of

STEP_LIMIT = 5000   # the reflex agent has no memory, so we need a limit


def run_reflex(office, seed=1):
    """Simple reflex agent: looks only at the current square.

    Rule 1: if the square is dirty, clean it.
    Rule 2: otherwise move in a random open direction.
    """
    rng = random.Random(seed)
    pos, dirt, steps = office.start, set(office.dirt), 0
    history = [(pos, frozenset(dirt), "Start")]
    while dirt and steps < STEP_LIMIT:
        if pos in dirt:
            dirt.remove(pos)
            why = "This square is dirty, so I clean it."
        elif office.neighbours(pos):
            pos = rng.choice(office.neighbours(pos))
            why = "This square is clean, so I move at random. I remember nothing."
        else:
            break
        steps += 1
        history.append((pos, frozenset(dirt), why))
    return {"steps": steps, "clean": not dirt, "history": history}


def next_step(office, pos, targets, allowed):
    """BFS over known squares. Returns (first move, distance, target)."""
    queue = deque([(pos, None, 0)])
    seen = {pos}
    while queue:
        cell, first, dist = queue.popleft()
        if cell in targets:
            return first, dist, cell
        for nxt in office.neighbours(cell):
            if nxt in allowed and nxt not in seen:
                seen.add(nxt)
                queue.append((nxt, first or nxt, dist + 1))
    return None


def run_model_based(office, likely_rooms=(), knows_map=False):
    """Model-based agent: remembers visited squares and squares it has seen.

    likely_rooms: rooms from the prediction agent, which are checked first.
    knows_map: True if the robot already has the map of the walls.
    It never knows where the dirt is until it stands on it.
    """
    pos, dirt, steps, cleaned_at = office.start, set(office.dirt), 0, 0
    visited = {pos}
    known = set(office.open_squares()) if knows_map else {pos}
    history = [(pos, frozenset(dirt), "Start")]
    while True:
        known.update(office.neighbours(pos))        # update the model
        if pos in dirt:
            dirt.remove(pos)
            steps += 1
            cleaned_at = steps
            history.append((pos, frozenset(dirt), "This square is dirty, so I clean it."))
            continue
        todo = known - visited
        first_choice = {c for c in todo if room_of(c) in likely_rooms}
        found = None
        if first_choice:
            found = next_step(office, pos, first_choice, known)
        if not found and todo:
            found = next_step(office, pos, todo, known)
        if not found:
            break                                   # every square is checked
        pos, dist, target = found
        visited.add(pos)
        steps += 1
        why = (f"Row {target[0] + 1}, column {target[1] + 1} is not checked yet. "
               f"It is {dist} step{'s' if dist > 1 else ''} away.")
        if target in first_choice:
            why += f" The {room_of(target)} was predicted dirty."
        history.append((pos, frozenset(dirt), why))
    # cleaned_at = step when the last dirt was cleaned
    # steps = step when the agent is sure that nothing is left
    return {"steps": cleaned_at, "sure_at": steps, "clean": not dirt,
            "history": history}


def best_possible(office):
    """Fewest steps for a robot that already knows where the dirt is."""
    stops = [office.start] + list(office.dirt)
    dist = {}
    for a in stops:
        queue, seen = deque([a]), {a: 0}
        while queue:
            cell = queue.popleft()
            for nxt in office.neighbours(cell):
                if nxt not in seen:
                    seen[nxt] = seen[cell] + 1
                    queue.append(nxt)
        dist[a] = seen
    best = min(sum(dist[a][b] for a, b in zip((office.start,) + order, order))
               for order in permutations(office.dirt))
    return best + len(office.dirt)


def compare_many(count=100):
    """Average steps on many random offices."""
    offices = [random_office(seed) for seed in range(count)]
    reflex = [run_reflex(o, seed)["steps"] for seed, o in enumerate(offices)]
    model = [run_model_based(o)["steps"] for o in offices]
    best = [best_possible(o) for o in offices]
    return {"Simple reflex": sum(reflex) / count,
            "Model-based": sum(model) / count,
            "Best possible": sum(best) / count,
            "model_wins": sum(m < r for m, r in zip(model, reflex)),
            "reflex_range": (min(reflex), max(reflex)),
            "model_range": (min(model), max(model))}


if __name__ == "__main__":
    office = Office()
    office.show()
    a, b = run_reflex(office), run_model_based(office)
    print("\nSteps to clean our office")
    print("  Simple reflex agent:", a["steps"])
    print("  Model-based agent:  ", b["steps"], f"(sure at step {b['sure_at']})")
    print("  Best possible:      ", best_possible(office))
    print("\nAverage on 100 random offices")
    for name, value in compare_many().items():
        print(f"  {name}: {value}")
