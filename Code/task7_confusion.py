"""Task 7 (whole team): the confusion matrix we learned on our own.

It counts four things:
  TP = dirty room, model said dirty      FN = dirty room, model said clean
  FP = clean room, model said dirty      TN = clean room, model said clean
"""
from task6_predict import train


def confusion(actual, predicted):
    """Count the four boxes ourselves."""
    box = {"TP": 0, "FN": 0, "FP": 0, "TN": 0}
    for a, p in zip(actual, predicted):
        if a == "yes":
            box["TP" if p == "yes" else "FN"] += 1
        else:
            box["FP" if p == "yes" else "TN"] += 1
    return box


def measures(box):
    """Accuracy, precision and recall from the four boxes."""
    tp, fn, fp, tn = box["TP"], box["FN"], box["FP"], box["TN"]
    return {"accuracy": (tp + tn) / (tp + tn + fp + fn),
            "precision": tp / (tp + fp) if tp + fp else 0,
            "recall": tp / (tp + fn) if tp + fn else 0}


def read_it(box):
    """Explain the matrix in plain words."""
    m = measures(box)
    return (f"{box['TP'] + box['TN']} of {sum(box.values())} rooms were right. "
            f"{box['FN']} dirty rooms were missed and {box['FP']} clean rooms "
            f"were called dirty. When it says dirty it is right {m['precision']:.0%} "
            f"of the time (precision). It finds {m['recall']:.0%} of the dirty "
            f"rooms (recall).")


def draw(file="confusion_matrix.png"):
    """Draw both matrices with matplotlib and save them as a picture."""
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    data = train()
    figure, axes = plt.subplots(1, 2, figsize=(9, 4), layout="constrained")
    for ax, name in zip(axes, ("KNN", "Decision Tree")):
        box = confusion(data["actual"], data["predicted"][name])
        grid = [[box["TP"], box["FN"]], [box["FP"], box["TN"]]]
        ax.imshow(grid, cmap="Greys", vmin=0, vmax=60)
        for r, names in enumerate((("TP", "FN"), ("FP", "TN"))):
            for c, short in enumerate(names):
                ax.text(c, r, f"{short}\n{grid[r][c]}", ha="center", va="center", fontsize=14)
        ax.set_xticks([0, 1], ["dirty", "clean"])
        ax.set_yticks([0, 1], ["dirty", "clean"])
        ax.set_xlabel("What the model said")
        ax.set_ylabel("What was true")
        ax.set_title(name)
    figure.savefig(file, dpi=150)


if __name__ == "__main__":
    data = train()
    for name in ("KNN", "Decision Tree"):
        box = confusion(data["actual"], data["predicted"][name])
        print(f"\n{name}")
        print("               said dirty   said clean")
        print(f"  really dirty   {box['TP']:5}        {box['FN']:5}")
        print(f"  really clean   {box['FP']:5}        {box['TN']:5}")
        print(" ", read_it(box))
    draw()
    print("\nThe picture is saved as confusion_matrix.png")
