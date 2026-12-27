---
title: Races
width: full
---

Every race:

```table
template: races
view: all
tab: all
```

Every race, by year:

```table
template: races
group: year
columns: [races, distance, ascent]
```

The same as graphs, a bar chart a column:

```table
template: races
view: years
as: graph
columns: [races, distance, ascent]
```
