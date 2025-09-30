const MENU_IDS = {
	uuid: "tg_insert_uuid",
	unixtime: "tg_insert_unixtime",
	snippetPrefix: "tg_snippet_"
};

function generateUuidV4() {
	// RFC4122 version 4 UUID
	return ("xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx").replace(/[xy]/g, c => {
		const r = crypto.getRandomValues(new Uint8Array(1))[0] & 15;
		const v = c === "x" ? r : (r & 0x3) | 0x8;
		return v.toString(16);
	});
}

function getUnixTimeSeconds() {
	return Math.floor(Date.now() / 1000).toString();
}

function formatMenuTitle(snippet) {
	const name = snippet.name && snippet.name.trim() ? snippet.name.trim() : null;
	const value = String(snippet.value ?? "");
	const shortValue = value.length > 60 ? value.slice(0, 57) + "…" : value;
	return name ? `Вставить: ${name} (${shortValue})` : `Вставить: ${shortValue}`;
}

async function rebuildContextMenus() {
	chrome.contextMenus.removeAll(() => {
		chrome.contextMenus.create({
			id: MENU_IDS.uuid,
			title: "Вставить UUID (v4)",
			contexts: ["editable"]
		});
		chrome.contextMenus.create({
			id: MENU_IDS.unixtime,
			title: "Вставить Unix time (сек)",
			contexts: ["editable"]
		});

		chrome.storage.sync.get({ snippets: [] }, ({ snippets }) => {
			(snippets || []).forEach((snippet, index) => {
				const id = MENU_IDS.snippetPrefix + index;
				chrome.contextMenus.create({
					id,
					title: formatMenuTitle(snippet),
					contexts: ["editable"]
				});
			});
		});
	});
}

async function insertIntoActiveElement(tabId, text) {
	if (!tabId) return;
	try {
		await chrome.scripting.executeScript({
			target: { tabId },
			world: "MAIN",
			func: (insertion) => {
				const active = document.activeElement;
				if (!active) return;
				const isInputLike = (el) => {
					return (
						el instanceof HTMLInputElement ||
						el instanceof HTMLTextAreaElement ||
						el.isContentEditable
					);
				};
				if (!isInputLike(active)) return;

				const insertText = (el, value) => {
					if (el.isContentEditable) {
						// Insert at caret for contentEditable
						const sel = window.getSelection();
						if (!sel || sel.rangeCount === 0) {
							el.append(document.createTextNode(value));
						} else {
							const range = sel.getRangeAt(0);
							range.deleteContents();
							range.insertNode(document.createTextNode(value));
							// Move caret to end of inserted text
							sel.collapseToEnd();
						}
						el.dispatchEvent(new InputEvent("input", { bubbles: true }));
						return;
					}

					const start = el.selectionStart ?? el.value.length;
					const end = el.selectionEnd ?? el.value.length;
					const before = el.value.slice(0, start);
					const after = el.value.slice(end);
					el.value = before + value + after;
					const newPos = (before + value).length;
					el.setSelectionRange(newPos, newPos);
					el.dispatchEvent(new Event("change", { bubbles: true }));
					el.dispatchEvent(new InputEvent("input", { bubbles: true }));
				};

				insertText(active, insertion);
			},
			args: [text]
		});
	} catch (e) {
		console.error("Insert script failed", e);
	}
}

chrome.runtime.onInstalled.addListener(() => {
	rebuildContextMenus();
});

chrome.storage.onChanged.addListener((changes, area) => {
	if (area === "sync" && changes.snippets) {
		rebuildContextMenus();
	}
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
	if (!tab || !tab.id) return;
	const { menuItemId } = info;
	if (menuItemId === MENU_IDS.uuid) {
		await insertIntoActiveElement(tab.id, generateUuidV4());
		return;
	}
	if (menuItemId === MENU_IDS.unixtime) {
		await insertIntoActiveElement(tab.id, getUnixTimeSeconds());
		return;
	}
	if (typeof menuItemId === "string" && menuItemId.startsWith(MENU_IDS.snippetPrefix)) {
		const index = Number(menuItemId.replace(MENU_IDS.snippetPrefix, ""));
		chrome.storage.sync.get({ snippets: [] }, async ({ snippets }) => {
			const snippet = (snippets || [])[index];
			if (snippet && snippet.value) {
				await insertIntoActiveElement(tab.id, snippet.value);
			}
		});
	}
});


