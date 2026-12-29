Smart Office - CS281 AI Lab group task

How to start
  Double-click "Start Smart Office.bat"
  or run:  pip install -r requirements.txt   and then   python main.py
  You need Python 3.10 or newer and Edge or Chrome.
  Internet is only needed the first time, to install the libraries.
  Keep the black window open while you use the program.

Files
  office.py            Task 1  office grid, PEAS, shared data (whole team)
  task2_cleaning.py    Task 2  Abdul Rehman
  task3_delivery.py    Task 3  Muhammad Hammad
  task4_schedule.py    Task 4  Waqar Ahmed
  task5_game.py        Task 5  Abid Haider
  task6_predict.py     Task 6  Muhammad Umair
  task6_big_data.py    Task 6  extra: bigger data and Random Forest
  task7_confusion.py   Task 7  confusion matrix (whole team)
  full_day.py          Task 7  joins all the parts (whole team)
  main.py, server.py   start the program and connect the page to the agents
  web                  the 3D page. It only draws, all decisions are made in Python.
                       It uses the free Three.js library and the Lexend font.
  rooms_made_up_data.csv   200 rows. The data is made up, not from a real office.
  rooms_big_made_up_data.csv   2,000 rows with four more columns. Also made up.
  big_data_results.json    saved test results of the big data, so the page opens quickly.
                       If the data or code changes, they are calculated again (about a minute).

Each task file also runs on its own and prints its results, for example:
  python task3_delivery.py
