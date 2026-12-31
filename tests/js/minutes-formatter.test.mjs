import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Formatter = require('../../stg-toolkit/modules/media-uploader/assets/minutes-formatter-core.js');

test('DOC_TYPES exports Agenda, Packet, Minutes, Other in canonical order', () => {
	assert.deepEqual(Formatter.DOC_TYPES, ['Agenda', 'Packet', 'Minutes', 'Other']);
});

test('MONTH_NAMES exports all 12 full English month names in order', () => {
	assert.deepEqual(Formatter.MONTH_NAMES, [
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
		'December',
	]);
});

test('escapeHtml escapes &, <, >, double quotes, and single quotes', () => {
	assert.equal(
		Formatter.escapeHtml('<a href="x" title=\'y\'>a & b</a>'),
		'&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;a &amp; b&lt;/a&gt;'
	);
	assert.equal(Formatter.escapeHtml(null), '');
	assert.equal(Formatter.escapeHtml(undefined), '');
	assert.equal(Formatter.escapeHtml(42), '42');
});

test('extractBasename and normalizeLabel are exported and normalize inputs cleanly', () => {
	assert.equal(
		Formatter.extractBasename('https://example.org/uploads/January%2014,%202026.pdf?ver=2#top'),
		'January 14, 2026.pdf'
	);
	assert.equal(Formatter.extractBasename(''), '');
	assert.equal(Formatter.normalizeLabel('  Special   Meeting  '), 'special meeting');
	assert.equal(Formatter.normalizeLabel(null), '');
});

test('detectDocType detects Packet, Agenda, and defaults to Minutes case-insensitively', () => {
	assert.equal(Formatter.detectDocType('2026-01-14-agenda.pdf'), 'Agenda');
	assert.equal(Formatter.detectDocType('jan_14_2026_agenda.pdf'), 'Agenda');
	assert.equal(Formatter.detectDocType('Agenda-2026-01-14.pdf'), 'Agenda');
	assert.equal(Formatter.detectDocType('2026.01.14.AGENDA.pdf'), 'Agenda');
	assert.equal(Formatter.detectDocType('20260114agenda.pdf'), 'Agenda');
	assert.equal(Formatter.detectDocType('board-packet.pdf'), 'Packet');
	assert.equal(Formatter.detectDocType('2026-01-14-Packet.pdf'), 'Packet');
	assert.equal(Formatter.detectDocType('agenda-packet-2026-01-14.pdf'), 'Packet');
	assert.equal(Formatter.detectDocType('2026-01-14-minutes.pdf'), 'Minutes');
	assert.equal(Formatter.detectDocType('2026-01-14.pdf'), 'Minutes');
	assert.equal(Formatter.detectDocType('repackaged-report-2026-01-14.pdf'), 'Minutes');
	assert.equal(Formatter.detectDocType('propaganda-report-2026-01-14.pdf'), 'Minutes');
});

test('parseDateFromFilename parses ISO date formats', () => {
	assert.deepEqual(Formatter.parseDateFromFilename('2026-01-14-minutes.pdf'), { year: 2026, month: 1, day: 14 });
	assert.deepEqual(Formatter.parseDateFromFilename('2026_01_14_minutes.pdf'), { year: 2026, month: 1, day: 14 });
	assert.deepEqual(Formatter.parseDateFromFilename('2026.01.14.AGENDA.pdf'), { year: 2026, month: 1, day: 14 });
	assert.deepEqual(Formatter.parseDateFromFilename('2026/01/14.pdf'), { year: 2026, month: 1, day: 14 });
	assert.deepEqual(Formatter.parseDateFromFilename('20260114-minutes.pdf'), { year: 2026, month: 1, day: 14 });
	assert.deepEqual(Formatter.parseDateFromFilename('board_20240229.pdf'), { year: 2024, month: 2, day: 29 });
	assert.deepEqual(Formatter.parseDateFromFilename('1999-12-31.pdf'), { year: 1999, month: 12, day: 31 });
});

test('parseDateFromFilename parses US numeric date formats including 2-digit years and backtracking', () => {
	assert.deepEqual(Formatter.parseDateFromFilename('01-14-2026-minutes.pdf'), { year: 2026, month: 1, day: 14 });
	assert.deepEqual(Formatter.parseDateFromFilename('1-5-2026.pdf'), { year: 2026, month: 1, day: 5 });
	assert.deepEqual(Formatter.parseDateFromFilename('3.4.2025.pdf'), { year: 2025, month: 3, day: 4 });
	assert.deepEqual(Formatter.parseDateFromFilename('07/08/2026.pdf'), { year: 2026, month: 7, day: 8 });
	assert.deepEqual(Formatter.parseDateFromFilename('01_14_2026_minutes.pdf'), { year: 2026, month: 1, day: 14 });
	assert.deepEqual(Formatter.parseDateFromFilename('1.5.26.pdf'), { year: 2026, month: 1, day: 5 });
	assert.deepEqual(Formatter.parseDateFromFilename('1-14-26-agenda.pdf'), { year: 2026, month: 1, day: 14 });
	assert.deepEqual(Formatter.parseDateFromFilename('1/14/69.pdf'), { year: 2069, month: 1, day: 14 });
	assert.deepEqual(Formatter.parseDateFromFilename('12_31_98.pdf'), { year: 1998, month: 12, day: 31 });
	assert.deepEqual(Formatter.parseDateFromFilename('07_04_70.pdf'), { year: 1970, month: 7, day: 4 });
	// 4-digit US numeric precedence and invalid-match backtracking:
	assert.deepEqual(Formatter.parseDateFromFilename('scan-03-01-14-2026.pdf'), { year: 2026, month: 1, day: 14 });
	assert.deepEqual(Formatter.parseDateFromFilename('item-20-01-14-2026.pdf'), { year: 2026, month: 1, day: 14 });
	assert.deepEqual(Formatter.parseDateFromFilename('item-20-01-14-26.pdf'), { year: 2026, month: 1, day: 14 });
});

test('parseDateFromFilename parses compact US MMDDYYYY dates and rejects invalid ones', () => {
	assert.deepEqual(Formatter.parseDateFromFilename('04072026.pdf'), { year: 2026, month: 4, day: 7 });
	assert.deepEqual(Formatter.parseDateFromFilename('minutes_04072026.pdf'), { year: 2026, month: 4, day: 7 });
	assert.deepEqual(Formatter.parseDateFromFilename('04072026agenda.pdf'), { year: 2026, month: 4, day: 7 });
	assert.deepEqual(Formatter.parseDateFromFilename('12311999-minutes.pdf'), { year: 1999, month: 12, day: 31 });
	assert.deepEqual(Formatter.parseDateFromFilename('02292024.pdf'), { year: 2024, month: 2, day: 29 });

	assert.equal(Formatter.parseDateFromFilename('02292025.pdf'), null);
	assert.equal(Formatter.parseDateFromFilename('13012026.pdf'), null);
	assert.equal(Formatter.parseDateFromFilename('04312026.pdf'), null);
	assert.equal(Formatter.parseDateFromFilename('104072026.pdf'), null);
});

test('parseDateFromFilename parses month-name formats (full and abbreviated, MDY and DMY)', () => {
	assert.deepEqual(Formatter.parseDateFromFilename('January 14 2026.pdf'), { year: 2026, month: 1, day: 14 });
	assert.deepEqual(Formatter.parseDateFromFilename('January 14, 2026.pdf'), { year: 2026, month: 1, day: 14 });
	assert.deepEqual(Formatter.parseDateFromFilename('Jan_14_2026_agenda.pdf'), { year: 2026, month: 1, day: 14 });
	assert.deepEqual(Formatter.parseDateFromFilename('Jan-14-26.pdf'), { year: 2026, month: 1, day: 14 });
	assert.deepEqual(Formatter.parseDateFromFilename('Jan14_2026.pdf'), { year: 2026, month: 1, day: 14 });
	assert.deepEqual(Formatter.parseDateFromFilename('14-Jan-2026.pdf'), { year: 2026, month: 1, day: 14 });
	assert.deepEqual(Formatter.parseDateFromFilename('14 January 2026.pdf'), { year: 2026, month: 1, day: 14 });
	assert.deepEqual(Formatter.parseDateFromFilename('Sept 3, 2025.pdf'), { year: 2025, month: 9, day: 3 });
	assert.deepEqual(Formatter.parseDateFromFilename('Sep. 3rd, 2025.pdf'), { year: 2025, month: 9, day: 3 });
});

test('parseDateFromFilename rejects partial and invalid calendar dates', () => {
	assert.equal(Formatter.parseDateFromFilename('2026-01.pdf'), null);
	assert.equal(Formatter.parseDateFromFilename('January-2026.pdf'), null);
	assert.equal(Formatter.parseDateFromFilename('Jan-2026.pdf'), null);
	assert.equal(Formatter.parseDateFromFilename('2026.pdf'), null);
	assert.equal(Formatter.parseDateFromFilename('board-minutes.pdf'), null);
	assert.equal(Formatter.parseDateFromFilename('2026-02-30.pdf'), null);
	assert.equal(Formatter.parseDateFromFilename('2025-02-29.pdf'), null);
	assert.equal(Formatter.parseDateFromFilename('2026-13-01.pdf'), null);
	assert.equal(Formatter.parseDateFromFilename('2026-00-10.pdf'), null);
	assert.equal(Formatter.parseDateFromFilename('2026-04-00.pdf'), null);
	assert.equal(Formatter.parseDateFromFilename('2026-04-31.pdf'), null);
	assert.equal(Formatter.parseDateFromFilename('13-01-2026.pdf'), null);
	assert.equal(Formatter.parseDateFromFilename('02-30-2026.pdf'), null);
	assert.equal(Formatter.parseDateFromFilename(''), null);
	assert.equal(Formatter.parseDateFromFilename(null), null);
});

test('parseDateFromFilename handles filenames with no extension and dots in dates', () => {
	assert.deepEqual(Formatter.parseDateFromFilename('2026.01.14'), { year: 2026, month: 1, day: 14 });
	assert.deepEqual(Formatter.parseDateFromFilename('01.14.26'), { year: 2026, month: 1, day: 14 });
});

test('parseAttachment builds normalized record and extracts filename from URL when missing', () => {
	const parsed = Formatter.parseAttachment({
		id: 10,
		filename: '2026-01-14-agenda.pdf',
		title: 'Jan 14 Agenda',
		url: 'https://example.org/uploads/2026-01-14-agenda.pdf',
	});
	assert.deepEqual(parsed, {
		id: 10,
		filename: '2026-01-14-agenda.pdf',
		title: 'Jan 14 Agenda',
		url: 'https://example.org/uploads/2026-01-14-agenda.pdf',
		year: 2026,
		month: 1,
		day: 14,
		type: 'Agenda',
		customLabel: '',
		label: '',
		needsDate: false,
	});

	const fromUrl = Formatter.parseAttachment({
		id: 11,
		url: 'https://example.org/uploads/January%2014,%202026.pdf?ver=2',
	});
	assert.equal(fromUrl.filename, 'January 14, 2026.pdf');
	assert.equal(fromUrl.year, 2026);
	assert.equal(fromUrl.month, 1);
	assert.equal(fromUrl.day, 14);
	assert.equal(fromUrl.type, 'Minutes');
	assert.equal(fromUrl.needsDate, false);

	const missingDate = Formatter.parseAttachment({
		id: 12,
		filename: 'board-minutes.pdf',
		url: 'https://example.org/uploads/board-minutes.pdf',
	});
	assert.equal(missingDate.year, null);
	assert.equal(missingDate.month, null);
	assert.equal(missingDate.day, null);
	assert.equal(missingDate.needsDate, true);
});

test('formatDateLabel outputs Month Day without year or leading zero and supports optional label', () => {
	assert.equal(Formatter.formatDateLabel(1, 14), 'January 14');
	assert.equal(Formatter.formatDateLabel(1, 5, ''), 'January 5');
	assert.equal(Formatter.formatDateLabel(1, 14, '  Special Meeting  '), 'January 14 (Special Meeting)');
	assert.equal(Formatter.formatDateLabel(9, 3, '   '), 'September 3');
});

test('pairAndSortEntries pairs one Minutes + one Agenda, preserves extra same-date files, ignores needsDate, and sorts ascending', () => {
	const items = [
		Formatter.parseAttachment({ id: 1, filename: '2026-12-03-minutes.pdf', url: 'https://example.org/dec-min.pdf' }),
		Formatter.parseAttachment({ id: 2, filename: '2026-01-14-agenda.pdf', url: 'https://example.org/jan-ag.pdf' }),
		Formatter.parseAttachment({ id: 3, filename: '2026-01-14-minutes-1.pdf', url: 'https://example.org/jan-min-1.pdf' }),
		Formatter.parseAttachment({ id: 4, filename: '2026-01-14-minutes-2.pdf', url: 'https://example.org/jan-min-2.pdf' }),
		Formatter.parseAttachment({ id: 5, filename: '2026-03-08-agenda.pdf', url: 'https://example.org/mar-ag.pdf' }),
		Formatter.parseAttachment({ id: 6, filename: 'board-minutes.pdf', url: 'https://example.org/no-date.pdf' }),
	];

	const entries = Formatter.pairAndSortEntries(items);
	assert.equal(entries.length, 4);

	assert.equal(entries[0].month, 1);
	assert.equal(entries[0].day, 14);
	assert.equal(entries[0].minutes.url, 'https://example.org/jan-min-1.pdf');
	assert.equal(entries[0].agenda.url, 'https://example.org/jan-ag.pdf');

	assert.equal(entries[1].month, 1);
	assert.equal(entries[1].day, 14);
	assert.equal(entries[1].minutes.url, 'https://example.org/jan-min-2.pdf');
	assert.equal(entries[1].agenda, null);

	assert.equal(entries[2].month, 3);
	assert.equal(entries[2].day, 8);
	assert.equal(entries[2].minutes, null);
	assert.equal(entries[2].agenda.url, 'https://example.org/mar-ag.pdf');

	assert.equal(entries[3].month, 12);
	assert.equal(entries[3].day, 3);
	assert.equal(entries[3].minutes.url, 'https://example.org/dec-min.pdf');
	assert.equal(entries[3].agenda, null);
});

test('pairAndSortEntries separates entries with different labels on the same date', () => {
	const regular = Formatter.parseAttachment({ id: 1, filename: '2026-05-10-minutes.pdf', url: 'https://example.org/reg.pdf' });
	const special = Formatter.parseAttachment({ id: 2, filename: '2026-05-10-agenda.pdf', url: 'https://example.org/spec.pdf' });
	special.label = 'Special Meeting';

	const entries = Formatter.pairAndSortEntries([special, regular]);
	assert.equal(entries.length, 2);
	assert.equal(entries[0].label, '');
	assert.equal(entries[0].minutes.url, 'https://example.org/reg.pdf');
	assert.equal(entries[0].agenda, null);
	assert.equal(entries[1].label, 'Special Meeting');
	assert.equal(entries[1].minutes, null);
	assert.equal(entries[1].agenda.url, 'https://example.org/spec.pdf');
});

test('renderEntryHtml matches STG exact accessible HTML contract including Q2 label aria-label format', () => {
	const singleMinutes = Formatter.renderEntryHtml({
		year: 2026,
		month: 1,
		day: 14,
		label: '',
		minutes: { url: 'https://example.org/2026-01-14-minutes.pdf' },
		agenda: null,
	});
	assert.equal(
		singleMinutes,
		'<div>January 14 -- <a href="https://example.org/2026-01-14-minutes.pdf" target="_blank" rel="noopener" aria-label="Minutes, January 14, 2026"><span style="text-decoration: underline;">Minutes</span></a></div>'
	);

	const singleAgenda = Formatter.renderEntryHtml({
		year: 2026,
		month: 1,
		day: 14,
		label: '',
		minutes: null,
		agenda: { url: 'https://example.org/2026-01-14-agenda.pdf' },
	});
	assert.equal(
		singleAgenda,
		'<div>January 14 -- <a href="https://example.org/2026-01-14-agenda.pdf" target="_blank" rel="noopener" aria-label="Agenda, January 14, 2026"><span style="text-decoration: underline;">Agenda</span></a></div>'
	);

	const paired = Formatter.renderEntryHtml({
		year: 2026,
		month: 1,
		day: 14,
		label: '',
		agenda: { url: 'https://example.org/ag.pdf' },
		packet: null,
		minutes: { url: 'https://example.org/min.pdf' },
		others: [],
	});
	assert.equal(
		paired,
		'<div>January 14 -- <a href="https://example.org/ag.pdf" target="_blank" rel="noopener" aria-label="Agenda, January 14, 2026"><span style="text-decoration: underline;">Agenda</span></a> | <a href="https://example.org/min.pdf" target="_blank" rel="noopener" aria-label="Minutes, January 14, 2026"><span style="text-decoration: underline;">Minutes</span></a></div>'
	);

	const withLabel = Formatter.renderEntryHtml({
		year: 2026,
		month: 1,
		day: 14,
		label: 'Special Meeting',
		agenda: { url: 'https://example.org/ag.pdf' },
		packet: { url: 'https://example.org/pkt.pdf' },
		minutes: { url: 'https://example.org/min.pdf' },
		others: [],
	});
	assert.equal(
		withLabel,
		'<div>January 14 (Special Meeting) -- <a href="https://example.org/ag.pdf" target="_blank" rel="noopener" aria-label="Special Meeting Agenda, January 14, 2026"><span style="text-decoration: underline;">Agenda</span></a> | <a href="https://example.org/pkt.pdf" target="_blank" rel="noopener" aria-label="Special Meeting Packet, January 14, 2026"><span style="text-decoration: underline;">Packet</span></a> | <a href="https://example.org/min.pdf" target="_blank" rel="noopener" aria-label="Special Meeting Minutes, January 14, 2026"><span style="text-decoration: underline;">Minutes</span></a></div>'
	);
});

test('pairs all four document types in Agenda | Packet | Minutes | <Other> order with alphabetical Other sorting and blank fallback', () => {
	const items = [
		Formatter.updateItemMetadata(
			Formatter.parseAttachment({ id: 1, filename: '2026-04-09-recording.pdf', url: 'https://example.org/rec.pdf' }),
			{ type: 'Other', customLabel: 'Recording' }
		),
		Formatter.parseAttachment({ id: 2, filename: '2026-04-09-minutes.pdf', url: 'https://example.org/min.pdf' }),
		Formatter.parseAttachment({ id: 3, filename: '2026-04-09-packet.pdf', url: 'https://example.org/pkt.pdf' }),
		Formatter.updateItemMetadata(
			Formatter.parseAttachment({ id: 4, filename: '2026-04-09-notice.pdf', url: 'https://example.org/notice.pdf' }),
			{ type: 'Other', customLabel: '  Notice & <Info> ' }
		),
		Formatter.updateItemMetadata(
			Formatter.parseAttachment({ id: 5, filename: '2026-04-09-blank.pdf', url: 'https://example.org/blank.pdf' }),
			{ type: 'Other', customLabel: '   ' }
		),
		Formatter.parseAttachment({ id: 6, filename: '2026-04-09-agenda.pdf', url: 'https://example.org/ag.pdf' }),
	];

	assert.equal(Formatter.getLinkLabel(items[4]), 'Document');
	assert.equal(Formatter.getLinkLabel(items[0]), 'Recording');
	assert.equal(Formatter.getLinkLabel(items[2]), 'Packet');

	const html = Formatter.formatMinutesHtml(items);
	assert.equal(
		html,
		'<div>April 9 -- '
			+ '<a href="https://example.org/ag.pdf" target="_blank" rel="noopener" aria-label="Agenda, April 9, 2026"><span style="text-decoration: underline;">Agenda</span></a> | '
			+ '<a href="https://example.org/pkt.pdf" target="_blank" rel="noopener" aria-label="Packet, April 9, 2026"><span style="text-decoration: underline;">Packet</span></a> | '
			+ '<a href="https://example.org/min.pdf" target="_blank" rel="noopener" aria-label="Minutes, April 9, 2026"><span style="text-decoration: underline;">Minutes</span></a> | '
			+ '<a href="https://example.org/blank.pdf" target="_blank" rel="noopener" aria-label="Document, April 9, 2026"><span style="text-decoration: underline;">Document</span></a> | '
			+ '<a href="https://example.org/notice.pdf" target="_blank" rel="noopener" aria-label="Notice &amp; &lt;Info&gt;, April 9, 2026"><span style="text-decoration: underline;">Notice &amp; &lt;Info&gt;</span></a> | '
			+ '<a href="https://example.org/rec.pdf" target="_blank" rel="noopener" aria-label="Recording, April 9, 2026"><span style="text-decoration: underline;">Recording</span></a>'
			+ '</div>'
	);
});

test('supports Packet-only and Other-only entries and splits duplicate same-type files cleanly', () => {
	const packetOnly = Formatter.parseAttachment({ id: 1, filename: '2026-02-01-packet-1.pdf', url: 'https://example.org/pkt1.pdf' });
	const packetDup = Formatter.parseAttachment({ id: 2, filename: '2026-02-01-packet-2.pdf', url: 'https://example.org/pkt2.pdf' });
	const otherItem = Formatter.updateItemMetadata(
		Formatter.parseAttachment({ id: 3, filename: '2026-02-01-handout.pdf', url: 'https://example.org/handout.pdf' }),
		{ type: 'Other', customLabel: 'Handout' }
	);
	const otherOnly = Formatter.updateItemMetadata(
		Formatter.parseAttachment({ id: 4, filename: '2026-03-01-notice.pdf', url: 'https://example.org/notice.pdf' }),
		{ type: 'Other', customLabel: 'Notice' }
	);

	const entries = Formatter.pairAndSortEntries([packetOnly, packetDup, otherItem, otherOnly]);
	assert.equal(entries.length, 3);
	assert.equal(entries[0].packet.url, 'https://example.org/pkt1.pdf');
	assert.equal(entries[0].others.length, 1);
	assert.equal(entries[1].packet.url, 'https://example.org/pkt2.pdf');
	assert.equal(entries[1].others.length, 0);
	assert.equal(entries[2].agenda, null);
	assert.equal(entries[2].packet, null);
	assert.equal(entries[2].minutes, null);
	assert.equal(entries[2].others.length, 1);

	const html = Formatter.formatMinutesHtml([otherOnly]);
	assert.equal(
		html,
		'<div>March 1 -- <a href="https://example.org/notice.pdf" target="_blank" rel="noopener" aria-label="Notice, March 1, 2026"><span style="text-decoration: underline;">Notice</span></a></div>'
	);
});

test('renderEntryHtml escapes special characters to prevent attribute injection', () => {
	const html = Formatter.renderEntryHtml({
		year: 2026,
		month: 2,
		day: 3,
		label: 'Q1 <Budget> "Review" & Vote',
		minutes: { url: 'https://example.org/a.pdf?x=1&y="><script>alert(1)</script>' },
		agenda: null,
	});

	assert.ok(!html.includes('<script>'));
	assert.ok(html.includes('href="https://example.org/a.pdf?x=1&amp;y=&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;"'));
	assert.ok(html.includes('February 3 (Q1 &lt;Budget&gt; &quot;Review&quot; &amp; Vote)'));
	assert.ok(html.includes('aria-label="Q1 &lt;Budget&gt; &quot;Review&quot; &amp; Vote Minutes, February 3, 2026"'));
});

test('formatMinutesHtml joins chronologically sorted entry lines with newline', () => {
	const items = [
		Formatter.parseAttachment({ id: 1, filename: '2026-12-03-minutes.pdf', url: 'https://example.org/dec.pdf' }),
		Formatter.parseAttachment({ id: 2, filename: '2026-01-14-agenda.pdf', url: 'https://example.org/jan-ag.pdf' }),
		Formatter.parseAttachment({ id: 3, filename: '2026-01-14-minutes.pdf', url: 'https://example.org/jan-min.pdf' }),
		Formatter.parseAttachment({ id: 4, filename: 'January-2026.pdf', url: 'https://example.org/partial.pdf' }),
	];

	const html = Formatter.formatMinutesHtml(items);
	assert.equal(
		html,
		[
			'<div>January 14 -- <a href="https://example.org/jan-ag.pdf" target="_blank" rel="noopener" aria-label="Agenda, January 14, 2026"><span style="text-decoration: underline;">Agenda</span></a> | <a href="https://example.org/jan-min.pdf" target="_blank" rel="noopener" aria-label="Minutes, January 14, 2026"><span style="text-decoration: underline;">Minutes</span></a></div>',
			'<div>December 3 -- <a href="https://example.org/dec.pdf" target="_blank" rel="noopener" aria-label="Minutes, December 3, 2026"><span style="text-decoration: underline;">Minutes</span></a></div>',
		].join('\n')
	);
});

test('partitionItems separates missing and partial dates from valid dated items without mutating input', () => {
	const items = [
		Formatter.parseAttachment({ id: 1, filename: '2026-01-14-minutes.pdf', url: 'https://example.org/1.pdf' }),
		Formatter.parseAttachment({ id: 2, filename: '2026-01.pdf', url: 'https://example.org/2.pdf' }),
		Formatter.parseAttachment({ id: 3, filename: 'board-minutes.pdf', url: 'https://example.org/3.pdf' }),
		Formatter.parseAttachment({ id: 4, filename: 'January-2026.pdf', url: 'https://example.org/4.pdf' }),
		Formatter.parseAttachment({ id: 5, filename: '03-08-2025-agenda.pdf', url: 'https://example.org/5.pdf' }),
	];

	const originalIds = items.map((item) => item.id);
	const { needsDate, dated } = Formatter.partitionItems(items);

	assert.deepEqual(items.map((item) => item.id), originalIds);
	assert.deepEqual(needsDate.map((item) => item.id), [2, 3, 4]);
	assert.deepEqual(dated.map((item) => item.id), [1, 5]);
	assert.deepEqual(Formatter.partitionItems(null), { needsDate: [], dated: [] });
});

test('applyManualDate parses valid YYYY-MM-DD dates immutably and rejects invalid or empty values', () => {
	const unresolved = Formatter.parseAttachment({
		id: 10,
		filename: 'board-minutes.pdf',
		url: 'https://example.org/board.pdf',
	});

	const applied = Formatter.applyManualDate(unresolved, '2026-02-18');
	assert.notEqual(applied, unresolved);
	assert.equal(unresolved.needsDate, true);
	assert.equal(unresolved.year, null);
	assert.equal(applied.year, 2026);
	assert.equal(applied.month, 2);
	assert.equal(applied.day, 18);
	assert.equal(applied.needsDate, false);

	const leapOk = Formatter.applyManualDate(unresolved, '2024-02-29');
	assert.equal(leapOk.needsDate, false);
	assert.equal(leapOk.day, 29);

	for (const badDate of ['2026-02-30', '2025-02-29', '', '   ', '2026-1-5', '2026/02/18', null, undefined]) {
		const rejected = Formatter.applyManualDate(unresolved, badDate);
		assert.notEqual(rejected, unresolved);
		assert.equal(rejected.needsDate, true);
		assert.equal(rejected.year, null);
		assert.equal(rejected.month, null);
		assert.equal(rejected.day, null);
	}

	const cleared = Formatter.applyManualDate(applied, '');
	assert.equal(cleared.needsDate, true);
	assert.equal(cleared.year, null);
});

test('updateItemMetadata immutably updates type, trimmed label, and optional date', () => {
	const item = Formatter.parseAttachment({
		id: 20,
		filename: 'special-notes.pdf',
		url: 'https://example.org/special.pdf',
	});

	const updated = Formatter.updateItemMetadata(item, {
		type: 'Agenda',
		label: '  Special Meeting  ',
		date: '2026-06-15',
	});

	assert.notEqual(updated, item);
	assert.equal(item.type, 'Minutes');
	assert.equal(item.label, '');
	assert.equal(item.needsDate, true);

	assert.equal(updated.type, 'Agenda');
	assert.equal(updated.label, 'Special Meeting');
	assert.equal(updated.year, 2026);
	assert.equal(updated.month, 6);
	assert.equal(updated.day, 15);
	assert.equal(updated.needsDate, false);

	const relabeled = Formatter.updateItemMetadata(updated, { label: '  Annual Meeting ' });
	assert.equal(relabeled.label, 'Annual Meeting');
	assert.equal(relabeled.type, 'Agenda');
	assert.equal(relabeled.year, 2026);
	assert.equal(relabeled.needsDate, false);

	const invalidDateUpdate = Formatter.updateItemMetadata(updated, { date: '2026-02-30' });
	assert.equal(invalidDateUpdate.needsDate, true);
	assert.equal(invalidDateUpdate.year, null);
});

test('entering a missing date moves item out of needsDate into its exact chronological year bucket slot', () => {
	const initial = [
		Formatter.parseAttachment({ id: 1, filename: '2026-01-14-minutes.pdf', url: 'https://example.org/2026-01.pdf' }),
		Formatter.parseAttachment({ id: 2, filename: '2026-12-03-minutes.pdf', url: 'https://example.org/2026-12.pdf' }),
		Formatter.parseAttachment({ id: 3, filename: '2025-05-10-minutes.pdf', url: 'https://example.org/2025-05.pdf' }),
		Formatter.parseAttachment({ id: 4, filename: 'board-minutes.pdf', url: 'https://example.org/2026-06.pdf' }),
	];

	const before = Formatter.partitionItems(initial);
	assert.equal(before.needsDate.length, 1);
	assert.equal(before.needsDate[0].id, 4);

	const updatedItems = initial.map((item) => (
		item.id === 4 ? Formatter.applyManualDate(item, '2026-06-15') : item
	));

	const after = Formatter.partitionItems(updatedItems);
	assert.equal(after.needsDate.length, 0);
	assert.equal(after.dated.length, 4);

	const groups = Formatter.groupEntriesByYear(updatedItems);
	assert.deepEqual(groups.map((g) => g.year), [2026, 2025]);
	assert.equal(groups[0].entryCount, 3);
	assert.deepEqual(
		groups[0].entries.map((entry) => `${entry.month}-${entry.day}`),
		['1-14', '6-15', '12-3']
	);
});

test('meeting labels pair case/whitespace-insensitively and render accessible HTML', () => {
	const minutes = Formatter.updateItemMetadata(
		Formatter.parseAttachment({ id: 1, filename: '2026-01-14-minutes.pdf', url: 'https://example.org/spec-min.pdf' }),
		{ label: '  special   meeting ' }
	);
	const agenda = Formatter.updateItemMetadata(
		Formatter.parseAttachment({ id: 2, filename: '2026-01-14-agenda.pdf', url: 'https://example.org/spec-ag.pdf' }),
		{ label: 'Special Meeting' }
	);
	const annual = Formatter.updateItemMetadata(
		Formatter.parseAttachment({ id: 3, filename: '2026-01-14-annual.pdf', url: 'https://example.org/annual-min.pdf' }),
		{ label: 'Annual Meeting' }
	);

	const entries = Formatter.pairAndSortEntries([agenda, annual, minutes]);
	assert.equal(entries.length, 2);
	assert.equal(entries[0].label, 'Annual Meeting');
	assert.equal(entries[0].minutes.url, 'https://example.org/annual-min.pdf');
	assert.equal(entries[0].agenda, null);

	assert.equal(entries[1].label, 'Special Meeting');
	assert.equal(entries[1].minutes.url, 'https://example.org/spec-min.pdf');
	assert.equal(entries[1].agenda.url, 'https://example.org/spec-ag.pdf');

	const html = Formatter.formatMinutesHtml([agenda, annual, minutes]);
	assert.ok(html.includes('January 14 (Annual Meeting) -- '));
	assert.ok(html.includes('aria-label="Annual Meeting Minutes, January 14, 2026"'));
	assert.ok(html.includes('January 14 (Special Meeting) -- '));
	assert.ok(html.includes('aria-label="Special Meeting Minutes, January 14, 2026"'));
	assert.ok(html.includes('aria-label="Special Meeting Agenda, January 14, 2026"'));
	assert.ok(html.includes(' | '));
});

test('groupEntriesByYear orders years descending, entries ascending within each year, and includes accurate counts and HTML', () => {
	const items = [
		Formatter.parseAttachment({ id: 1, filename: '2017-11-02-minutes.pdf', url: 'https://example.org/2017-nov.pdf' }),
		Formatter.parseAttachment({ id: 2, filename: '2026-10-08-minutes.pdf', url: 'https://example.org/2026-oct.pdf' }),
		Formatter.parseAttachment({ id: 3, filename: '2024-08-20-minutes.pdf', url: 'https://example.org/2024-aug.pdf' }),
		Formatter.parseAttachment({ id: 4, filename: '2024-02-05-minutes.pdf', url: 'https://example.org/2024-feb.pdf' }),
		Formatter.parseAttachment({ id: 5, filename: '2024-02-05-agenda.pdf', url: 'https://example.org/2024-feb-ag.pdf' }),
		Formatter.parseAttachment({ id: 6, filename: '2026-01-14-minutes.pdf', url: 'https://example.org/2026-jan.pdf' }),
		Formatter.parseAttachment({ id: 7, filename: 'missing-date.pdf', url: 'https://example.org/missing.pdf' }),
	];

	const groups = Formatter.groupEntriesByYear(items);
	assert.deepEqual(groups.map((g) => g.year), [2026, 2024, 2017]);

	assert.equal(groups[0].entryCount, 2);
	assert.deepEqual(groups[0].entries.map((e) => `${e.month}-${e.day}`), ['1-14', '10-8']);
	assert.equal(groups[0].html.split('\n').length, 2);
	assert.ok(groups[0].html.startsWith('<div>January 14 -- '));

	assert.equal(groups[1].entryCount, 2);
	assert.deepEqual(groups[1].entries.map((e) => `${e.month}-${e.day}`), ['2-5', '8-20']);
	assert.ok(groups[1].html.includes(' | '));
	assert.equal(groups[1].html.split('\n').length, 2);

	assert.equal(groups[2].entryCount, 1);
	assert.deepEqual(groups[2].entries.map((e) => `${e.month}-${e.day}`), ['11-2']);
	assert.equal(groups[2].html.split('\n').length, 1);
});

test('createMinutesSession handles multi-pick dedupe, Needs Date resolution, inline edits, and single-pass snapshot payloads', () => {
	const session = Formatter.createMinutesSession([
		{ id: 1, filename: '2026-01-14-minutes.pdf', url: 'https://example.org/2026-jan-min.pdf' },
		{ id: 2, url: 'https://example.org/uploads/2025-05-10-minutes.pdf?v=1' },
	]);

	// Duplicate by id and by url (when id is absent/0) are ignored.
	const addedCount = session.addAttachments([
		{ id: 1, filename: '2026-01-14-minutes.pdf', url: 'https://example.org/2026-jan-min.pdf' },
		{ id: 3, filename: 'board-minutes.pdf', url: 'https://example.org/board.pdf' },
		{ id: 0, filename: '2026-01-14-agenda.pdf', url: 'https://example.org/2026-jan-ag.pdf' },
		{ id: 0, filename: '2026-01-14-agenda-dup.pdf', url: 'https://example.org/2026-jan-ag.pdf' },
	]);
	assert.equal(addedCount, 2);

	let snap = session.getSnapshot();
	assert.equal(snap.items.length, 4);
	assert.equal(snap.unresolvedCount, 1);
	assert.equal(snap.needsDate[0].id, 3);
	assert.deepEqual(snap.yearGroups.map((g) => g.year), [2026, 2025]);
	assert.equal(snap.yearGroups[0].sourceItems.length, 2);
	assert.equal(snap.yearGroups[0].entryCount, 1);
	assert.ok(snap.copyAllPayload.toastMessage.includes('1 item still needs a date'));
	assert.equal(snap.getYearCopyPayload(2026).toastMessage, 'Copied 1 2026 minutes entry');
	assert.equal(snap.getYearCopyPayload(1999), null);

	// Resolve Needs Date item into 2026-06-15, retype as Other with custom label, and label meeting.
	const missingKey = snap.needsDate[0].key;
	session.setDate(missingKey, '2026-06-15');
	session.setType(missingKey, 'Other');
	session.setCustomLabel(missingKey, '  Presentation ');
	session.setLabel(missingKey, '  Special Meeting ');

	snap = session.getSnapshot();
	assert.equal(snap.unresolvedCount, 0);
	assert.equal(snap.yearGroups[0].entryCount, 2);
	assert.deepEqual(snap.yearGroups[0].entries.map((e) => `${e.month}-${e.day}`), ['1-14', '6-15']);
	assert.ok(snap.yearGroups[0].html.includes('aria-label="Special Meeting Presentation, June 15, 2026"'));
	assert.ok(snap.yearGroups[0].html.includes('>Presentation</span></a>'));
	assert.equal(snap.copyAllPayload.toastMessage, 'Formatted minutes HTML copied to clipboard');
	assert.equal(snap.getYearCopyPayload(2026).toastMessage, 'Copied 2 2026 minutes entries');

	// Remove 2025 item and clear.
	const key2025 = snap.yearGroups[1].sourceItems[0].key;
	assert.equal(session.removeItem(key2025), true);
	assert.equal(session.removeItem('missing-key'), false);

	snap = session.getSnapshot();
	assert.deepEqual(snap.yearGroups.map((g) => g.year), [2026]);

	session.clear();
	snap = session.getSnapshot();
	assert.equal(snap.items.length, 0);
	assert.equal(snap.flatHtml, '');
	assert.equal(snap.copyAllPayload, null);
});
