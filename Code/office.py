"""Task 1 (whole team): the office grid, the PEAS table and the shared data.

Every other file imports the Office class from here, so all agents
work on the same office.
"""
import random
from collections import deque

SIZE = 6

# S = robot start, # = wall, * = dirty square, . = clean square
# 1, 2, 3 = delivery points
LAYOUT = [
    "S.*#.1",
    ".#...*",
    ".#*#..",
    "*...#.",
    "#.#..*",
    "2.*.#3",
]

# The grid is split into 6 rooms, each 2 rows high and 3 columns wide.
ROOMS = ["Reception", "Meeting", "Office", "Kitchen", "Washroom", "Store"]

TEAM = [
    ("Abdul Rehman", "F25607113", "Task 2: Cleaning agents"),
    ("Muhammad Hammad", "F25607151", "Task 3: Delivery agent"),
    ("Waqar Ahmed", "F25607101", "Task 4: Scheduling agent"),
    ("Abid Haider", "F25607121", "Task 5: Game agent"),
    ("Muhammad Umair", "F25607105", "Task 6: Prediction agent"),
]

PEAS = [
    ("Performance", "Clean every dirty square in few steps, deliver by short "
                    "routes, keep all schedule rules, keep dirt low in the game, "
                    "predict dirty rooms correctly."),
    ("Environment", "A 6x6 office with walls, dirty squares, 6 rooms and 3 "
                    "delivery points. The game uses a 3x3 grid."),
    ("Actuators", "Move up, down, left or right. Clean a square. Drop off a file."),
    ("Sensors", "Position, dirt on the current square, walls next to the robot, "
                "the delivery list and the room records."),
]

# (part, what it takes, what it gives to the next part)
SHARED_DATA = [
    ("Prediction", "Room records", "List of rooms that are probably dirty"),
    ("Cleaning", "Office + list of dirty rooms", "A clean office"),
    ("Scheduling", "Deliveries, rules, route lengths", "Time slot for each delivery"),
    ("Delivery", "Office + time slots", "Route for each delivery"),
    ("Game", "Its own 3x3 grid", "Best move for the cleaner"),
]


def room_of(cell):
    """Return the room name that a square belongs to."""
    row, col = cell
    return ROOMS[(row // 2) * 2 + col // 3]


class Office:
    """Holds the walls, dirt, delivery points and start square."""

    def __init__(self, layout=LAYOUT):
        self.start = (0, 0)
        self.walls = set()
        self.dirt = set()
        self.points = {}
        for r, line in enumerate(layout):
            for c, mark in enumerate(line):
                if mark == "S":
                    self.start = (r, c)
                elif mark == "#":
                    self.walls.add((r, c))
                elif mark == "*":
                    self.dirt.add((r, c))
                elif mark in "123":
                    self.points[mark] = (r, c)

    def copy(self):
        new = Office([])
        new.start = self.start
        new.walls = set(self.walls)
        new.dirt = set(self.dirt)
        new.points = dict(self.points)
        return new

    def to_dict(self):
        """Turn the office into plain lists, so the web page can draw it."""
        return {"start": self.start, "walls": sorted(self.walls),
                "dirt": sorted(self.dirt), "points": self.points}

    @staticmethod
    def from_dict(data):
        """Build an office from the lists the web page sends back."""
        office = Office([])
        office.start = tuple(data["start"])
        office.walls = {tuple(c) for c in data["walls"]}
        office.dirt = {tuple(c) for c in data["dirt"]}
        office.points = {name: tuple(c) for name, c in data["points"].items()}
        return office

    def open_squares(self):
        return [(r, c) for r in range(SIZE) for c in range(SIZE)
                if (r, c) not in self.walls]

    def neighbours(self, cell):
        """Squares the robot can move to: up, down, left, right."""
        r, c = cell
        result = []
        for nr, nc in [(r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1)]:
            if 0 <= nr < SIZE and 0 <= nc < SIZE and (nr, nc) not in self.walls:
                result.append((nr, nc))
        return result

    def reachable(self):
        """All squares the robot can get to from the start."""
        seen = {self.start}
        queue = deque([self.start])
        while queue:
            for nxt in self.neighbours(queue.popleft()):
                if nxt not in seen:
                    seen.add(nxt)
                    queue.append(nxt)
        return seen

    def problem(self):
        """Return a message if the office cannot be solved, else ''."""
        seen = self.reachable()
        for name, cell in self.points.items():
            if cell not in seen:
                return f"Delivery point {name} is closed off by walls."
        if self.dirt - seen:
            return "Some dirt is closed off by walls."
        return ""

    def show(self):
        """Print the office as text."""
        for r in range(SIZE):
            line = ""
            for c in range(SIZE):
                cell = (r, c)
                mark = "."
                if cell in self.walls:
                    mark = "#"
                elif cell in self.dirt:
                    mark = "*"
                if cell == self.start:
                    mark = "S"
                for name, place in self.points.items():
                    if place == cell:
                        mark = name
                line += mark + " "
            print("   ", line)


def random_office(seed, walls=8, dirt=6):
    """Make a random office where every open square can be reached."""
    rng = random.Random(seed)
    cells = [(r, c) for r in range(SIZE) for c in range(SIZE)]
    while True:
        rng.shuffle(cells)
        office = Office([])
        office.walls = set(cells[:walls])
        office.start = cells[walls]
        office.points = {str(i + 1): cells[walls + 1 + i] for i in range(3)}
        office.dirt = set(cells[walls + 4: walls + 4 + dirt])
        if len(office.reachable()) == SIZE * SIZE - walls:
            return office


if __name__ == "__main__":
    print("PEAS description")
    for name, text in PEAS:
        print(f"  {name}: {text}")
    print("\nOffice grid (S start, # wall, * dirt, 1-3 delivery points)")
    Office().show()
    print("\nHow the parts share data")
    for part, takes, gives in SHARED_DATA:
        print(f"  {part}: takes [{takes}] -> gives [{gives}]")
