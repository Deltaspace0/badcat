//<nowiki>
mw.loader.using(['mediawiki.api', 'ext.gadget.Cat-a-lot'], function () {
    if (mw.config.get('wgCanonicalNamespace') !== 'Category') {
        return;
    }
    const api = new mw.Api();
    const buttonAddingInterval = setInterval(function () {
        const $container = $('#cat_a_lot_settings');
        if ($container.length) {
            clearInterval(buttonAddingInterval);
            $('<a id="badcat-move-and-tag">')
                .text('BadCat: Move & Tag')
                .css({ 
                    'margin-left': '5px', 
                    'color': '#d33', 
                    'font-weight': 'bold', 
                    'cursor': 'pointer',
                    'float': 'right',
                    'margin-right': '10px'
                })
                .on('click', performMovingAndTagging)
                .appendTo($container);
        }
    }, 500);
    $(function () {
        $('<br><a id="badcat-tag">')
            .text('Tag as {{bad name}}')
            .css({
                'font-weight': 'bold', 
                'cursor': 'pointer'
            })
            .on('click', performTagging)
            .appendTo($(".category-redirect-content div").last());
    });

    async function getPageData() {
        const data = await api.get({
            action: 'query',
            prop: 'revisions|categoryinfo',
            titles: mw.config.get('wgPageName'),
            rvprop: 'content',
            formatversion: 2
        });
        const pageData = data.query.pages[0];
        if (!pageData.revisions) {
            throw new Error('Could not fetch page content');
        }
        return pageData;
    }

    function extractTargetCategory(content) {
        const redirectPatterns = [
            /\{\{\s*(?:[Cc]ategory[ _]?redirect)\s*\|\s*(?:Category:)?\s*([^|}]+)/i,
            /\{\{\s*(?:[Cc]at[ _]?re(?:d|dir|direct))\s*\|\s*(?:Category:)?\s*([^|}]+)/i,
            /\{\{\s*(?:[Ss]ee[ _]?cat)\s*\|\s*(?:Category:)?\s*([^|}]+)/i,
            /\{\{\s*C1\s*\|\s*(?:Category:)?\s*([^|}]+)/i,
            /\{\{\s*move[ _]?to[ _]?category\s*\|\s*(?:Category:)?\s*([^|}]+)/i
        ];
        let targetCategory = null;
        for (const pattern of redirectPatterns) {
            const match = content.match(pattern);
            if (match) {
                targetCategory = match[1].trim();
                break;
            }
        }
        if (!targetCategory) {
            throw new Error('No redirect template found');
        }
        return targetCategory.replace(/^Category:/i, '');
    }

    function checkBadNameTemplate(content) {
        const templateExists = /\{\{[Bb]ad name/i.test(content);
        if (templateExists) {
            mw.notify('{{bad name}} is already present');
        }
        return templateExists;
    }

    async function performTagging() {
        const pageData = await getPageData();
        const content = pageData.revisions[0].content;
        if (checkBadNameTemplate(content)) {
            return;
        }
        const targetCategory = extractTargetCategory(content);
        try {
            await tagCategory(content, targetCategory, true);
            window.location.reload();
        } catch (err) {
            mw.notify('Process failed: ' + err.message, { type: 'error' });
        }
    }

    async function performMovingAndTagging(event) {
        const categoryTitle = mw.config.get('wgTitle');
        try {
            const pageData = await getPageData();
            const content = pageData.revisions[0].content;
            const targetCategory = extractTargetCategory(content);
            const confirmText = 'Move all files and subcategories from "' +
                categoryTitle + '" to "' + targetCategory +
                '" and tag with {{bad name}}?';
            if (!event.ctrlKey && !confirm(confirmText)) {
                return;
            }
            const badNameExists = checkBadNameTemplate(content);
            const catInfo = pageData.categoryinfo;
            const isEmpty = catInfo && catInfo.size === 0;
            if (!badNameExists) {
                await tagCategory(content, targetCategory, isEmpty);
            }
            if (isEmpty) {
                if (!badNameExists) {
                    window.location.reload();
                }
                return;
            }
            const $selectAll = $('#cat_a_lot_selections a').filter(function() {
                return $(this).text().trim().toLowerCase() === 'all';
            });
            if ($selectAll.length) {
                $selectAll.click();
                await new Promise(resolve => setTimeout(resolve, 100));
            } else {
                throw new Error('Could not find "Select all" link');
            }
            let $targetCategoryRow = null;
            $('tr').each(function() {
                const $row = $(this);
                const $categoryLink = $row.find('a[href^="/wiki/Category:"]');
                if ($categoryLink.length) {
                    const text = $categoryLink.text().trim().toLowerCase();
                    if (text === targetCategory.toLowerCase()) {
                        $targetCategoryRow = $row;
                        return false;
                    }
                }
            });
            if (!$targetCategoryRow || !$targetCategoryRow.length) {
                throw new Error('Could not find target in Cat-a-lot');
            }
            const $moveButton = $targetCategoryRow.find('a[title="Move"]');
            if (!$moveButton.length) {
                throw new Error('Could not find move button in Cat-a-lot');
            }
            $moveButton.click();
        } catch (err) {
            mw.notify('Error: ' + err.message, { type: 'error' });
        }
    }

    function tagCategory(content, targetCategory, tagOnly) {
        const movingSummary = tagOnly
            ? ''
            : `; moving items to [[:Category:${targetCategory}]]`;
        const summary = 'Tagging as bad name' + movingSummary +
            ' ([[User:Deltaspace42/badcat|assisted]])';
        return api.postWithEditToken({
            action: 'edit',
            title: mw.config.get('wgPageName'),
            text: `{{bad name|${targetCategory}}}\n` + content,
            summary: summary,
            nocreate: true
        });
    }
});
//</nowiki>
