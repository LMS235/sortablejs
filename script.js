/**
 Based on code from http://www.kryogenix.org/code/browser/sorttable/ by Stuart Langridge
 (distributed under the conditions of MIT licence from http://www.kryogenix.org/code/browser/licence.html).
 Includes open-source contributions from other people
 (see https://github.com/FyiurAmron/sortablejs/graphs/contributors for more details).
 Maintainers:
 2007-2016 oiv (Otto Vainio at otto@valjakko.net)
 2016-2025 vaxquis AKA FyiurAmron (spamove@gmail.com)
 Fork: Florian Lamml

 The options of <sortable ...> are passed as classes of the wrapping div (see syntax.php):
   sort<n>, sortr<n>      initial (reverse) sort by column n
   col_<n>_<type>         type of the n-th header cell: alpha, numeric, date, ipaddr or nosort
   sortbottom_<n>         keep the last n rows at the bottom (moved into a tfoot)
   threephase             third click restores the original order

 Public API (global): sorttable.init(), sorttable.reinit(), sorttable.makeSortable(table),
 sorttable.makeSortableDiv(div). Tables are only initialized once.
 */

(function () {
    'use strict';

    var CLASS_SORTED = 'sorttable_sorted';
    var CLASS_REVERSE = 'sorttable_sorted_reverse';
    var CLASS_NOSORT = 'sorttable_nosort';
    // types that can be forced with col_<n>_<type>
    var FORCED_TYPES = {alpha: true, numeric: true, date: true, ipaddr: true};

    var IP_REGEX = /^([01]?\d\d?|2[0-4]\d|25[0-5])\.([01]?\d\d?|2[0-4]\d|25[0-5])\.([01]?\d\d?|2[0-4]\d|25[0-5])\.([01]?\d\d?|2[0-4]\d|25[0-5])$/;
    var NUMBER_REGEX = /^[\-+]?.?\d*[\d,.]?\d+.?$/;
    // d.m.yyyy, d/m/yyyy, d-m-yyyy (day first unless the column can only be month first)
    var DMY_REGEX = /^(\d{1,2})[.\-\/](\d{1,2})[.\-\/](\d{4})$/;

    var collator = window.Intl && Intl.Collator ? new Intl.Collator() : null;
    var groupedNumberRegex = createGroupedNumberRegex();

    /**
     * Matches numbers with the digit group separator of the page language, e.g. 1,000,000 or
     * 1,234.56 (en) and 1.234,56 (de). Only "," and "." are handled, other separators (spaces)
     * are removed anyway when a number is parsed.
     *
     * @returns {RegExp|null}
     */
    function createGroupedNumberRegex() {
        var group = '';
        try {
            var parts = new Intl.NumberFormat(document.documentElement.lang || undefined).formatToParts(1000000);
            for (var i = 0; i < parts.length; i++) {
                if (parts[i].type === 'group') {
                    group = parts[i].value;
                }
            }
        } catch (e) {
            return null;
        }
        if (group !== ',' && group !== '.') {
            return null;
        }
        var decimal = group === ',' ? '\\.' : ',';
        return new RegExp(
            '(^|[^\\d.,])([1-9]\\d{0,2}(?:\\' + group + '\\d{3})+)(?:' + decimal + '(\\d+))?(?![\\d.,])',
            'g'
        );
    }

    /**
     * Removes digit group separators of the page language, e.g. "1,234.56" -> "1234.56" (en).
     * Ambiguous numbers like "1,5" or "0,125" are not changed.
     *
     * @param {string} text
     * @returns {string}
     */
    function removeGroupSeparators(text) {
        if (!groupedNumberRegex) {
            return text;
        }
        return text.replace(groupedNumberRegex, function (match, before, integer, fraction) {
            return before + integer.replace(/[,.]/g, '') + (fraction ? '.' + fraction : '');
        });
    }

    /**
     * @param {string} text
     * @returns {boolean}
     */
    function isNumber(text) {
        return NUMBER_REGEX.test(removeGroupSeparators(text));
    }

    /**
     * Units and other characters are ignored, "," and "." are decimal separators
     * unless they are digit group separators of the page language.
     *
     * @param {string} text
     * @returns {number} -Infinity for empty cells, -Number.MAX_VALUE for text without number
     */
    function numberKey(text) {
        if (text === '') {
            return Number.NEGATIVE_INFINITY;
        }
        var number = parseFloat(removeGroupSeparators(text).replace(',', '.').replace(/[^0-9.\-]/g, ''));
        return isNaN(number) ? -Number.MAX_VALUE : number;
    }

    /**
     * @param {string} text
     * @returns {number}
     */
    function ipKey(text) {
        var parts = text.split('.', 4);
        var number = parts[0] * 0x1000000 + parts[1] * 0x10000 + parts[2] * 0x100 + parts[3] * 1;
        return isNaN(number) ? Number.NEGATIVE_INFINITY : number;
    }

    /**
     * Returns a function that converts the texts of a date column to timestamps.
     * d.m.yyyy style dates are read day first; month first only if a date of the column
     * can not be day first (e.g. 02/25/2008) and none can not be month first.
     *
     * @param {string[]} texts all texts of the column
     * @returns {function(string): number}
     */
    function dateKeyFunction(texts) {
        var dayFirst = false;
        var monthFirst = false;
        for (var i = 0; i < texts.length; i++) {
            var match = DMY_REGEX.exec(texts[i]);
            if (match) {
                dayFirst = dayFirst || match[1] > 12;
                monthFirst = monthFirst || match[2] > 12;
            }
        }
        monthFirst = monthFirst && !dayFirst;

        return function (text) {
            var match = DMY_REGEX.exec(text);
            var date;
            if (match) {
                date = monthFirst
                    ? new Date(match[3], match[1] - 1, match[2])
                    : new Date(match[3], match[2] - 1, match[1]);
            } else {
                date = new Date(text);
            }
            var time = date.getTime();
            return isNaN(time) ? Number.NEGATIVE_INFINITY : time;
        };
    }

    /**
     * Guesses the type of a column from all non-empty texts (majority wins)
     *
     * @param {string[]} texts
     * @returns {string} alpha, numeric, ipaddr or date
     */
    function guessType(texts) {
        var textCnt = 0;
        var numCnt = 0;
        var dateCnt = 0;
        var ipCnt = 0;

        for (var i = 0; i < texts.length; i++) {
            var text = texts[i];
            if (text === '') {
                continue;
            }
            if (IP_REGEX.test(text)) {
                ipCnt++;
            } else if (isNumber(text)) {
                numCnt++;
            } else if (DMY_REGEX.test(text) || !isNaN(new Date(text).getTime())) {
                dateCnt++;
            } else {
                textCnt++;
            }
        }
        if (textCnt > numCnt && textCnt > ipCnt && textCnt > dateCnt) {
            return 'alpha';
        }
        if (numCnt > ipCnt && numCnt > dateCnt) {
            return 'numeric';
        }
        if (ipCnt > dateCnt) {
            return 'ipaddr';
        }
        return 'date';
    }

    /**
     * @param {string} type alpha, numeric, ipaddr or date
     * @param {string[]} texts all texts of the column
     * @returns {{key: function(string), compare: function(*, *): number}}
     */
    function sorterFor(type, texts) {
        switch (type) {
            case 'numeric':
                return {key: numberKey, compare: compareNumbers};
            case 'ipaddr':
                return {key: ipKey, compare: compareNumbers};
            case 'date':
                return {key: dateKeyFunction(texts), compare: compareNumbers};
            default:
                return {key: String, compare: collator ? collator.compare : compareStrings};
        }
    }

    function compareNumbers(a, b) {
        return a < b ? -1 : (a > b ? 1 : 0);
    }

    function compareStrings(a, b) {
        return a.localeCompare(b);
    }

    /**
     * Text used for sorting a cell: the attribute sorttable_customkey if set, otherwise the
     * text content including the values of text inputs (checkboxes and radio buttons are ignored)
     *
     * @param {HTMLTableCellElement|undefined} cell
     * @returns {string}
     */
    function getInnerText(cell) {
        if (!cell) {
            return '';
        }
        var customKey = cell.getAttribute('sorttable_customkey');
        if (customKey !== null) {
            return customKey;
        }
        if (!cell.getElementsByTagName('input').length) {
            return cell.textContent.trim();
        }
        return collectText(cell).trim();
    }

    /**
     * @param {Node} node
     * @returns {string}
     */
    function collectText(node) {
        if (node.nodeType === 3 || node.nodeType === 4) {
            return node.nodeValue;
        }
        if (node.nodeName === 'INPUT') {
            return node.type === 'checkbox' || node.type === 'radio' ? '' : node.value;
        }
        var text = '';
        for (var child = node.firstChild; child; child = child.nextSibling) {
            text += collectText(child);
        }
        return text;
    }

    /**
     * Returns the cell of a row that covers the given column, taking colspans into account
     *
     * @param {HTMLTableRowElement} row
     * @param {number} column zero based
     * @returns {HTMLTableCellElement|undefined}
     */
    function cellAt(row, column) {
        var position = 0;
        for (var i = 0; i < row.cells.length; i++) {
            position += row.cells[i].colSpan || 1;
            if (position > column) {
                return row.cells[i];
            }
        }
        return undefined;
    }

    /**
     * Moves rows to the end of a table section in the given order. The section is detached
     * meanwhile, so the document is changed only twice instead of once per row.
     *
     * @param {HTMLTableSectionElement} section
     * @param {HTMLTableRowElement[]} rows
     */
    function appendRows(section, rows) {
        var parent = section.parentNode;
        var next = section.nextSibling;
        parent.removeChild(section);
        for (var i = 0; i < rows.length; i++) {
            section.appendChild(rows[i]);
        }
        parent.insertBefore(section, next);
    }

    /**
     * @param {Object} state
     * @returns {HTMLTableRowElement[]} the rows to sort
     */
    function dataRows(state) {
        return Array.prototype.slice.call(state.tbody.rows, state.firstRow);
    }

    /**
     * Sorts the data rows of a table ascending by a column
     *
     * @param {Object} state
     * @param {number} column zero based column (colspans counted)
     * @param {string|undefined} type forced type, guessed from the content if not set
     */
    function sortByColumn(state, column, type) {
        var rows = dataRows(state);
        var texts = [];
        for (var i = 0; i < rows.length; i++) {
            texts.push(getInnerText(cellAt(rows[i], column)));
        }
        var sorter = sorterFor(type || guessType(texts), texts);

        // decorate - sort - undecorate: every key is computed only once
        var items = [];
        for (var j = 0; j < rows.length; j++) {
            items.push({key: sorter.key(texts[j]), index: j});
        }
        items.sort(function (a, b) {
            return sorter.compare(a.key, b.key) || a.index - b.index;
        });

        var sorted = [];
        for (var k = 0; k < items.length; k++) {
            sorted.push(rows[items[k].index]);
        }
        appendRows(state.tbody, sorted);
    }

    /**
     * @param {Object} state
     */
    function reverseRows(state) {
        appendRows(state.tbody, dataRows(state).reverse());
    }

    /**
     * @param {Object} state
     */
    function clearSortClasses(state) {
        if (!state.headerRow) {
            return;
        }
        for (var i = 0; i < state.headerRow.cells.length; i++) {
            state.headerRow.cells[i].classList.remove(CLASS_SORTED, CLASS_REVERSE);
        }
    }

    /**
     * Click on a header cell: sort, reverse or (3phase) restore the original order
     *
     * @param {Object} state
     * @param {HTMLTableCellElement} cell
     */
    function onHeaderClick(state, cell) {
        var classes = cell.classList;
        if (classes.contains(CLASS_SORTED)) {
            reverseRows(state);
            classes.remove(CLASS_SORTED);
            classes.add(CLASS_REVERSE);
            return;
        }
        if (classes.contains(CLASS_REVERSE)) {
            if (state.threePhase) {
                appendRows(state.tbody, state.originalRows);
                clearSortClasses(state);
            } else {
                reverseRows(state);
                classes.remove(CLASS_REVERSE);
                classes.add(CLASS_SORTED);
            }
            return;
        }
        var column = state.columns[cell.cellIndex];
        sortByColumn(state, column.position, column.type);
        clearSortClasses(state);
        classes.add(CLASS_SORTED);
    }

    /**
     * Reads the options from the classes of the wrapping div
     *
     * @param {string} className
     * @returns {Object}
     */
    function parseOptions(className) {
        var options = {types: [], bottoms: 0, threePhase: /\bthreephase\b/.test(className), defaultSort: null};
        var typeRegex = /\bcol_(\d+)_([a-z]+)/gi;
        var match;
        while ((match = typeRegex.exec(className)) !== null) {
            options.types[match[1]] = match[2];
        }
        match = /\bsortbottom(?:_(\d+))?\b/.exec(className);
        if (match) {
            options.bottoms = match[1] === undefined ? 1 : parseInt(match[1], 10);
        }
        match = /\bsort(r?)(\d+)\b/.exec(className);
        if (match) {
            options.defaultSort = {column: parseInt(match[2], 10), reverse: match[1] === 'r'};
        }
        return options;
    }

    /**
     * Moves the last rows into a tfoot, so they stay at the bottom
     *
     * @param {HTMLTableElement} table
     * @param {Object} state
     * @param {number} count
     */
    function moveBottomRows(table, state, count) {
        var rows = dataRows(state).slice(-count);
        if (rows.length) {
            appendRows(table.tFoot || table.createTFoot(), rows);
        }
    }

    /**
     * Sorts initially by a column (sort<n>, sortr<n>)
     *
     * @param {Object} state
     * @param {{column: number, reverse: boolean}} defaultSort column is one based
     */
    function applyDefaultSort(state, defaultSort) {
        var cell = null;
        var position = defaultSort.column - 1;
        var type;
        if (state.headerRow) {
            // the header cell with the DokuWiki class col<n-1>
            for (var i = 0; i < state.headerRow.cells.length; i++) {
                if (state.headerRow.cells[i].classList.contains('col' + position)) {
                    cell = state.headerRow.cells[i];
                }
            }
            if (!cell || !state.columns[cell.cellIndex]) {
                return;
            }
            position = state.columns[cell.cellIndex].position;
            type = state.columns[cell.cellIndex].type;
        } else {
            if (position < 0) {
                return;
            }
            type = FORCED_TYPES[state.types[defaultSort.column]] ? state.types[defaultSort.column] : undefined;
        }

        sortByColumn(state, position, type);
        if (defaultSort.reverse) {
            reverseRows(state);
        }
        if (cell) {
            cell.classList.add(defaultSort.reverse ? CLASS_REVERSE : CLASS_SORTED);
        }
    }

    /**
     * @param {HTMLTableRowElement} row
     * @returns {boolean} true if all cells are header cells
     */
    function isHeaderRow(row) {
        if (!row.cells.length) {
            return false;
        }
        for (var i = 0; i < row.cells.length; i++) {
            if (row.cells[i].nodeName !== 'TH') {
                return false;
            }
        }
        return true;
    }

    var sorttable = {
        /**
         * Initializes all sortable tables of the page (once)
         */
        init: function () {
            if (sorttable.done) {
                return;
            }
            sorttable.reinit();
        },

        /**
         * Initializes all sortable tables that are not initialized yet,
         * e.g. after content was loaded dynamically
         */
        reinit: function () {
            sorttable.done = true;
            var i;
            var tables = document.querySelectorAll('table.sortable');
            for (i = 0; i < tables.length; i++) {
                sorttable.makeSortable(tables[i]);
            }
            var divs = document.querySelectorAll('div.sortable');
            for (i = 0; i < divs.length; i++) {
                sorttable.makeSortableDiv(divs[i]);
            }
        },

        /**
         * Makes all tables inside a <sortable> div sortable, with the options of the div
         *
         * @param {HTMLElement} div
         */
        makeSortableDiv: function (div) {
            var options = parseOptions(div.className);
            var tables = div.getElementsByTagName('table');
            // copy, the live collection could change while the tables are modified
            tables = Array.prototype.slice.call(tables);
            for (var i = 0; i < tables.length; i++) {
                sorttable.makeSortable(tables[i], options);
            }
        },

        /**
         * Makes a table sortable by clicking on the cells of its first header row
         *
         * @param {HTMLTableElement} table
         * @param {Object} [options] see parseOptions()
         */
        makeSortable: function (table, options) {
            if (table.sorttableState || !table.tBodies.length || !table.rows.length) {
                return;
            }
            options = options || parseOptions('');

            var tbody = table.tBodies[0];
            var headerRow = null;
            var firstRow = 0;
            if (table.tHead && table.tHead.rows.length) {
                headerRow = table.tHead.rows[0];
            } else if (isHeaderRow(table.rows[0])) {
                // header without thead: the first row of the tbody stays in place
                headerRow = table.rows[0];
                firstRow = headerRow.parentNode === tbody ? 1 : 0;
            }
            // without header row all rows are sorted, only the initial sort is possible

            var state = {
                tbody: tbody,
                headerRow: headerRow,
                firstRow: firstRow,
                threePhase: options.threePhase,
                types: options.types,
                columns: [],
                originalRows: []
            };
            table.sorttableState = state;

            if (options.bottoms > 0) {
                moveBottomRows(table, state, options.bottoms);
            }
            state.originalRows = dataRows(state);

            if (headerRow) {
                var position = 0;
                for (var i = 0; i < headerRow.cells.length; i++) {
                    var cell = headerRow.cells[i];
                    // column types count the header cells, starting with 1
                    var type = options.types[i + 1];
                    if (type === 'nosort') {
                        cell.classList.add(CLASS_NOSORT);
                    } else {
                        state.columns[i] = {position: position, type: FORCED_TYPES[type] ? type : undefined};
                    }
                    position += cell.colSpan || 1;
                }

                // one listener per table instead of one per header cell
                table.addEventListener('click', function (event) {
                    var target = event.target.closest('th, td');
                    if (target && target.parentNode === headerRow && state.columns[target.cellIndex]) {
                        onHeaderClick(state, target);
                    }
                });
            }

            if (options.defaultSort) {
                applyDefaultSort(state, options.defaultSort);
            }
        }
    };

    window.sorttable = sorttable;

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', sorttable.init);
    } else {
        sorttable.init();
    }
})();
