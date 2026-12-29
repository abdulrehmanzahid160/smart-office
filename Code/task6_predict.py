"""Task 6 (Student 5): predict dirty rooms with KNN and a Decision Tree.

IMPORTANT: the data is made up. make_row() below invents it with a simple
rule plus random noise. It does not come from a real office.
"""
import os
import random
from functools import lru_cache

import pandas as pd
from sklearn.dummy import DummyClassifier
from sklearn.model_selection import GridSearchCV, cross_val_score, train_test_split
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.tree import DecisionTreeClassifier

from office import ROOMS

CSV_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                        "rooms_made_up_data.csv")

# how quickly each room type gets dirty (made up)
ROOM_EFFECT = {"Reception": 0.5, "Meeting": 0.0, "Office": -0.5,
               "Kitchen": 1.2, "Washroom": 1.0, "Store": -1.2}


def make_row(rng, room=None, hour=None):
    """Invent one room record."""
    room = room or rng.choice(ROOMS)
    hour = hour or rng.randint(8, 18)
    visitors = rng.randint(0, 40)
    since = rng.randint(1, 24)
    mess = 0.10 * visitors + 0.12 * since + ROOM_EFFECT[room] - 3.6
    if 12 <= hour <= 14:                    # lunch time is a little messier
        mess += 0.5
    mess += rng.gauss(0, 0.7)               # noise, so no model can be perfect
    return {"hour": hour, "room_type": room, "visitors": visitors,
            "hours_since_cleaning": since, "dirty": "yes" if mess > 0 else "no"}


def make_csv(rows=200, seed=42):
    rng = random.Random(seed)
    pd.DataFrame([make_row(rng) for _ in range(rows)]).to_csv(CSV_FILE, index=False)


def features(table):
    """Turn the table into numbers. Each room type becomes a 0/1 column."""
    x = table[["hour", "visitors", "hours_since_cleaning"]].copy()
    for room in ROOMS:
        x["is_" + room] = (table["room_type"] == room).astype(int)
    return x


def new_models():
    """Both models choose their own setting using the training rows only."""
    knn = GridSearchCV(make_pipeline(StandardScaler(), KNeighborsClassifier()),
                       {"kneighborsclassifier__n_neighbors": range(1, 16, 2)}, cv=5)
    tree = GridSearchCV(DecisionTreeClassifier(random_state=1),
                        {"max_depth": range(2, 7)}, cv=5)
    return {"KNN": knn, "Decision Tree": tree}


@lru_cache(maxsize=1)
def train():
    """Train on 150 rows and test on the other 50."""
    if not os.path.exists(CSV_FILE):
        make_csv()
    table = pd.read_csv(CSV_FILE)
    x, y = features(table), table["dirty"]
    x_train, x_test, y_train, y_test = train_test_split(
        x, y, test_size=50, random_state=1, stratify=y)
    result = {"rows": table, "x_train": x_train, "test_rows": x_test.index,
              "actual": list(y_test), "models": {}, "predicted": {},
              "accuracy": {}, "setting": {}}
    for name, search in new_models().items():
        search.fit(x_train, y_train)
        model = search.best_estimator_
        result["models"][name] = model
        result["predicted"][name] = list(model.predict(x_test))
        result["accuracy"][name] = model.score(x_test, y_test)
        result["setting"][name] = list(search.best_params_.values())[0]
    guess = DummyClassifier(strategy="most_frequent").fit(x_train, y_train)
    result["accuracy"]["Always guess"] = guess.score(x_test, y_test)
    return result


@lru_cache(maxsize=1)
def cross_check():
    """Average accuracy over 5 different splits, a fairer test than one split."""
    table = train()["rows"]
    x, y = features(table), table["dirty"]
    result = {name: cross_val_score(model, x, y, cv=5).mean()
              for name, model in new_models().items()}
    result["Always guess"] = cross_val_score(
        DummyClassifier(strategy="most_frequent"), x, y, cv=5).mean()
    return result


def predict_room(name, record):
    """Predict 'yes' or 'no' for one room record."""
    return train()["models"][name].predict(features(pd.DataFrame([record])))[0]


def explain_knn(record):
    """Return the most similar training rows and their real answers."""
    data = train()
    model = data["models"]["KNN"]
    scaled = model[0].transform(features(pd.DataFrame([record])))
    nearest = model[1].kneighbors(scaled, return_distance=False)[0]
    labels = data["x_train"].index[nearest]     # row numbers in the CSV
    return data["rows"].loc[labels].to_dict("records")


def explain_tree(record):
    """Return the questions the tree asked, as a list of sentences."""
    tree = train()["models"]["Decision Tree"].tree_
    x = features(pd.DataFrame([record]))
    node, steps = 0, []
    while tree.children_left[node] != -1:
        column, limit = x.columns[tree.feature[node]], tree.threshold[node]
        left = x.iloc[0][column] <= limit
        if column.startswith("is_"):
            steps.append(f"Is it the {column[3:]}? {'No' if left else 'Yes'}")
        else:
            steps.append(f"{column.replace('_', ' ').capitalize()} more than {limit:g}? "
                         f"{'No' if left else 'Yes'}")
        node = tree.children_left[node] if left else tree.children_right[node]
    return steps


if __name__ == "__main__":
    data = train()
    print("NOTE: this data is made up. It is not from a real office.\n")
    print(data["rows"].head(), "\n")
    print("Rows:", len(data["rows"]), "| dirty:", (data["rows"]["dirty"] == "yes").sum())
    print("Chosen settings: k =", data["setting"]["KNN"],
          "| tree depth =", data["setting"]["Decision Tree"])
    print("\nAccuracy on the 50 test rows")
    for name, value in data["accuracy"].items():
        print(f"  {name}: {value:.0%}")
    print("\nAverage accuracy over 5 splits")
    for name, value in cross_check().items():
        print(f"  {name}: {value:.1%}")
    room = {"hour": 13, "room_type": "Kitchen", "visitors": 25, "hours_since_cleaning": 10}
    print("\nExample:", room)
    print("  KNN:", predict_room("KNN", room), "- most similar:", explain_knn(room))
    print("  Tree:", predict_room("Decision Tree", room), "-", explain_tree(room))
