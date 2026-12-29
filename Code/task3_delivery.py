"""Task 3 (Student 2): reach 3 delivery points with BFS and A*."""
import heapq
from collections import deque

from office import Office, random_office


def build_path(parent, goal):
    """Walk back from the goal to the start."""
    path = [goal]
    while parent[path[-1]] is not None:
        path.append(parent[path[-1]])
    return path[::-1]


def bfs(office, start, goal):
    """Breadth-first search. Returns (path, explored squares in order)."""
    queue = deque([start])
    parent = {start: None}
    explored = []
    while queue:
        cell = queue.popleft()
        explored.append(cell)
        if cell == goal:
            return build_path(parent, goal), explored
        for nxt in office.neighbours(cell):
            if nxt not in parent:
                parent[nxt] = cell
                queue.append(nxt)
    return None, explored


def heuristic(a, b):
    """Manhattan distance: never more than the real distance."""
    return abs(a[0] - b[0]) + abs(a[1] - b[1])


def astar(office, start, goal):
    """A* search with f = g + h. Returns (path, explored squares in order)."""
    h = heuristic(start, goal)
    heap = [(h, h, start)]          # ties on f go to the square closer to the goal
    parent, cost = {start: None}, {start: 0}
    explored, closed = [], set()
    while heap:
        _, _, cell = heapq.heappop(heap)
        if cell in closed:
            continue
        closed.add(cell)
        explored.append(cell)
        if cell == goal:
            return build_path(parent, goal), explored
        for nxt in office.neighbours(cell):
            new_cost = cost[cell] + 1
            if new_cost < cost.get(nxt, 999):
                cost[nxt] = new_cost
                parent[nxt] = cell
                h = heuristic(nxt, goal)
                heapq.heappush(heap, (new_cost + h, h, nxt))
    return None, explored


def deliver_all(office, search):
    """Go from the start to point 1, then 2, then 3."""
    legs, here = [], office.start
    for name in sorted(office.points):
        path, explored = search(office, here, office.points[name])
        legs.append({"to": name, "path": path, "explored": explored,
                     "length": len(path) - 1 if path else None})
        if path:
            here = office.points[name]
    return legs


def compare_many(count=100):
    """Average path length and nodes explored on many random offices."""
    total = {"BFS": [0, 0], "A*": [0, 0]}
    same_length = 0
    for seed in range(count):
        office = random_office(seed)
        lengths = []
        for name, search in (("BFS", bfs), ("A*", astar)):
            legs = deliver_all(office, search)
            length = sum(leg["length"] for leg in legs)
            total[name][0] += length
            total[name][1] += sum(len(leg["explored"]) for leg in legs)
            lengths.append(length)
        same_length += lengths[0] == lengths[1]
    result = {name: {"length": a / count, "explored": b / count}
              for name, (a, b) in total.items()}
    result["same_length"] = same_length
    return result


if __name__ == "__main__":
    office = Office()
    office.show()
    for name, search in (("BFS", bfs), ("A*", astar)):
        print("\n" + name)
        for leg in deliver_all(office, search):
            print(f"  to point {leg['to']}: path length {leg['length']}, "
                  f"nodes explored {len(leg['explored'])}")
    print("\nAverage on 100 random offices\n ", compare_many())
