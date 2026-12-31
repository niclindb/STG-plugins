import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Formatter = require('../../stg-toolkit/modules/minutes-uploader/assets/minutes-formatter-core.js');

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

test('detectDocType defaults to Minutes and detects Agenda case-insensitively', () => {
	assert.equal(Formatter.detectDocType('2026-01-14-agenda.pdf'), 'Agenda');
	assert.equal(Formatter.detectDocType('jan_14_2026_agenda.pdf'), 'Agenda');
	assert.equal(Formatter.detectDocType('Agenda-2026-01-14.pdf'), 'Agenda');
	assert.equal(Formatter.detectDocType('2026.01.14.AGENDA.pdf'), 'Agenda');
	assert.equal(Formatter.detectDocType('20260114agenda.pdf'), 'Agenda');
	assert.equal(Formatter.detectDocType('2026-01-14-minutes.pdf'), 'Minutes');
	assert.equal(Formatter.detectDocType('2026-01-14.pdf'), 'Minutes');
	assert.equal(Formatter.detectDocType('board-packet.pdf'), 'Minutes');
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

test('parseDateFromFilename parses US numeric date formats including 2-digit years', () => {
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

test('renderEntryHtml matches STG exact accessible HTML contract', () => {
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
		minutes: { url: 'https://example.org/min.pdf' },
		agenda: { url: 'https://example.org/ag.pdf' },
	});
	assert.equal(
		paired,
		'<div>January 14 -- <a href="https://example.org/min.pdf" target="_blank" rel="noopener" aria-label="Minutes, January 14, 2026"><span style="text-decoration: underline;">Minutes</span></a> | <a href="https://example.org/ag.pdf" target="_blank" rel="noopener" aria-label="Agenda, January 14, 2026"><span style="text-decoration: underline;">Agenda</span></a></div>'
	);

	const withLabel = Formatter.renderEntryHtml({
		year: 2026,
		month: 1,
		day: 14,
		label: 'Special Meeting',
		minutes: { url: 'https://example.org/min.pdf' },
		agenda: null,
	});
	assert.equal(
		withLabel,
		'<div>January 14 (Special Meeting) -- <a href="https://example.org/min.pdf" target="_blank" rel="noopener" aria-label="Minutes, January 14, 2026 (Special Meeting)"><span style="text-decoration: underline;">Minutes</span></a></div>'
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
	assert.ok(html.includes('aria-label="Minutes, February 3, 2026 (Q1 &lt;Budget&gt; &quot;Review&quot; &amp; Vote)"'));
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
			'<div>January 14 -- <a href="https://example.org/jan-min.pdf" target="_blank" rel="noopener" aria-label="Minutes, January 14, 2026"><span style="text-decoration: underline;">Minutes</span></a> | <a href="https://example.org/jan-ag.pdf" target="_blank" rel="noopener" aria-label="Agenda, January 14, 2026"><span style="text-decoration: underline;">Agenda</span></a></div>',
			'<div>December 3 -- <a href="https://example.org/dec.pdf" target="_blank" rel="noopener" aria-label="Minutes, December 3, 2026"><span style="text-decoration: underline;">Minutes</span></a></div>',
		].join('\n')
	);
});
