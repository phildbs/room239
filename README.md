# Room 239 Classroom

A classroom projector and remote for a high school teacher: seating chart with a fair cold-call roll, banner, agenda, timer, a phone remote, a seating chart builder with smart shuffle and printable sub charts, rosters, and a bell schedule.

- `index.html#teacher` (default): teacher workspace
- `index.html#projector`: the student-facing screen (press F for full screen)
- `index.html#remote`: phone remote

No student data is stored in this repository. Rosters and seating live in a private Firebase project, readable only by signed-in accounts. Settings for Firebase are in `js/config.js` (public by design).

Plain HTML, CSS and JavaScript modules; no build step.
