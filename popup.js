function renderSnippets(snippets) {
	const list = document.getElementById("snippet-list");
	const empty = document.getElementById("empty");
	list.innerHTML = "";
	if (!snippets || snippets.length === 0) {
		empty.hidden = false;
		return;
	}
	empty.hidden = true;
	snippets.forEach((s, i) => {
		const li = document.createElement("li");
		li.setAttribute("draggable", "true");
		const title = document.createElement("div");
		title.textContent = s.name ? `${s.name} — ${s.value}` : s.value;

		const actions = document.createElement("div");
		actions.className = "row-actions";
		const up = document.createElement("button");
		up.textContent = "↑";
		up.disabled = i === 0;
		up.addEventListener("click", async () => {
			if (i === 0) return;
			const updated = [...snippets];
			[updated[i - 1], updated[i]] = [updated[i], updated[i - 1]];
			await chrome.storage.sync.set({ snippets: updated });
			loadSnippets();
		});
		const down = document.createElement("button");
		down.textContent = "↓";
		down.disabled = i === snippets.length - 1;
		down.addEventListener("click", async () => {
			if (i === snippets.length - 1) return;
			const updated = [...snippets];
			[updated[i], updated[i + 1]] = [updated[i + 1], updated[i]];
			await chrome.storage.sync.set({ snippets: updated });
			loadSnippets();
		});
		const del = document.createElement("button");
		del.textContent = "Удалить";
		del.className = "delete";
		del.addEventListener("click", async () => {
			const updated = [...snippets.slice(0, i), ...snippets.slice(i + 1)];
			await chrome.storage.sync.set({ snippets: updated });
			loadSnippets();
		});
		actions.appendChild(up);
		actions.appendChild(down);
		actions.appendChild(del);

		li.appendChild(title);
		li.appendChild(actions);
		list.appendChild(li);

		// Drag and drop handlers
		li.addEventListener("dragstart", (e) => {
			li.classList.add("dragging");
			e.dataTransfer.effectAllowed = "move";
			e.dataTransfer.setData("text/plain", String(i));
		});
		li.addEventListener("dragend", () => {
			li.classList.remove("dragging");
		});
	});

	// Handle drop on list container
	list.addEventListener("dragover", (e) => {
		e.preventDefault();
		const dragging = list.querySelector("li.dragging");
		if (!dragging) return;
		const afterElement = getDragAfterElement(list, e.clientY);
		if (afterElement == null) {
			list.appendChild(dragging);
		} else {
			list.insertBefore(dragging, afterElement);
		}
	});
	list.addEventListener("drop", async () => {
		// Compute new order from DOM
		const items = Array.from(list.querySelectorAll("li"));
		const newOrder = items.map((el) => {
			const text = el.firstChild.textContent;
			return text;
		});
		// Map back to snippets by matching text (name — value or value). If duplicates exist, fallback to index order.
		const makeKey = (s) => (s.name ? `${s.name} — ${s.value}` : s.value);
		const currentMap = new Map();
		snippets.forEach((s, idx) => {
			const key = makeKey(s);
			if (!currentMap.has(key)) currentMap.set(key, []);
			currentMap.get(key).push({ s, idx });
		});
		const reordered = [];
		newOrder.forEach((key) => {
			const arr = currentMap.get(key);
			if (arr && arr.length) {
				reordered.push(arr.shift().s);
			}
		});
		// Add any remaining (in case of duplicate keys or mismatch)
		currentMap.forEach((arr) => arr.forEach(({ s }) => reordered.push(s)));
		await chrome.storage.sync.set({ snippets: reordered });
		loadSnippets();
	});
}

function getDragAfterElement(container, y) {
	const draggableElements = [...container.querySelectorAll("li:not(.dragging)")];
	return draggableElements.reduce((closest, child) => {
		const box = child.getBoundingClientRect();
		const offset = y - box.top - box.height / 2;
		if (offset < 0 && offset > closest.offset) {
			return { offset, element: child };
		} else {
			return closest;
		}
	}, { offset: Number.NEGATIVE_INFINITY }).element;
}

async function loadSnippets() {
	chrome.storage.sync.get({ snippets: [] }, ({ snippets }) => {
		renderSnippets(snippets || []);
	});
}

document.addEventListener("DOMContentLoaded", () => {
	const form = document.getElementById("snippet-form");
	const nameInput = document.getElementById("snippet-name");
	const valueInput = document.getElementById("snippet-value");

	form.addEventListener("submit", async (e) => {
		e.preventDefault();
		const name = nameInput.value.trim();
		const value = valueInput.value.trim();
		if (!value) return;
		chrome.storage.sync.get({ snippets: [] }, async ({ snippets }) => {
			const updated = [
				...(snippets || []),
				{ name: name || undefined, value }
			];
			await chrome.storage.sync.set({ snippets: updated });
			nameInput.value = "";
			valueInput.value = "";
			loadSnippets();
		});
	});

	loadSnippets();
});


