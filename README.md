# DayList

A calm, focused to-do app built with **HTML, CSS and vanilla JavaScript**: no framework, no build step, no dependencies. Add tasks, tick them off, search and filter, and switch between a light and a dark theme.

> *Small steps, meaningful progress.*

## Screenshots

| Light theme | Dark theme |
| --- | --- |
| ![DayList in light mode](screenshots/light-mode.png) | ![DayList in dark mode](screenshots/dark-mode.png) |

| New task form (light) | New task form (dark) |
| --- | --- |
| ![Create a task, light mode](screenshots/light-form.png) | ![Create a task, dark mode](screenshots/dark-form.png) |

## Features

**Tasks**
- Add, edit, complete and delete tasks (title + optional description)
- Filter by **All / Active / Completed** and search by title or description
- Progress bar with a live "% done" indicator
- "Clear completed" in one click
- Tasks are saved automatically in your browser (`localStorage`), so they are still there after a refresh

**Interface**
- **Light and dark theme**, remembered between visits (follows your system setting on the first visit)
- **Pro navigation bar**: sticky header, animated sliding indicator, a badge showing how many tasks are left, and a quick "New task" button that appears when you scroll
- **Focus view**: shows only the tasks you still have to do
- **Toast notifications** (success, error, warning, info) with auto-dismiss, a progress timer and an **Undo** button after deleting
- **Confirmation dialogs** instead of the browser's default `confirm()`
- Form validation with inline error messages and a character counter
- Responsive layout: on phones the navigation becomes a bottom tab bar
- Respects `prefers-reduced-motion` and uses accessible markup (ARIA labels, keyboard focus, live regions)

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `N` | Create a new task |
| `/` | Focus the search box |
| `Esc` | Close the task form or a dialog |
| `Ctrl` / `Cmd` + `Enter` | Save the task from the form |

## Getting started

No installation is needed.

1. Download or clone the project.
2. Open `index.html` in your browser (double-click it), or use the **Live Server** extension in VS Code.

> The Google Fonts (DM Sans and Manrope) need an internet connection. Offline, the app still works with a default font.

## Project structure

```
DayList/
├── index.html   # Page structure (header, task form, list, dialog, toast area)
├── style.css    # Styles, design tokens and light/dark themes
├── main.js      # App logic: tasks, filters, theme, toasts, dialogs, navigation
├── screenshots/ # Images used in this README
└── README.md
```

## How it works

- **State**: all tasks live in one array in `main.js`. Every change calls `saveTasks()` and then `render()` to redraw the list.
- **Storage keys**: `daylist-tasks` (tasks) and `daylist-theme` (`light` or `dark`). Data from the older `taskflow-*` keys is picked up automatically.
- **Theming**: colors are CSS variables defined in `:root` and overridden under `[data-theme="dark"]`. A small script in the `<head>` applies the saved theme before the page is drawn, so there is no flash on load.
- **Safety**: task text is always inserted with `textContent`, never as HTML.

## Customizing

- **Colors and spacing**: edit the variables at the top of `style.css` (the `:root` block for light, `[data-theme="dark"]` for dark).
- **Starter tasks**: change the `starterTasks()` function in `main.js`.
- **Notification duration**: the `duration` option of `toast({ ... })` (in milliseconds).

## Browser support

Any recent version of Chrome, Edge, Firefox or Safari.

## License

Released under the [MIT License](LICENSE).