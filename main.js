/* =========================================================
   DayList — tasks, themes, toasts & confirm dialogs
   ========================================================= */
/**
 * Persistence keys and motion preferences.
 * Legacy keys (taskflow-*) are read as a fallback so data from the
 * previous app name is migrated transparently.
 */
const storageKey = "daylist-tasks";
const legacyStorageKey = "taskflow-tasks"; // migrated automatically
const themeKey = "daylist-theme";
const legacyThemeKey = "taskflow-theme";
// User preference: when true, all JS-driven delays and animations collapse to 0ms.
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
// Promise-based delay that honors the reduced-motion preference (used to await CSS exit animations).
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, reduceMs(ms)));
// Returns 0 when reduced motion is requested, otherwise the given duration in milliseconds.
const reduceMs = (ms) => (reducedMotion.matches ? 0 : ms);
/* ---------- Helpers ---------- */
/**
 * Generates a unique task identifier.
 * Prefers the native crypto.randomUUID(); falls back to a timestamp + random string
 * for older browsers or non-secure contexts.
 */
function createId() {
    if (window.crypto?.randomUUID) return crypto.randomUUID();
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
/**
 * Safe wrapper around localStorage.getItem().
 * Returns null instead of throwing when storage is unavailable (e.g. private mode, blocked cookies).
 */
function readStorage(key) {
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
}
/* ---------- Data ---------- */
/**
 * Sample tasks shown on the first visit (or when stored data is unusable).
 * Creation dates are staggered so the date formatter can be demonstrated.
 */
function starterTasks() {
    return [
        {
            id: createId(),
            title: "Review this week’s priorities",
            description: "Choose the three outcomes that matter most.",
            completed: false,
            createdAt: new Date().toISOString(),
        },
        {
            id: createId(),
            title: "Send project update",
            description: "Share progress and next steps with the team.",
            completed: false,
            createdAt: new Date(Date.now() - 86400000).toISOString(),
        },
        {
            id: createId(),
            title: "Book dentist appointment",
            description: "",
            completed: true,
            createdAt: new Date(Date.now() - 172800000).toISOString(),
        },
    ];
}
/**
 * Loads tasks from localStorage and validates every entry.
 * - Falls back to the legacy storage key when the current one is empty.
 * - Discards malformed records and normalizes missing fields to safe defaults.
 * - Returns the starter tasks if nothing valid can be read.
 */
function loadTasks() {
    try {
        const raw = readStorage(storageKey) ?? readStorage(legacyStorageKey);
        const saved = JSON.parse(raw);
        if (!Array.isArray(saved)) return starterTasks();
        return saved
            .filter((task) => task && typeof task.id === "string" && typeof task.title === "string")
            .map((task) => ({
                id: task.id,
                title: task.title,
                description: typeof task.description === "string" ? task.description : "",
                completed: Boolean(task.completed),
                createdAt: task.createdAt || new Date().toISOString(),
            }));
    } catch {
        return starterTasks();
    }
}
/**
 * Single source of truth for the UI.
 * Any change to this object must be followed by saveTasks() (if tasks changed) and render().
 */
const state = {
    tasks: loadTasks(),
    filter: "all",
    search: "",
    flash: null, // { id, type: "new" | "checked" } — one-shot animation hint
};
// Cached DOM references, queried once at startup to avoid repeated lookups during render().
const elements = {
    formWrap: document.querySelector("#task-form-wrap"),
    form: document.querySelector("#task-form"),
    formTitle: document.querySelector("#form-title"),
    editId: document.querySelector("#edit-id"),
    titleInput: document.querySelector("#task-title"),
    titleError: document.querySelector("#title-error"),
    titleCount: document.querySelector("#title-count"),
    descriptionInput: document.querySelector("#task-description"),
    submitButton: document.querySelector("#submit-task-button"),
    showFormButton: document.querySelector("#show-form-button"),
    closeFormButton: document.querySelector("#close-form-button"),
    cancelFormButton: document.querySelector("#cancel-form-button"),
    emptyAddButton: document.querySelector("#empty-add-button"),
    list: document.querySelector("#task-list"),
    template: document.querySelector("#task-template"),
    searchInput: document.querySelector("#search-input"),
    filterButtons: [...document.querySelectorAll(".filter-button")],
    navLinks: [...document.querySelectorAll(".nav-link")],
    nav: document.querySelector(".main-nav"),
    navBadge: document.querySelector("#nav-badge"),
    header: document.querySelector("#site-header"),
    headerAdd: document.querySelector("#header-add-button"),
    taskCount: document.querySelector("#task-count"),
    allCount: document.querySelector("#all-count"),
    activeCount: document.querySelector("#active-count"),
    completedCount: document.querySelector("#completed-count"),
    listHeading: document.querySelector("#list-heading"),
    listSummary: document.querySelector("#list-summary"),
    progress: document.querySelector("#progress"),
    progressBar: document.querySelector("#progress-bar"),
    progressLabel: document.querySelector("#progress-label"),
    clearCompleted: document.querySelector("#clear-completed-button"),
    emptyState: document.querySelector("#empty-state"),
    emptyTitle: document.querySelector("#empty-title"),
    emptyCopy: document.querySelector("#empty-copy"),
    themeToggle: document.querySelector(".theme-toggle"),
    workspace: document.querySelector("#focus"),
    toastRegion: document.querySelector("#toast-region"),
    dialog: document.querySelector("#confirm-dialog"),
    dialogIcon: document.querySelector("#dialog-icon"),
    dialogTitle: document.querySelector("#dialog-title"),
    dialogMessage: document.querySelector("#dialog-message"),
    dialogConfirm: document.querySelector("#dialog-confirm"),
};
// Ensures the storage-failure toast is displayed only once until a save succeeds again.
let saveErrorShown = false;
/**
 * Persists the current task list to localStorage.
 * On failure (quota exceeded or storage blocked) the user is warned once, and the app
 * keeps working in memory for the rest of the session.
 */
function saveTasks() {
    try {
        localStorage.setItem(storageKey, JSON.stringify(state.tasks));
        saveErrorShown = false;
    } catch {
        if (!saveErrorShown) {
            saveErrorShown = true;
            toast({
                type: "error",
                title: "Couldn’t save your tasks",
                message: "Your browser blocked storage. Changes will be lost when you close this tab.",
                duration: 7000,
            });
        }
    }
}
/* =========================================================
   Toast notifications
   ========================================================= */
// Static, trusted SVG markup per toast type (never built from user input, so innerHTML is safe here).
const TOAST_ICONS = {
    success:
        '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="m8.4 12.3 2.6 2.6 4.6-5.2"/></svg>',
    error:
        '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="m9.2 9.2 5.6 5.6M14.8 9.2l-5.6 5.6"/></svg>',
    warning:
        '<svg viewBox="0 0 24 24"><path d="M12 4 3.4 19h17.2L12 4Z"/><path d="M12 10v4M12 16.6v.1"/></svg>',
    info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.9v.1"/></svg>',
};
// Maximum number of toasts visible at the same time.
const MAX_TOASTS = 4;
/**
 * toast({ type, title, message, duration, action: { label, onClick } })
 * type: "success" | "error" | "warning" | "info"
 */
function toast({ type = "info", title, message = "", duration = 4200, action = null }) {
    // Enforce the stack limit by dismissing the oldest visible toast.
    // Keep the stack tidy: drop the oldest when we hit the cap
    const live = [...elements.toastRegion.querySelectorAll(".toast:not(.leaving)")];
    if (live.length >= MAX_TOASTS) live[live.length - 1].dismiss?.();
    // Build the toast container; errors and warnings use role="alert" so screen readers announce them immediately.
    const el = document.createElement("div");
    el.className = `toast toast-${type}`;
    el.setAttribute("role", type === "error" || type === "warning" ? "alert" : "status");
    el.style.setProperty("--duration", `${duration}ms`);
    const icon = document.createElement("span");
    icon.className = "toast-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.innerHTML = TOAST_ICONS[type] ?? TOAST_ICONS.info;
    const body = document.createElement("div");
    body.className = "toast-body";
    const titleEl = document.createElement("p");
    titleEl.className = "toast-title";
    titleEl.textContent = title;
    body.append(titleEl);
    if (message) {
        const messageEl = document.createElement("p");
        messageEl.className = "toast-message";
        messageEl.textContent = message;
        body.append(messageEl);
    }
    const close = document.createElement("button");
    close.type = "button";
    close.className = "toast-close";
    close.setAttribute("aria-label", "Dismiss notification");
    close.innerHTML = '<svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg>';
    const bar = document.createElement("span");
    bar.className = "toast-progress";
    bar.setAttribute("aria-hidden", "true");
    // Auto-dismiss timer state. 'remaining' lets the countdown pause on hover/focus and resume where it stopped.
    let remaining = duration;
    let startedAt = Date.now();
    let timer;
    let closed = false;
    // Idempotent dismissal: plays the exit animation, then removes the element from the DOM.
    const dismiss = () => {
        if (closed) return;
        closed = true;
        clearTimeout(timer);
        el.classList.add("leaving");
        setTimeout(() => el.remove(), reduceMs(220) + 30);
    };
    el.dismiss = dismiss;
    // Starts (or resumes) the countdown and un-pauses the CSS progress bar.
    const start = () => {
        startedAt = Date.now();
        timer = setTimeout(dismiss, remaining);
        el.classList.remove("paused");
    };
    // Pauses the countdown and stores how much time is left.
    const pause = () => {
        clearTimeout(timer);
        remaining -= Date.now() - startedAt;
        el.classList.add("paused");
    };
    // Optional action button (e.g. "Undo"); it runs its callback and then closes the toast.
    if (action) {
        const actionButton = document.createElement("button");
        actionButton.type = "button";
        actionButton.className = "toast-action";
        actionButton.textContent = action.label;
        actionButton.addEventListener("click", () => {
            action.onClick?.();
            dismiss();
        });
        body.append(actionButton);
    }
    // Pause while the user is hovering or focusing inside the toast so it cannot vanish mid-interaction.
    close.addEventListener("click", dismiss);
    el.addEventListener("mouseenter", pause);
    el.addEventListener("mouseleave", () => !closed && start());
    el.addEventListener("focusin", pause);
    el.addEventListener("focusout", () => !closed && start());
    el.append(icon, body, close, bar);
    elements.toastRegion.prepend(el);
    start();
    // Return the dismiss function so callers can close the toast programmatically.
    return dismiss;
}
/* =========================================================
   Confirm dialog (replaces window.confirm)
   ========================================================= */
/**
 * Opens the modal confirmation dialog (replacement for window.confirm).
 * @param {Object} options
 * @param {string} options.title - Dialog heading.
 * @param {string} options.message - Explanatory text.
 * @param {string} [options.confirmText] - Label of the confirm button.
 * @param {"danger"|"warning"} [options.tone] - Visual style of the icon and button.
 * @returns {Promise<boolean>} Resolves to true if confirmed, false otherwise.
 */
function confirmDialog({
    title,
    message,
    confirmText = "Confirm",
    tone = "danger", // "danger" | "warning"
}) {
    const { dialog } = elements;
    elements.dialogTitle.textContent = title;
    elements.dialogMessage.textContent = message;
    elements.dialogConfirm.textContent = confirmText;
    elements.dialogConfirm.classList.toggle("warning", tone === "warning");
    elements.dialogIcon.classList.toggle("warning", tone === "warning");
    // Reset state left over from any previous use of the dialog.
    dialog.returnValue = "";
    dialog.classList.remove("closing");
    // Resolve once the dialog closes; listeners are removed to prevent leaks across calls.
    return new Promise((resolve) => {
        const finish = () => {
            dialog.removeEventListener("close", onClose);
            dialog.removeEventListener("click", onBackdrop);
            resolve(dialog.returnValue === "confirm");
        };
        const onClose = () => finish();
        const onBackdrop = (event) => {
            // Click on the backdrop (outside the dialog box) closes it
            if (event.target === dialog) closeDialog();
        };
        dialog.addEventListener("close", onClose);
        dialog.addEventListener("click", onBackdrop);
        dialog.showModal();
    });
}
/**
 * Closes the dialog with a short exit animation.
 * The close is delayed so the CSS "closing" state can play before the native close() call.
 */
function closeDialog(value = "") {
    const { dialog } = elements;
    dialog.returnValue = value;
    dialog.classList.add("closing");
    setTimeout(() => dialog.close(value), reduceMs(150));
}
// Animate the close for button presses too (Esc is handled below)
elements.dialog.addEventListener("submit", (event) => {
    event.preventDefault();
    closeDialog(event.submitter?.value ?? "cancel");
});
elements.dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeDialog("cancel");
});
/* =========================================================
   Rendering
   ========================================================= */
/**
 * Formats an ISO date as a friendly label: "Created today", "Created yesterday",
 * or "Created Mon D" for older tasks.
 */
function formatDate(dateString) {
    const date = new Date(dateString);
    const today = new Date();
    const yesterday = new Date(Date.now() - 86400000);
    if (date.toDateString() === today.toDateString()) return "Created today";
    if (date.toDateString() === yesterday.toDateString()) return "Created yesterday";
    return `Created ${new Intl.DateTimeFormat("en", {
        month: "short",
        day: "numeric",
    }).format(date)}`;
}
/**
 * Applies the active status filter and the (case-insensitive) search query
 * to the task list. Search matches both title and description.
 */
function getVisibleTasks() {
    const query = state.search.toLowerCase();
    return state.tasks.filter((task) => {
        const matchesFilter =
            state.filter === "all" ||
            (state.filter === "active" && !task.completed) ||
            (state.filter === "completed" && task.completed);
        const matchesSearch =
            task.title.toLowerCase().includes(query) || task.description.toLowerCase().includes(query);
        return matchesFilter && matchesSearch;
    });
}
/**
 * Redraws the whole interface from the current state:
 * counters, progress bar, task list, empty state and navigation.
 * Rebuilding the list is inexpensive for a personal to-do list, which keeps the code simple.
 */
function render() {
    const visibleTasks = getVisibleTasks();
    const total = state.tasks.length;
    const activeCount = state.tasks.filter((task) => !task.completed).length;
    const completedCount = total - activeCount;
    const percent = total ? Math.round((completedCount / total) * 100) : 0;
    const labels = { all: "All tasks", active: "Active tasks", completed: "Completed tasks" };
    elements.taskCount.textContent = activeCount;
    elements.allCount.textContent = total;
    elements.activeCount.textContent = activeCount;
    elements.completedCount.textContent = completedCount;
    elements.listHeading.textContent = labels[state.filter];
    elements.listSummary.textContent = `${visibleTasks.length} ${
        visibleTasks.length === 1 ? "task" : "tasks"
    }`;
    elements.progressLabel.textContent = total ? `${percent}% done` : "";
    elements.progress.setAttribute("aria-valuenow", String(percent));
    elements.progressBar.style.transform = `scaleX(${percent / 100})`;
    elements.clearCompleted.hidden = completedCount === 0;
    updateNavBadge(activeCount);
    // Rebuild the task list from the HTML <template>, filling in text via textContent (prevents HTML injection).
    elements.list.replaceChildren();
    visibleTasks.forEach((task) => {
        const item = elements.template.content.firstElementChild.cloneNode(true);
        const checkbox = item.querySelector(".task-check");
        const title = item.querySelector(".task-title");
        const description = item.querySelector(".task-description");
        const date = item.querySelector(".task-date span");
        item.dataset.id = task.id;
        item.classList.toggle("completed", task.completed);
        checkbox.checked = task.completed;
        checkbox.nextElementSibling.nextElementSibling.textContent = task.completed
            ? `Mark ${task.title} active`
            : `Mark ${task.title} complete`;
        title.textContent = task.title;
        description.textContent = task.description;
        date.textContent = formatDate(task.createdAt);
        item.querySelector(".edit-action").setAttribute("aria-label", `Edit ${task.title}`);
        item.querySelector(".delete-action").setAttribute("aria-label", `Delete ${task.title}`);
        // One-shot animation hint: highlight a newly added or just-checked task.
        if (state.flash?.id === task.id) {
            item.classList.add(state.flash.type === "new" ? "is-new" : "just-checked");
        }
        elements.list.append(item);
    });
    // Clear the hint so the animation does not replay on the next render.
    state.flash = null;
    // Empty state: pick a message that matches why the list is empty (search, filter, or no tasks at all).
    const isEmpty = visibleTasks.length === 0;
    elements.emptyState.hidden = !isEmpty;
    elements.list.hidden = isEmpty;
    elements.listSummary.hidden = isEmpty;
    if (state.search) {
        elements.emptyTitle.textContent = "No matching tasks";
        elements.emptyCopy.textContent = "Try a different search or clear your current filter.";
        elements.emptyAddButton.textContent = "Clear search";
    } else if (state.filter !== "all") {
        elements.emptyTitle.textContent =
            state.filter === "completed" ? "Nothing completed yet" : "All caught up";
        elements.emptyCopy.textContent =
            state.filter === "completed"
                ? "Completed tasks will collect here as you make progress."
                : "There are no active tasks. Enjoy the clear space.";
        elements.emptyAddButton.textContent = "View all tasks";
    } else {
        elements.emptyTitle.textContent = "Your day is wide open";
        elements.emptyCopy.textContent = "Add your first task and turn your plans into progress.";
        elements.emptyAddButton.textContent = "Create a task";
    }
    syncNav();
}
/* ---------- Filters & navigation ---------- */
// Updates the active filter, syncs the tab buttons (including ARIA state) and re-renders.
function setFilter(filter) {
    state.filter = filter;
    elements.filterButtons.forEach((button) => {
        const active = button.dataset.filter === filter;
        button.classList.toggle("active", active);
        button.setAttribute("aria-selected", String(active));
    });
    render();
}
// Previous badge value, used to trigger the "bump" animation only when the count actually changes.
let lastBadge = null;
// Updates the "tasks left" badge in the navigation and animates it on change.
function updateNavBadge(count) {
    const badge = elements.navBadge;
    badge.hidden = count === 0;
    badge.textContent = count;
    badge.setAttribute("aria-label", `${count} tasks left`);
    if (lastBadge !== null && lastBadge !== count && !reducedMotion.matches) {
        badge.classList.remove("bump");
        // Reading offsetWidth forces a reflow so the CSS animation can restart.
        void badge.offsetWidth;
        badge.classList.add("bump");
    }
    lastBadge = count;
    requestAnimationFrame(updateNavIndicator); // badge changes the link width
}
/**
 * Positions the sliding indicator under the active navigation link via CSS custom properties.
 * The slide transition is enabled only after the first placement to avoid an initial jump.
 */
function updateNavIndicator() {
    const nav = elements.nav;
    const active = nav.querySelector(".nav-link.active");
    if (!active || !active.offsetWidth) return;
    nav.style.setProperty("--nav-x", `${active.offsetLeft}px`);
    nav.style.setProperty("--nav-w", `${active.offsetWidth}px`);
    if (!nav.classList.contains("ready")) {
        nav.classList.add("ready");
        // enable the slide animation only after the first placement
        requestAnimationFrame(() => requestAnimationFrame(() => nav.classList.add("animate")));
    }
}
// Keep the indicator aligned when the layout changes size (resize, font loading, badge width).
new ResizeObserver(updateNavIndicator).observe(elements.nav);
document.fonts?.ready.then(updateNavIndicator);
/* ---------- Header: scroll state + quick-add ---------- */
// Adds a "scrolled" style (e.g. shadow) to the sticky header once the page is scrolled.
function onScroll() {
    elements.header.classList.toggle("scrolled", window.scrollY > 8);
}
window.addEventListener("scroll", onScroll, { passive: true });
onScroll();
// Quick-add button in the header: visible only after the main "Add task" button has scrolled above the viewport.
// 'inert' removes it from the tab order and accessibility tree while hidden.
// Show the header's "New task" button once the main Add button scrolls out of view
new IntersectionObserver(
    ([entry]) => {
        const show = !entry.isIntersecting && entry.boundingClientRect.top < 0;
        elements.headerAdd.classList.toggle("visible", show);
        elements.headerAdd.inert = !show;
    },
    { rootMargin: "-72px 0px 0px 0px" },
).observe(elements.showFormButton);
elements.headerAdd.addEventListener("click", () => openForm());
// Highlights the navigation link that corresponds to the current filter.
function syncNav() {
    // "Focus" = only what's still left to do
    const view = state.filter === "active" ? "focus" : "tasks";
    // Navigation links act as view switches (All / Focus) rather than real page navigation.
    elements.navLinks.forEach((link) => {
        const active = link.dataset.view === view;
        link.classList.toggle("active", active);
        if (active) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
    });
    updateNavIndicator();
}
elements.navLinks.forEach((link) => {
    link.addEventListener("click", (event) => {
        event.preventDefault();
        const focus = link.dataset.view === "focus";
        setFilter(focus ? "active" : "all");
        if (focus) {
            elements.workspace.scrollIntoView({
                behavior: reducedMotion.matches ? "auto" : "smooth",
                block: "start",
            });
        } else {
            window.scrollTo({
                top: 0,
                behavior: reducedMotion.matches ? "auto" : "smooth",
            });
        }
    });
});
elements.filterButtons.forEach((button) => {
    button.addEventListener("click", () => setFilter(button.dataset.filter));
});
elements.searchInput.addEventListener("input", (event) => {
    state.search = event.target.value.trim();
    render();
});
/* ---------- Form ---------- */
// Updates the title character counter and flags it when close to the maximum length.
function updateCharCount() {
    const length = elements.titleInput.value.length;
    const max = elements.titleInput.maxLength;
    elements.titleCount.textContent = `${length}/${max}`;
    elements.titleCount.classList.toggle("near-limit", length >= max - 10);
}
// Shows or hides the title validation error and keeps aria-invalid in sync.
function setTitleError(visible) {
    elements.titleError.hidden = !visible;
    elements.titleInput.classList.toggle("invalid", visible);
    elements.titleInput.setAttribute("aria-invalid", String(visible));
}
/**
 * Opens the task form in "create" mode, or in "edit" mode when a task is provided.
 * Always starts from a clean form so stale values never leak between uses.
 */
function openForm(task = null) {
    elements.form.reset();
    setTitleError(false);
    elements.editId.value = task?.id ?? "";
    elements.formTitle.textContent = task ? "Edit task" : "Create a new task";
    elements.submitButton.textContent = task ? "Save changes" : "Add task";
    if (task) {
        elements.titleInput.value = task.title;
        elements.descriptionInput.value = task.description;
    }
    updateCharCount();
    elements.formWrap.hidden = false;
    elements.titleInput.focus();
    elements.formWrap.scrollIntoView({
        behavior: reducedMotion.matches ? "auto" : "smooth",
        block: "nearest",
    });
}
// Hides the form and resets it to a clean state.
function closeForm() {
    elements.formWrap.hidden = true;
    elements.form.reset();
    elements.editId.value = "";
    setTitleError(false);
}
elements.showFormButton.addEventListener("click", () => openForm());
elements.closeFormButton.addEventListener("click", closeForm);
elements.cancelFormButton.addEventListener("click", closeForm);
elements.titleInput.addEventListener("input", () => {
    updateCharCount();
    if (elements.titleInput.value.trim()) setTitleError(false);
});
// Form-level shortcuts: Esc cancels, Ctrl/Cmd + Enter submits.
elements.form.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
        event.stopPropagation();
        closeForm();
        elements.showFormButton.focus();
    }
    // Ctrl/Cmd + Enter submits from the description box
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        elements.form.requestSubmit();
    }
});
// The empty-state button is context-aware: clear search, reset the filter, or create a task.
elements.emptyAddButton.addEventListener("click", () => {
    if (state.search) {
        state.search = "";
        elements.searchInput.value = "";
        render();
    } else if (state.filter !== "all") {
        setFilter("all");
    } else {
        openForm();
    }
});
/**
 * Form submission handler for both creating and editing tasks.
 * Validates the title, updates state, persists, notifies the user and re-renders.
 */
elements.form.addEventListener("submit", (event) => {
    event.preventDefault();
    const title = elements.titleInput.value.trim();
    const description = elements.descriptionInput.value.trim();
    const editingId = elements.editId.value;
    if (!title) {
        setTitleError(true);
        // Restart the shake animation on repeated invalid submissions (class removal + reflow + re-add).
        // restart the shake animation on repeated attempts
        elements.titleInput.classList.remove("invalid");
        void elements.titleInput.offsetWidth;
        elements.titleInput.classList.add("invalid");
        elements.titleInput.focus();
        return;
    }
    // Edit mode: update the existing task, and only save/notify when something actually changed.
    if (editingId) {
        const task = state.tasks.find((item) => item.id === editingId);
        if (task) {
            const changed = task.title !== title || task.description !== description;
            task.title = title;
            task.description = description;
            if (changed) {
                saveTasks();
                toast({ type: "success", title: "Task updated", message: title });
            } else {
                toast({
                    type: "info",
                    title: "No changes made",
                    message: "Your task is already up to date.",
                });
            }
        }
    } else {
        const task = {
            id: createId(),
            title,
            description,
            completed: false,
            createdAt: new Date().toISOString(),
        };
        // Create mode: newest tasks appear first.
        state.tasks.unshift(task);
        state.flash = { id: task.id, type: "new" };
        saveTasks();
        // Ensure the new task is visible by resetting any filter or search that would hide it.
        // Make sure the new task is visible
        if (state.filter === "completed" || state.search) {
            state.filter = "all";
            state.search = "";
            elements.searchInput.value = "";
            elements.filterButtons.forEach((button) => {
                const active = button.dataset.filter === "all";
                button.classList.toggle("active", active);
                button.setAttribute("aria-selected", String(active));
            });
        }
        toast({ type: "success", title: "Task added", message: title });
    }
    closeForm();
    render();
});
/* ---------- Task actions ---------- */
/**
 * Re-inserts previously removed tasks at their original positions (Undo support).
 * Entries must be sorted by ascending index so earlier insertions do not shift later ones.
 */
function restoreTasks(removed) {
    // removed: [{ task, index }] sorted by index ascending
    removed.forEach(({ task, index }) => {
        state.tasks.splice(Math.min(index, state.tasks.length), 0, task);
    });
    saveTasks();
    render();
    toast({
        type: "success",
        title: removed.length > 1 ? "Tasks restored" : "Task restored",
        duration: 3000,
    });
}
/**
 * Deletes a task after user confirmation, with an exit animation and an Undo option.
 */
async function deleteTask(id) {
    const task = state.tasks.find((entry) => entry.id === id);
    if (!task) return;
    const confirmed = await confirmDialog({
        title: "Delete this task?",
        message: `“${task.title}” will be removed from your list.`,
        confirmText: "Delete",
    });
    if (!confirmed) return;
    const index = state.tasks.findIndex((entry) => entry.id === id);
    const row = elements.list.querySelector(`[data-id="${CSS.escape(id)}"]`);
    if (row) {
        row.classList.add("removing");
        await wait(220);
    }
    state.tasks = state.tasks.filter((entry) => entry.id !== id);
    saveTasks();
    render();
    toast({
        type: "error",
        title: "Task deleted",
        message: task.title,
        duration: 6000,
        action: { label: "Undo", onClick: () => restoreTasks([{ task, index }]) },
    });
}
/**
 * Removes all completed tasks after confirmation. Original indexes are captured first
 * so the Undo action can restore the exact previous order.
 */
async function clearCompleted() {
    const removed = state.tasks
        .map((task, index) => ({ task, index }))
        .filter(({ task }) => task.completed);
    if (!removed.length) return;
    const confirmed = await confirmDialog({
        title: `Clear ${removed.length} completed ${removed.length === 1 ? "task" : "tasks"}?`,
        message: "They’ll be removed from your list. You can undo right after.",
        confirmText: "Clear completed",
        tone: "warning",
    });
    if (!confirmed) return;
    state.tasks = state.tasks.filter((task) => !task.completed);
    saveTasks();
    render();
    toast({
        type: "warning",
        title: `${removed.length} completed ${removed.length === 1 ? "task" : "tasks"} cleared`,
        duration: 6000,
        action: { label: "Undo", onClick: () => restoreTasks(removed) },
    });
}
elements.clearCompleted.addEventListener("click", clearCompleted);
// Event delegation: a single listener handles every task checkbox (toggle complete / reopen).
elements.list.addEventListener("change", (event) => {
    const checkbox = event.target.closest(".task-check");
    if (!checkbox) return;
    const task = state.tasks.find((item) => item.id === checkbox.closest(".task-item").dataset.id);
    if (!task) return;
    task.completed = checkbox.checked;
    state.flash = { id: task.id, type: "checked" };
    saveTasks();
    render();
    const remaining = state.tasks.filter((item) => !item.completed).length;
    if (task.completed && remaining === 0) {
        toast({
            type: "success",
            title: "All caught up!",
            message: "Every task is done. Enjoy the clear space.",
            duration: 5000,
        });
    } else if (task.completed) {
        toast({
            type: "success",
            title: "Task completed",
            message: task.title,
            duration: 2600,
        });
    } else {
        toast({
            type: "info",
            title: "Task reopened",
            message: task.title,
            duration: 2600,
        });
    }
});
// Event delegation for the per-task Edit and Delete buttons.
elements.list.addEventListener("click", (event) => {
    const item = event.target.closest(".task-item");
    if (!item) return;
    const task = state.tasks.find((entry) => entry.id === item.dataset.id);
    if (event.target.closest(".edit-action") && task) openForm(task);
    if (event.target.closest(".delete-action") && task) deleteTask(task.id);
});
/* ---------- Keyboard shortcuts ---------- */
document.addEventListener("keydown", (event) => {
    // Ignore combinations with modifier keys so browser shortcuts keep working.
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (elements.dialog.open) return;
    const target = event.target;
    // Do not trigger shortcuts while the user is typing in a form control.
    const typing =
        target instanceof HTMLElement &&
        (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
    if (typing) return;
    if (event.key === "n" || event.key === "N") {
        event.preventDefault();
        openForm();
    } else if (event.key === "/") {
        event.preventDefault();
        elements.searchInput.focus();
    }
});
/* =========================================================
   Theme
   ========================================================= */
// Handle of the timer that removes the temporary "theme-animating" class.
let themeTimer;
/**
 * Applies a theme ("light" or "dark") to the document and updates the toggle's accessible label
 * and the browser UI color (meta theme-color). Optionally plays a brief transition.
 */
function setTheme(theme, { animate = false } = {}) {
    const root = document.documentElement;
    if (animate && !reducedMotion.matches) {
        root.classList.add("theme-animating");
        clearTimeout(themeTimer);
        themeTimer = setTimeout(() => root.classList.remove("theme-animating"), 420);
    }
    root.dataset.theme = theme;
    elements.themeToggle.setAttribute(
        "aria-label",
        theme === "dark" ? "Switch to light mode" : "Switch to dark mode",
    );
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#191a19" : "#f5f5f2");
}
// Initial theme: saved preference first, otherwise the operating-system setting.
const savedTheme = readStorage(themeKey) ?? readStorage(legacyThemeKey);
const systemDark = window.matchMedia("(prefers-color-scheme: dark)");
setTheme(savedTheme ?? (systemDark.matches ? "dark" : "light"));
// Follow the OS setting until the user picks a theme themselves
systemDark.addEventListener("change", (event) => {
    if (readStorage(themeKey) === null) {
        setTheme(event.matches ? "dark" : "light", { animate: true });
    }
});
// Manual toggle: apply the opposite theme and remember the choice.
elements.themeToggle.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    setTheme(next, { animate: true });
    try {
        localStorage.setItem(themeKey, next);
    } catch {
        /* storage unavailable — theme still applies for this session */
    }
});
// Initial render on page load.
render();