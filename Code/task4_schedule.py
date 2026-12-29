"""Task 4 (Student 3): put 5 deliveries in 5 time slots.

Constraint satisfaction problem (CSP):
  variables   = deliveries A to E
  domains     = slots starting at 9, 10, 11, 12 and 13
  constraints = one delivery per slot + the rules below
"""
from office import Office
from task3_delivery import astar

SLOTS = [9, 10, 11, 12, 13]

# delivery: (what it is, delivery point)
DELIVERIES = {
    "A": ("Contract", "1"),
    "B": ("Payroll", "2"),
    "C": ("Post", "3"),
    "D": ("Invoice", "1"),
    "E": ("Report", "2"),
}

RULES = [
    ("before", "A", "B"),     # A must go before B
    ("not_at", "C", 9),       # C cannot go in the 9 am slot
    ("from", "D", 11),        # D is ready from 11 am
    ("until", "E", 12),       # E must start by 12 pm
    ("not_next", "B", "D"),   # B and D cannot be back to back
]


def clock(hour):
    return f"{hour if hour <= 12 else hour - 12} {'am' if hour < 12 else 'pm'}"


def rule_text(rule):
    kind, x, y = rule
    return {"before": f"{x} before {y}",
            "not_at": f"{x} not at {clock(y) if kind == 'not_at' else ''}",
            "from": f"{x} not before {clock(y) if kind == 'from' else ''}",
            "until": f"{x} not after {clock(y) if kind == 'until' else ''}",
            "not_next": f"{x} and {y} not back to back"}[kind]


def broken_rule(plan, rules):
    """Return the text of the first broken rule, or '' if all are fine."""
    if len(set(plan.values())) < len(plan):
        return "one delivery per slot"
    for rule in rules:
        kind, x, y = rule
        if x not in plan:
            continue
        if kind == "not_at" and plan[x] == y:
            return rule_text(rule)
        if kind == "from" and plan[x] < y:
            return rule_text(rule)
        if kind == "until" and plan[x] > y:
            return rule_text(rule)
        if y in plan:
            if kind == "before" and plan[x] >= plan[y]:
                return rule_text(rule)
            if kind == "not_next" and abs(plan[x] - plan[y]) == 1:
                return rule_text(rule)
    return ""


def solve_plain(rules=RULES):
    """Plain backtracking in the order A to E. Returns (plan, tries, trace)."""
    trace = []

    def search(plan):
        if len(plan) == len(DELIVERIES):
            return plan
        name = sorted(set(DELIVERIES) - set(plan))[0]
        for slot in SLOTS:
            new = {**plan, name: slot}
            broken = broken_rule(new, rules)
            trace.append({"name": name, "slot": slot,
                          "problem": f"breaks the rule: {broken}" if broken else ""})
            if not broken:
                result = search(new)
                if result:
                    return result
        trace.append({"name": name, "slot": None, "problem": "no slot left, go back"})
        return None

    return search({}), sum(t["slot"] is not None for t in trace), trace


def solve_smart(rules=RULES):
    """Backtracking + fewest-slots-first + forward checking."""
    trace = []

    def options(plan):
        """Slots still possible for every delivery that is not placed."""
        return {n: [s for s in SLOTS if not broken_rule({**plan, n: s}, rules)]
                for n in DELIVERIES if n not in plan}

    def search(plan):
        left = options(plan)
        if not left:
            return plan
        name = min(left, key=lambda n: len(left[n]))   # fewest slots first
        if not left[name]:
            trace.append({"name": name, "slot": None, "problem": "no slot follows the rules"})
        for slot in left[name]:
            new = {**plan, name: slot}
            after = options(new)                       # look ahead
            empty = [n for n in after if not after[n]]
            trace.append({"name": name, "slot": slot,
                          "problem": f"{empty[0]} would have no slot" if empty else ""})
            if not empty:
                result = search(new)
                if result:
                    return result
        return None

    return search({}), sum(t["slot"] is not None for t in trace), trace


def step_text(step):
    """One line of the trace in words."""
    where = f" at {clock(step['slot'])}" if step["slot"] else ""
    return f"{step['name']}{where}: {step['problem'] or 'ok'}"


def all_plans(rules=RULES):
    """Every schedule that follows all the rules."""
    plans = []

    def search(plan, names):
        if not names:
            plans.append(plan)
            return
        for slot in SLOTS:
            new = {**plan, names[0]: slot}
            if not broken_rule(new, rules):
                search(new, names[1:])

    search({}, list(DELIVERIES))
    return plans


def walking(office, plan):
    """Total steps to do the deliveries in this order, using A*."""
    total, here = 0, office.start
    for name in sorted(plan, key=plan.get):
        goal = office.points[DELIVERIES[name][1]]
        path, _ = astar(office, here, goal)
        if path is None:
            return 999
        total += len(path) - 1
        here = goal
    return total


def best_plan(office, rules=RULES):
    """The valid schedule with the least walking. Returns (plan, steps)."""
    plans = all_plans(rules)
    if not plans:
        return None, None
    plan = min(plans, key=lambda p: walking(office, p))
    return plan, walking(office, plan)


def plan_text(plan):
    if not plan:
        return "No schedule can follow all of these rules."
    return ", ".join(f"{clock(plan[n])}: {n}" for n in sorted(plan, key=plan.get))


if __name__ == "__main__":
    print("Rules:", "; ".join(rule_text(r) for r in RULES))
    for title, solver in (("Plain backtracking", solve_plain),
                          ("Smart backtracking", solve_smart)):
        plan, tries, trace = solver()
        print(f"\n{title}: {tries} tries")
        for line in trace:
            print("  ", step_text(line))
        print("  Schedule:", plan_text(plan))
    office = Office()
    plans = all_plans()
    print(f"\n{len(plans)} valid schedules out of 120 possible orders")
    for p in plans:
        print("  ", plan_text(p), "->", walking(office, p), "steps")
    print("Least walking:", plan_text(best_plan(office)[0]))
