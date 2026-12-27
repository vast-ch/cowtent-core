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

What I'm signed up for:

```table
template: races
view: planned
```

What I ran:

```table
template: races
view: done
```

Every race, by year:

```table
template: races
where: { status: [done, dnf, declined] }
group: year
columns: [distance, ascent]
```

The same as graphs, a bar chart a column:

```table
template: races
view: years
where: { status: [done, dnf, declined] }
columns: [distance, ascent]
```
