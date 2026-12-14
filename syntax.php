<?php

/**
 * DokuWiki Plugin sortablejs (Syntax Component)
 *
 * Wraps tables in <sortable ...>...</sortable> into a div whose classes carry the
 * sort options; script.js makes the tables sortable in the browser.
 *
 * Based on code from http://www.kryogenix.org/code/browser/sorttable/ by Stuart Langridge
 * (distributed under the conditions of MIT licence from http://www.kryogenix.org/code/browser/licence.html).
 * Includes open-source contributions from other people
 * (see https://github.com/FyiurAmron/sortablejs/graphs/contributors for more details).
 * Maintainers:
 * 2007-2016 oiv (Otto Vainio at otto@valjakko.net)
 * 2016-2025 vaxquis AKA FyiurAmron (spamove@gmail.com)
 * Fork: Florian Lamml
 */

use dokuwiki\Extension\SyntaxPlugin;

class syntax_plugin_sortablejs extends SyntaxPlugin
{
    /** Column types that can be forced with <column>=<type> */
    protected const COLUMN_TYPES = [
        'nosort' => 'nosort',
        'numeric' => 'numeric',
        'date' => 'date',
        'alpha' => 'alpha',
        'text' => 'alpha',
    ];

    /** @inheritdoc */
    public function getType()
    {
        return 'container';
    }

    /** @inheritdoc */
    public function getPType()
    {
        return 'block';
    }

    /** @inheritdoc */
    public function getSort()
    {
        return 371;
    }

    /** @inheritdoc */
    public function getAllowedTypes()
    {
        return ['container', 'formatting', 'substition'];
    }

    /** @inheritdoc */
    public function connectTo($mode)
    {
        $this->Lexer->addEntryPattern('<sortable[^>]*>(?=.*?</sortable>)', $mode, 'plugin_sortablejs');
    }

    /** @inheritdoc */
    public function postConnect()
    {
        $this->Lexer->addExitPattern('</sortable>', 'plugin_sortablejs');
    }

    /**
     * Note: Doku_Handler is kept as type for compatibility with DokuWiki "Igor"
     * (dokuwiki\Parsing\Handler does not exist there).
     *
     * @inheritdoc
     */
    public function handle($match, $state, $pos, Doku_Handler $handler)
    {
        switch ($state) {
            case DOKU_LEXER_ENTER:
                return [$state, $this->parseOptions(substr($match, 9, -1))];
            case DOKU_LEXER_UNMATCHED:
                return [$state, $match];
            case DOKU_LEXER_EXIT:
                return [$state, ''];
        }
        return [];
    }

    /** @inheritdoc */
    public function render($format, Doku_Renderer $renderer, $data)
    {
        if (count($data) < 2) {
            return false;
        }
        [$state, $match] = $data;

        switch ($state) {
            case DOKU_LEXER_ENTER:
                if ($format === 'xhtml') {
                    $renderer->doc .= '<div class="sortable' . hsc($match) . '">';
                } elseif ($format === 'odt') {
                    // In ODT, tables must not be inside a paragraph
                    $renderer->p_close();
                }
                break;
            case DOKU_LEXER_UNMATCHED:
                $this->renderWikiText($match, $renderer);
                break;
            case DOKU_LEXER_EXIT:
                if ($format === 'xhtml') {
                    $renderer->doc .= '</div>';
                }
                // ODT: do not re-open the paragraph, it would cause an error if the table
                // is the last content on a page
                break;
        }
        return true;
    }

    /**
     * Renders wiki text inside the block that is not handled by the allowed modes
     * (text, headings, code blocks, ...) as part of the current document.
     *
     * The nested document_start/document_end calls are skipped: they would reset the
     * table of contents, close section edits and output the footnotes in the middle
     * of the page.
     *
     * @param string $text
     * @param Doku_Renderer $renderer
     */
    protected function renderWikiText($text, Doku_Renderer $renderer)
    {
        foreach (p_get_instructions($text) as $instruction) {
            if ($instruction[0] === 'document_start' || $instruction[0] === 'document_end') {
                continue;
            }
            call_user_func_array([$renderer, $instruction[0]], $instruction[1] ?: []);
        }
    }

    /**
     * Converts the options of the opening tag into the CSS classes read by script.js
     *
     * Options (separated by white space):
     *   [r]<column>                 initial (reverse) sort by column
     *   <column>=nosort|numeric|date|alpha|text   force the type of a column
     *   sumrow[=<rows>]             keep the last rows (default 1) at the bottom
     *   3phase                      third click restores the original order
     *
     * Unknown or invalid options are ignored.
     *
     * @param string $options options of the opening tag
     * @return string classes, each with a leading space
     */
    protected function parseOptions($options)
    {
        $classes = '';
        foreach (preg_split('/\s+/', trim($options), -1, PREG_SPLIT_NO_EMPTY) as $option) {
            $parts = explode('=', $option);
            $column = $parts[0];
            $value = $parts[1] ?? '';

            if ($column === 'sumrow') {
                // sumrow, sumrow=<rows>
                $column = $value === '' ? '1' : $value;
                $value = 'sumrow';
            } elseif ($column === '3phase') {
                $value = '3phase';
            }

            if ($value === '3phase') {
                $classes .= ' threephase';
            } elseif ($value === '' || $value === 'sort') {
                // <column>, r<column>; former versions also accepted <column>=sort
                if (preg_match('/^r?\d+$/', $column)) {
                    $classes .= ' sort' . $column;
                }
            } elseif ($value === 'sumrow') {
                // sumrow=<rows>; former versions also accepted <rows>=sumrow
                if (preg_match('/^\d+$/', $column)) {
                    $classes .= ' sortbottom_' . $column;
                }
            } elseif (isset(self::COLUMN_TYPES[$value]) && preg_match('/^\d+$/', $column)) {
                $classes .= ' col_' . $column . '_' . self::COLUMN_TYPES[$value];
            }
        }
        return $classes;
    }
}
