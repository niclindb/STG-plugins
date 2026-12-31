import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const AccordionHelper = require('../../stg-toolkit/modules/media-uploader/assets/accordion-helper-core.js');

function stripTags(html) {
	return String(html || '')
		.replace(/<br\s*\/?>/gi, '\n')
		.replace(/<[^>]*>/g, '');
}

function splitClasses(classAttr) {
	return String(classAttr || '')
		.trim()
		.split(/\s+/)
		.filter(Boolean);
}

function parseSimpleSelector(part) {
	const trimmed = part.trim();
	const classes = [];
	let tag = '';
	const tagMatch = trimmed.match(/^[a-zA-Z0-9_-]+/);
	if (tagMatch) {
		tag = tagMatch[0].toUpperCase();
	}
	const classRe = /\.([a-zA-Z0-9_-]+)/g;
	let m;
	while ((m = classRe.exec(trimmed)) !== null) {
		classes.push(m[1]);
	}
	return { tag, classes };
}

function matchesSimple(el, simple) {
	if (simple.tag && el.tagName !== simple.tag) {
		return false;
	}
	for (const cls of simple.classes) {
		if (!el.classList.contains(cls)) {
			return false;
		}
	}
	return simple.tag !== '' || simple.classes.length > 0;
}

function matchesChain(el, chain) {
	const parts = chain.trim().split(/\s+/).filter(Boolean);
	if (!parts.length) {
		return false;
	}
	const last = parseSimpleSelector(parts[parts.length - 1]);
	if (!matchesSimple(el, last)) {
		return false;
	}
	let cursor = el.parentNode;
	for (let i = parts.length - 2; i >= 0; i--) {
		const target = parseSimpleSelector(parts[i]);
		let found = null;
		while (cursor) {
			if (cursor.nodeType === 1 && matchesSimple(cursor, target)) {
				found = cursor;
				break;
			}
			cursor = cursor.parentNode;
		}
		if (!found) {
			return false;
		}
		cursor = found.parentNode;
	}
	return true;
}

function parseInlineTags(html, parent) {
	const nodes = [];
	const tagRe = /<(\/)?([a-zA-Z0-9_-]+)([^>]*)>/g;
	const stack = [parent];
	let match;
	while ((match = tagRe.exec(html)) !== null) {
		const isClose = Boolean(match[1]);
		const tagName = match[2].toUpperCase();
		const attrs = match[3] || '';
		const selfClosing = /\/\s*$/.test(attrs) || tagName === 'BR' || tagName === 'IMG' || tagName === 'HR';
		if (isClose) {
			if (stack.length > 1) {
				stack.pop();
			}
			continue;
		}
		const classMatch = attrs.match(/\bclass\s*=\s*["']([^"']*)["']/i);
		const el = new FakeElement(tagName, classMatch ? splitClasses(classMatch[1]) : []);
		el.parentNode = stack[stack.length - 1];
		nodes.push(el);
		stack[stack.length - 1]._inlineChildren.push(el);
		if (!selfClosing) {
			stack.push(el);
		}
	}
	return nodes;
}

class FakeClassList {
	constructor(initialClasses = []) {
		this._set = new Set(initialClasses.filter(Boolean));
	}

	add(...names) {
		for (const name of names) {
			if (name) {
				this._set.add(name);
			}
		}
	}

	remove(...names) {
		for (const name of names) {
			this._set.delete(name);
		}
	}

	contains(name) {
		return this._set.has(name);
	}

	toString() {
		return Array.from(this._set).join(' ');
	}
}

class FakeElement {
	constructor(tagName, classes = [], options = {}) {
		this.nodeType = 1;
		this.tagName = tagName.toUpperCase();
		this.classList = new FakeClassList(classes);
		this.parentNode = null;
		this.children = [];
		this._inlineChildren = [];
		this._innerHTML = null;
		this._textContent = options.textContent ?? null;

		if (Array.isArray(options.children)) {
			for (const child of options.children) {
				this.appendChild(child);
			}
		}
		if (options.innerHTML !== undefined) {
			this.innerHTML = options.innerHTML;
		}
	}

	appendChild(child) {
		child.parentNode = this;
		this.children.push(child);
		return child;
	}

	get innerHTML() {
		if (this._innerHTML !== null) {
			return this._innerHTML;
		}
		return this.children
			.map((child) => {
				const cls = child.classList.toString();
				const clsAttr = cls ? ` class="${cls}"` : '';
				return `<${child.tagName.toLowerCase()}${clsAttr}>${child.innerHTML}</${child.tagName.toLowerCase()}>`;
			})
			.join('');
	}

	set innerHTML(value) {
		this._innerHTML = String(value);
		this._inlineChildren = [];
		parseInlineTags(this._innerHTML, this);
	}

	get textContent() {
		if (this._innerHTML !== null) {
			return stripTags(this._innerHTML);
		}
		if (this._textContent !== null && this.children.length === 0) {
			return this._textContent;
		}
		return this.children.map((child) => child.textContent).join(' ');
	}

	set textContent(value) {
		this._textContent = String(value);
		this._innerHTML = null;
		this.children = [];
		this._inlineChildren = [];
	}

	matches(selector) {
		return String(selector)
			.split(',')
			.some((part) => matchesChain(this, part));
	}

	closest(selector) {
		let cursor = this;
		while (cursor && cursor.nodeType === 1) {
			if (cursor.matches(selector)) {
				return cursor;
			}
			cursor = cursor.parentNode;
		}
		return null;
	}

	_collectDescendants(root, out) {
		const kids = root.children.length ? root.children : root._inlineChildren;
		for (const child of kids) {
			out.push(child);
			this._collectDescendants(child, out);
		}
	}

	querySelectorAll(selector) {
		const all = [];
		this._collectDescendants(this, all);
		return all.filter((el) => el.matches(selector));
	}

	querySelector(selector) {
		const matches = this.querySelectorAll(selector);
		return matches.length ? matches[0] : null;
	}
}

class FakeDocument {
	constructor(roots = []) {
		this.nodeType = 9;
		this.body = new FakeElement('body', [], { children: roots });
	}

	querySelectorAll(selector) {
		return this.body.querySelectorAll(selector);
	}

	querySelector(selector) {
		return this.body.querySelector(selector);
	}
}

function el(tag, classes = [], options = {}) {
	return new FakeElement(tag, classes, options);
}

test('getAccordionSnippetHtml wraps style and script with exact CSS rules and valid JS syntax', () => {
	const snippet = AccordionHelper.getAccordionSnippetHtml();

	const styleMatch = snippet.match(/<style>([\s\S]*?)<\/style>/i);
	assert.ok(styleMatch, 'Snippet must contain a <style>...</style> section');
	const css = styleMatch[1];

	assert.match(css, /\.minutes-accordion\s+\.month\s*\{/);
	assert.match(css, /display:\s*inline-flex;/);
	assert.match(css, /justify-content:\s*space-between;/);
	assert.match(css, /min-width:\s*13em;/);
	assert.match(css, /margin-right:\s*0\.5em;/);
	assert.match(css, /\.minutes-accordion\s+\.month::after\s*\{/);
	assert.match(css, /content:\s*"\\2014";/);
	assert.match(css, /padding-left:\s*0\.75em;/);
	assert.match(css, /\.minutes-accordion\s+a::after,/);
	assert.match(css, /\.minutes-accordion\s+a\s+span::after,/);
	assert.match(css, /\.minutes-accordion\s+a\[href\$="\.pdf"\]::after,/);
	assert.match(css, /\.minutes-accordion\s+a\[target="_blank"\]::after\s*\{/);
	assert.match(css, /content:\s*none\s*!important;/);
	assert.match(css, /display:\s*none\s*!important;/);
	assert.ok(!css.includes('.meeting-links'), 'Legacy .meeting-links selector must not appear');
	const cssWithoutComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
	const selectors = [];
	const ruleRe = /([^{}]+)\{[^}]*\}/g;
	let ruleMatch;
	while ((ruleMatch = ruleRe.exec(cssWithoutComments)) !== null) {
		for (const sel of ruleMatch[1].split(',')) {
			const trimmed = sel.trim();
			if (trimmed) {
				selectors.push(trimmed);
			}
		}
	}
	assert.ok(selectors.length > 0, 'Expected CSS selectors in ACCORDION_CSS');
	for (const sel of selectors) {
		assert.ok(
			sel.startsWith('.minutes-accordion '),
			`Selector "${sel}" must be scoped to .minutes-accordion`
		);
	}
	assert.equal(AccordionHelper.ACCORDION_CSS.trim(), css.trim());

	const scriptMatch = snippet.match(/<script>([\s\S]*?)<\/script>/i);
	assert.ok(scriptMatch, 'Snippet must contain a <script>...</script> section');
	const js = scriptMatch[1];

	assert.doesNotThrow(() => {
		// Validate syntax only without executing against browser globals.
		new Function(js);
	}, 'Embedded <script> body must be valid JavaScript');
});

test('explicit .minutes-accordion formats dates, Q2 aria-labels, parenthetical (Agenda Review), missing text, and separators', () => {
	const content = el('p', [], {
		innerHTML: [
			'January 14 -- <a href="https://example.com/jan-min.pdf">Minutes</a> | Agenda',
			'January 14 (Special Meeting) -- <a href="https://example.com/spec-min.pdf">Minutes</a> | <a href="https://example.com/spec-ag.pdf">Agenda</a>',
			'January 14 (Agenda Review) -- <a href="https://example.com/ar-min.pdf">Minutes</a>',
			'February 11 – <a href="https://example.com/feb-min.pdf" aria-label="Custom Feb Label">Minutes</a> | <a href="https://example.com/feb-ag.pdf">Agenda</a>',
			'   ',
			'March 11 — <a href="https://example.com/mar-min.pdf">Minutes</a>',
		].join('<br>'),
	});

	const accordion = el('div', ['elementor-accordion', 'minutes-accordion'], {
		children: [
			el('div', ['elementor-accordion-item'], {
				children: [
					el('div', ['elementor-tab-title'], { textContent: '2026 Meetings' }),
					el('div', ['elementor-tab-content'], { children: [content] }),
				],
			}),
		],
	});

	const doc = new FakeDocument([accordion]);
	AccordionHelper.enhanceMinutesAccordions(doc);

	const html = content.innerHTML;
	assert.ok(html.includes('<span class="month"><span>January 14</span></span> '), 'January date label wrapped without --');
	assert.ok(html.includes('<span class="month"><span>January 14 (Special Meeting)</span></span> '), 'Special Meeting label kept intact');
	assert.ok(
		html.includes('<span class="month"><span>January 14 (Agenda Review)</span></span> <a href="https://example.com/ar-min.pdf" aria-label="Agenda Review Minutes, January 14, 2026">Minutes</a>'),
		'Parenthetical (Agenda Review) must not split prematurely and must emit Q2 aria-label'
	);
	assert.ok(html.includes('<span class="month"><span>February 11</span></span> '), 'February date label wrapped without –');
	assert.ok(html.includes('<span class="month"><span>March 11</span></span> '), 'March date label wrapped without —');
	assert.ok(!html.includes('--'), 'Trailing -- must be removed from date label');

	assert.ok(
		html.includes('<a href="https://example.com/jan-min.pdf" aria-label="Minutes, January 14, 2026">Minutes</a>'),
		'Missing aria-label must be backfilled with link text, date, and year from title'
	);
	assert.ok(
		html.includes('<a href="https://example.com/spec-min.pdf" aria-label="Special Meeting Minutes, January 14, 2026">Minutes</a>'),
		'Special Meeting Minutes aria-label must match Q2 format'
	);
	assert.ok(
		html.includes('<a href="https://example.com/spec-ag.pdf" aria-label="Special Meeting Agenda, January 14, 2026">Agenda</a>'),
		'Special Meeting Agenda aria-label must match Q2 format'
	);
	assert.ok(
		html.includes('<a href="https://example.com/feb-min.pdf" aria-label="Custom Feb Label">Minutes</a>'),
		'Existing aria-label must be preserved'
	);
	assert.ok(
		html.includes('<a href="https://example.com/feb-ag.pdf" aria-label="Agenda, February 11, 2026">Agenda</a>'),
		'Agenda link missing aria-label must be backfilled'
	);
	assert.ok(html.includes('<span class="missing">Agenda</span>'), 'Unlinked Agenda text must be wrapped in .missing');
	assert.ok(html.includes(' <span class="sep">|</span> '), 'Pipe separator must be wrapped in .sep');
});

test('auto-tagging adds minutes-accordion per item and isolates sibling non-minutes tabs', () => {
	const minutesBody = el('p', [], {
		innerHTML: 'April 8 -- <a href="https://example.com/apr.pdf">Minutes</a> | Agenda',
	});
	const minutesItem = el('div', ['elementor-accordion-item'], {
		children: [
			el('div', ['elementor-tab-title'], { textContent: '2025' }),
			el('div', ['elementor-tab-content'], { children: [minutesBody] }),
		],
	});

	const siblingFaqOriginal = 'Allow 30 minutes for processing your 2025 permit request.';
	const siblingFaqBody = el('p', [], { innerHTML: siblingFaqOriginal });
	const siblingFaqItem = el('div', ['elementor-accordion-item'], {
		children: [
			el('div', ['elementor-tab-title'], { textContent: '2025 Permit FAQ' }),
			el('div', ['elementor-tab-content'], { children: [siblingFaqBody] }),
		],
	});

	const classicAccordion = el('div', ['elementor-accordion'], {
		children: [minutesItem, siblingFaqItem],
	});

	const nestedBody = el('p', [], {
		innerHTML: 'May 13 -- <a href="https://example.com/may.pdf">Agenda</a> | Minutes',
	});
	const nestedItem = el('details', ['e-n-accordion-item'], {
		children: [
			el('summary', ['e-n-accordion-item-title'], { textContent: '2024 Meeting Archive' }),
			el('div', ['e-con'], { children: [nestedBody] }),
		],
	});
	const nestedAccordion = el('div', ['e-n-accordion'], {
		children: [nestedItem],
	});

	const doc = new FakeDocument([classicAccordion, nestedAccordion]);
	AccordionHelper.enhanceMinutesAccordions(doc);

	assert.equal(classicAccordion.classList.contains('minutes-accordion'), false, 'Outer classic container must not be tagged');
	assert.equal(minutesItem.classList.contains('minutes-accordion'), true, 'Matching classic item must be tagged');
	assert.equal(siblingFaqItem.classList.contains('minutes-accordion'), false, 'Sibling FAQ item must stay isolated');
	assert.equal(siblingFaqBody.innerHTML, siblingFaqOriginal, 'Sibling FAQ body must remain untouched');

	assert.equal(nestedAccordion.classList.contains('minutes-accordion'), false, 'Outer nested container must not be tagged');
	assert.equal(nestedItem.classList.contains('minutes-accordion'), true, 'Matching nested item must be tagged');

	assert.ok(
		minutesBody.innerHTML.includes('<span class="month"><span>April 8</span></span> '),
		'Classic accordion entry must be formatted'
	);
	assert.ok(
		minutesBody.innerHTML.includes('aria-label="Minutes, April 8, 2025"'),
		'Classic accordion link must get 2025 aria-label'
	);
	assert.ok(
		minutesBody.innerHTML.includes('<span class="missing">Agenda</span>'),
		'Classic accordion unlinked Agenda must be wrapped'
	);

	assert.ok(
		nestedBody.innerHTML.includes('<span class="month"><span>May 13</span></span> '),
		'Nested accordion entry must be formatted'
	);
	assert.ok(
		nestedBody.innerHTML.includes('aria-label="Agenda, May 13, 2024"'),
		'Nested accordion link must get 2024 aria-label'
	);
	assert.ok(
		nestedBody.innerHTML.includes('<span class="missing">Minutes</span>'),
		'Nested accordion unlinked Minutes must be wrapped'
	);
});

test('non-minutes FAQ accordions are left completely untouched even with a year title mentioning 30 minutes', () => {
	const faq1Original = 'Monday through Friday, 9:00 AM to 5:00 PM.';
	const faq1Body = el('p', [], { innerHTML: faq1Original });
	const faq1Item = el('div', ['elementor-accordion-item'], {
		children: [
			el('div', ['elementor-tab-title'], { textContent: '2026 Office Hours' }),
			el('div', ['elementor-tab-content'], { children: [faq1Body] }),
		],
	});
	const faq1Accordion = el('div', ['elementor-accordion'], {
		children: [faq1Item],
	});

	const faq2Original = 'Please wait 30 minutes before submitting another 2026 tax form.';
	const faq2Body = el('p', [], { innerHTML: faq2Original });
	const faq2Item = el('details', ['e-n-accordion-item'], {
		children: [
			el('summary', ['e-n-accordion-item-title'], { textContent: '2026 Tax Help' }),
			el('div', ['e-con'], { children: [faq2Body] }),
		],
	});
	const faq2Accordion = el('div', ['e-n-accordion'], {
		children: [faq2Item],
	});

	const doc = new FakeDocument([faq1Accordion, faq2Accordion]);
	AccordionHelper.enhanceMinutesAccordions(doc);

	assert.equal(faq1Item.classList.contains('minutes-accordion'), false, 'Year-titled FAQ item must not be tagged');
	assert.equal(faq1Body.innerHTML, faq1Original, 'Year-titled FAQ innerHTML must remain unchanged');
	assert.equal(faq2Item.classList.contains('minutes-accordion'), false, 'Year-titled FAQ mentioning 30 minutes must not be tagged');
	assert.equal(faq2Body.innerHTML, faq2Original, 'Year-titled FAQ mentioning 30 minutes must remain unchanged');
});

test('repeated execution of enhanceMinutesAccordions is strictly idempotent', () => {
	const content = el('p', [], {
		innerHTML: 'June 10 -- <a href="https://example.com/jun.pdf">Minutes</a> | Agenda<br>July 8 -- <a href="https://example.com/jul.pdf">Agenda</a>',
	});
	const accordion = el('div', ['elementor-accordion'], {
		children: [
			el('div', ['elementor-accordion-item'], {
				children: [
					el('div', ['elementor-tab-title'], { textContent: '2026' }),
					el('div', ['elementor-tab-content'], { children: [content] }),
				],
			}),
		],
	});

	const doc = new FakeDocument([accordion]);
	AccordionHelper.enhanceMinutesAccordions(doc);
	const afterFirstRun = content.innerHTML;

	AccordionHelper.enhanceMinutesAccordions(doc);
	const afterSecondRun = content.innerHTML;

	assert.equal(afterSecondRun, afterFirstRun, 'Second run must produce identical innerHTML');
});

test('supports Packet links, missing Packet spans, and auto-tagging on Packet-only items', () => {
	const packetBody = el('p', [], {
		innerHTML: 'August 12 -- <a href="https://example.com/aug-pkt.pdf">Packet</a><br>September 9 -- Packet',
	});
	const packetItem = el('div', ['elementor-accordion-item'], {
		children: [
			el('div', ['elementor-tab-title'], { textContent: '2026 Packets' }),
			el('div', ['elementor-tab-content'], { children: [packetBody] }),
		],
	});
	const accordion = el('div', ['elementor-accordion'], { children: [packetItem] });

	const doc = new FakeDocument([accordion]);
	AccordionHelper.enhanceMinutesAccordions(doc);

	assert.equal(packetItem.classList.contains('minutes-accordion'), true, 'Packet-only year-titled item must be auto-tagged');
	assert.ok(
		packetBody.innerHTML.includes('<span class="month"><span>August 12</span></span> <a href="https://example.com/aug-pkt.pdf" aria-label="Packet, August 12, 2026">Packet</a>'),
		'Linked Packet must receive date span and aria-label'
	);
	assert.ok(
		packetBody.innerHTML.includes('<span class="month"><span>September 9</span></span> <span class="missing">Packet</span>'),
		'Unlinked Packet must be wrapped in .missing'
	);
});

test('formats custom Other <Date> -- <Link> entries inside .minutes-accordion while leaving prose untouched', () => {
	const otherBody = el('p', [], {
		innerHTML: 'October 14 -- <a href="https://example.com/oct-notice.pdf">Notice</a>',
	});
	const proseOriginal = 'Visit our <a href="https://example.com/portal">resident portal</a> for updates.';
	const proseBody = el('p', [], { innerHTML: proseOriginal });

	const accordion = el('div', ['elementor-accordion', 'minutes-accordion'], {
		children: [
			el('div', ['elementor-accordion-item'], {
				children: [
					el('div', ['elementor-tab-title'], { textContent: '2026 Notices' }),
					el('div', ['elementor-tab-content'], { children: [otherBody, proseBody] }),
				],
			}),
		],
	});

	const doc = new FakeDocument([accordion]);
	AccordionHelper.enhanceMinutesAccordions(doc);

	assert.ok(
		otherBody.innerHTML.includes('<span class="month"><span>October 14</span></span> <a href="https://example.com/oct-notice.pdf" aria-label="Notice, October 14, 2026">Notice</a>'),
		'Custom Other link line inside .minutes-accordion must be formatted with .month and aria-label'
	);
	assert.equal(proseBody.innerHTML, proseOriginal, 'Non-date prose link inside .minutes-accordion must stay untouched');
});
