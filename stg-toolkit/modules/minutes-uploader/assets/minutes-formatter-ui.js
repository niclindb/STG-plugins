/*
 * STG Toolkit — Minutes Formatter UI
 *
 * Mounts inside the Minutes Uploader modal via window.STGTK_MinutesModal.registerFormatter
 * and uses window.STGTK_MinutesFormatter for parsing, pairing, Needs Date review,
 * meeting labels, and per-year/flat HTML generation.
 */
(function (window, document) {
	'use strict';

	function getDedupeKey(item) {
		if (item && item.id) {
			return 'id:' + String(item.id);
		}
		return 'url:' + String(item && item.url ? item.url : '');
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
		var labelA = String(a.label || '').trim().replace(/\s+/g, ' ').toLowerCase();
		var labelB = String(b.label || '').trim().replace(/\s+/g, ' ').toLowerCase();
		if (labelA !== labelB) {
			return labelA < labelB ? -1 : 1;
		}
		var typeA = a.type === 'Agenda' ? 1 : 0;
		var typeB = b.type === 'Agenda' ? 1 : 0;
		if (typeA !== typeB) {
			return typeA - typeB;
		}
		var fileA = String(a.filename || '').toLowerCase();
		var fileB = String(b.filename || '').toLowerCase();
		if (fileA !== fileB) {
			return fileA < fileB ? -1 : 1;
		}
		return 0;
	}

	function pluralize(count, singular, plural) {
		return count === 1 ? singular : plural;
	}

	function createTypeSelect(item, onChange) {
		var select = document.createElement('select');
		select.className = 'stgtk-formatter-type-select';
		select.setAttribute('aria-label', 'Document type for ' + (item.filename || 'file'));

		var optMinutes = document.createElement('option');
		optMinutes.value = 'Minutes';
		optMinutes.textContent = 'Minutes';
		select.appendChild(optMinutes);

		var optAgenda = document.createElement('option');
		optAgenda.value = 'Agenda';
		optAgenda.textContent = 'Agenda';
		select.appendChild(optAgenda);

		select.value = item.type === 'Agenda' ? 'Agenda' : 'Minutes';
		select.addEventListener('change', function () {
			onChange(select.value === 'Agenda' ? 'Agenda' : 'Minutes');
		});

		return select;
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
		input.addEventListener('change', function () {
			onChange(input.value);
		});

		return input;
	}

	function createDateInput(item, onChange, onValidInput) {
		var input = document.createElement('input');
		input.type = 'date';
		input.className = 'stgtk-formatter-date-input';
		input.value = toIsoDate(item);
		input.setAttribute('aria-label', 'Date for ' + (item.filename || 'file'));

		if (typeof onValidInput === 'function') {
			input.addEventListener('input', function () {
				onValidInput(input.value);
			});
		}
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
			return;
		}

		if (!core) {
			var missingMsg = document.createElement('p');
			missingMsg.className = 'stgtk-modal-status stgtk-is-error';
			missingMsg.textContent = 'Minutes Formatter core script is not loaded.';
			container.appendChild(missingMsg);
			return;
		}

		var items = [];
		var itemKeys = Object.create(null);
		var expandedYears = Object.create(null);
		var yearRefs = Object.create(null);
		var allPreviewOpen = null;
		var lastSortSignature = '';

		/* Intro */
		var intro = document.createElement('p');
		intro.className = 'stgtk-panel-intro';
		intro.textContent = 'Upload or select Minutes and Agenda files to detect dates, fix missing dates, add optional meeting labels, and copy accessible HTML by year or all at once.';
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
		emptyState.className = 'stgtk-fallback-empty stgtk-formatter-empty';
		emptyState.textContent = 'No files selected yet.';
		container.appendChild(emptyState);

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

		/* Flat Copy All HTML preview (collapsible) */
		var allPreviewDetails = document.createElement('details');
		allPreviewDetails.className = 'stgtk-formatter-all-preview';
		allPreviewDetails.hidden = true;

		var allPreviewSummary = document.createElement('summary');
		allPreviewSummary.className = 'stgtk-formatter-all-preview-summary';
		allPreviewSummary.textContent = 'All HTML preview (flat)';
		allPreviewDetails.appendChild(allPreviewSummary);

		var allPreviewOutput = document.createElement('textarea');
		allPreviewOutput.id = 'stgtk-formatter-html-output';
		allPreviewOutput.className = 'stgtk-quick-url-output';
		allPreviewOutput.readOnly = true;
		allPreviewDetails.appendChild(allPreviewOutput);

		allPreviewDetails.addEventListener('toggle', function () {
			allPreviewOpen = allPreviewDetails.open;
		});

		container.appendChild(allPreviewDetails);

		function getSortSignature() {
			var entries = core.pairAndSortEntries(items);
			var parts = [];
			for (var i = 0; i < entries.length; i++) {
				var entry = entries[i];
				parts.push([
					entry.year,
					entry.month,
					entry.day,
					entry.minutes ? getDedupeKey(entry.minutes) : '',
					entry.agenda ? getDedupeKey(entry.agenda) : ''
				].join(':'));
			}
			return parts.join('|');
		}

		function replaceItem(currentItem, nextItem) {
			var idx = items.indexOf(currentItem);
			if (idx === -1) {
				return false;
			}
			items[idx] = nextItem;
			return true;
		}

		function removeItem(targetItem) {
			var idx = items.indexOf(targetItem);
			if (idx === -1) {
				return;
			}
			var removed = items.splice(idx, 1)[0];
			if (removed) {
				delete itemKeys[getDedupeKey(removed)];
			}
			render();
		}

		function updatePreviewsInPlace() {
			var partition = core.partitionItems(items);
			var groups = core.groupEntriesByYear(items);
			var groupMap = Object.create(null);
			for (var i = 0; i < groups.length; i++) {
				groupMap[groups[i].year] = groups[i];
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
				refs.previewOutput.value = group.html;
			}

			var flatHtml = core.formatMinutesHtml(items);
			allPreviewOutput.value = flatHtml;
			copyAllBtn.disabled = !flatHtml;

			if (partition.needsDate.length > 0 && partition.dated.length > 0) {
				missingWarnBadge.hidden = false;
				missingWarnBadge.textContent = partition.needsDate.length + ' ' + pluralize(partition.needsDate.length, 'file needs a date', 'files need dates');
			} else {
				missingWarnBadge.hidden = true;
				missingWarnBadge.textContent = '';
			}
		}

		function renderNeedsDateRow(item) {
			var currentItem = item;
			var row = document.createElement('li');
			row.className = 'stgtk-formatter-row stgtk-is-needs-date';

			var meta = document.createElement('div');
			meta.className = 'stgtk-formatter-meta';

			var filenameEl = document.createElement('span');
			filenameEl.className = 'stgtk-formatter-filename';
			filenameEl.textContent = currentItem.filename || currentItem.title || currentItem.url;
			meta.appendChild(filenameEl);

			var dateEl = document.createElement('span');
			dateEl.className = 'stgtk-formatter-date stgtk-is-missing';
			dateEl.textContent = 'Missing date';
			meta.appendChild(dateEl);

			row.appendChild(meta);

			var controls = document.createElement('div');
			controls.className = 'stgtk-formatter-controls';

			var moved = false;
			function tryApplyDate(rawValue) {
				if (moved) {
					return;
				}
				var updated = core.applyManualDate(currentItem, rawValue);
				if (!updated.needsDate && replaceItem(currentItem, updated)) {
					moved = true;
					currentItem = updated;
					render();
				}
			}

			var dateInput = createDateInput(
				currentItem,
				tryApplyDate,
				tryApplyDate
			);
			controls.appendChild(dateInput);

			var typeSelect = createTypeSelect(currentItem, function (nextType) {
				var updated = core.updateItemMetadata(currentItem, { type: nextType });
				if (replaceItem(currentItem, updated)) {
					currentItem = updated;
				}
			});
			controls.appendChild(typeSelect);

			var labelInput = createLabelInput(
				currentItem,
				function (nextLabel) {
					var updated = core.updateItemMetadata(currentItem, { label: nextLabel });
					if (replaceItem(currentItem, updated)) {
						currentItem = updated;
					}
				},
				function (nextLabel) {
					var updated = core.updateItemMetadata(currentItem, { label: nextLabel });
					if (replaceItem(currentItem, updated)) {
						currentItem = updated;
					}
				}
			);
			controls.appendChild(labelInput);

			var removeBtn = document.createElement('button');
			removeBtn.type = 'button';
			removeBtn.className = 'stgtk-btn stgtk-btn-secondary stgtk-formatter-remove-btn';
			removeBtn.textContent = 'Skip / Remove';
			removeBtn.setAttribute('aria-label', 'Skip or remove ' + (currentItem.filename || 'file'));
			removeBtn.addEventListener('click', function () {
				removeItem(currentItem);
			});
			controls.appendChild(removeBtn);

			row.appendChild(controls);
			return row;
		}

		function renderDatedRow(item) {
			var currentItem = item;
			var row = document.createElement('li');
			row.className = 'stgtk-formatter-row';

			var meta = document.createElement('div');
			meta.className = 'stgtk-formatter-meta';

			var filenameEl = document.createElement('span');
			filenameEl.className = 'stgtk-formatter-filename';
			filenameEl.textContent = currentItem.filename || currentItem.title || currentItem.url;
			meta.appendChild(filenameEl);

			var dateEl = document.createElement('span');
			dateEl.className = 'stgtk-formatter-date';
			dateEl.textContent = core.formatFullDate(currentItem.year, currentItem.month, currentItem.day, currentItem.label);
			meta.appendChild(dateEl);

			row.appendChild(meta);

			var controls = document.createElement('div');
			controls.className = 'stgtk-formatter-controls';

			var dateInput = createDateInput(currentItem, function (rawValue) {
				var updated = core.updateItemMetadata(currentItem, { date: rawValue });
				if (replaceItem(currentItem, updated)) {
					currentItem = updated;
					render();
				}
			});
			controls.appendChild(dateInput);

			var typeSelect = createTypeSelect(currentItem, function (nextType) {
				var updated = core.updateItemMetadata(currentItem, { type: nextType });
				if (replaceItem(currentItem, updated)) {
					currentItem = updated;
					render();
				}
			});
			controls.appendChild(typeSelect);

			var labelInput = createLabelInput(
				currentItem,
				function (nextLabel) {
					var updated = core.updateItemMetadata(currentItem, { label: nextLabel });
					if (replaceItem(currentItem, updated)) {
						currentItem = updated;
						dateEl.textContent = core.formatFullDate(currentItem.year, currentItem.month, currentItem.day, currentItem.label);
						updatePreviewsInPlace();
					}
				},
				function (nextLabel) {
					var updated = core.updateItemMetadata(currentItem, { label: nextLabel });
					if (replaceItem(currentItem, updated)) {
						currentItem = updated;
						dateEl.textContent = core.formatFullDate(currentItem.year, currentItem.month, currentItem.day, currentItem.label);
						updatePreviewsInPlace();
						if (getSortSignature() !== lastSortSignature) {
							window.setTimeout(render, 0);
						}
					}
				}
			);
			controls.appendChild(labelInput);

			var removeBtn = document.createElement('button');
			removeBtn.type = 'button';
			removeBtn.className = 'stgtk-btn stgtk-btn-secondary stgtk-formatter-remove-btn';
			removeBtn.textContent = 'Remove';
			removeBtn.setAttribute('aria-label', 'Remove ' + (currentItem.filename || 'file'));
			removeBtn.addEventListener('click', function () {
				removeItem(currentItem);
			});
			controls.appendChild(removeBtn);

			row.appendChild(controls);
			return row;
		}

		function copyHtmlWithFeedback(html, message, fallbackTextarea) {
			if (!html || typeof copyText !== 'function') {
				return;
			}
			copyText(html, message).then(function (copied) {
				if (!copied && fallbackTextarea) {
					if (fallbackTextarea.closest) {
						var details = fallbackTextarea.closest('details');
						if (details) {
							details.open = true;
						}
					}
					fallbackTextarea.focus();
					fallbackTextarea.select();
				}
			});
		}

		function render() {
			while (needsDateList.firstChild) {
				needsDateList.removeChild(needsDateList.firstChild);
			}
			while (yearsContainer.firstChild) {
				yearsContainer.removeChild(yearsContainer.firstChild);
			}
			yearRefs = Object.create(null);

			var partition = core.partitionItems(items);
			var needsDateItems = partition.needsDate;
			var datedItems = partition.dated;
			var groups = core.groupEntriesByYear(datedItems);
			var flatHtml = core.formatMinutesHtml(datedItems);
			lastSortSignature = getSortSignature();

			clearBtn.disabled = items.length === 0;
			copyAllBtn.disabled = !flatHtml;

			if (items.length === 0) {
				emptyState.hidden = false;
				needsDateSection.hidden = true;
				yearsContainer.hidden = true;
				allPreviewDetails.hidden = true;
				missingWarnBadge.hidden = true;
				allPreviewOutput.value = '';
				return;
			}

			emptyState.hidden = true;

			if (needsDateItems.length > 0) {
				needsDateSection.hidden = false;
				needsDateHeading.textContent = 'Needs Date (' + needsDateItems.length + ')';
				needsDateBanner.textContent = needsDateItems.length + ' ' + pluralize(needsDateItems.length, 'file needs', 'files need') + ' a date before copying a complete list.';

				for (var n = 0; n < needsDateItems.length; n++) {
					needsDateList.appendChild(renderNeedsDateRow(needsDateItems[n]));
				}
			} else {
				needsDateSection.hidden = true;
			}

			if (needsDateItems.length > 0 && datedItems.length > 0) {
				missingWarnBadge.hidden = false;
				missingWarnBadge.textContent = needsDateItems.length + ' ' + pluralize(needsDateItems.length, 'file needs a date', 'files need dates');
			} else {
				missingWarnBadge.hidden = true;
				missingWarnBadge.textContent = '';
			}

			var itemsByYear = Object.create(null);
			for (var d = 0; d < datedItems.length; d++) {
				var datedItem = datedItems[d];
				if (!itemsByYear[datedItem.year]) {
					itemsByYear[datedItem.year] = [];
				}
				itemsByYear[datedItem.year].push(datedItem);
			}

			if (groups.length > 0) {
				yearsContainer.hidden = false;

				for (var g = 0; g < groups.length; g++) {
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
						var yearSourceItems = (itemsByYear[group.year] || []).slice().sort(compareDatedItems);
						for (var r = 0; r < yearSourceItems.length; r++) {
							yearList.appendChild(renderDatedRow(yearSourceItems[r]));
						}
						card.appendChild(yearList);

						var previewDetails = document.createElement('details');
						previewDetails.className = 'stgtk-year-preview';
						previewDetails.open = Boolean(expandedYears[group.year]);
						previewDetails.addEventListener('toggle', function () {
							expandedYears[group.year] = previewDetails.open;
						});

						var previewSummary = document.createElement('summary');
						previewSummary.className = 'stgtk-year-preview-summary';
						previewSummary.textContent = 'Preview ' + group.year + ' HTML';
						previewDetails.appendChild(previewSummary);

						var previewOutput = document.createElement('textarea');
						previewOutput.className = 'stgtk-quick-url-output stgtk-year-preview-output';
						previewOutput.readOnly = true;
						previewOutput.value = group.html;
						previewDetails.appendChild(previewOutput);

						card.appendChild(previewDetails);

						copyYearBtn.addEventListener('click', function () {
							var latestGroups = core.groupEntriesByYear(items);
							var currentGroup = null;
							for (var i = 0; i < latestGroups.length; i++) {
								if (latestGroups[i].year === group.year) {
									currentGroup = latestGroups[i];
									break;
								}
							}
							if (!currentGroup || !currentGroup.html) {
								return;
							}
							var message = 'Copied ' + currentGroup.entryCount + ' ' + currentGroup.year + ' minutes ' + pluralize(currentGroup.entryCount, 'entry', 'entries');
							copyHtmlWithFeedback(currentGroup.html, message, previewOutput);
						});

						yearRefs[group.year] = {
							countEl: countEl,
							copyBtn: copyYearBtn,
							previewOutput: previewOutput
						};

						yearsContainer.appendChild(card);
					}(groups[g]));
				}

				allPreviewDetails.hidden = false;
				allPreviewOutput.value = flatHtml;
				allPreviewDetails.open = allPreviewOpen === null ? groups.length === 1 : allPreviewOpen;
			} else {
				yearsContainer.hidden = true;
				allPreviewDetails.hidden = true;
				allPreviewOutput.value = '';
			}
		}

		pickBtn.addEventListener('click', function () {
			if (typeof openMediaPicker !== 'function') {
				return;
			}
			openMediaPicker(function (selected) {
				if (!Array.isArray(selected) || selected.length === 0) {
					return;
				}
				var added = 0;
				for (var i = 0; i < selected.length; i++) {
					var parsed = core.parseAttachment(selected[i]);
					var key = getDedupeKey(parsed);
					if (itemKeys[key]) {
						continue;
					}
					itemKeys[key] = true;
					items.push(parsed);
					added += 1;
				}
				render();
				if (added > 0 && typeof showToast === 'function') {
					showToast(added === 1 ? 'Added 1 file.' : 'Added ' + added + ' files.');
				}
			});
		});

		clearBtn.addEventListener('click', function () {
			items = [];
			itemKeys = Object.create(null);
			expandedYears = Object.create(null);
			allPreviewOpen = null;
			render();
		});

		copyAllBtn.addEventListener('click', function () {
			var partition = core.partitionItems(items);
			var html = core.formatMinutesHtml(partition.dated);
			if (!html) {
				return;
			}
			var toastMsg = 'Formatted minutes HTML copied to clipboard';
			if (partition.needsDate.length > 0) {
				toastMsg = 'Copied HTML — note: ' + partition.needsDate.length + ' ' + pluralize(partition.needsDate.length, 'item still needs a date', 'items still need dates');
			}
			copyHtmlWithFeedback(html, toastMsg, allPreviewOutput);
		});

		render();
	}

	if (window.STGTK_MinutesModal && typeof window.STGTK_MinutesModal.registerFormatter === 'function') {
		window.STGTK_MinutesModal.registerFormatter(mountFormatter);
	}
}(window, document));
