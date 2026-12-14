<?php

namespace dokuwiki\plugin\sortablejs\test;

use DokuWikiTest;

/**
 * Tests for the <sortable> syntax
 *
 * @group plugin_sortablejs
 * @group plugins
 */
class SyntaxTest extends DokuWikiTest
{
    protected $pluginsEnabled = ['sortablejs'];

    /**
     * @param string $text wiki text
     * @return string xhtml
     */
    protected function render($text)
    {
        $info = [];
        return p_render('xhtml', p_get_instructions($text), $info);
    }

    /**
     * Options and the classes script.js reads from them
     *
     * @return array
     */
    public function provideOptions()
    {
        return [
            'none' => ['', ''],
            'initial sort' => [' 1', ' sort1'],
            'initial reverse sort' => [' r12', ' sortr12'],
            'sumrow' => [' sumrow', ' sortbottom_1'],
            'sumrow empty' => [' sumrow=', ' sortbottom_1'],
            'sumrow rows' => [' sumrow=2', ' sortbottom_2'],
            '3phase' => [' 3phase', ' threephase'],
            'types' => [
                ' 1=alpha 2=date 3=numeric 4=text 5=nosort',
                ' col_1_alpha col_2_date col_3_numeric col_4_alpha col_5_nosort',
            ],
            'column 10 and more' => [' 10=date', ' col_10_date'],
            'documented example' => [
                ' r1 sumrow=2 3phase 1=numeric 2=alpha 3=nosort',
                ' sortr1 sortbottom_2 threephase col_1_numeric col_2_alpha col_3_nosort',
            ],
            'several spaces and tabs' => ["  1 \t 2=numeric ", ' sort1 col_2_numeric'],
            // undocumented forms that worked before
            'column=sort' => [' r2=sort', ' sortr2'],
            'column=' => [' 2=', ' sort2'],
            'rows=sumrow' => [' 3=sumrow', ' sortbottom_3'],
            'column=3phase' => [' 1=3phase', ' threephase'],
            // ignored
            'unknown' => [' foo r 2=bar x=numeric sumrow=x Numeric=1', ''],
        ];
    }

    /**
     * @dataProvider provideOptions
     * @param string $options
     * @param string $classes
     */
    public function testOptions($options, $classes)
    {
        $html = $this->render("<sortable$options>\n^ A ^ B ^\n| 1 | 2 |\n</sortable>");

        $this->assertStringContainsString('<div class="sortable' . $classes . '">', $html);
        $this->assertStringContainsString('<table class="inline">', $html);
        $this->assertStringContainsString('</table>', $html);
        $this->assertStringEndsWith('</div>', trim($html));
    }

    /**
     * Options can not inject attributes or markup
     */
    public function testOptionsAreEscaped()
    {
        $html = $this->render(
            "<sortable 1\"\tonmouseover=sort=alert(1)// x\"onclick=nosort sumrow=1\"<b>>\n^ A ^\n| 1 |\n</sortable>"
        );

        $this->assertStringContainsString('<div class="sortable">', $html);
        $this->assertStringNotContainsString('onmouseover', $html);
        $this->assertStringNotContainsString('onclick', $html);
        $this->assertStringNotContainsString('<b>', $html);
    }

    /**
     * Text and other markup inside the block is rendered
     */
    public function testContentInsideBlock()
    {
        $html = $this->render("<sortable>\nsome **text**\n\n^ A ^\n| 1 |\n\n===== Inside =====\n</sortable>");

        $this->assertStringContainsString('<strong>text</strong>', $html);
        $this->assertStringContainsString('<table class="inline">', $html);
        $this->assertMatchesRegularExpression('#<h2[^>]*>Inside</h2>#', $html);
    }

    /**
     * Footnotes are output once at the end, not inside the block (they were duplicated before)
     */
    public function testFootnotesNotDuplicated()
    {
        $html = $this->render("before((note))\n\n<sortable 1>\ntext\n^ A ^\n| 1 |\n</sortable>\n\nafter");

        $this->assertSame(1, substr_count($html, 'class="footnotes"'));
        $this->assertGreaterThan(strpos($html, 'after'), strpos($html, 'class="footnotes"'));
    }

    /**
     * The section containing a <sortable> block keeps its edit button
     */
    public function testSectionEditBeforeBlock()
    {
        $html = $this->render(
            "===== A =====\n\ntext\n\n<sortable>\ntext\n^ x ^\n| 1 |\n</sortable>\n\n===== B =====\n\ntext"
        );

        $this->assertStringContainsString('&quot;target&quot;:&quot;section&quot;,&quot;name&quot;:&quot;A&quot;', $html);
    }

    /**
     * Headings before a <sortable> block stay in the table of contents (#9)
     */
    public function testTocKeepsHeadingsBeforeBlock()
    {
        global $TOC;
        global $conf;
        $conf['tocminheads'] = 1;
        $TOC = null;

        $this->render(
            "===== One =====\n\n<sortable 1>\ntext\n^ A ^\n| 1 |\n</sortable>\n\n===== Two =====\n\ntext"
        );

        $this->assertIsArray($TOC);
        $titles = array_column($TOC, 'title');
        $this->assertSame(['One', 'Two'], $titles);
    }

    /**
     * Headings inside the block are part of the metadata (table of contents of cached pages)
     */
    public function testMetadataContainsHeadingsInsideBlock()
    {
        saveWikiText('sortabletoc', "===== One =====\n<sortable>\n===== Inside =====\n^ A ^\n| 1 |\n</sortable>", 'test');
        $toc = p_get_metadata('sortabletoc', 'description tableofcontents', METADATA_RENDER_UNLIMITED);

        $this->assertSame(['One', 'Inside'], array_column($toc, 'title'));
    }
}
