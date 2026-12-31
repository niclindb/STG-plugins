/*
 * STG Toolkit — Minutes Formatter UI
 *
 * Thin view over window.STGTK_MinutesFormatter.createMinutesSession().
 * Mounted inside the Minutes mode panel by media-uploader.js.
 */
(function (window, document) {
	'use strict';

	var VALID_TYPES = ['Agenda', 'Packet', 'Minutes', 'Other'];

	function normalizeType(value) {
		for (var i = 0; i < VALID_TYPES.length; i++) {
			if (value === VALID_TYPES[i]) {
				return value;
			}
		}
		return 'Minutes';
	}

	function pad2(num) {
		var n = Number(num);
		return n < 10 ? '0' + String(n) : String(n);
	}

	function toIsoDate(item) {
		if (!item || item.needsDate || !item.year || !item.month || !item.day) {
			return '';
		}
		return String(item.year) + '-' + pad2(item.month) + '-' + pad2(item.day);
	}

	function pluralize(count, singular, plural) {
		return count === 1 ? singular : plural;
	}

	function getSnapshotSignature(snapshot) {
		if (!snapshot || !Array.isArray(snapshot.yearGroups)) {
			return '';
		}
		var parts = [];
		for (var i = 0; i < snapshot.yearGroups.length; i++) {
			var group = snapshot.yearGroups[i];
			for (var j = 0; j < group.entries.length; j++) {
				var entry = group.entries[j];
				var otherParts = [];
				if (Array.isArray(entry.others)) {
					for (var k = 0; k < entry.others.length; k++) {
						var other = entry.others[k];
						otherParts.push(
							(other && other.key ? other.key : '') + '=' +
							(other && typeof other.customLabel === 'string' ? other.customLabel : '')
						);
					}
				}
				parts.push([
					entry.year,
					entry.month,
					entry.day,
					entry.agenda ? (entry.agenda.key || '') : '',
					entry.packet ? (entry.packet.key || '') : '',
					entry.minutes ? (entry.minutes.key || '') : '',
					otherParts.join(',')
				].join(':'));
			}
		}
		return parts.join('|');
	}

	function createTypeSelect(item, onChange) {
		var select = document.createElement('select');
		select.className = 'stgtk-formatter-type-select';
		select.setAttribute('aria-label', 'Document type for ' + (item.filename || 'file'));

		for (var i = 0; i < VALID_TYPES.length; i++) {
			var option = document.createElement('option');
			option.value = VALID_TYPES[i];
			option.textContent = VALID_TYPES[i];
			select.appendChild(option);
		}

		select.value = normalizeType(item.type);
		select.addEventListener('change', function () {
			onChange(normalizeType(select.value));
		});

		return select;
	}

	function createCustomLabelInput(item, onInput, onChange) {
		var input = document.createElement('input');
		input.type = 'text';
		input.className = 'stgtk-formatter-custom-label-input';
		input.placeholder = 'Link label (e.g. Notice)';
		input.value = typeof item.customLabel === 'string' ? item.customLabel : '';
		input.setAttribute('aria-label', 'Custom link label for ' + (item.filename || 'file'));

		input.addEventListener('input', function () {
			onInput(input.value);
		});
		if (typeof onChange === 'function') {
			input.addEventListener('change', function () {
				onChange(input.value);
			});
		}

		return input;
	}

	function createLabelInput(item, onInput, onChange) {
		var input = document.createElement('input');
		input.type = 'text';
		input.className = 'stgtk-formatter-label-input';
		input.placeholder = 'Special Meeting';
		input.value = typeof item.label === 'string' ? item.label : '';
		input.setAttribute('aria-label', 'Meeting label for ' + (item.filename || 'file'));

		input.addEventListener('input', function () {
			onInput(input.value);
		});
		if (typeof onChange === 'function') {
			input.addEventListener('change', function () {
				onChange(input.value);
			});
		}

		return input;
	}

	function createDateInput(item, onChange) {
		var input = document.createElement('input');
		input.type = 'date';
		input.className = 'stgtk-formatter-date-input';
		input.value = toIsoDate(item);
		input.setAttribute('aria-label', 'Date for ' + (item.filename || 'file'));

		// Bind on change only so Needs Date rows never vanish mid-typing.
		input.addEventListener('change', function () {
			onChange(input.value);
		});

		return input;
	}

	function mountFormatter(ctx) {
		var container = ctx && ctx.container;
		var openMediaPicker = ctx && ctx.openMediaPicker;
		var copyText = ctx && ctx.copyText;
		var showToast = ctx && ctx.showToast;
		var core = window.STGTK_MinutesFormatter;

		if (!container) {
			return null;
		}

		if (!core || typeof core.createMinutesSession !== 'function') {
			var missingMsg = document.createElement('p');
			missingMsg.className = 'stgtk-modal-status stgtk-is-error';
			missingMsg.textContent = 'Minutes Formatter core script is not loaded.';
			container.appendChild(missingMsg);
			return null;
		}

		var session = core.createMinutesSession();
		var yearRefs = Object.create(null);
		var lastSnapshot = null;
		var lastSortSignature = '';
		var pendingFocusCustomKey = null;

		/* Intro */
		var intro = document.createElement('p');
		intro.className = 'stgtk-panel-intro';
		intro.textContent = 'Upload or select meeting documents (Agenda, Packet, Minutes, or Other) to detect dates, fix missing dates, add optional meeting labels, and copy accessible HTML by year or all at once.';
		container.appendChild(intro);

		/* Top actions */
		var actions = document.createElement('div');
		actions.className = 'stgtk-panel-actions';

		var pickBtn = document.createElement('button');
		pickBtn.type = 'button';
		pickBtn.id = 'stgtk-formatter-pick-btn';
		pickBtn.className = 'stgtk-btn stgtk-btn-primary';
		pickBtn.textContent = 'Upload / Select Minutes Files';
		actions.appendChild(pickBtn);

		var copyAllBtn = document.createElement('button');
		copyAllBtn.type = 'button';
		copyAllBtn.className = 'stgtk-btn stgtk-btn-secondary';
		copyAllBtn.textContent = 'Copy All HTML';
		copyAllBtn.disabled = true;
		actions.appendChild(copyAllBtn);

		var clearBtn = document.createElement('button');
		clearBtn.type = 'button';
		clearBtn.className = 'stgtk-btn stgtk-btn-secondary';
		clearBtn.textContent = 'Clear';
		clearBtn.disabled = true;
		actions.appendChild(clearBtn);

		var missingWarnBadge = document.createElement('span');
		missingWarnBadge.className = 'stgtk-formatter-toolbar-note';
		missingWarnBadge.hidden = true;
		actions.appendChild(missingWarnBadge);

		container.appendChild(actions);

		/* Empty state */
		var emptyState = document.createElement('p');
		emptyState.className = 'stgtk-formatter-empty';
		emptyState.textContent = 'No files selected yet.';
		container.appendChild(emptyState);

		/* Manual copy fallback (shown only when clipboard write fails) */
		var copyFallback = document.createElement('div');
		copyFallback.className = 'stgtk-formatter-copy-fallback';
		copyFallback.hidden = true;

		var copyFallbackMsg = document.createElement('p');
		copyFallbackMsg.className = 'stgtk-modal-status stgtk-is-error';
		copyFallbackMsg.textContent = 'Could not copy automatically. Select the HTML below and copy manually.';
		copyFallback.appendChild(copyFallbackMsg);

		var copyFallbackOutput = document.createElement('textarea');
		copyFallbackOutput.id = 'stgtk-formatter-copy-fallback-output';
		copyFallbackOutput.className = 'stgtk-quick-url-output';
		copyFallbackOutput.readOnly = true;
		copyFallbackOutput.setAttribute('aria-label', 'Formatted HTML for manual copy');
		copyFallback.appendChild(copyFallbackOutput);

		container.appendChild(copyFallback);

		/* Needs Date (N) review section */
		var needsDateSection = document.createElement('section');
		needsDateSection.className = 'stgtk-needs-date-section';
		needsDateSection.setAttribute('aria-labelledby', 'stgtk-needs-date-heading');
		needsDateSection.hidden = true;

		var needsDateHeading = document.createElement('h3');
		needsDateHeading.id = 'stgtk-needs-date-heading';
		needsDateHeading.className = 'stgtk-needs-date-heading';
		needsDateSection.appendChild(needsDateHeading);

		var needsDateBanner = document.createElement('p');
		needsDateBanner.className = 'stgtk-needs-date-banner';
		needsDateBanner.setAttribute('role', 'alert');
		needsDateSection.appendChild(needsDateBanner);

		var needsDateList = document.createElement('ul');
		needsDateList.className = 'stgtk-formatter-list';
		needsDateSection.appendChild(needsDateList);

		container.appendChild(needsDateSection);

		/* Year buckets container */
		var yearsContainer = document.createElement('div');
		yearsContainer.className = 'stgtk-formatter-years';
		yearsContainer.hidden = true;
		container.appendChild(yearsContainer);

		function hideCopyFallback() {
			copyFallback.hidden = true;
			copyFallbackOutput.value = '';
		}

		function showCopyFallback(text) {
			copyFallbackOutput.value = text;
			copyFallback.hidden = false;
			copyFallbackOutput.focus();
			copyFallbackOutput.select();
		}

		function updateStateInPlace(snapshot) {
			lastSnapshot = snapshot;
			var groupMap = Object.create(null);
			for (var i = 0; i < snapshot.yearGroups.length; i++) {
				groupMap[snapshot.yearGroups[i].year] = snapshot.yearGroups[i];
			}

			var yearKeys = Object.keys(yearRefs);
			for (var j = 0; j < yearKeys.length; j++) {
				var yearKey = yearKeys[j];
				var refs = yearRefs[yearKey];
				var group = groupMap[yearKey];
				if (!refs || !group) {
					continue;
				}
				refs.countEl.textContent = group.entryCount + ' ' + pluralize(group.entryCount, 'entry', 'entries');
				refs.copyBtn.textContent = 'Copy ' + group.year + ' (' + group.entryCount + ')';
				refs.copyBtn.disabled = !group.html;
			}

			copyAllBtn.disabled = !snapshot.copyAllPayload;

			if (snapshot.unresolvedCount > 0 && snapshot.yearGroups.length > 0) {
				missingWarnBadge.hidden = false;
				missingWarnBadge.textContent = snapshot.unresolvedCount + ' ' + pluralize(snapshot.unresolvedCount, 'file needs a date', 'files need dates');
			} else {
				missingWarnBadge.hidden = true;
				missingWarnBadge.textContent = '';
			}
		}

		function copyHtmlWithFeedback(payload) {
			if (!payload || !payload.text || typeof copyText !== 'function') {
				return;
			}
			copyText(payload.text, payload.toastMessage).then(function (copied) {
				if (copied) {
					hideCopyFallback();
				} else {
					showCopyFallback(payload.text);
				}
			});
		}

		function buildCustomLabelControl(item, isDated) {
			var itemKey = item.key;
			return createCustomLabelInput(
				item,
				function (nextCustomLabel) {
					session.setCustomLabel(itemKey, nextCustomLabel);
					if (isDated) {
						updateStateInPlace(session.getSnapshot());
					}
				},
				function (nextCustomLabel) {
					session.setCustomLabel(itemKey, nextCustomLabel);
					if (isDated) {
						var snapshot = session.getSnapshot();
						updateStateInPlace(snapshot);
						if (getSnapshotSignature(snapshot) !== lastSortSignature) {
							window.setTimeout(render, 0);
						}
					}
				}
			);
		}

		function renderNeedsDateRow(item) {
			var itemKey = item.key;
			var row = document.createElement('li');
			row.className = 'stgtk-formatter-row stgtk-is-needs-date';

			var meta = document.createElement('div');
			meta.className = 'stgtk-formatter-meta';

			var filenameEl = document.createElement('span');
			filenameEl.className = 'stgtk-formatter-filename';
			filenameEl.textContent = item.filename || item.title || item.url;
			meta.appendChild(filenameEl);

			var dateEl = document.createElement('span');
			dateEl.className = 'stgtk-formatter-date stgtk-is-missing';
			dateEl.textContent = 'Missing date';
			meta.appendChild(dateEl);

			row.appendChild(meta);

			var controls = document.createElement('div');
			controls.className = 'stgtk-formatter-controls';

			controls.appendChild(createDateInput(item, function (rawValue) {
				var updated = session.setDate(itemKey, rawValue);
				if (updated && !updated.needsDate) {
					render();
				}
			}));

			controls.appendChild(createTypeSelect(item, function (nextType) {
				session.setType(itemKey, nextType);
				if (nextType === 'Other') {
					pendingFocusCustomKey = itemKey;
				}
				render();
			}));

			var customInput = null;
			if (item.type === 'Other') {
				customInput = buildCustomLabelControl(item, false);
				customInput.setAttribute('data-stgtk-item-key', itemKey);
				controls.appendChild(customInput);
			}

			controls.appendChild(createLabelInput(item, function (nextLabel) {
				session.setLabel(itemKey, nextLabel);
			}));

			var removeBtn = document.createElement('button');
			removeBtn.type = 'button';
			removeBtn.className = 'stgtk-btn stgtk-btn-secondary stgtk-formatter-remove-btn';
			removeBtn.textContent = 'Skip / Remove';
			removeBtn.setAttribute('aria-label', 'Skip or remove ' + (item.filename || 'file'));
			removeBtn.addEventListener('click', function () {
				session.removeItem(itemKey);
				render();
			});
			controls.appendChild(removeBtn);

			row.appendChild(controls);
			return row;
		}

		function renderDatedRow(item) {
			var itemKey = item.key;
			var row = document.createElement('li');
			row.className = 'stgtk-formatter-row';

			var meta = document.createElement('div');
			meta.className = 'stgtk-formatter-meta';

			var filenameEl = document.createElement('span');
			filenameEl.className = 'stgtk-formatter-filename';
			filenameEl.textContent = item.filename || item.title || item.url;
			meta.appendChild(filenameEl);

			var dateEl = document.createElement('span');
			dateEl.className = 'stgtk-formatter-date';
			dateEl.textContent = core.formatFullDate(item.year, item.month, item.day, item.label);
			meta.appendChild(dateEl);

			row.appendChild(meta);

			var controls = document.createElement('div');
			controls.className = 'stgtk-formatter-controls';

			controls.appendChild(createDateInput(item, function (rawValue) {
				session.setDate(itemKey, rawValue);
				render();
			}));

			controls.appendChild(createTypeSelect(item, function (nextType) {
				session.setType(itemKey, nextType);
				if (nextType === 'Other') {
					pendingFocusCustomKey = itemKey;
				}
				render();
			}));

			if (item.type === 'Other') {
				var customInput = buildCustomLabelControl(item, true);
				customInput.setAttribute('data-stgtk-item-key', itemKey);
				controls.appendChild(customInput);
			}

			controls.appendChild(createLabelInput(
				item,
				function (nextLabel) {
					var updated = session.setLabel(itemKey, nextLabel);
					if (updated) {
						dateEl.textContent = core.formatFullDate(updated.year, updated.month, updated.day, updated.label);
						updateStateInPlace(session.getSnapshot());
					}
				},
				function (nextLabel) {
					var updated = session.setLabel(itemKey, nextLabel);
					if (updated) {
						dateEl.textContent = core.formatFullDate(updated.year, updated.month, updated.day, updated.label);
						var snapshot = session.getSnapshot();
						updateStateInPlace(snapshot);
						if (getSnapshotSignature(snapshot) !== lastSortSignature) {
							window.setTimeout(render, 0);
						}
					}
				}
			));

			var removeBtn = document.createElement('button');
			removeBtn.type = 'button';
			removeBtn.className = 'stgtk-btn stgtk-btn-secondary stgtk-formatter-remove-btn';
			removeBtn.textContent = 'Remove';
			removeBtn.setAttribute('aria-label', 'Remove ' + (item.filename || 'file'));
			removeBtn.addEventListener('click', function () {
				session.removeItem(itemKey);
				render();
			});
			controls.appendChild(removeBtn);

			row.appendChild(controls);
			return row;
		}

		function focusPendingCustomInput() {
			if (!pendingFocusCustomKey) {
				return;
			}
			var keyToFocus = pendingFocusCustomKey;
			pendingFocusCustomKey = null;
			var inputs = container.querySelectorAll('.stgtk-formatter-custom-label-input');
			for (var i = 0; i < inputs.length; i++) {
				if (inputs[i].getAttribute('data-stgtk-item-key') === keyToFocus) {
					inputs[i].focus();
					break;
				}
			}
		}

		function render() {
			while (needsDateList.firstChild) {
				needsDateList.removeChild(needsDateList.firstChild);
			}
			while (yearsContainer.firstChild) {
				yearsContainer.removeChild(yearsContainer.firstChild);
			}
			yearRefs = Object.create(null);

			var snapshot = session.getSnapshot();
			lastSnapshot = snapshot;
			lastSortSignature = getSnapshotSignature(snapshot);

			clearBtn.disabled = snapshot.items.length === 0;
			copyAllBtn.disabled = !snapshot.copyAllPayload;

			if (snapshot.items.length === 0) {
				emptyState.hidden = false;
				needsDateSection.hidden = true;
				yearsContainer.hidden = true;
				missingWarnBadge.hidden = true;
				hideCopyFallback();
				pendingFocusCustomKey = null;
				return;
			}

			emptyState.hidden = true;

			if (snapshot.unresolvedCount > 0) {
				needsDateSection.hidden = false;
				needsDateHeading.textContent = 'Needs Date (' + snapshot.unresolvedCount + ')';
				needsDateBanner.textContent = snapshot.unresolvedCount + ' ' + pluralize(snapshot.unresolvedCount, 'file needs', 'files need') + ' a date before copying a complete list.';

				for (var n = 0; n < snapshot.needsDate.length; n++) {
					needsDateList.appendChild(renderNeedsDateRow(snapshot.needsDate[n]));
				}
			} else {
				needsDateSection.hidden = true;
			}

			if (snapshot.unresolvedCount > 0 && snapshot.yearGroups.length > 0) {
				missingWarnBadge.hidden = false;
				missingWarnBadge.textContent = snapshot.unresolvedCount + ' ' + pluralize(snapshot.unresolvedCount, 'file needs a date', 'files need dates');
			} else {
				missingWarnBadge.hidden = true;
				missingWarnBadge.textContent = '';
			}

			if (snapshot.yearGroups.length > 0) {
				yearsContainer.hidden = false;

				for (var g = 0; g < snapshot.yearGroups.length; g++) {
					(function (group) {
						var card = document.createElement('section');
						card.className = 'stgtk-year-card';
						card.setAttribute('data-year', String(group.year));
						card.setAttribute('aria-labelledby', 'stgtk-year-heading-' + String(group.year));

						var header = document.createElement('div');
						header.className = 'stgtk-year-card-header';

						var titleGroup = document.createElement('div');
						titleGroup.className = 'stgtk-year-card-title-group';

						var yearHeading = document.createElement('h3');
						yearHeading.id = 'stgtk-year-heading-' + String(group.year);
						yearHeading.className = 'stgtk-year-card-title';
						yearHeading.textContent = String(group.year);
						titleGroup.appendChild(yearHeading);

						var countEl = document.createElement('span');
						countEl.className = 'stgtk-year-card-count';
						countEl.textContent = group.entryCount + ' ' + pluralize(group.entryCount, 'entry', 'entries');
						titleGroup.appendChild(countEl);

						header.appendChild(titleGroup);

						var copyYearBtn = document.createElement('button');
						copyYearBtn.type = 'button';
						copyYearBtn.className = 'stgtk-btn stgtk-btn-primary stgtk-year-copy-btn';
						copyYearBtn.textContent = 'Copy ' + group.year + ' (' + group.entryCount + ')';
						copyYearBtn.disabled = !group.html;
						header.appendChild(copyYearBtn);

						card.appendChild(header);

						var yearList = document.createElement('ul');
						yearList.className = 'stgtk-formatter-list';
						for (var r = 0; r < group.sourceItems.length; r++) {
							yearList.appendChild(renderDatedRow(group.sourceItems[r]));
						}
						card.appendChild(yearList);

						copyYearBtn.addEventListener('click', function () {
							var payload = lastSnapshot ? lastSnapshot.getYearCopyPayload(group.year) : null;
							copyHtmlWithFeedback(payload);
						});

						yearRefs[group.year] = {
							countEl: countEl,
							copyBtn: copyYearBtn
						};

						yearsContainer.appendChild(card);
					}(snapshot.yearGroups[g]));
				}
			} else {
				yearsContainer.hidden = true;
			}

			focusPendingCustomInput();
		}

		function addAttachments(selected, notify) {
			if (!Array.isArray(selected) || selected.length === 0) {
				return 0;
			}
			var added = session.addAttachments(selected);
			render();
			if (notify && added > 0 && typeof showToast === 'function') {
				showToast(added === 1 ? 'Added 1 file.' : 'Added ' + added + ' files.');
			}
			return added;
		}

		function hasItems() {
			var snapshot = session.getSnapshot();
			return snapshot.items.length > 0;
		}

		function clear() {
			session.clear();
			hideCopyFallback();
			render();
		}

		pickBtn.addEventListener('click', function () {
			if (typeof openMediaPicker !== 'function') {
				return;
			}
			openMediaPicker(function (selected) {
				addAttachments(selected, true);
			});
		});

		clearBtn.addEventListener('click', clear);

		copyAllBtn.addEventListener('click', function () {
			copyHtmlWithFeedback(lastSnapshot ? lastSnapshot.copyAllPayload : null);
		});

		render();

		return {
			addAttachments: function (selected) {
				return addAttachments(selected, false);
			},
			hasItems: hasItems,
			clear: clear
		};
	}

	window.STGTK_MinutesFormatterUI = {
		mount: mountFormatter
	};
}(window, document));
