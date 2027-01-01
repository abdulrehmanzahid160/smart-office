"""Task 5 (Student 4): cleaner against mess maker on a 3x3 grid.

They take turns. The cleaner moves or cleans. The mess maker drops
dirt on a clean square. Fewer dirty squares is better for the cleaner.
After 6 rounds the mess maker wins if 7 or more squares are dirty.
"""
import random

N = 3
CELLS = [(r, c) for r in range(N) for c in range(N)]
DEPTH = 4                                   # moves to look ahead
ROUNDS = 6                                  # one round = one move each
LIMIT = 7                                   # this many dirty squares: mess maker wins
START = ((1, 1), frozenset({(0, 0), (0, 2), (2, 1)}))   # (cleaner, dirt)


def moves(state, cleaner_turn):
    """All legal moves for the player whose turn it is."""
    (r, c), dirt = state
    if not cleaner_turn:
        return [("drop", cell) for cell in CELLS if cell not in dirt] or [("pass", None)]
    result = [("clean", (r, c))] if (r, c) in dirt else []
    for cell in [(r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1)]:
        if cell in CELLS:
            result.append(("move", cell))
    return result


def play(state, move):
    """Return the new state after a move."""
    pos, dirt = state
    kind, cell = move
    if kind == "clean":
        return pos, dirt - {cell}
    if kind == "drop":
        return pos, dirt | {cell}
    if kind == "move":
        return cell, dirt
    return state


def score(state):
    """Higher is better for the cleaner.

    Each dirty square costs 10. The distance to the nearest dirt is only
    a tie-break (it is at most 4), so the dirt count always matters most.
    """
    pos, dirt = state
    if not dirt:
        return 0
    near = min(abs(pos[0] - r) + abs(pos[1] - c) for r, c in dirt)
    return -10 * len(dirt) - near


def minimax(state, depth, cleaner_turn, count):
    count[0] += 1                           # one more node visited
    if depth == 0:
        return score(state)
    values = [minimax(play(state, m), depth - 1, not cleaner_turn, count)
              for m in moves(state, cleaner_turn)]
    return max(values) if cleaner_turn else min(values)


def alphabeta(state, depth, cleaner_turn, count, alpha=-999, beta=999):
    count[0] += 1
    if depth == 0:
        return score(state)
    if cleaner_turn:
        best = -999
        for m in moves(state, True):
            best = max(best, alphabeta(play(state, m), depth - 1, False, count, alpha, beta))
            alpha = max(alpha, best)
            if alpha >= beta:
                break                       # the mess maker will not allow this
        return best
    best = 999
    for m in moves(state, False):
        best = min(best, alphabeta(play(state, m), depth - 1, True, count, alpha, beta))
        beta = min(beta, best)
        if alpha >= beta:
            break                           # the cleaner will not choose this
    return best


def choose(state, depth=DEPTH, cleaner_turn=True, pruning=True):
    """Pick the best move. Returns (move, value, nodes visited)."""
    count = [1]                             # count the starting node
    best_move, best = None, None
    alpha, beta = -999, 999
    for m in moves(state, cleaner_turn):
        after = play(state, m)
        if pruning:
            value = alphabeta(after, depth - 1, not cleaner_turn, count, alpha, beta)
        else:
            value = minimax(after, depth - 1, not cleaner_turn, count)
        if best is None or (value > best if cleaner_turn else value < best):
            best_move, best = m, value
        if cleaner_turn:
            alpha = max(alpha, best)
        else:
            beta = min(beta, best)
    return best_move, best, count[0]


def move_scores(state, depth=DEPTH):
    """Exact Minimax value of every cleaner move (for the Why panel)."""
    return [(m, minimax(play(state, m), depth - 1, False, [0]))
            for m in moves(state, True)]


def dirty_after(value):
    """Turn a score back into dirty squares: -42 means 4 dirty squares."""
    return -value // 10


def think(state, depth=DEPTH):
    """What Alpha-Beta does in the first two moves, so the page can draw it.

    For every cleaner move we list the replies of the mess maker. A reply
    is skipped when the cleaner already has a better move. "positions" are
    the nodes visited below that reply. Added up they give the same number
    as choose().
    """
    exact = dict(move_scores(state, depth))
    alpha, options, total = -999, [], 1
    for m in moves(state, True):
        after, beta, replies = play(state, m), 999, []
        total += 1
        for reply in moves(after, False):
            skipped, count = alpha >= beta, [0]
            if not skipped:
                beta = min(beta, alphabeta(play(after, reply), depth - 2, True,
                                           count, alpha, beta))
            replies.append({"cell": reply[1], "skipped": skipped, "positions": count[0]})
            total += count[0]
        alpha = max(alpha, beta)
        options.append({"move": m, "score": exact[m], "dirty": dirty_after(exact[m]),
                        "replies": replies})
    return {"options": options, "total": total}


def best_line(state, depth=DEPTH):
    """The next moves if both players play their best."""
    line, turn = [], True
    for left in range(depth, 0, -1):
        move = choose(state, left, turn)[0]
        line.append(move)
        state, turn = play(state, move), not turn
    return line


def move_text(move):
    kind, cell = move
    return kind if cell is None else f"{kind} {cell}"


def compare_depths(state=START, depths=range(1, 7)):
    """Nodes visited by both methods at each depth."""
    rows = []
    for d in depths:
        m1, v1, n1 = choose(state, d, pruning=False)
        m2, v2, n2 = choose(state, d, pruning=True)
        rows.append({"depth": d, "minimax": n1, "alphabeta": n2,
                     "same": m1 == m2 and v1 == v2})
    return rows


def random_state(rng, dirt=3):
    return rng.choice(CELLS), frozenset(rng.sample(CELLS, dirt))


def compare_many(count=100):
    """Average nodes at depth 4 on many random boards."""
    rng = random.Random(1)
    total, same = [0, 0], 0
    for _ in range(count):
        row = compare_depths(random_state(rng), [DEPTH])[0]
        total[0] += row["minimax"]
        total[1] += row["alphabeta"]
        same += row["same"]
    return {"minimax": total[0] / count, "alphabeta": total[1] / count, "same": same}


def play_match(state, rounds, smart_cleaner, smart_mess, rng):
    """Play full rounds and return the number of dirty squares at the end."""
    for _ in range(rounds):
        m = choose(state)[0] if smart_cleaner else rng.choice(moves(state, True))
        state = play(state, m)
        m = (choose(state, cleaner_turn=False)[0] if smart_mess
             else rng.choice(moves(state, False)))
        state = play(state, m)
    return len(state[1])


def compare_players(games=200):
    """Does looking ahead help? Share of games that the cleaner wins."""
    result = {}
    for mess in (False, True):
        for cleaner in (False, True):
            rng = random.Random(7)
            count = 1 if cleaner and mess else games    # two smart players always repeat
            wins = sum(play_match(START, ROUNDS, cleaner, mess, rng) < LIMIT
                       for _ in range(count))
            result[("Smart" if cleaner else "Random") + " cleaner, " +
                   ("smart" if mess else "random") + " mess maker"] = wins / count
    return result


if __name__ == "__main__":
    print("Start: cleaner at", START[0], "dirt at", sorted(START[1]))
    print("\nDepth  Minimax  Alpha-Beta  Same move and value")
    for row in compare_depths():
        print(f"{row['depth']:5} {row['minimax']:8} {row['alphabeta']:11}  {row['same']}")
    print("\nScores of each move at depth 4:")
    for m, v in move_scores(START):
        print("  ", move_text(m), v)
    print("Best move:", move_text(choose(START)[0]))
    print("\n100 random boards, depth 4:", compare_many())
    print("\nGames won by the cleaner:")
    for name, value in compare_players().items():
        print(f"  {name}: {value:.0%}")
