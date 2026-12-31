/**
 * Interactive admin wiring for the STG Toolkit Brand Styles Color Ramp and Quick Font Editor.
 *
 * All color generation, override state, contrast tone, and font preview derivation live in
 * window.STGTK_ColorRamp (assets/color-ramp.js).
 */
(function () {
	'use strict';

	function initColorRampEditor() {
		const form = document.getElementById('stgtk-color-ramp-form');
		const picker = document.getElementById('stgtk-base-color-picker');
		const baseHexInput = document.getElementById('stgtk-base-color-hex');
		const resetBtn = document.getElementById('stgtk-reset-overrides');
		const colorRamp = window.STGTK_ColorRamp;

		if (!form || !picker || !baseHexInput || !colorRamp) {
			return;
		}

		const stepInputs = {};
		const stepPreviews = {};
		const stepCards = {};
		const initialColors = {};

		colorRamp.STEPS.forEach(function (step) {
			const key = String(step);
			const input = form.querySelector('.stgtk-step-hex[data-step="' + key + '"]');
			const preview = form.querySelector('[data-swatch-preview="' + key + '"]');
			const card = form.querySelector('.stgtk-swatch-card[data-step="' + key + '"]');
			if (input) {
				stepInputs[key] = input;
				initialColors[key] = input.value;
			}
			if (preview) {
				stepPreviews[key] = preview;
			}
			if (card) {
				stepCards[key] = card;
			}
		});

		const session = colorRamp.createRampSession(initialColors);

		function paintPreview(stepKey, hex, tone) {
			const preview = stepPreviews[stepKey];
			if (!preview) {
				return;
			}
			preview.style.backgroundColor = hex;
			if (tone === 'light') {
				preview.classList.add('is-light-step');
				preview.classList.remove('is-dark-step');
			} else {
				preview.classList.add('is-dark-step');
				preview.classList.remove('is-light-step');
			}
		}

		function applyState(state, options) {
			const opts = options || {};
			if (opts.syncBase !== false) {
				picker.value = state.baseHex;
				baseHexInput.value = state.baseHex;
				baseHexInput.classList.remove('is-invalid');
			}

			colorRamp.STEPS.forEach(function (step) {
				const key = String(step);
				const hex = state.values[key];
				if (stepInputs[key] && opts.skipInputKey !== key) {
					stepInputs[key].value = hex;
					stepInputs[key].classList.remove('is-invalid');
				}
				paintPreview(key, hex, state.tones[key]);
				if (stepCards[key]) {
					if (Object.prototype.hasOwnProperty.call(state.overrides, key)) {
						stepCards[key].classList.add('is-overridden');
					} else {
						stepCards[key].classList.remove('is-overridden');
					}
				}
			});
		}

		// Sync initial swatch contrast tones with STGTK_ColorRamp.getContrastTone().
		applyState(session.getState());

		picker.addEventListener('input', function () {
			const res = session.setBaseHex(picker.value);
			if (res.ok) {
				applyState(res.state);
			}
		});

		baseHexInput.addEventListener('input', function () {
			const res = session.setBaseHex(baseHexInput.value);
			if (!res.ok) {
				baseHexInput.classList.add('is-invalid');
				return;
			}
			baseHexInput.classList.remove('is-invalid');
			picker.value = res.state.baseHex;
			applyState(res.state, { syncBase: false });
		});

		baseHexInput.addEventListener('blur', function () {
			const normalized = colorRamp.normalizeHex(baseHexInput.value);
			if (normalized) {
				baseHexInput.value = normalized;
				baseHexInput.classList.remove('is-invalid');
			}
		});

		colorRamp.STEPS.forEach(function (step) {
			const key = String(step);
			const input = stepInputs[key];
			if (!input) {
				return;
			}

			input.addEventListener('input', function () {
				const raw = input.value.trim();
				const res = session.setStepOverride(key, raw);
				if (!res.ok) {
					input.classList.add('is-invalid');
					return;
				}

				input.classList.remove('is-invalid');
				if (key === '10') {
					applyState(res.state, { skipInputKey: '10' });
					return;
				}

				// When blanked, restore the generated value on the input immediately.
				applyState(res.state, {
					syncBase: false,
					skipInputKey: raw === '' ? null : key,
				});
			});

			input.addEventListener('blur', function () {
				const normalized = colorRamp.normalizeHex(input.value);
				if (normalized) {
					input.value = normalized;
					input.classList.remove('is-invalid');
				}
			});
		});

		if (resetBtn) {
			resetBtn.addEventListener('click', function () {
				applyState(session.resetOverrides());
			});
		}

		form.addEventListener('submit', function (event) {
			let firstInvalid = null;

			colorRamp.STEPS.forEach(function (step) {
				const key = String(step);
				const input = stepInputs[key];
				if (!input) {
					return;
				}
				const normalized = colorRamp.normalizeHex(input.value);
				if (!normalized) {
					input.classList.add('is-invalid');
					if (!firstInvalid) {
						firstInvalid = input;
					}
				} else {
					input.value = normalized;
					input.classList.remove('is-invalid');
				}
			});

			if (firstInvalid) {
				event.preventDefault();
				firstInvalid.focus();
			}
		});
	}

	function initFontPickers(form, colorRamp) {
		const pickers = Array.prototype.slice.call(form.querySelectorAll('.stgtk-font-picker'));
		const dataEl = document.getElementById('stgtk-font-groups-data');
		if (!pickers.length || !dataEl || typeof colorRamp.filterFontGroups !== 'function') {
			return;
		}

		let fontGroups = [];
		try {
			const parsed = JSON.parse(dataEl.textContent || '[]');
			if (Array.isArray(parsed)) {
				fontGroups = parsed;
			}
		} catch (e) {
			fontGroups = [];
		}

		const popover = document.createElement('div');
		popover.className = 'stgtk-font-popover';
		popover.hidden = true;

		const searchWrap = document.createElement('div');
		searchWrap.className = 'stgtk-font-popover-search-wrap';

		const searchInput = document.createElement('input');
		searchInput.type = 'search';
		searchInput.className = 'stgtk-font-popover-search';
		searchInput.placeholder = 'Search fonts\u2026';
		searchInput.setAttribute('aria-label', 'Search fonts');
		searchInput.autocomplete = 'off';
		searchInput.spellcheck = false;
		searchWrap.appendChild(searchInput);
		popover.appendChild(searchWrap);

		const listEl = document.createElement('div');
		listEl.className = 'stgtk-font-popover-list';
		listEl.setAttribute('role', 'listbox');
		popover.appendChild(listEl);

		document.body.appendChild(popover);

		let activePicker = null;
		let optionButtons = [];
		let activeIndex = -1;

		function getPickerParts(picker) {
			return {
				input: picker.querySelector('.stgtk-font-picker-value'),
				trigger: picker.querySelector('.stgtk-font-picker-trigger'),
				label: picker.querySelector('.stgtk-font-picker-label'),
				placeholder: picker.getAttribute('data-placeholder') || '',
			};
		}

		function setActiveOption(index) {
			if (!optionButtons.length) {
				activeIndex = -1;
				return;
			}
			const clamped = Math.max(0, Math.min(optionButtons.length - 1, index));
			if (activeIndex >= 0 && optionButtons[activeIndex]) {
				optionButtons[activeIndex].classList.remove('is-active');
			}
			activeIndex = clamped;
			const btn = optionButtons[activeIndex];
			btn.classList.add('is-active');
			if (typeof btn.scrollIntoView === 'function') {
				btn.scrollIntoView({ block: 'nearest' });
			}
		}

		function closePopover(restoreFocus) {
			if (!activePicker) {
				return;
			}
			const prevTrigger = getPickerParts(activePicker).trigger;
			if (prevTrigger) {
				prevTrigger.setAttribute('aria-expanded', 'false');
			}
			popover.hidden = true;
			activePicker = null;
			optionButtons = [];
			activeIndex = -1;
			if (restoreFocus && prevTrigger && typeof prevTrigger.focus === 'function') {
				prevTrigger.focus();
			}
		}

		function selectValue(picker, value) {
			const parts = getPickerParts(picker);
			if (!parts.input) {
				return;
			}
			parts.input.value = value;
			if (parts.label) {
				parts.label.textContent = value !== '' ? value : parts.placeholder;
			}
			picker.classList.toggle('has-value', value !== '');
			parts.input.dispatchEvent(new Event('change', { bubbles: true }));
			closePopover(true);
		}

		function createOptionButton(value, text, selectedValue) {
			const btn = document.createElement('button');
			btn.type = 'button';
			btn.className = 'stgtk-font-popover-option';
			btn.setAttribute('role', 'option');
			btn.setAttribute('data-value', value);
			const isSelected = value === selectedValue;
			btn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
			if (isSelected) {
				btn.classList.add('is-selected');
			}
			btn.textContent = text;
			btn.addEventListener('mousedown', function (event) {
				event.preventDefault();
			});
			btn.addEventListener('click', function () {
				if (activePicker) {
					selectValue(activePicker, value);
				}
			});
			return btn;
		}

		function renderOptions(query) {
			while (listEl.firstChild) {
				listEl.removeChild(listEl.firstChild);
			}
			optionButtons = [];
			activeIndex = -1;

			if (!activePicker) {
				return;
			}

			const parts = getPickerParts(activePicker);
			const currentValue = parts.input ? parts.input.value : '';
			const trimmedQuery = typeof query === 'string' ? query.trim() : '';

			if (trimmedQuery === '') {
				const resetBtn = createOptionButton('', parts.placeholder, currentValue);
				resetBtn.classList.add('is-placeholder');
				listEl.appendChild(resetBtn);
				optionButtons.push(resetBtn);
			}

			const groups = colorRamp.filterFontGroups(fontGroups, trimmedQuery);
			for (let i = 0; i < groups.length; i++) {
				const group = groups[i];
				const groupHeader = document.createElement('div');
				groupHeader.className = 'stgtk-font-popover-group-label';
				groupHeader.setAttribute('role', 'presentation');
				groupHeader.textContent = group.label;
				listEl.appendChild(groupHeader);

				for (let j = 0; j < group.fonts.length; j++) {
					const font = group.fonts[j];
					const btn = createOptionButton(font, font, currentValue);
					listEl.appendChild(btn);
					optionButtons.push(btn);
				}
			}

			if (optionButtons.length === 0) {
				const emptyEl = document.createElement('div');
				emptyEl.className = 'stgtk-font-popover-empty';
				emptyEl.textContent = 'No matching fonts';
				listEl.appendChild(emptyEl);
				return;
			}

			let initialIdx = 0;
			if (trimmedQuery === '' && currentValue !== '') {
				for (let k = 0; k < optionButtons.length; k++) {
					if (optionButtons[k].getAttribute('data-value') === currentValue) {
						initialIdx = k;
						break;
					}
				}
			}
			setActiveOption(initialIdx);
		}

		function positionPopover(trigger) {
			const rect = trigger.getBoundingClientRect();
			const width = Math.max(220, Math.min(280, Math.round(rect.width)));
			let left = Math.round(rect.left);
			const maxLeft = window.innerWidth - width - 8;
			if (left > maxLeft) {
				left = Math.max(8, maxLeft);
			}
			if (left < 8) {
				left = 8;
			}

			popover.style.width = width + 'px';
			popover.style.left = left + 'px';

			const spaceBelow = window.innerHeight - rect.bottom;
			const openAbove = spaceBelow < 270 && rect.top > 270;
			if (openAbove) {
				const popHeight = popover.offsetHeight || 268;
				popover.style.top = Math.max(8, Math.round(rect.top - popHeight - 4)) + 'px';
			} else {
				popover.style.top = Math.round(rect.bottom + 4) + 'px';
			}
		}

		function openPicker(picker) {
			if (activePicker === picker) {
				closePopover(true);
				return;
			}
			if (activePicker) {
				closePopover(false);
			}
			const parts = getPickerParts(picker);
			if (!parts.trigger) {
				return;
			}
			activePicker = picker;
			parts.trigger.setAttribute('aria-expanded', 'true');
			searchInput.value = '';
			renderOptions('');
			popover.hidden = false;
			positionPopover(parts.trigger);
			searchInput.focus();
		}

		pickers.forEach(function (picker) {
			const parts = getPickerParts(picker);
			if (!parts.trigger) {
				return;
			}
			parts.trigger.addEventListener('click', function () {
				openPicker(picker);
			});
			parts.trigger.addEventListener('keydown', function (event) {
				if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Enter' || event.key === ' ') {
					event.preventDefault();
					if (activePicker !== picker) {
						openPicker(picker);
					}
				}
			});
		});

		searchInput.addEventListener('input', function () {
			renderOptions(searchInput.value);
			if (activePicker) {
				const trigger = getPickerParts(activePicker).trigger;
				if (trigger) {
					positionPopover(trigger);
				}
			}
		});

		searchInput.addEventListener('keydown', function (event) {
			if (event.key === 'ArrowDown') {
				event.preventDefault();
				setActiveOption(activeIndex + 1);
			} else if (event.key === 'ArrowUp') {
				event.preventDefault();
				setActiveOption(activeIndex - 1);
			} else if (event.key === 'Enter') {
				event.preventDefault();
				if (optionButtons.length > 0 && activePicker) {
					const idx = activeIndex >= 0 ? activeIndex : 0;
					const val = optionButtons[idx].getAttribute('data-value') || '';
					selectValue(activePicker, val);
				}
			} else if (event.key === 'Escape') {
				event.preventDefault();
				closePopover(true);
			} else if (event.key === 'Tab') {
				closePopover(false);
			}
		});

		document.addEventListener('mousedown', function (event) {
			if (!activePicker) {
				return;
			}
			if (popover.contains(event.target) || activePicker.contains(event.target)) {
				return;
			}
			closePopover(false);
		});

		window.addEventListener('scroll', function (event) {
			if (!activePicker) {
				return;
			}
			if (event.target && popover.contains(event.target)) {
				return;
			}
			closePopover(false);
		}, true);

		window.addEventListener('resize', function () {
			if (activePicker) {
				closePopover(false);
			}
		});
	}

	function initQuickFontEditor() {
		const form = document.getElementById('stgtk-quick-fonts-form');
		const colorRamp = window.STGTK_ColorRamp;
		if (!form || !colorRamp || typeof colorRamp.deriveFontRowPreview !== 'function') {
			return;
		}

		initFontPickers(form, colorRamp);

		const headingSelect = document.getElementById('stgtk-heading-font');
		const bodySelect = document.getElementById('stgtk-body-font');
		const rows = Array.prototype.slice.call(form.querySelectorAll('.stgtk-font-row'));

		function updateRowPreview(row) {
			const roleSelect = row.querySelector('.stgtk-font-role-select');
			const familyOverride = row.querySelector('.stgtk-font-family-override');
			const weightOverride = row.querySelector('.stgtk-font-weight-override');
			const sizeOverride = row.querySelector('.stgtk-font-size-override');
			const unitOverride = row.querySelector('.stgtk-font-unit-override');
			const preview = row.querySelector('.stgtk-font-preview-next');
			const countBadge = row.querySelector('.stgtk-override-count');

			if (!roleSelect || !preview) {
				return;
			}

			const derived = colorRamp.deriveFontRowPreview(
				{
					role: roleSelect.value,
					currentFont: row.getAttribute('data-current-font') || '',
					currentWeight: row.getAttribute('data-current-weight') || '',
					currentSize: row.getAttribute('data-current-size') || '',
					currentUnit: row.getAttribute('data-current-unit') || 'px',
					customFamily: familyOverride ? familyOverride.value : '',
					customWeight: weightOverride ? weightOverride.value : '',
					customSize: sizeOverride ? sizeOverride.value : '',
					customUnit: unitOverride ? unitOverride.value : '',
				},
				{
					heading: headingSelect ? headingSelect.value : '',
					body: bodySelect ? bodySelect.value : '',
				}
			);

			if (countBadge) {
				if (derived.overrideCount > 0) {
					countBadge.textContent = String(derived.overrideCount);
					countBadge.hidden = false;
				} else {
					countBadge.textContent = '';
					countBadge.hidden = true;
				}
			}

			row.classList.toggle('is-unchanged', derived.isUnchanged);
			row.classList.toggle('is-pending-change', derived.hasPendingChange);
			preview.textContent = derived.previewText;
			preview.setAttribute('data-preview-font', derived.previewFont);
		}

		function updateAllRows() {
			rows.forEach(updateRowPreview);
		}

		if (headingSelect) {
			headingSelect.addEventListener('change', updateAllRows);
		}
		if (bodySelect) {
			bodySelect.addEventListener('change', updateAllRows);
		}

		rows.forEach(function (row) {
			const controls = row.querySelectorAll(
				'.stgtk-font-role-select, .stgtk-font-family-override, .stgtk-font-weight-override, .stgtk-font-size-override, .stgtk-font-unit-override'
			);
			Array.prototype.forEach.call(controls, function (control) {
				control.addEventListener('change', function () {
					updateRowPreview(row);
				});
				if (control.tagName === 'INPUT' && control.type !== 'hidden') {
					control.addEventListener('input', function () {
						updateRowPreview(row);
					});
				}
			});
		});

		updateAllRows();
	}

	document.addEventListener('DOMContentLoaded', function () {
		initColorRampEditor();
		initQuickFontEditor();
	});
}());
