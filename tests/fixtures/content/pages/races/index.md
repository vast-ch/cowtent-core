---
title: Races
width: full
---

Every race:

```view
view: races
layout: all
tab: all
```

Every race, by year:

```view
view: races
group: year
columns: [races, distance, ascent]
```

The same as graphs, a bar chart a column:

```view
view: races
layout: years
as: graph
columns: [races, distance, ascent]
```
