/**
 * Pure Accordion Helper core for STG Toolkit Minutes Uploader.
 *
 * Works both in the browser (window.STGTK_AccordionHelper) and in Node.js (module.exports).
 */
(function (root, factory) {
	if (typeof module === 'object' && module.exports) {
		module.exports = factory();
	} else {
		root.STGTK_AccordionHelper = factory();
	}
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
	'use strict';

	var ACCORDION_CSS = [
		'.minutes-accordion .month {',
		'  display: inline-flex;',
		'  justify-content: space-between;',
		'  min-width: 13em;',
		'  margin-right: 0.5em;',
		'}',
		'.minutes-accordion .month::after {',
		'  content: "\\2014";',
		'  padding-left: 0.75em;',
		'}',
	].join('\n');

	/**
	 * Auto-detect year-titled minutes/agenda accordions and format entries inside
	 * .minutes-accordion containers.
	 *
	 * Intentionally self-contained so getAccordionBlockHtml() can embed
	 * enhanceMinutesAccordions.toString() directly inside the copied <script>.
	 *
	 * @param {Document} [rootDocument] Document-like root (defaults to global document).
	 * @returns {void}
	 */
	function enhanceMinutesAccordions(rootDocument) {
		var doc = rootDocument || (typeof document !== 'undefined' ? document : null);
		if (!doc || typeof doc.querySelectorAll !== 'function') {
			return;
		}

		var ITEM_SELECTOR = '.elementor-accordion-item, .e-n-accordion-item, details';
		var TITLE_SELECTOR = '.elementor-tab-title, .e-n-accordion-item-title, summary';
		var CONTAINER_SELECTOR = '.elementor-accordion, .e-n-accordion';
		var CONTENT_SELECTOR = [
			'.minutes-accordion .elementor-tab-content',
			'.minutes-accordion .e-n-accordion-item-content',
			'.minutes-accordion p',
			'.minutes-accordion div',
		].join(', ');
		var YEAR_RE = /\b(19|20)\d{2}\b/;
		var KEYWORDS_RE = /\b(minutes|agenda)\b/i;
		var LINE_SPLIT_RE = /<br\s*\/?>|\r?\n/i;
		var ENTRY_SPLIT_RE = /<a[\s>]|\b(?:minutes|agenda)\b|\|/i;
		var TRAILING_DASH_RE = /\s*(?:--+|[\-\u2013\u2014])\s*$/;

		function stripTags(html) {
			return String(html || '')
				.replace(/<[^>]*>/g, '')
				.replace(/\s+/g, ' ')
				.trim();
		}

		function escapeAttr(value) {
			return String(value || '')
				.replace(/&amp;/g, '&')
				.replace(/&/g, '&amp;')
				.replace(/"/g, '&quot;')
				.replace(/</g, '&lt;')
				.replace(/>/g, '&gt;');
		}

		function getBodyText(item, titleEl) {
			var contentNodes = item.querySelectorAll('.elementor-tab-content, .e-n-accordion-item-content');
			if (contentNodes && contentNodes.length > 0) {
				var parts = [];
				for (var c = 0; c < contentNodes.length; c++) {
					parts.push(contentNodes[c].textContent || '');
				}
				return parts.join(' ');
			}

			var fullText = item.textContent || '';
			var titleText = titleEl ? (titleEl.textContent || '') : '';
			if (titleText) {
				var titleIdx = fullText.indexOf(titleText);
				if (titleIdx !== -1) {
					return fullText.slice(0, titleIdx) + fullText.slice(titleIdx + titleText.length);
				}
			}
			return fullText;
		}

		function formatAnchor(anchorHtml, dateLabel) {
			var openEnd = anchorHtml.indexOf('>');
			if (openEnd === -1) {
				return anchorHtml;
			}
			var openTag = anchorHtml.slice(0, openEnd + 1);
			if (/\baria-label\s*=/i.test(openTag)) {
				return anchorHtml;
			}
			var closeIdx = anchorHtml.toLowerCase().lastIndexOf('</a>');
			var inner = closeIdx > openEnd ? anchorHtml.slice(openEnd + 1, closeIdx) : '';
			var linkText = stripTags(inner);
			var aria = dateLabel
				? (linkText ? linkText + ', ' + dateLabel : dateLabel)
				: linkText;
			if (!aria) {
				return anchorHtml;
			}
			var updatedOpenTag = openTag.replace(/>$/, ' aria-label="' + escapeAttr(aria) + '">');
			return updatedOpenTag + anchorHtml.slice(openEnd + 1);
		}

		function formatNonAnchorSegment(segment) {
			var tokens = segment.split(/(<[^>]+>)/g);
			var skipDepth = 0;
			var spanStack = [];
			var out = '';

			for (var t = 0; t < tokens.length; t++) {
				var token = tokens[t];
				if (!token) {
					continue;
				}
				if (token.charAt(0) === '<') {
					var isClose = /^<\s*\//.test(token);
					var isSpanOpen = /^<span[\s>]/i.test(token);
					var isSpanClose = /^<\s*\/\s*span\s*>/i.test(token);
					if (!isClose && isSpanOpen) {
						var isSkippedSpan = /\bclass\s*=\s*["'][^"']*\b(?:missing|sep)\b[^"']*["']/i.test(token);
						spanStack.push(isSkippedSpan);
						if (isSkippedSpan) {
							skipDepth += 1;
						}
					} else if (isSpanClose && spanStack.length > 0) {
						if (spanStack.pop()) {
							skipDepth -= 1;
						}
					}
					out += token;
				} else if (skipDepth > 0) {
					out += token;
				} else {
					out += token
						.replace(/\b(minutes|agenda)\b/gi, '<span class="missing">$1</span>')
						.replace(/\s*\|\s*/g, ' <span class="sep">|</span> ');
				}
			}

			return out;
		}

		function formatRest(restHtml, dateLabel) {
			var anchorRe = /<a\b[^>]*>[\s\S]*?<\/a>/gi;
			var result = '';
			var lastIndex = 0;
			var match;

			while ((match = anchorRe.exec(restHtml)) !== null) {
				if (match.index > lastIndex) {
					result += formatNonAnchorSegment(restHtml.slice(lastIndex, match.index));
				}
				result += formatAnchor(match[0], dateLabel);
				lastIndex = anchorRe.lastIndex;
			}

			if (lastIndex < restHtml.length) {
				result += formatNonAnchorSegment(restHtml.slice(lastIndex));
			}

			return result.replace(/\s{2,}(<span class="sep">)/g, ' $1').replace(/(<\/span>)\s{2,}/g, '$1 ');
		}

		/* Pass 1: Auto-tag year-titled accordions containing minutes/agenda text. */
		var items = doc.querySelectorAll(ITEM_SELECTOR);
		for (var i = 0; i < items.length; i++) {
			var item = items[i];
			if (!item || typeof item.querySelector !== 'function') {
				continue;
			}
			var titleEl = item.querySelector(TITLE_SELECTOR);
			if (!titleEl) {
				continue;
			}
			var titleText = (titleEl.textContent || '').trim();
			if (!YEAR_RE.test(titleText)) {
				continue;
			}
			var bodyText = getBodyText(item, titleEl);
			if (!KEYWORDS_RE.test(bodyText)) {
				continue;
			}
			var container = (typeof item.closest === 'function' ? item.closest(CONTAINER_SELECTOR) : null) || item;
			if (container.classList && !container.classList.contains('minutes-accordion')) {
				container.classList.add('minutes-accordion');
			}
		}

		/* Pass 2: Format eligible content elements inside .minutes-accordion containers. */
		var candidates = doc.querySelectorAll(CONTENT_SELECTOR);
		var seen = [];
		for (var j = 0; j < candidates.length; j++) {
			var el = candidates[j];
			if (!el || seen.indexOf(el) !== -1) {
				continue;
			}
			seen.push(el);

			if (typeof el.closest === 'function' && el.closest(TITLE_SELECTOR)) {
				continue;
			}
			if (el.querySelector('.month')) {
				continue;
			}
			if (el.querySelector('div, p')) {
				continue;
			}
			if (!KEYWORDS_RE.test(el.textContent || '')) {
				continue;
			}

			var parentItem = typeof el.closest === 'function' ? el.closest(ITEM_SELECTOR) : null;
			var itemTitleEl = parentItem && typeof parentItem.querySelector === 'function'
				? parentItem.querySelector(TITLE_SELECTOR)
				: null;
			var yearMatch = itemTitleEl ? (itemTitleEl.textContent || '').match(YEAR_RE) : null;
			var year = yearMatch ? yearMatch[0] : '';

			var rawLines = String(el.innerHTML || '').split(LINE_SPLIT_RE);
			var formattedLines = [];

			for (var k = 0; k < rawLines.length; k++) {
				var line = rawLines[k].trim();
				if (!line) {
					continue;
				}

				var splitMatch = line.match(ENTRY_SPLIT_RE);
				if (!splitMatch) {
					formattedLines.push(line);
					continue;
				}

				var rawLabel = line.slice(0, splitMatch.index).trim();
				var label = rawLabel.replace(TRAILING_DASH_RE, '').trim();
				var rest = line.slice(splitMatch.index).trim();

				var cleanLabel = stripTags(label);
				var dateLabel = cleanLabel;
				if (year && cleanLabel && !YEAR_RE.test(cleanLabel)) {
					dateLabel = cleanLabel + ', ' + year;
				} else if (!cleanLabel) {
					dateLabel = year;
				}

				var formattedRest = formatRest(rest, dateLabel);
				if (label) {
					formattedLines.push('<span class="month"><span>' + label + '</span></span> ' + formattedRest);
				} else {
					formattedLines.push(formattedRest);
				}
			}

			if (formattedLines.length > 0) {
				var nextHtml = formattedLines.join('<br>');
				if (nextHtml !== el.innerHTML) {
					el.innerHTML = nextHtml;
				}
			}
		}
	}

	/**
	 * Return the self-contained <style> + <script> block for pasting onto a site.
	 *
	 * @returns {string}
	 */
	function getAccordionBlockHtml() {
		var embeddedFn = enhanceMinutesAccordions.toString().replace(/\n/g, '\n\t');
		return [
			'<style>',
			ACCORDION_CSS,
			'</style>',
			'<script>',
			'(function () {',
			"\t'use strict';",
			'\t' + embeddedFn,
			"\tif (document.readyState === 'loading') {",
			"\t\tdocument.addEventListener('DOMContentLoaded', function () {",
			'\t\t\tenhanceMinutesAccordions(document);',
			'\t\t});',
			'\t} else {',
			'\t\tenhanceMinutesAccordions(document);',
			'\t}',
			'})();',
			'</script>',
		].join('\n');
	}

	return {
		ACCORDION_CSS: ACCORDION_CSS,
		enhanceMinutesAccordions: enhanceMinutesAccordions,
		getAccordionBlockHtml: getAccordionBlockHtml,
	};
}));
