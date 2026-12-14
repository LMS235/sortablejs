# DokuWiki sortablejs Plugin

JavaScript-based (client-side) table sorting: click on a column header to sort the table by
that column.

Originally written by Otto Vainio (oiv) and vaxquis AKA FyiurAmron
(https://github.com/FyiurAmron/sortablejs), based on
[sorttable](http://www.kryogenix.org/code/browser/sorttable/) by Stuart Langridge.

**This is an unofficial fork** with bug fixes, security fixes and performance improvements. It is
not the version listed on dokuwiki.org, it is provided as is - use it if you like. The
documentation at https://www.dokuwiki.org/plugin:sortablejs describes the original plugin, this
README describes the fork.

## Requirements

- DokuWiki 2026-07-14 "Mort" or newer (PHP 8.2 or newer); installations on older DokuWiki
  versions keep the former sortablejs release
- A current browser (Internet Explorer is not supported)

## Usage

Put `<sortable>` and `</sortable>` around one or more tables:

```
<sortable>
^ Col1 ^ Col2 ^ Col3       ^
| 1    | one  | 2008-02-25 |
| 2    | two  | 2008-02-14 |
</sortable>
```

Click on a header cell to sort by its column, click again to reverse the order.

Options, separated by spaces:

```
<sortable r1 sumrow=2 3phase 1=numeric 2=alpha 3=nosort>
```

| Option                  | Meaning                                                                 |
|-------------------------|-------------------------------------------------------------------------|
| `<n>`                   | sort by column `n` when the page is loaded                              |
| `r<n>`                  | sort by column `n` in reverse order when the page is loaded             |
| `sumrow`, `sumrow=<n>`  | the last row (or the last `n` rows) is not sorted, e.g. a sum           |
| `3phase`                | third click on a column restores the original order                     |
| `<n>=numeric`           | sort column `n` as numbers                                              |
| `<n>=date`              | sort column `n` as dates                                                |
| `<n>=alpha`, `<n>=text` | sort column `n` as text                                                 |
| `<n>=nosort`            | column `n` can not be sorted                                            |

- Columns are counted from 1. `<n>=<type>` counts the header cells, the initial sort counts the
  columns (a header cell with colspan counts as several columns).
- Unknown options are ignored.
- All tables inside one `<sortable>` block use the same options.

Columns without type are guessed from their content (most cells win): text, numbers, IPv4
addresses or dates.

| Type    | Sorting                                                                              |
|---------|--------------------------------------------------------------------------------------|
| text    | alphabetical, according to the language of the browser                              |
| numeric | units and other characters before and after the number are ignored (`€ 23,42`, `34°C`); `,` and `.` are decimal separators, except digit group separators of the wiki language (`lang` setting): `1,000,000` and `1,234.56` (`en`), `1.234,56` (`de`) |
| date    | `d.m.yyyy`, `d/m/yyyy` and `d-m-yyyy` are day first (`25/02/2008`); month first only if a date of the column can not be day first (`02/25/2008`) and none can not be month first; other formats are read by the browser, ISO 8601 (`2008-02-25`) is safe |

- Empty cells are sorted first, followed by cells without number or date.
- Cells with checkboxes are sorted by their text, text inputs by their value.
- A table without header row (no `^` cells in the first row) can only be sorted when the page is
  loaded (`<sortable 1>`), all rows are sorted.

Limitations:

- Merged cells (`:::`, rowspan) are not supported.
- Sorting happens in the browser, exports like dw2pdf show the original order.
- Plugins that edit or process tables in the browser (e.g. dtable) may conflict.

## Compatibility

An update must not change pages that work. Everything that worked with former versions works the
same way:

- All options, also undocumented forms that worked before (`2=sort`, `3=sumrow`, `<sortable2>`).
- The classes of the wrapping div and of the header cells (`sorttable_sorted`,
  `sorttable_sorted_reverse`, `sorttable_nosort`) and the arrows in the header.
- Day first dates (`25/02/2008`, `22.01.2022`) as introduced by the original plugin in
  2025-12-09.
- The JavaScript functions `sorttable.init()` and `sorttable.reinit()`.

Changed on purpose, because it was broken before:

- Several tables in one `<sortable>` block with column options: only the first table could be
  sorted, the arrows of the others did nothing.
- Tables without header row: the first row was never sorted and was clickable like a header.
- `3phase`: tables with more than 9 rows were not restored to the original order (row 10 came
  before row 2).
- Cells with checkboxes stopped the sorting with a JavaScript error.
- Numbers with digit group separators of the wiki language (`1,000,000`, `3,000` in `en`,
  `1.234,56` in `de`) were sorted by the part before the first separator.
- Month first dates like `02/25/2008` (example of the plugin page) were sorted wrong since the
  original plugin switched to day first in 2025; they are detected per column now.
- Columns with day first dates without option (`22.01.2022`) were sorted as text.
- Headers with colspan sorted the wrong column.
- `sumrow` with 10 or more rows only kept 1 row at the bottom.
- `sorttable.reinit()` made already sortable tables sort twice per click.
- Text, headings and other markup inside the `<sortable>` block reset the table of contents
  (headings before the block were missing), removed the edit button of the section before and
  printed the footnotes twice. Headings inside the block are part of the table of contents of cached pages
  now as well.
- Options could inject HTML attributes (JavaScript) into the page; invalid options are ignored.

## Installation

The extension manager installs and updates the original plugin from dokuwiki.org, not this fork.
Install the fork manually, it replaces an installed original (same folder `lib/plugins/sortablejs/`):

- Extension manager, tab *Manual Install*, URL
  `https://github.com/LMS235/sortablejs/archive/refs/heads/master.zip`, or
- download the ZIP and upload it there, or unpack it into `lib/plugins/sortablejs/` - if the
  folder is called different it will not work!

Updates of the fork are installed the same way. Existing pages keep working, see
[Compatibility](#compatibility). Please refer to https://www.dokuwiki.org/plugins for additional
info on how to install plugins in DokuWiki.

## Changes in this fork (2026-12-14)

Fixes from the issues and pull requests of the original repository:

- First row not sorted in tables without header ([#43](https://github.com/FyiurAmron/sortablejs/issues/43))
- Only the first table of a `<sortable>` block with column options could be sorted ([#45](https://github.com/FyiurAmron/sortablejs/issues/45))
- `3phase` did not restore the original order of tables with more than 9 rows ([#38](https://github.com/FyiurAmron/sortablejs/issues/38))
- JavaScript error with checkboxes in cells ([#37](https://github.com/FyiurAmron/sortablejs/issues/37))
- Numbers with digit group separators ([#33](https://github.com/FyiurAmron/sortablejs/issues/33))
- Headings missing in the table of contents ([#9](https://github.com/FyiurAmron/sortablejs/issues/9))
- Month first dates sorted wrong since the switch to day first dates ([#47](https://github.com/FyiurAmron/sortablejs/issues/47), [#49](https://github.com/FyiurAmron/sortablejs/pull/49)); day first dates are detected without option

Further changes:

- Requires DokuWiki 2026-07-14 "Mort" or newer; installations on older DokuWiki versions keep
  the former sortablejs release
- Security: options of the `<sortable>` tag are validated and escaped
- Headers with colspan, `sumrow` with 10 or more rows, double initialization by `sorttable.reinit()`
- Footnotes and section edits around `<sortable>` blocks
- Faster: the column types are guessed on the first click instead of on page load, every sort
  key is computed once per sort, one click handler per table, rows are moved with the table
  body detached
- No jQuery and no global variables except `sorttable`, no deprecated DokuWiki classes
- Code style according to the DokuWiki coding standard (PSR-12), automated tests

----

Copyright (C) Stuart Langridge, Otto Vainio, vaxquis AKA FyiurAmron and contributors,
Florian Lamml

sorttable by Stuart Langridge is distributed under the conditions of the MIT licence
(http://www.kryogenix.org/code/browser/licence.html). The original repository of this plugin
contains no license file.
