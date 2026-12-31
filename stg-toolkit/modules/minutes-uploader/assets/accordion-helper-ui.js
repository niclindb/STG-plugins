/*
 * STG Toolkit — Minutes Uploader Accordion Block Footer Helper UI
 *
 * Registers a compact "Copy Accordion Block" button inside the Minutes Uploader
 * modal footer so site builders can copy the self-contained CSS + JS snippet
 * per ADR 0003 (zero frontend plugin footprint).
 */
(function (window, document) {
	'use strict';

	var BUTTON_LABEL = 'Copy Accordion Block';
	var HELPER_NOTE =
		'Works automatically on year-titled accordions; add CSS class minutes-accordion only for tabs without a year in their title.';
	var COPIED_MESSAGE = 'Accordion CSS & script block copied to clipboard';

	function mountAccordionHelper(ctx) {
		if (!ctx || !ctx.container) {
			return;
		}

		var wrapper = document.createElement('div');
		wrapper.className = 'stgtk-accordion-helper';
		wrapper.style.display = 'inline-flex';
		wrapper.style.flexWrap = 'wrap';
		wrapper.style.alignItems = 'center';
		wrapper.style.gap = '8px';

		var btn = document.createElement('button');
		btn.type = 'button';
		btn.id = 'stgtk-copy-accordion-btn';
		btn.className = 'stgtk-btn stgtk-btn-secondary stgtk-accordion-helper-btn';
		btn.textContent = BUTTON_LABEL;
		btn.addEventListener('click', function () {
			if (
				!window.STGTK_AccordionHelper ||
				typeof window.STGTK_AccordionHelper.getAccordionBlockHtml !== 'function'
			) {
				return;
			}
			var block = window.STGTK_AccordionHelper.getAccordionBlockHtml();
			if (typeof ctx.copyText === 'function') {
				ctx.copyText(block, COPIED_MESSAGE);
			}
		});

		var note = document.createElement('span');
		note.className = 'stgtk-accordion-helper-note';
		note.textContent = HELPER_NOTE;
		note.style.fontSize = '12px';
		note.style.lineHeight = '1.3';
		note.style.color = 'var(--stgtk-text-muted, #555e67)';

		wrapper.appendChild(btn);
		wrapper.appendChild(note);
		ctx.container.appendChild(wrapper);
	}

	if (
		window.STGTK_MinutesModal &&
		typeof window.STGTK_MinutesModal.registerFooterHelper === 'function'
	) {
		window.STGTK_MinutesModal.registerFooterHelper(mountAccordionHelper);
	}
})(window, document);
