/**
 * Pure Accordion Helper core for STG Toolkit Media Uploader.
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
		'/* Remove auto-appended arrows/icons on PDF or target="_blank" links */',
		'.minutes-accordion a::after,',
		'.minutes-accordion a span::after,',
		'.minutes-accordion a[href$=".pdf"]::after,',
		'.minutes-accordion a[target="_blank"]::after {',
		'  content: none !important;',
		'  display: none !important;',
		'}',
	].join('\n');

	/**
	 * Auto-detect year-titled minutes/agenda accordion items and format entries
	 * inside .minutes-accordion containers or matching items.
	 *
	 * Intentionally self-contained so getAccordionSnippetHtml() can embed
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
		var CONTENT_SELECTOR = [
			'.minutes-accordion .elementor-tab-content',
			'.minutes-accordion .e-n-accordion-item-content',
			'.minutes-accordion p',
			'.minutes-accordion div',
		].join(', ');
		var YEAR_RE = /\b(19|20)\d{2}\b/;
		var KEYWORDS_RE = /\b(minutes|agenda|packet)\b/i;
		var LINE_SPLIT_RE = /<br\s*\/?>|\r?\n/i;
		var DASH_ENTRY_RE = /(?:\s*--+|\s+[\-\u2013\u2014]|\s*[\u2013\u2014])\s*(?=(?:<(?:span|strong|em|b|i|u)\b[^>]*>\s*)*(?:<a[\s>]|\b(?:minutes|agenda|packet)\b|\|))/i;
		var ANCHOR_OR_PIPE_RE = /<a[\s>]|\|/i;
		var TRAILING_DASH_RE = /\s*(?:--+|[\-\u2013\u2014])\s*$/;
		var MONTH_ENTRY_RE = /\b(?:january|february|march|april|may|june|july|august|september|sept|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)\b[^\n<]{0,60}(?:--+|\s-\s|[\u2013\u2014])\s*(?:minutes|agenda|packet)\b/i;
		var NUMERIC_DATE_ENTRY_RE = /\b\d{1,2}[./-]\d{1,2}(?:[./-]\d{2,4})?\b[^\n<]{0,60}(?:--+|\s-\s|[\u2013\u2014])\s*(?:minutes|agenda|packet)\b/i;
		var DATE_DASH_LINK_RE = /(?:\b(?:january|february|march|april|may|june|july|august|september|sept|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)\b|\b\d{1,2}[./-]\d{1,2}(?:[./-]\d{2,4})?\b)[^\n<]{0,80}(?:\s*--+|\s+[\-\u2013\u2014]|\s*[\u2013\u2014])\s*(?:<(?:span|strong|em|b|i|u)\b[^>]*>\s*)*<a[\s>]/i;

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

		function getBodyContent(item, titleEl) {
			var contentNodes = item.querySelectorAll('.elementor-tab-content, .e-n-accordion-item-content');
			if (contentNodes && contentNodes.length > 0) {
				var htmlParts = [];
				var textParts = [];
				for (var c = 0; c < contentNodes.length; c++) {
					htmlParts.push(contentNodes[c].innerHTML || '');
					textParts.push(contentNodes[c].textContent || '');
				}
				return {
					html: htmlParts.join('\n'),
					text: textParts.join('\n'),
				};
			}

			if (item.children && item.children.length > 0) {
				var childHtml = [];
				var childText = [];
				for (var d = 0; d < item.children.length; d++) {
					var child = item.children[d];
					if (child === titleEl) {
						continue;
					}
					childHtml.push(child.innerHTML || '');
					childText.push(child.textContent || '');
				}
				return {
					html: childHtml.join('\n'),
					text: childText.join('\n'),
				};
			}

			var fullText = item.textContent || '';
			var titleText = titleEl ? (titleEl.textContent || '') : '';
			if (titleText) {
				var titleIdx = fullText.indexOf(titleText);
				if (titleIdx !== -1) {
					fullText = fullText.slice(0, titleIdx) + fullText.slice(titleIdx + titleText.length);
				}
			}
			return {
				html: item.innerHTML || '',
				text: fullText,
			};
		}

		function hasMinutesEntrySignal(body) {
			var anchorRe = /<a\b[^>]*>([\s\S]*?)<\/a>/gi;
			var match;
			while ((match = anchorRe.exec(body.html)) !== null) {
				var linkText = stripTags(match[1]);
				if (KEYWORDS_RE.test(linkText)) {
					return true;
				}
			}

			var plainText = body.text || '';
			return MONTH_ENTRY_RE.test(plainText) || NUMERIC_DATE_ENTRY_RE.test(plainText);
		}

		function findEntrySplitIndex(line) {
			var dashMatch = line.match(DASH_ENTRY_RE);
			if (dashMatch) {
				return dashMatch.index + dashMatch[0].length;
			}
			var anchorMatch = line.match(ANCHOR_OR_PIPE_RE);
			if (anchorMatch) {
				return anchorMatch.index;
			}
			var depth = 0;
			var inTag = false;
			for (var idx = 0; idx < line.length; idx++) {
				var ch = line.charAt(idx);
				if (ch === '<') {
					inTag = true;
				} else if (ch === '>') {
					inTag = false;
				} else if (!inTag) {
					if (ch === '(') {
						depth += 1;
					} else if (ch === ')' && depth > 0) {
						depth -= 1;
					} else if (depth === 0) {
						var tail = line.slice(idx);
						var kw = tail.match(/^(?:minutes|agenda|packet)\b/i);
						if (kw && (idx === 0 || !/[a-zA-Z0-9_]/.test(line.charAt(idx - 1)))) {
							return idx;
						}
					}
				}
			}
			return -1;
		}

		function parseDateAndMeetingLabel(cleanLabel, year) {
			var parenMatch = cleanLabel.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
			var baseDate = parenMatch ? parenMatch[1].trim() : cleanLabel;
			var meetingLabel = parenMatch ? parenMatch[2].trim() : '';

			var fullDate = baseDate;
			if (year && baseDate && !YEAR_RE.test(baseDate)) {
				fullDate = baseDate + ', ' + year;
			} else if (!baseDate) {
				fullDate = year;
			}

			return {
				fullDate: fullDate,
				meetingLabel: meetingLabel,
			};
		}

		function formatAnchor(anchorHtml, labelInfo) {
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
			var meetingPrefix = labelInfo.meetingLabel ? labelInfo.meetingLabel + (linkText ? ' ' : '') : '';
			var subject = meetingPrefix + linkText;
			var aria = labelInfo.fullDate
				? (subject ? subject + ', ' + labelInfo.fullDate : labelInfo.fullDate)
				: subject;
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
						.replace(/\b(minutes|agenda|packet)\b/gi, '<span class="missing">$1</span>')
						.replace(/\s*\|\s*/g, ' <span class="sep">|</span> ');
				}
			}

			return out;
		}

		function formatRest(restHtml, labelInfo) {
			var anchorRe = /<a\b[^>]*>[\s\S]*?<\/a>/gi;
			var result = '';
			var lastIndex = 0;
			var match;

			while ((match = anchorRe.exec(restHtml)) !== null) {
				if (match.index > lastIndex) {
					result += formatNonAnchorSegment(restHtml.slice(lastIndex, match.index));
				}
				result += formatAnchor(match[0], labelInfo);
				lastIndex = anchorRe.lastIndex;
			}

			if (lastIndex < restHtml.length) {
				result += formatNonAnchorSegment(restHtml.slice(lastIndex));
			}

			return result.replace(/\s{2,}(<span class="sep">)/g, ' $1').replace(/(<\/span>)\s{2,}/g, '$1 ');
		}

		/* Pass 1: Auto-tag individual year-titled accordion items containing a Minutes Entry signal. */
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
			var body = getBodyContent(item, titleEl);
			if (!hasMinutesEntrySignal(body)) {
				continue;
			}
			if (item.classList && !item.classList.contains('minutes-accordion')) {
				item.classList.add('minutes-accordion');
			}
		}

		/* Pass 2: Format eligible content elements inside .minutes-accordion containers or items. */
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
			if (!KEYWORDS_RE.test(el.textContent || '') && !DATE_DASH_LINK_RE.test(el.innerHTML || '')) {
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

				var splitIdx = findEntrySplitIndex(line);
				if (splitIdx === -1) {
					formattedLines.push(line);
					continue;
				}

				var rawLabel = line.slice(0, splitIdx).trim();
				var label = rawLabel.replace(TRAILING_DASH_RE, '').trim();
				var rest = line.slice(splitIdx).trim();

				var cleanLabel = stripTags(label);
				var labelInfo = parseDateAndMeetingLabel(cleanLabel, year);

				var formattedRest = formatRest(rest, labelInfo);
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
	 * Return the self-contained <style> + <script> Accordion Snippet for pasting onto a site.
	 *
	 * @returns {string}
	 */
	function getAccordionSnippetHtml() {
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
		getAccordionSnippetHtml: getAccordionSnippetHtml,
	};
}));
