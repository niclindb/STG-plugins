/**
 * Pure date/type parser, Agenda pairer, accessible HTML formatter, and stateful
 * Minutes Session for STG Toolkit Media Uploader.
 *
 * Works both in the browser (window.STGTK_MinutesFormatter) and in Node.js (module.exports).
 */
(function (root, factory) {
	if (typeof module === 'object' && module.exports) {
		module.exports = factory();
	} else {
		root.STGTK_MinutesFormatter = factory();
	}
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
	'use strict';

	var MONTH_NAMES = [
		'January',
		'February',
		'March',
		'April',
		'May',
		'June',
		'July',
		'August',
		'September',
		'October',
		'November',
		'December'
	];

	var MONTH_MAP = {
		jan: 1,
		january: 1,
		feb: 2,
		february: 2,
		mar: 3,
		march: 3,
		apr: 4,
		april: 4,
		may: 5,
		jun: 6,
		june: 6,
		jul: 7,
		july: 7,
		aug: 8,
		august: 8,
		sep: 9,
		sept: 9,
		september: 9,
		oct: 10,
		october: 10,
		nov: 11,
		november: 11,
		dec: 12,
		december: 12
	};

	var MONTH_TOKEN_PATTERN = '(january|february|march|april|may|june|july|august|september|sept|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)';
	var YEAR_TOKEN_PATTERN = '((?:19|20)\\d{2}|\\d{2})';

	var ISO_SEPARATED_RE = /(?:^|[^\d])((?:19|20)\d{2})[-_./\s]+(\d{1,2})[-_./\s]+(\d{1,2})(?=$|[^\d])/g;
	var ISO_COMPACT_RE = /(?:^|[^\d])((?:19|20)\d{2})(\d{2})(\d{2})(?=$|[^\d])/g;
	var MDY_MONTH_NAME_RE = new RegExp(
		'(?:^|[^a-zA-Z])' + MONTH_TOKEN_PATTERN + '\\.?[-_.\\s,]*(\\d{1,2})(?:st|nd|rd|th)?[-_.\\s,]+' + YEAR_TOKEN_PATTERN + '(?=$|[^\\d])',
		'gi'
	);
	var DMY_MONTH_NAME_RE = new RegExp(
		'(?:^|[^\\d])(\\d{1,2})(?:st|nd|rd|th)?[-_.\\s,]+' + MONTH_TOKEN_PATTERN + '\\.?[-_.\\s,]+' + YEAR_TOKEN_PATTERN + '(?=$|[^\\d])',
		'gi'
	);
	var US_NUMERIC_4Y_RE = /(?:^|[^\d])(\d{1,2})([-_./\s])(\d{1,2})\2((?:19|20)\d{2})(?=$|[^\d])/g;
	var US_COMPACT_4Y_RE = /(?:^|[^\d])(\d{2})(\d{2})((?:19|20)\d{2})(?=$|[^\d])/g;
	var US_NUMERIC_2Y_RE = /(?:^|[^\d])(\d{1,2})([-_./\s])(\d{1,2})\2(\d{2})(?=$|[^\d])/g;
	var DOC_TYPES = ['Agenda', 'Packet', 'Minutes', 'Other'];
	var DOC_TYPE_ORDER = {
		Agenda: 0,
		Packet: 1,
		Minutes: 2,
		Other: 3
	};

	var AGENDA_TOKEN_RE = /(?:^|[^a-zA-Z])agenda(?:[^a-zA-Z]|$)/i;
	var PACKET_TOKEN_RE = /(?:^|[^a-zA-Z])packet(?:[^a-zA-Z]|$)/i;

	/**
	 * Escape HTML special characters for safe interpolation into text and attributes.
	 *
	 * @param {*} value Raw value.
	 * @returns {string}
	 */
	function escapeHtml(value) {
		if (value === null || value === undefined) {
			return '';
		}
		return String(value)
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;')
			.replace(/'/g, '&#39;');
	}

	/**
	 * Strip a trailing alphabetic file extension (e.g. .pdf, .docx) while leaving
	 * numeric dot-separated date segments (e.g. 2026.01.14) intact.
	 *
	 * @param {string} filename Raw filename.
	 * @returns {string}
	 */
	function stripExtension(filename) {
		if (typeof filename !== 'string') {
			return '';
		}
		return filename.trim().replace(/\.[a-zA-Z][a-zA-Z0-9]{0,7}$/, '');
	}

	/**
	 * Extract a decoded basename from a file URL.
	 *
	 * @param {string} url Attachment URL.
	 * @returns {string}
	 */
	function extractBasename(url) {
		if (!url) {
			return '';
		}
		var cleanPath = String(url).split(/[?#]/)[0];
		var segments = cleanPath.split('/');
		var last = segments[segments.length - 1] || '';
		try {
			return decodeURIComponent(last);
		} catch (e) {
			return last;
		}
	}

	/**
	 * Expand a 2- or 4-digit year string/number using pivot 00..69 -> 2000..2069, 70..99 -> 1970..1999.
	 *
	 * @param {string|number} rawYear Year token.
	 * @returns {number}
	 */
	function normalizeYear(rawYear) {
		var str = String(rawYear);
		var num = parseInt(str, 10);
		if (isNaN(num)) {
			return NaN;
		}
		if (str.length <= 2) {
			return num <= 69 ? 2000 + num : 1900 + num;
		}
		return num;
	}

	/**
	 * Validate a real Gregorian calendar date with 1-indexed month.
	 *
	 * @param {number} year 4-digit year (1900..2099).
	 * @param {number} month 1-indexed month (1..12).
	 * @param {number} day 1-indexed day (1..31).
	 * @returns {boolean}
	 */
	function isValidDate(year, month, day) {
		if (
			typeof year !== 'number' || typeof month !== 'number' || typeof day !== 'number' ||
			!isFinite(year) || !isFinite(month) || !isFinite(day) ||
			Math.floor(year) !== year || Math.floor(month) !== month || Math.floor(day) !== day
		) {
			return false;
		}
		if (year < 1900 || year > 2099 || month < 1 || month > 12 || day < 1 || day > 31) {
			return false;
		}
		var check = new Date(Date.UTC(year, month - 1, day));
		return (
			check.getUTCFullYear() === year &&
			check.getUTCMonth() === month - 1 &&
			check.getUTCDate() === day
		);
	}

	/**
	 * Return the first valid date match produced by a global RegExp.
	 * Resets lastIndex to match.index + 1 on invalid matches so overlapping
	 * valid dates later in the filename are found.
	 *
	 * @param {RegExp} regex Global RegExp (reset before scanning).
	 * @param {string} text Cleaned filename stem.
	 * @param {Function} extractFn Maps regex match array to { year, month, day }.
	 * @returns {{year: number, month: number, day: number}|null}
	 */
	function findValidMatch(regex, text, extractFn) {
		regex.lastIndex = 0;
		var match;
		while ((match = regex.exec(text)) !== null) {
			var candidate = extractFn(match);
			if (candidate && isValidDate(candidate.year, candidate.month, candidate.day)) {
				return candidate;
			}
			regex.lastIndex = match.index + 1;
		}
		return null;
	}

	/**
	 * Normalize a document type to one of 'Agenda', 'Packet', 'Minutes', or 'Other'.
	 *
	 * @param {string} docType Raw document type.
	 * @returns {'Agenda'|'Packet'|'Minutes'|'Other'}
	 */
	function normalizeDocType(docType) {
		if (docType === 'Agenda' || docType === 'Packet' || docType === 'Minutes' || docType === 'Other') {
			return docType;
		}
		return 'Minutes';
	}

	/**
	 * Return the accessible link text for an attachment item.
	 * Uses trimmed customLabel for 'Other' (falling back to 'Document' when blank).
	 *
	 * @param {object} item Attachment record.
	 * @returns {string}
	 */
	function getLinkLabel(item) {
		var type = normalizeDocType(item && item.type);
		if (type === 'Other') {
			var custom = item && typeof item.customLabel === 'string' ? item.customLabel.trim() : '';
			return custom || 'Document';
		}
		return type;
	}

	/**
	 * Detect document type from filename: 'Packet' if filename contains
	 * case-insensitive token 'packet', 'Agenda' if it contains 'agenda',
	 * otherwise defaults to 'Minutes'.
	 *
	 * @param {string} filename Attachment filename.
	 * @returns {'Packet'|'Agenda'|'Minutes'}
	 */
	function detectDocType(filename) {
		var stem = stripExtension(filename || '');
		if (PACKET_TOKEN_RE.test(stem)) {
			return 'Packet';
		}
		if (AGENDA_TOKEN_RE.test(stem)) {
			return 'Agenda';
		}
		return 'Minutes';
	}

	/**
	 * Parse a full calendar date ({ year, month, day }) from a filename.
	 * Matches 4-digit US numeric dates before 2-digit US numeric dates so
	 * stems like 'scan-03-01-14-2026' resolve to 2026-01-14.
	 * Returns null when missing, partial, or invalid.
	 *
	 * @param {string} filename Raw filename.
	 * @returns {{year: number, month: number, day: number}|null}
	 */
	function parseDateFromFilename(filename) {
		if (typeof filename !== 'string' || filename.trim() === '') {
			return null;
		}

		var stem = stripExtension(filename);
		if (!stem) {
			return null;
		}

		return (
			findValidMatch(ISO_SEPARATED_RE, stem, function (m) {
				return {
					year: parseInt(m[1], 10),
					month: parseInt(m[2], 10),
					day: parseInt(m[3], 10)
				};
			}) ||
			findValidMatch(ISO_COMPACT_RE, stem, function (m) {
				return {
					year: parseInt(m[1], 10),
					month: parseInt(m[2], 10),
					day: parseInt(m[3], 10)
				};
			}) ||
			findValidMatch(MDY_MONTH_NAME_RE, stem, function (m) {
				return {
					year: normalizeYear(m[3]),
					month: MONTH_MAP[m[1].toLowerCase()],
					day: parseInt(m[2], 10)
				};
			}) ||
			findValidMatch(DMY_MONTH_NAME_RE, stem, function (m) {
				return {
					year: normalizeYear(m[3]),
					month: MONTH_MAP[m[2].toLowerCase()],
					day: parseInt(m[1], 10)
				};
			}) ||
			findValidMatch(US_NUMERIC_4Y_RE, stem, function (m) {
				return {
					year: parseInt(m[4], 10),
					month: parseInt(m[1], 10),
					day: parseInt(m[3], 10)
				};
			}) ||
			findValidMatch(US_COMPACT_4Y_RE, stem, function (m) {
				return {
					year: parseInt(m[3], 10),
					month: parseInt(m[1], 10),
					day: parseInt(m[2], 10)
				};
			}) ||
			findValidMatch(US_NUMERIC_2Y_RE, stem, function (m) {
				return {
					year: normalizeYear(m[4]),
					month: parseInt(m[1], 10),
					day: parseInt(m[3], 10)
				};
			})
		);
	}

	/**
	 * Parse a WordPress media attachment object into a normalized Minutes record.
	 *
	 * @param {{id?: number, filename?: string, title?: string, url?: string}} attachment Attachment record.
	 * @returns {object}
	 */
	function parseAttachment(attachment) {
		var data = attachment || {};
		var url = typeof data.url === 'string' ? data.url : '';
		var filename = '';
		if (typeof data.filename === 'string' && data.filename.trim() !== '') {
			filename = data.filename.trim();
		} else {
			filename = extractBasename(url);
		}
		var title = typeof data.title === 'string' ? data.title : '';
		var parsed = parseDateFromFilename(filename);

		return {
			id: data.id !== undefined && data.id !== null ? data.id : 0,
			filename: filename,
			title: title,
			url: url,
			year: parsed ? parsed.year : null,
			month: parsed ? parsed.month : null,
			day: parsed ? parsed.day : null,
			type: detectDocType(filename),
			customLabel: '',
			label: '',
			needsDate: !parsed
		};
	}

	/**
	 * Format a visible Minutes date label strictly as 'Month Day'
	 * (no year, no leading zero on day) plus optional ' (Label)'.
	 *
	 * @param {number} month 1-indexed month (1..12).
	 * @param {number} day Day of month (1..31).
	 * @param {string} [label] Optional meeting label (e.g. 'Special Meeting').
	 * @returns {string}
	 */
	function formatDateLabel(month, day, label) {
		var monthName = MONTH_NAMES[month - 1] || '';
		var base = monthName + ' ' + String(Number(day));
		var trimmed = typeof label === 'string' ? label.trim() : '';
		return trimmed ? base + ' (' + trimmed + ')' : base;
	}

	/**
	 * Format a full accessible date string such as 'January 14, 2026' or 'January 14, 2026 (Special Meeting)'.
	 *
	 * @param {number} year 4-digit year.
	 * @param {number} month 1-indexed month.
	 * @param {number} day Day of month.
	 * @param {string} [label] Optional meeting label.
	 * @returns {string}
	 */
	function formatFullDate(year, month, day, label) {
		var monthName = MONTH_NAMES[month - 1] || '';
		var base = monthName + ' ' + String(Number(day)) + ', ' + String(year);
		var trimmed = typeof label === 'string' ? label.trim() : '';
		return trimmed ? base + ' (' + trimmed + ')' : base;
	}

	/**
	 * Return primary filename for stable sorting within identical date/label keys.
	 *
	 * @param {object} entry Paired Minutes Entry.
	 * @returns {string}
	 */
	function getEntrySortFilename(entry) {
		if (entry.agenda && entry.agenda.filename) {
			return String(entry.agenda.filename).toLowerCase();
		}
		if (entry.packet && entry.packet.filename) {
			return String(entry.packet.filename).toLowerCase();
		}
		if (entry.minutes && entry.minutes.filename) {
			return String(entry.minutes.filename).toLowerCase();
		}
		if (entry.others && entry.others.length > 0 && entry.others[0] && entry.others[0].filename) {
			return String(entry.others[0].filename).toLowerCase();
		}
		return '';
	}

	/**
	 * Shallow-clone an item object without mutating the original.
	 *
	 * @param {object} item Item record.
	 * @returns {object}
	 */
	function cloneItem(item) {
		var copy = {};
		if (item && typeof item === 'object') {
			var keys = Object.keys(item);
			for (var i = 0; i < keys.length; i++) {
				copy[keys[i]] = item[keys[i]];
			}
		}
		return copy;
	}

	/**
	 * Compute a stable deduplication key for an attachment item.
	 *
	 * @param {object} item Attachment record.
	 * @returns {string}
	 */
	function getItemKey(item) {
		if (item && item.id) {
			return 'id:' + String(item.id);
		}
		return 'url:' + String(item && item.url ? item.url : '');
	}

	/**
	 * Strictly parse an ISO 'YYYY-MM-DD' date string and validate it as a real calendar date.
	 *
	 * @param {string} isoDateString Raw ISO date string.
	 * @returns {{year: number, month: number, day: number}|null}
	 */
	function parseIsoDate(isoDateString) {
		if (typeof isoDateString !== 'string') {
			return null;
		}
		var match = isoDateString.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
		if (!match) {
			return null;
		}
		var year = parseInt(match[1], 10);
		var month = parseInt(match[2], 10);
		var day = parseInt(match[3], 10);
		if (!isValidDate(year, month, day)) {
			return null;
		}
		return { year: year, month: month, day: day };
	}

	/**
	 * Normalize a meeting label for case- and whitespace-insensitive pairing.
	 *
	 * @param {string} label Optional meeting label.
	 * @returns {string}
	 */
	function normalizeLabel(label) {
		if (typeof label !== 'string') {
			return '';
		}
		return label.trim().replace(/\s+/g, ' ').toLowerCase();
	}

	/**
	 * Compare two dated source items chronologically ascending.
	 *
	 * @param {object} a First item.
	 * @param {object} b Second item.
	 * @returns {number}
	 */
	function compareDatedItems(a, b) {
		if (a.year !== b.year) {
			return a.year - b.year;
		}
		if (a.month !== b.month) {
			return a.month - b.month;
		}
		if (a.day !== b.day) {
			return a.day - b.day;
		}
		var labelA = normalizeLabel(a.label);
		var labelB = normalizeLabel(b.label);
		if (labelA !== labelB) {
			return labelA < labelB ? -1 : 1;
		}
		var typeA = DOC_TYPE_ORDER[normalizeDocType(a.type)];
		var typeB = DOC_TYPE_ORDER[normalizeDocType(b.type)];
		if (typeA !== typeB) {
			return typeA - typeB;
		}
		var linkA = getLinkLabel(a).toLowerCase();
		var linkB = getLinkLabel(b).toLowerCase();
		if (linkA !== linkB) {
			return linkA < linkB ? -1 : 1;
		}
		var fileA = String(a.filename || '').toLowerCase();
		var fileB = String(b.filename || '').toLowerCase();
		if (fileA !== fileB) {
			return fileA < fileB ? -1 : 1;
		}
		return 0;
	}

	/**
	 * Pluralize an English word based on count.
	 *
	 * @param {number} count Item count.
	 * @param {string} singular Singular form.
	 * @param {string} plural Plural form.
	 * @returns {string}
	 */
	function pluralize(count, singular, plural) {
		return count === 1 ? singular : plural;
	}

	/**
	 * Apply a manual 'YYYY-MM-DD' date string to an item immutably.
	 * Marks needsDate: false when valid; clears date and sets needsDate: true if invalid or empty.
	 *
	 * @param {object} item Parsed attachment item.
	 * @param {string} isoDateString ISO date string ('YYYY-MM-DD').
	 * @returns {object}
	 */
	function applyManualDate(item, isoDateString) {
		var next = cloneItem(item);
		var parsed = parseIsoDate(isoDateString);
		if (!parsed) {
			next.year = null;
			next.month = null;
			next.day = null;
			next.needsDate = true;
			return next;
		}
		next.year = parsed.year;
		next.month = parsed.month;
		next.day = parsed.day;
		next.needsDate = false;
		return next;
	}

	/**
	 * Immutably update an item's editable metadata: type, trimmed label, and optional ISO date.
	 * Automatically recalculates needsDate.
	 *
	 * @param {object} item Parsed attachment item.
	 * @param {{type?: string, label?: string, date?: string}} patch Partial metadata update.
	 * @returns {object}
	 */
	function updateItemMetadata(item, patch) {
		var next = cloneItem(item);
		var changes = patch || {};
		var hasOwn = Object.prototype.hasOwnProperty;

		if (hasOwn.call(changes, 'type')) {
			next.type = normalizeDocType(changes.type);
		}
		if (hasOwn.call(changes, 'customLabel')) {
			next.customLabel = typeof changes.customLabel === 'string' ? changes.customLabel.trim() : '';
		}
		if (hasOwn.call(changes, 'label')) {
			next.label = typeof changes.label === 'string' ? changes.label.trim() : '';
		}
		if (hasOwn.call(changes, 'date')) {
			next = applyManualDate(next, changes.date);
		} else {
			next.needsDate = !isValidDate(next.year, next.month, next.day);
		}
		return next;
	}

	/**
	 * Partition items into unresolved (needsDate) and valid dated lists without mutating input.
	 *
	 * @param {Array<object>} items Parsed attachment items.
	 * @returns {{needsDate: Array<object>, dated: Array<object>}}
	 */
	function partitionItems(items) {
		var needsDate = [];
		var dated = [];
		if (!Array.isArray(items) || items.length === 0) {
			return { needsDate: needsDate, dated: dated };
		}

		for (var i = 0; i < items.length; i++) {
			var item = items[i];
			if (!item) {
				continue;
			}
			if (item.needsDate === true || !isValidDate(item.year, item.month, item.day)) {
				needsDate.push(item);
			} else {
				dated.push(item);
			}
		}

		return { needsDate: needsDate, dated: dated };
	}

	/**
	 * Pair Agenda + Packet + Minutes (+ sorted Other items) sharing the same
	 * (year, month, day, normalizedLabel) without dropping duplicate files on
	 * the same date, then sort chronologically ascending.
	 *
	 * Items with needsDate === true or invalid calendar dates are ignored.
	 *
	 * @param {Array<object>} items Parsed attachment items.
	 * @returns {Array<{year: number, month: number, day: number, label: string, agenda: object|null, packet: object|null, minutes: object|null, others: Array<object>}>}
	 */
	function pairAndSortEntries(items) {
		if (!Array.isArray(items) || items.length === 0) {
			return [];
		}

		var buckets = Object.create(null);
		var bucketOrder = [];

		for (var i = 0; i < items.length; i++) {
			var item = items[i];
			if (!item || item.needsDate === true || !isValidDate(item.year, item.month, item.day)) {
				continue;
			}

			var trimmedLabel = typeof item.label === 'string' ? item.label.trim() : '';
			var normalizedLabel = normalizeLabel(trimmedLabel);
			var key = [item.year, item.month, item.day, normalizedLabel].join('|');

			if (!buckets[key]) {
				buckets[key] = {
					year: item.year,
					month: item.month,
					day: item.day,
					label: trimmedLabel,
					agendaList: [],
					packetList: [],
					minutesList: [],
					otherList: []
				};
				bucketOrder.push(key);
			} else if (!buckets[key].label && trimmedLabel) {
				buckets[key].label = trimmedLabel;
			}

			var docType = normalizeDocType(item.type);
			if (docType === 'Agenda') {
				buckets[key].agendaList.push(item);
			} else if (docType === 'Packet') {
				buckets[key].packetList.push(item);
			} else if (docType === 'Other') {
				buckets[key].otherList.push(item);
			} else {
				buckets[key].minutesList.push(item);
			}
		}

		var entries = [];
		for (var j = 0; j < bucketOrder.length; j++) {
			var bucket = buckets[bucketOrder[j]];
			bucket.otherList.sort(function (a, b) {
				var labelA = getLinkLabel(a).toLowerCase();
				var labelB = getLinkLabel(b).toLowerCase();
				if (labelA !== labelB) {
					return labelA < labelB ? -1 : 1;
				}
				var fileA = String(a.filename || '').toLowerCase();
				var fileB = String(b.filename || '').toLowerCase();
				if (fileA !== fileB) {
					return fileA < fileB ? -1 : 1;
				}
				return 0;
			});

			var standardCount = Math.max(
				bucket.agendaList.length,
				bucket.packetList.length,
				bucket.minutesList.length
			);
			var pairCount = Math.max(standardCount, bucket.otherList.length > 0 ? 1 : 0);
			for (var k = 0; k < pairCount; k++) {
				entries.push({
					year: bucket.year,
					month: bucket.month,
					day: bucket.day,
					label: bucket.label,
					agenda: bucket.agendaList[k] || null,
					packet: bucket.packetList[k] || null,
					minutes: bucket.minutesList[k] || null,
					others: k === 0 ? bucket.otherList.slice() : []
				});
			}
		}

		entries.sort(function (a, b) {
			if (a.year !== b.year) {
				return a.year - b.year;
			}
			if (a.month !== b.month) {
				return a.month - b.month;
			}
			if (a.day !== b.day) {
				return a.day - b.day;
			}
			var labelA = normalizeLabel(a.label);
			var labelB = normalizeLabel(b.label);
			if (labelA !== labelB) {
				return labelA < labelB ? -1 : 1;
			}
			var fileA = getEntrySortFilename(a);
			var fileB = getEntrySortFilename(b);
			if (fileA !== fileB) {
				return fileA < fileB ? -1 : 1;
			}
			return 0;
		});

		return entries;
	}

	/**
	 * Render a single accessible document anchor tag.
	 * Uses format 'Special Meeting Minutes, January 14, 2026' when labeled,
	 * or 'Minutes, January 14, 2026' without a meeting label.
	 *
	 * @param {string} docLabel Display label (e.g. 'Agenda', 'Packet', 'Minutes', or custom label).
	 * @param {object} file Attachment item with url.
	 * @param {object} entry Entry with year, month, day, label.
	 * @returns {string}
	 */
	function renderLinkHtml(docLabel, file, entry) {
		var href = escapeHtml(file && file.url ? file.url : '');
		var cleanDocLabel = typeof docLabel === 'string' && docLabel.trim() !== '' ? docLabel.trim() : 'Document';
		var escapedDocLabel = escapeHtml(cleanDocLabel);
		var labelTrimmed = typeof entry.label === 'string' ? entry.label.trim() : '';
		var prefix = labelTrimmed ? labelTrimmed + ' ' : '';
		var ariaLabel = escapeHtml(prefix + cleanDocLabel + ', ' + formatFullDate(entry.year, entry.month, entry.day));
		return (
			'<a href="' + href + '" target="_blank" rel="noopener" aria-label="' + ariaLabel + '">' +
			'<span style="text-decoration: underline;">' + escapedDocLabel + '</span></a>'
		);
	}

	/**
	 * Render a single Minutes Entry using STG's exact accessible <div> HTML contract
	 * in Agenda | Packet | Minutes | <Other> order.
	 *
	 * @param {{year: number, month: number, day: number, label?: string, agenda?: object|null, packet?: object|null, minutes?: object|null, others?: Array<object>}} entry Entry object.
	 * @returns {string}
	 */
	function renderEntryHtml(entry) {
		if (!entry || !isValidDate(entry.year, entry.month, entry.day)) {
			return '';
		}

		var links = [];
		if (entry.agenda) {
			links.push(renderLinkHtml('Agenda', entry.agenda, entry));
		}
		if (entry.packet) {
			links.push(renderLinkHtml('Packet', entry.packet, entry));
		}
		if (entry.minutes) {
			links.push(renderLinkHtml('Minutes', entry.minutes, entry));
		}
		if (Array.isArray(entry.others)) {
			for (var i = 0; i < entry.others.length; i++) {
				var otherItem = entry.others[i];
				if (otherItem) {
					links.push(renderLinkHtml(getLinkLabel(otherItem), otherItem, entry));
				}
			}
		}
		if (links.length === 0) {
			return '';
		}

		var dateLabel = escapeHtml(formatDateLabel(entry.month, entry.day, entry.label));
		return '<div>' + dateLabel + ' -- ' + links.join(' | ') + '</div>';
	}

	/**
	 * Pair, sort chronologically ascending, and render all valid items as flat HTML lines.
	 *
	 * @param {Array<object>} items Parsed attachment items.
	 * @returns {string}
	 */
	function formatMinutesHtml(items) {
		var entries = pairAndSortEntries(items);
		var lines = [];
		for (var i = 0; i < entries.length; i++) {
			var line = renderEntryHtml(entries[i]);
			if (line) {
				lines.push(line);
			}
		}
		return lines.join('\n');
	}

	/**
	 * Group paired Minutes Entries by year, sorted newest year first (descending),
	 * with entries inside each year sorted chronologically ascending (Jan -> Dec).
	 *
	 * @param {Array<object>} items Parsed attachment items.
	 * @returns {Array<{year: number, entries: Array<object>, entryCount: number, html: string}>}
	 */
	function groupEntriesByYear(items) {
		var entries = pairAndSortEntries(items);
		if (entries.length === 0) {
			return [];
		}

		var buckets = Object.create(null);
		var years = [];

		for (var i = 0; i < entries.length; i++) {
			var entry = entries[i];
			var year = entry.year;
			if (!buckets[year]) {
				buckets[year] = [];
				years.push(year);
			}
			buckets[year].push(entry);
		}

		years.sort(function (a, b) {
			return b - a;
		});

		var groups = [];
		for (var j = 0; j < years.length; j++) {
			var yearNum = years[j];
			var yearEntries = buckets[yearNum];
			var lines = [];
			for (var k = 0; k < yearEntries.length; k++) {
				var line = renderEntryHtml(yearEntries[k]);
				if (line) {
					lines.push(line);
				}
			}
			groups.push({
				year: yearNum,
				entries: yearEntries,
				entryCount: yearEntries.length,
				html: lines.join('\n')
			});
		}

		return groups;
	}

	/**
	 * Create a stateful Minutes Session that owns attachment normalization,
	 * deduplication, metadata mutations, and single-pass snapshot derivation.
	 *
	 * @param {Array<object>} [initialAttachments] Optional initial attachments.
	 * @returns {object}
	 */
	function createMinutesSession(initialAttachments) {
		var items = [];
		var keySet = Object.create(null);

		function findIndexByKey(itemKey) {
			for (var i = 0; i < items.length; i++) {
				if (items[i].key === itemKey) {
					return i;
				}
			}
			return -1;
		}

		function addAttachments(attachments) {
			if (!Array.isArray(attachments) || attachments.length === 0) {
				return 0;
			}
			var added = 0;
			for (var i = 0; i < attachments.length; i++) {
				var parsed = parseAttachment(attachments[i]);
				var key = getItemKey(parsed);
				if (keySet[key]) {
					continue;
				}
				parsed.key = key;
				keySet[key] = true;
				items.push(parsed);
				added += 1;
			}
			return added;
		}

		function updateItem(itemKey, mutator) {
			var idx = findIndexByKey(itemKey);
			if (idx === -1) {
				return null;
			}
			var updated = mutator(items[idx]);
			updated.key = itemKey;
			items[idx] = updated;
			return cloneItem(updated);
		}

		function setDate(itemKey, isoDate) {
			return updateItem(itemKey, function (item) {
				return applyManualDate(item, isoDate);
			});
		}

		function setType(itemKey, docType) {
			return updateItem(itemKey, function (item) {
				return updateItemMetadata(item, { type: docType });
			});
		}

		function setCustomLabel(itemKey, customLabel) {
			return updateItem(itemKey, function (item) {
				return updateItemMetadata(item, { customLabel: customLabel });
			});
		}

		function setLabel(itemKey, label) {
			return updateItem(itemKey, function (item) {
				return updateItemMetadata(item, { label: label });
			});
		}

		function removeItem(itemKey) {
			var idx = findIndexByKey(itemKey);
			if (idx === -1) {
				return false;
			}
			items.splice(idx, 1);
			delete keySet[itemKey];
			return true;
		}

		function clear() {
			items = [];
			keySet = Object.create(null);
		}

		function getSnapshot() {
			var allItems = [];
			var needsDate = [];
			var dated = [];
			var sourceItemsByYear = Object.create(null);

			for (var i = 0; i < items.length; i++) {
				var itemCopy = cloneItem(items[i]);
				allItems.push(itemCopy);
				if (itemCopy.needsDate === true || !isValidDate(itemCopy.year, itemCopy.month, itemCopy.day)) {
					needsDate.push(itemCopy);
				} else {
					dated.push(itemCopy);
					if (!sourceItemsByYear[itemCopy.year]) {
						sourceItemsByYear[itemCopy.year] = [];
					}
					sourceItemsByYear[itemCopy.year].push(itemCopy);
				}
			}

			var entries = pairAndSortEntries(dated);
			var flatLines = [];
			var entryBuckets = Object.create(null);
			var lineBuckets = Object.create(null);
			var years = [];

			for (var j = 0; j < entries.length; j++) {
				var entry = entries[j];
				var line = renderEntryHtml(entry);
				if (line) {
					flatLines.push(line);
				}
				var year = entry.year;
				if (!entryBuckets[year]) {
					entryBuckets[year] = [];
					lineBuckets[year] = [];
					years.push(year);
				}
				entryBuckets[year].push(entry);
				if (line) {
					lineBuckets[year].push(line);
				}
			}

			years.sort(function (a, b) {
				return b - a;
			});

			var yearGroups = [];
			var yearGroupMap = Object.create(null);
			for (var y = 0; y < years.length; y++) {
				var yearNum = years[y];
				var yearEntries = entryBuckets[yearNum];
				var yearHtml = lineBuckets[yearNum].join('\n');
				var sourceItems = (sourceItemsByYear[yearNum] || []).slice().sort(compareDatedItems);
				var group = {
					year: yearNum,
					sourceItems: sourceItems,
					entries: yearEntries,
					entryCount: yearEntries.length,
					html: yearHtml,
					copyPayload: yearHtml
						? {
							text: yearHtml,
							toastMessage: 'Copied ' + yearEntries.length + ' ' + yearNum + ' minutes ' + pluralize(yearEntries.length, 'entry', 'entries')
						}
						: null
				};
				yearGroups.push(group);
				yearGroupMap[yearNum] = group;
			}

			var flatHtml = flatLines.join('\n');
			var unresolvedCount = needsDate.length;
			var copyAllPayload = flatHtml
				? {
					text: flatHtml,
					toastMessage: unresolvedCount > 0
						? 'Copied HTML — note: ' + unresolvedCount + ' ' + pluralize(unresolvedCount, 'item still needs a date', 'items still need dates')
						: 'Formatted minutes HTML copied to clipboard'
				}
				: null;

			return {
				items: allItems,
				needsDate: needsDate,
				unresolvedCount: unresolvedCount,
				yearGroups: yearGroups,
				flatHtml: flatHtml,
				copyAllPayload: copyAllPayload,
				getYearCopyPayload: function (year) {
					var target = yearGroupMap[Number(year)];
					return target ? target.copyPayload : null;
				}
			};
		}

		if (Array.isArray(initialAttachments) && initialAttachments.length > 0) {
			addAttachments(initialAttachments);
		}

		return {
			addAttachments: addAttachments,
			setDate: setDate,
			setType: setType,
			setCustomLabel: setCustomLabel,
			setLabel: setLabel,
			removeItem: removeItem,
			clear: clear,
			getSnapshot: getSnapshot
		};
	}

	return {
		MONTH_NAMES: MONTH_NAMES,
		DOC_TYPES: DOC_TYPES,
		escapeHtml: escapeHtml,
		extractBasename: extractBasename,
		normalizeLabel: normalizeLabel,
		isValidDate: isValidDate,
		getLinkLabel: getLinkLabel,
		detectDocType: detectDocType,
		parseDateFromFilename: parseDateFromFilename,
		parseAttachment: parseAttachment,
		applyManualDate: applyManualDate,
		updateItemMetadata: updateItemMetadata,
		partitionItems: partitionItems,
		formatDateLabel: formatDateLabel,
		formatFullDate: formatFullDate,
		pairAndSortEntries: pairAndSortEntries,
		groupEntriesByYear: groupEntriesByYear,
		renderEntryHtml: renderEntryHtml,
		formatMinutesHtml: formatMinutesHtml,
		createMinutesSession: createMinutesSession
	};
}));
