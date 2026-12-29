"""Integration (whole team): the agents pass their results to each other.

prediction -> cleaning -> scheduling -> delivery
"""
import random

from office import ROOMS, Office, room_of
from task2_cleaning import run_model_based
from task4_schedule import RULES, best_plan
from task6_predict import make_row, predict_room


def morning(seed, office=None, model="Decision Tree"):
    """Invent one morning: a record for each room, the real dirt, the predictions."""
    rng = random.Random(seed)
    office = (office or Office()).copy()
    office.dirt = set()
    records, predicted, really = {}, [], []
    can_reach = office.reachable()
    for room in ROOMS:
        record = make_row(rng, room, hour=8)
        records[room] = record
        if record["dirty"] == "yes":        # a dirty room gets 2 dirty squares
            really.append(room)
            squares = [c for c in sorted(can_reach)
                       if room_of(c) == room and c != office.start]
            office.dirt |= set(rng.sample(squares, min(2, len(squares))))
        if predict_room(model, record) == "yes":
            predicted.append(room)
    return {"office": office, "records": records,
            "predicted": predicted, "really": really}


def run_day(seed=3, office=None, rules=RULES):
    """Run the whole chain once and return everything that happened."""
    day = morning(seed, office)
    day["cleaning"] = run_model_based(day["office"], day["predicted"], knows_map=True)
    day["plan"], day["walk"] = best_plan(day["office"], rules)
    return day


def does_sharing_help(days=100):
    """Same robot, same mornings: with and without the predictions."""
    with_help, without, better, worse = [], [], 0, 0
    for seed in range(days):
        day = morning(seed)
        a = run_model_based(day["office"], day["predicted"], knows_map=True)["steps"]
        b = run_model_based(day["office"], (), knows_map=True)["steps"]
        with_help.append(a)
        without.append(b)
        better += a < b
        worse += a > b
    return {"with": sum(with_help) / days, "without": sum(without) / days,
            "better": better, "worse": worse, "same": days - better - worse}


if __name__ == "__main__":
    day = run_day()
    print("Predicted dirty rooms:", day["predicted"])
    print("Really dirty rooms:   ", day["really"])
    print("Cleaning finished at step", day["cleaning"]["steps"])
    print("Schedule:", day["plan"], "walking", day["walk"], "steps")
    print("Does sharing help? (100 mornings)", does_sharing_help())
