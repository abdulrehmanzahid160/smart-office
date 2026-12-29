"""Task 6 extra (Student 5): bigger data and a third model, the Random Forest.

IMPORTANT: this data is also made up. rule() below decides how messy a room
is and make_big_row() adds random noise. It does not come from a real office.
"""
import hashlib
import json
import os
import random
from functools import lru_cache

import pandas as pd
import sklearn
from sklearn.dummy import DummyClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import (GridSearchCV, ShuffleSplit, cross_val_score,
                                     learning_curve, train_test_split)
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.tree import DecisionTreeClassifier

from office import ROOMS
from task6_predict import CSV_FILE, ROOM_EFFECT, cross_check, features, train

HERE = os.path.dirname(os.path.abspath(__file__))
BIG_FILE = os.path.join(HERE, "rooms_big_made_up_data.csv")
SAVED_FILE = os.path.join(HERE, "big_data_results.json")
DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]
WEATHER = ["Sunny", "Cloudy", "Rainy"]
SIZES = ["Small", "Medium", "Big"]
TREES = 100
STEPS = [150, 400, 800, 1500]               # training rows to try


# ---- the data ----------------------------------------------------------
def rule(row):
    """How messy the room is. Above 0 means dirty. All numbers are made up."""
    mess = 0.10 * row["visitors"] + 0.12 * row["hours_since_cleaning"]
    mess += ROOM_EFFECT[row["room_type"]] - 4.1
    if 12 <= row["hour"] <= 14:
        mess += 0.5                         # lunch time
    if row["weather"] == "Rainy":
        mess += 0.8                         # wet shoes
    if row["meeting"] == "yes":
        mess += 0.7                         # cups and paper
    mess += {"Small": 0.4, "Medium": 0, "Big": -0.4}[row["room_size"]]
    return mess                             # the day is not used on purpose


def make_big_row(rng):
    """Invent one room record with all eight columns."""
    row = {"day": rng.choice(DAYS), "hour": rng.randint(8, 18),
           "room_type": rng.choice(ROOMS), "room_size": rng.choice(SIZES),
           "weather": rng.choice(WEATHER),
           "meeting": "yes" if rng.random() < 0.3 else "no",
           "visitors": rng.randint(0, 40), "hours_since_cleaning": rng.randint(1, 24)}
    row["dirty"] = "yes" if rule(row) + rng.gauss(0, 0.7) > 0 else "no"
    return row


def make_big_csv(rows=2000, seed=7):
    rng = random.Random(seed)
    pd.DataFrame([make_big_row(rng) for _ in range(rows)]).to_csv(BIG_FILE, index=False)


@lru_cache(maxsize=1)
def big_table():
    if not os.path.exists(BIG_FILE):
        make_big_csv()
    return pd.read_csv(BIG_FILE)


def big_features(table):
    """The numbers of the small data plus the four new columns."""
    x = features(table)
    x["room_size"] = table["room_size"].map({s: i for i, s in enumerate(SIZES)})
    x["meeting"] = (table["meeting"] == "yes").astype(int)
    for column, values in (("weather", WEATHER), ("day", DAYS)):
        for value in values:
            x["is_" + value] = (table[column] == value).astype(int)
    return x


# ---- the models --------------------------------------------------------
def forest():
    """100 trees. Each one learns from different random rows and columns."""
    return RandomForestClassifier(n_estimators=TREES, random_state=1)


def three_models():
    """KNN and the tree choose their own setting again. More data needs a bigger k."""
    knn = GridSearchCV(make_pipeline(StandardScaler(), KNeighborsClassifier()),
                       {"kneighborsclassifier__n_neighbors": [5, 15, 31, 61, 101]}, cv=5)
    tree = GridSearchCV(DecisionTreeClassifier(random_state=1),
                        {"max_depth": [3, 5, 7, 9]}, cv=5)
    return {"KNN": knn, "Decision Tree": tree, "Random Forest": forest()}


@lru_cache(maxsize=1)
def train_big():
    """Train the three models on 1500 rows and keep 500 rows for testing."""
    table = big_table()
    train_rows, test_rows = train_test_split(
        table, test_size=500, random_state=1, stratify=table["dirty"])
    models = {name: model.fit(big_features(train_rows), train_rows["dirty"])
              for name, model in three_models().items()}
    return {"models": models, "test": test_rows}


def vote(record):
    """The answer of every model, and the vote of each tree in the forest."""
    x = big_features(pd.DataFrame([record]))
    models = train_big()["models"]
    trees = [bool(t.predict(x.to_numpy())[0]) for t in models["Random Forest"].estimators_]
    return {"trees": trees, "dirty_votes": sum(trees),
            "answers": {name: str(m.predict(x)[0]) for name, m in models.items()}}


# ---- the comparisons ---------------------------------------------------
def small_or_big():
    """Average accuracy over 5 splits, on the small and on the big data."""
    small = train()["rows"]
    result = {"small": dict(cross_check()), "big": {}}
    result["small"]["Random Forest"] = float(cross_val_score(
        forest(), features(small), small["dirty"], cv=5).mean())
    table = big_table()
    models = {**three_models(), "Always guess": DummyClassifier(strategy="most_frequent")}
    for name, model in models.items():
        result["big"][name] = float(cross_val_score(
            model, big_features(table), table["dirty"], cv=5).mean())
    return result


def more_rows():
    """Same columns and same test rooms, only the number of training rows changes."""
    table, result = big_table(), {}
    splits = ShuffleSplit(n_splits=5, test_size=500, random_state=1)
    for name, model in three_models().items():
        _, _, score = learning_curve(model, big_features(table), table["dirty"],
                                     train_sizes=STEPS, cv=splits)
        result[name] = [float(s) for s in score.mean(axis=1)]
    return {"rows": STEPS, "accuracy": result}


def why(times=3):
    """Mix up one column and see how much accuracy the forest loses (5 splits)."""
    table, rng = big_table(), random.Random(1)
    loss = {column: 0 for column in table.columns.drop("dirty")}
    splits = ShuffleSplit(n_splits=5, test_size=500, random_state=1)
    for train_rows, test_rows in splits.split(table):
        known, test = table.iloc[train_rows], table.iloc[test_rows]
        model = forest().fit(big_features(known), known["dirty"])
        normal = model.score(big_features(test), test["dirty"])
        for column in loss:
            for _ in range(times):
                mixed = test.copy()
                mixed[column] = rng.sample(list(test[column]), len(test))
                lost = normal - model.score(big_features(mixed), test["dirty"])
                loss[column] += lost / (5 * times)
    return dict(sorted(loss.items(), key=lambda item: -item[1]))


def knn_without_day():
    """The day is useless, but KNN still uses it when it looks for similar rooms."""
    table = big_table()
    x = big_features(table).drop(columns=["is_" + day for day in DAYS])
    return float(cross_val_score(three_models()["KNN"], x, table["dirty"], cv=5).mean())


def best_possible():
    """Even the real rule is not perfect, because we added noise."""
    table = big_table()
    answers = ["yes" if rule(row) > 0 else "no" for row in table.to_dict("records")]
    return float((table["dirty"] == answers).mean())


# ---- saving the slow results -------------------------------------------
def fingerprint():
    """Changes when the data, the code or the library changes."""
    text = sklearn.__version__
    for name in (BIG_FILE, CSV_FILE, os.path.join(HERE, "task6_predict.py"),
                 os.path.join(HERE, "task6_big_data.py")):
        with open(name, encoding="utf-8") as file:
            text += file.read()
    return hashlib.md5(text.encode()).hexdigest()


@lru_cache(maxsize=1)
def results():
    """All comparisons. They take about a minute, so we keep them in a file."""
    big_table()
    train()
    key = fingerprint()
    try:
        with open(SAVED_FILE, encoding="utf-8") as file:
            old = json.load(file)
        if old["key"] == key:
            return old
    except (OSError, ValueError, KeyError):
        pass                                # no file yet, or a broken one
    new = {"key": key, "scores": small_or_big(), "knn_without_day": knn_without_day(),
           "more_rows": more_rows(), "why": why(), "best_possible": best_possible()}
    try:
        with open(SAVED_FILE, "w", encoding="utf-8") as file:
            json.dump(new, file, indent=1)
    except OSError:
        pass                                # a read-only folder is fine too
    return new


if __name__ == "__main__":
    table = big_table()
    print("NOTE: this data is made up. It is not from a real office.\n")
    print(table.head(), "\n")
    print("Rows:", len(table), "| dirty:", (table["dirty"] == "yes").sum())
    print("\nAverage accuracy over 5 splits   small data   big data")
    answers = results()
    scores = answers["scores"]
    for name in scores["big"]:
        print(f"  {name:29}{scores['small'][name]:8.1%}{scores['big'][name]:12.1%}")
    print(f"  KNN on the big data without the day column: {answers['knn_without_day']:.1%}")
    print("  The rule without the noise is right", f"{answers['best_possible']:.1%}", "of the time")
    print("\nMore training rows, same test rooms")
    lines = answers["more_rows"]
    print("  rows          ", *(f"{n:6}" for n in lines["rows"]))
    for name, values in lines["accuracy"].items():
        print(f"  {name:14}", *(f"{v:6.1%}" for v in values))
    print("\nWhich column matters most (accuracy lost when we mix it up)")
    for column, value in answers["why"].items():
        print(f"  {column:22}{value:6.1%}")
    room = {"day": "Monday", "hour": 13, "room_type": "Kitchen", "room_size": "Small",
            "weather": "Rainy", "meeting": "no", "visitors": 18, "hours_since_cleaning": 8}
    result = vote(room)
    print("\nExample:", room)
    print(" ", result["dirty_votes"], "of", TREES, "trees say dirty.", result["answers"])
