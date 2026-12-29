# Smart Office

Group task for CS281 Artificial Intelligence Lab. AI agents run a small 6x6 office for one day. They clean it, deliver files, plan the day, play a game and predict which rooms are dirty.

![The full day](Screenshots/day.jpg)

## How to start

You need Windows, Python 3.10 or newer, and Edge or Chrome.

1. Download this repository.
2. Open the `Code` folder and double-click `Start Smart Office.bat`.

The first start needs internet to install the libraries. Keep the black window open while you use the program.

On another system, run this in the `Code` folder:

```
pip install -r requirements.txt
python main.py
```

## The tasks

| Task | What it shows | File | Made by |
|---|---|---|---|
| 1 Design | Office grid and PEAS | `office.py` | Whole team |
| 2 Cleaning | Simple reflex and model-based agents | `task2_cleaning.py` | Abdul Rehman |
| 3 Delivery | BFS and A* | `task3_delivery.py` | Muhammad Hammad |
| 4 Schedule | Constraint problem with backtracking | `task4_schedule.py` | Waqar Ahmed |
| 5 Game | Minimax and Alpha-Beta | `task5_game.py` | Abid Haider |
| 6 Prediction | KNN and Decision Tree | `task6_predict.py` | Muhammad Umair |
| 6 Extra | Bigger data and Random Forest | `task6_big_data.py` | Muhammad Umair |
| 7 Joining | Confusion matrix and the full day | `task7_confusion.py`, `full_day.py` | Whole team |

Each task file also runs on its own, for example `python task3_delivery.py`.

![100 trees vote if a room is dirty](Screenshots/forest.jpg)

## The data

Both data files are made up by our own program. They do not come from a real office.

- `rooms_made_up_data.csv` has 200 rows.
- `rooms_big_made_up_data.csv` has 2,000 rows and four more columns.

The full explanation and the results are in `AI PBL Report.docx`.

The page uses the free [Three.js](https://threejs.org) library and the Lexend font.
