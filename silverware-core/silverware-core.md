---
name: Library/damesene/silverware-core
tags: meta/library
version: 1.0.0
description: "Silverware Core: what the Silverware plugins share in a window. Installed with them; nothing on its own."
files:
- silverware-core.js
- silverware-core-formulas.js
- silverware-core-api.md
- silverware-core-style.md
---
# Silverware Core

What the Silverware plugins share while they run: one copy for every plugin in the window, so they work together. It does nothing on its own, and you need not install it yourself: each Silverware plugin installs it with itself.

## When a plugin says something about Silverware Core

Each Silverware plugin checks, as SilverBullet loads Space Lua, that the Silverware Core installed is one it was built for. Where it is not, the plugin does not start: it says why once in a notification, its Space Lua functions refuse with the same message where a script calls them, and the rest of Silverware works as before. The messages, and what to do:

* **"Silverware Table needs Silverware Core 1.1 or later (not installed): run Library: Update All, then reload the page"**: Silverware Core is missing (deleted, or the plugin was copied without it). Library: Update All installs it.
* **"Silverware Table needs Silverware Core 1.1 or later (installed 1.0.0): run Library: Update All, then reload the page"**: the plugin was updated alone (Library: Update of one library leaves Silverware Core as it was). Library: Update All updates Silverware Core too.
* **"Silverware Table works with Silverware Core 1.x only (installed 2.0.0): update Silverware Table: run Library: Update All, then reload the page"**: Silverware Core is newer than the plugin, by a major version, which changes what the plugins rely on. Library: Update All updates the plugin to a version made for it.

After Library: Update All, reload the page in the browser (System: Reload is not enough): an updated Silverware Core is loaded only by a reload.

## Functions

The functions formulas call, in Silverware Table's tables and Silverware Database's formula properties alike.

| Function | Description |
|---|---|
| `SUM(number1, [number2], …)` | Adds numbers, cells and ranges; times add up to a time (14:00 and 20:00 are 34:00). |
| `AVERAGE(number1, [number2], …)` | The arithmetic mean of the numbers, or of the times. |
| `MIN(number1, [number2], …)` | The smallest of the numbers (0 if there are none), the shortest of the times, or the earliest of the dates. |
| `MAX(number1, [number2], …)` | The largest of the numbers (0 if there are none), the longest of the times, or the latest of the dates. |
| `PRODUCT(number1, [number2], …)` | Multiplies the numbers. |
| `COUNT(value1, [value2], …)` | How many of the values are numbers. |
| `COUNTA(value1, [value2], …)` | How many of the values are not empty. |
| `SUMIFS(sum_range, criteria_range1, criteria1, [criteria_range2, criteria2], …)` | Adds the cells of sum_range in the places whose cells meet every condition: a value, ">10", "<>done", "app*" (* any text, ? one character), "" (empty) or "<>" (not empty). |
| `COUNTIFS(criteria_range1, criteria1, [criteria_range2, criteria2], …)` | How many places of the ranges have cells that meet every condition: a value, ">10", "<>done", "app*" (* any text, ? one character), "" (empty) or "<>" (not empty). |
| `AVERAGEIFS(average_range, criteria_range1, criteria1, [criteria_range2, criteria2], …)` | The arithmetic mean of the cells of average_range in the places whose cells meet every condition: a value, ">10", "<>done", "app*" (* any text, ? one character), "" (empty) or "<>" (not empty). None: `#DIV/0!`. |
| `MAXIFS(max_range, criteria_range1, criteria1, [criteria_range2, criteria2], …)` | The largest of the cells of max_range in the places whose cells meet every condition: a value, ">10", "<>done", "app*" (* any text, ? one character), "" (empty) or "<>" (not empty). None: 0. |
| `MINIFS(min_range, criteria_range1, criteria1, [criteria_range2, criteria2], …)` | The smallest of the cells of min_range in the places whose cells meet every condition: a value, ">10", "<>done", "app*" (* any text, ? one character), "" (empty) or "<>" (not empty). None: 0. |
| `SUMPRODUCT(array1, [array2], …)` | Multiplies the ranges' cells in the same places and adds the products; a cell that is not a number counts as 0. |
| `MEDIAN(number1, [number2], …)` | The middle of the numbers (or of the times) in order; of an even count, the mean of the two in the middle. |
| `LARGE(array, k)` | The k-th largest of the numbers (or of the times): LARGE(A1:A9, 1) is the largest. |
| `SMALL(array, k)` | The k-th smallest of the numbers (or of the times): SMALL(A1:A9, 1) is the smallest. |
| `RANK(number, ref, [order])` | The number's place among the numbers of ref: 1 for the largest (order 0, the default), or for the smallest (order 1); equal numbers share a place. |
| `STDEV(number1, [number2], …)` | The standard deviation of the numbers as a sample (divided by their count less one); of times, a time. |
| `INT(number)` | The number rounded down to a whole number; for a time, its whole days (INT(SUM(A1:A2)) of 14:00 and 20:00 is 1). |
| `ROUND(number, [digits])` | Rounds to the given number of decimal places (default 0), halves away from zero. |
| `ROUNDUP(number, [digits])` | Rounds away from zero to the given number of decimal places (default 0; negative: tens, hundreds…). |
| `ROUNDDOWN(number, [digits])` | Rounds toward zero to the given number of decimal places (default 0; negative: tens, hundreds…). |
| `MROUND(number, multiple)` | Rounds to the nearest multiple, halves away from zero. Of a time, a time: MROUND("9:08", "0:15") is 09:15. |
| `CEILING(number, [significance])` | Rounds up to a multiple of the significance (default 1). Of a time, a time: CEILING("9:07", "0:15") is 09:15. |
| `FLOOR(number, [significance])` | Rounds down to a multiple of the significance (default 1). Of a time, a time: FLOOR("9:07", "0:15") is 09:00. |
| `MOD(number, divisor)` | The remainder after dividing the number by the divisor, with the divisor's sign. Of a time, a time: MOD([\@end] - [\@start], 1) is the length of a shift past midnight. |
| `ABS(number)` | The number without its sign. |
| `IF(condition, value_if_true, [value_if_false])` | One value if the condition is true, another if it is false (default FALSE). |
| `IFS(condition1, value1, [condition2, value2], …)` | The value of the first condition that is true; `#N/A` where none is (TRUE as the last condition gives a default). |
| `SWITCH(value, case1, result1, [case2, result2], …, [default])` | The result of the first case equal to the value (compared as = compares), else the default; `#N/A` without one. |
| `IFERROR(value, value_if_error)` | The value, or the second value if the first is an error. |
| `AND(logical1, [logical2], …)` | TRUE if all of the values are true. |
| `OR(logical1, [logical2], …)` | TRUE if any of the values is true. |
| `NOT(logical)` | TRUE if the value is false, FALSE if it is true. |
| `ISNUMBER(value)` | TRUE if the value is a number, a time or text that reads as a number (12.5, 12,99 €, 15 %), as COUNT counts them; FALSE otherwise. |
| `CONCAT(text1, [text2], …)` | Joins the values into one text. |
| `TEXTJOIN(delimiter, ignore_empty, text1, [text2], …)` | Joins the values (ranges too) into one text with the delimiter between them; with ignore_empty TRUE, empty ones are left out: TEXTJOIN(", ", TRUE, [name]). |
| `LEN(text)` | How many characters the text has. |
| `MID(text, start, count)` | The given count of characters of the text, from the start (1 is the first character). |
| `SEARCH(find_text, within_text, [start])` | Where find_text first is in within_text, from the start (default 1, the first character), ignoring case; * any text, ? one character, ~ before either for itself. Not found: `#VALUE!`. |
| `REGEXTEST(text, pattern, [case_sensitivity])` | Whether text matches the regular expression pattern anywhere in it (^ and $ for its start and end), as Excel 365's: TRUE or FALSE; case_sensitivity 0 (the default) tells upper and lower case apart, 1 does not. A pattern that is no regular expression: `#VALUE!`. |
| `SUBSTITUTE(text, old_text, new_text, [instance])` | The text with old_text (matching case) replaced by new_text: everywhere, or only its instance-th occurrence. |
| `UPPER(text)` | The text in capital letters. |
| `LOWER(text)` | The text in small letters. |
| `PROPER(text)` | The text with each word's first letter capital and the others small. |
| `TRIM(text)` | The text without spaces at its start and end, and with one space where there were several. |
| `ROW()` | The row of the cell the formula is in, counted in the table as written: 1 is the first row under the header. =ROW() in every row of a column numbers the rows. |
| `XLOOKUP(value, lookup_range, result_range, [if_not_found], [match_mode], [search_mode])` | Finds the value in one range or column and gives the value in the same place of another, e.g. XLOOKUP("Pear", prices![Name], prices![Price]); text is found ignoring case. Not found: if_not_found, else `#N/A`. match_mode: 0 the same value (the default), -1 or else the next smaller, 1 or else the next larger, 2 with wildcards (* any text, ? one character). search_mode: 1 from the first (the default), -1 from the last. |
| `FILTER(array, include, [if_empty])` | The rows of the array (a range, a column, a whole table) for which include is TRUE, e.g. FILTER(tasks![name], tasks![done] = FALSE); include as long as the array's rows, or a row as wide as its columns to keep columns. Nothing kept: if_empty, else `#CALC!`. |
| `SORT(array, [sort_index], [sort_order], [by_col])` | The array's rows sorted by one of its columns, sort_index (1, the first, by default): sort_order 1 ascending (the default) or -1 descending; numbers, then text ignoring case, then logical values, empty cells last. by_col TRUE sorts its columns by a row. |
| `SORTBY(array, by_array1, [sort_order1], …)` | The array's rows sorted by other columns of as many rows, the first by_array first, each with its sort_order: 1 ascending (the default) or -1 descending, e.g. SORTBY(people![name], people![score], -1). Rows as wide as the array's columns sort its columns. |
| `UNIQUE(array, [by_col], [exactly_once])` | The array's rows, each once, in their order (text compared ignoring case), e.g. UNIQUE(tasks![assignee]). by_col TRUE compares its columns; exactly_once TRUE keeps only those that occur once. |
| `CHOOSECOLS(array, col_num1, [col_num2], …)` | The columns of the array at these places, in this order: 1 the first, -1 the last, e.g. CHOOSECOLS(A1:D9, 1, 3). |
| `TAKE(array, rows, [columns])` | The first rows of the array (the last where rows is negative), and with columns its first (or last) columns, e.g. TAKE(SORT([score], 1, -1), 3) the three highest; rows left empty takes all of them. |
| `DROP(array, rows, [columns])` | The array without its first rows (its last where rows is negative), and with columns without its first (or last) columns, e.g. DROP(SORT([score], 1, -1), 1) all but the highest; rows left empty drops none. |
| `HSTACK(array1, [array2], …)` | The arrays side by side, each keeping its columns' names; a shorter one padded with `#N/A`, e.g. HSTACK(tasks![name], tasks![due]) or a column calculated beside a table's. |
| `VSTACK(array1, [array2], …)` | The arrays one under another, their columns named as the first one's; a narrower one padded with `#N/A`, e.g. VSTACK(people![#Data], staff![#Data]) or a total row under a table's rows. |
| `SEQUENCE(rows, [columns], [start], [step])` | Numbers in rows and columns, along each row first: from start (1) by step (1), e.g. SEQUENCE(5) 1 to 5 in a column, SEQUENCE(1, 3, 0, 10) 0, 10, 20 in a row. |
| `TEXT(value, format)` | A number, a date or a time as text in a format: TEXT(A1, "#,##0.00"), TEXT(A1, "0%"), TEXT(A1, "dd.mm.yyyy hh:mm"), TEXT(A1, "[h]:mm") for all the hours of a length of time. Number codes: 0 (a digit), # (a digit where it counts), , (thousands), . (decimals), %, and ; between formats of positive;negative;zero numbers ("0.00;(0.00)"); date codes: yyyy, yy, m, mm, d, dd, h, hh, m, mm (minutes), s, ss, [h], [m], [s]; text in quotes as it is. |
| `TODAY()` | Today's date, e.g. 2025-11-06. The result is written when the table is calculated: the next day, Recalculate updates it. |
| `NOW()` | The date and time now, e.g. 2025-11-06 14:30:15. The result is written when the table is calculated: Recalculate updates it. |
| `DATE(year, month, day)` | The date of a year, month and day; a month or day past its end carries over (DATE(2025, 13, 1) is 2026-01-01). |
| `TIME(hour, [minute], [second])` | A time of day, e.g. 14:30; past midnight it starts again (TIME(25, 0) is 01:00). Added to a date it gives the date with that time: DATE(2025, 11, 6) + TIME(14, 30) is 2025-11-06 14:30. |
| `DATEADD(date, amount, unit)` | The date plus an amount of a unit: "s", "min", "h", "d", "w", "m" (months) or "y" (or their names, "hours"). A negative amount goes back. Months and years keep the day or take the month's last. |
| `DATEDIF(start, end, unit)` | How many whole units lie from one date to another, in "s", "min", "h", "d", "w", "m" (months) or "y"; negative when the end is earlier. "md", "ym" and "yd" leave out the larger units: the days past the whole months, the months past the whole years, the days past the whole years. For days with a fraction, subtract the dates: end - start. |
| `YEAR(date)` | The year of a date. |
| `MONTH(date)` | The month of a date, 1 to 12. |
| `DAY(date)` | The day of a date's month, 1 to 31. |
| `HOUR(time)` | The hour of a time, or of a date's time, 0 to 23 (0 for a date without a time). |
| `MINUTE(time)` | The minute of a time, or of a date's time, 0 to 59. |
| `SECOND(time)` | The second of a time, or of a date's time, 0 to 59. |
| `WEEKDAY(date, [type])` | The day of the week as a number: Sunday 1 to Saturday 7 (type 1, the default, and 17), Monday 1 to Sunday 7 (type 2 and 11), Monday 0 to Sunday 6 (type 3), or 1 from Tuesday (12), Wednesday (13), Thursday (14), Friday (15) or Saturday (16). |
| `ISOWEEKNUM(date)` | The week of the year by ISO 8601, 1 to 53: weeks start on Monday, and week 1 is the one with the year's first Thursday. |
| `EOMONTH(start, months)` | The last day of the month the given count of months after the start's (0: its own month; negative: before). |
| `NETWORKDAYS(start, end, [holidays])` | How many working days (Monday to Friday) there are from the start to the end, both counted, without the holidays (dates, a range of them); negative when the end is earlier. |
| `WORKDAY(start, days, [holidays])` | The date the given count of working days (Monday to Friday) after the start, leaving out the holidays (dates, a range of them); a negative count goes back. |

In ranges, empty cells and text that is not a number are skipped by the number functions.

Operators work on a range cell by cell, for a function to take the result: `TEXTJOIN(", ", TRUE, "**" & [name] & "**")` joins the names in bold, `SUM([qty] * [price])` adds the products of each row, `SUMPRODUCT(([status] = "open") * [qty])` the quantities of open rows. Two ranges must be the same size. A cell shows one value, so `=[qty] * 2` alone is `#SPILL!` (*Show result* shows its values). Number functions skip TRUE and FALSE in a range: count with `COUNTIFS`, or multiply the comparison (`* 1`) first.

Functions of one value do the same, as in Excel 365: given a range, they are calculated for each of its values, for a function to take the result: `TEXTJOIN(", ", TRUE, UPPER([name]))` joins the names in capitals, `SUM(ROUND([price], 0))` adds the prices rounded. `IF`, `IFS`, `IFERROR`, `SWITCH` and `XLOOKUP` do it over what decides (`IF([qty] > 10, "bulk", "single")` for each row), a range among what they choose taken row by row where it has as many values (else an error where it is picked). A table's data (`[#Data]`) or another result of several rows and columns where one value is expected is `#VALUE!`: pick a column first (`CHOOSECOLS`); a range of several columns written as one (`A1:B2`) is its cells row by row, as for operators. `TEXTJOIN`'s delimiter is one value.

Conditions of `SUMIFS`, `COUNTIFS`, `AVERAGEIFS`, `MAXIFS` and `MINIFS` are written as in spreadsheets, in quotes: `"open"` (the same text, ignoring case), `">10"`, `"<=2025-12-31"`, `"<>done"`, `"app*"` (`*` any text, `?` one character, `~*` a star), `""` (an empty cell), `"<>"` (a cell that is not empty), or joined with a value: `">"&[@limit]`, `"<"&TODAY()`. They are not the filter row's syntax.

An optional argument can be left out between others: `XLOOKUP([@score], [min], [grade], , -1)`.

## Your own functions and sources

Formulas in Silverware Table's tables and Silverware Database's formula properties call the same functions, so a function of yours is defined once for both. In a `space-lua` block on a page under `Library/` (a block with a priority of its own must have one below 50):

```lua
silverware.formulas.defineFunctions(js.importFromSpace("Library/me/functions.js"))
silverware.formulas.defineSource({ name = "tasks", data = function() return query[[from t = index.tag "task" select { name = t.name, due = t.due }]] end })
```

* `silverware.formulas.defineFunctions` takes your functions written in JavaScript in a file of your space: how they are written is on Silverware Table's page, *Custom functions*. `=VAT([@price])` then works in a table and in a database's formula alike.
* `silverware.formulas.defineSource` gives the formulas a table of the space built from a query, read as `@tasks` (one source, or a list of them): see Silverware Table's page, *Sources of the space*. Silverware Table reads sources; a database's formulas do not.
* A mistake is shown in a notification until you close it, with the pages calling the function; the rest is defined. When SilverBullet loads Space Lua again, the definitions of before stay until it has loaded; those no script gave again are taken off then. Calls add up, and a name given again replaces the one before.

## Version

`silverware.core.version` is the version of Silverware Core installed (`"1.0.0"`), for a script that needs to know it; each Silverware plugin checks it as it starts and says when it needs another.

## Styling

Every Silverware plugin takes its colors and font from SilverBullet's own variables, through variables of its own (each plugin's library page lists them, under *Styling*) and these, which set every plugin at once. Set them on `:root` in a `space-style` block on a page under `Library/` (`html[data-theme="dark"]` for the dark look only); no `!important` needed. A plugin's own (`--swd-accent`) wins over these for that plugin.

| Variable | What it sets | Default |
|---|---|---|
| `--sw-accent` | Selection, focus, primary buttons, marks | SilverBullet's `--ui-accent-color` |
| `--sw-background` | The ground of its menus, dialogs, panels and bars (and text on the accent) | SilverBullet's `--root-background-color` |
| `--sw-color` | Their text, and the tints mixed from it | SilverBullet's `--root-color` |
| `--sw-line` | Their lines and borders | SilverBullet's `--button-border-color` |
| `--sw-danger` | Remove, an error, a value that does not read | SilverBullet's `--danger-color` |
| `--sw-font` | The font of its controls | SilverBullet's `--ui-font` |

Only these six `--sw-` variables are for you to set: others named `--sw-…` (the room a docked bar takes, the content's zoom, the layers' order) are the plugins' own, set as they run, and may change in any release. The plugins' classes and the attributes they mark their parts' state with are internal: they may change in any release. Style by the variables, and by the attributes a plugin's own *Styling* lists (Silverware Table's theme and stripes, Silverware Assets' file type and view).

```css
:root {
  --sw-accent: #0f766e;
  --sw-font: system-ui, sans-serif;
}
```
