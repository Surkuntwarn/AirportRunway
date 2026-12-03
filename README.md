# Airport Runway — Priority Queue DSA Game

A responsive, browser-based Airport Runway game inspired by the provided activity screenshot. It is built with **HTML, CSS, and vanilla JavaScript**. No framework, database, build step, or package installation is required.

## Run the game

1. Extract the ZIP file (if you downloaded it).
2. Open the `airport-runway-game` folder in VS Code.
3. Open `index.html` in a browser, or use the VS Code **Live Server** extension and click **Go Live**.
4. Press **START CONTROL**.

The game also works by double-clicking `index.html` in File Explorer. An internet connection is only used for the optional Google Fonts; the game itself has no external JavaScript dependencies.

## Game rules

- Emergency aircraft always have the highest landing priority.
- Among aircraft with the same emergency status, the aircraft with the **lowest fuel** has priority.
- If priority and fuel are equal, the aircraft that arrived first has priority.
- Select an aircraft in the sky or in the queue, then press **AUTHORISE LANDING**.
- A correct selection is the current min-heap root and is landed using `extractMin()`.
- Selecting a different aircraft causes that aircraft to crash and costs one life.
- Every landing attempt consumes 8% fuel from all aircraft still waiting. Aircraft that reach 0% fuel crash automatically and cost one life each.
- New aircraft arrive automatically every 18 seconds. Use **ADD INCOMING AIRCRAFT** to manually insert a test aircraft.
- The shift ends when all three lives are lost or when the operator presses **END SHIFT**.

## Data structure implementation

`game.js` contains the `MinHeapPriorityQueue` class. It implements:

| Operation | Method | Purpose |
|---|---|---|
| Create | `insert(plane)` | Insert an incoming aircraft and restore heap order with sift-up. |
| Read | `peek()` | Read the highest-priority aircraft without removing it. |
| Read | `getSortedSnapshot()` | Display the queue in priority order without changing the live heap. |
| Update | `updateFuelAndRebuild(8)` | Decrease waiting aircraft fuel and rebuild the heap because priorities may change. |
| Delete | `extractMin()` | Remove the root after a correct landing. |
| Delete | `removeById(id)` | Remove a wrongly selected aircraft or one that ran out of fuel. |

### Priority comparator

1. `emergency === true` sorts before `emergency === false`.
2. Lower `fuel` sorts first.
3. Lower `sequence` sorts first (first aircraft to arrive wins a tie).

### Complexity

- Insert: **O(log n)**
- Peek: **O(1)**
- Extract-min: **O(log n)**
- Remove by ID: **O(n)** to find the item, then **O(log n)** to restore heap order
- Fuel update + heap rebuild: **O(n)** for the complete rebuild
- Sorted display snapshot: **O(n log n)**; it sorts a copy and does not mutate the heap

## CRUD and game interface

- **Create:** the Add Incoming Aircraft form inserts a new aircraft.
- **Read:** the live priority queue, selected-aircraft readout, expected-next readout, heap array, and operation log display the current data.
- **Update:** fuel is reduced after every landing turn; the heap is rebuilt to reflect the changed priorities.
- **Delete:** correct landing uses extract-min; wrong landings and automatic fuel crashes remove the relevant aircraft.

## Testing scenarios

1. Start a new shift. The initial expected aircraft is `MED 901` because it is an emergency.
2. Select `SKY 204` instead and authorise landing. It should be recorded as a wrong landing and one life should be lost.
3. Restart. Land `MED 901`, then inspect the fuel bars: all waiting aircraft should have lost 8% fuel.
4. Add an emergency aircraft with 100% fuel. It should move to the top of the queue ahead of all normal aircraft.
5. Add two normal aircraft with different fuel percentages. The lower-fuel aircraft should appear first.
6. Continue landing aircraft until a waiting aircraft reaches 0% fuel. It should be removed automatically and count as an auto crash.
7. Press **VIEW HEAP ARRAY** to inspect the internal array representation. Press the same control again to return to the operation log.
8. Use **PAUSE / RESUME** and **END SHIFT** to test the game controls and final report.

A min-heap invariant check also runs after each turn, and a small startup self-test checks emergency-first and lowest-fuel ordering in the browser console.
