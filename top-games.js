import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import { bindNostalgiaToggle } from "./nostalgia.js";

const status = document.querySelector("#longest-status");
const yearFilter = document.querySelector("#year-filter");
const tableBody = document.querySelector("#longest-games-list");
const summary = document.querySelector("#longest-summary");
const count = document.querySelector("#longest-count");

let games = [];
let shortestFirst = false;

function addStyles() {
  const style = document.createElement("style");

  style.textContent = `
    :root {
      --longest-accent: #00FFFF;
    }

    body.nostalgia-mode {
      --longest-accent: #FFFD61;
    }

    body.nostalgia-mode .intro,
    body.nostalgia-mode .longest-game-filter,
    body.nostalgia-mode #longest-status,
    body.nostalgia-mode #longest-summary,
    body.nostalgia-mode #longest-count,
    body.nostalgia-mode #longest-games-list td {
      color: #634194;
    }

    body.nostalgia-mode .table-wrap thead th:not(:nth-child(3)) {
      color: #7F7F7F;
    }

    #hours-sort {
      color: var(--longest-accent);
      background: transparent;
      border: 0;
      font: inherit;
      cursor: pointer;
    }

    #hours-sort:hover,
    #hours-sort:focus-visible {
      color: var(--longest-accent);
      text-decoration: underline;
    }
  `;

  document.head.append(style);
}

function addHoursSortButton() {
  const table = tableBody.closest("table");
  const hoursHeader =
    table?.querySelector("thead th:nth-child(3)") ??
    table?.querySelector("th:nth-child(3)");

  if (!hoursHeader) {
    console.error("Could not find the Main story hours table header.");
    return null;
  }

  const button = document.createElement("button");
  button.id = "hours-sort";
  button.type = "button";
  button.addEventListener("click", () => {
    shortestFirst = !shortestFirst;
    render();
  });

  hoursHeader.replaceChildren(button);
  return button;
}

const hoursSortButton = addHoursSortButton();

function render() {
  const selectedYear = yearFilter.value;

  const filtered = games
    .filter((game) =>
      selectedYear === "all" || String(game.year) === selectedYear
    )
    .sort((a, b) =>
      shortestFirst
        ? d3.ascending(a.hours, b.hours) || d3.ascending(a.title, b.title)
        : d3.descending(a.hours, b.hours) || d3.ascending(a.title, b.title)
    );

  tableBody.replaceChildren(
    ...filtered.map((game) => {
      const row = document.createElement("tr");

      for (const value of [
        game.title,
        game.year,
        game.hours.toFixed(1),
        game.source
      ]) {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.append(cell);
      }

      return row;
    })
  );

  count.textContent = `Showing ${filtered.length.toLocaleString()} games`;

  if (filtered.length) {
    const longest = filtered.reduce((best, game) =>
      game.hours > best.hours ? game : best
    );

    summary.textContent = selectedYear === "all"
      ? `Longest overall: ${longest.title} (${longest.year}), ${longest.hours.toFixed(1)} hours.`
      : `Longest in ${selectedYear}: ${longest.title}, ${longest.hours.toFixed(1)} hours.`;
  } else {
    summary.textContent =
      "No games with a recorded main-story length were found for this year.";

    const row = document.createElement("tr");
    const cell = document.createElement("td");

    cell.colSpan = 4;
    cell.className = "empty";
    cell.textContent = "No qualifying games for this year.";
    row.append(cell);
    tableBody.append(row);
  }

  if (hoursSortButton) {
    hoursSortButton.textContent = shortestFirst
      ? "Main story hours ↑"
      : "Main story hours ↓";

    hoursSortButton.setAttribute(
      "aria-label",
      shortestFirst
        ? "Sorted shortest to longest; click to sort longest to shortest"
        : "Sorted longest to shortest; click to sort shortest to longest"
    );
  }
}

addStyles();

try {
  const hltbRows = await d3.csv(
    new URL("./data/hltb_dataset.csv", import.meta.url)
  );

  games = hltbRows
    .filter((row) => row.type === "game")
    .map((row) => ({
      title: row.name || "Untitled",
      year: Number(row.release_year),
      hours: Number(row.main_story),
      source: "HowLongToBeat"
    }))
    .filter((game) =>
      game.year >= 2000 &&
      game.year <= 2008 &&
      Number.isFinite(game.hours) &&
      game.hours > 0
    );

  yearFilter.addEventListener("change", render);

  render();
  bindNostalgiaToggle(() => {});
  status.textContent = "HowLongToBeat data loaded.";
} catch (error) {
  console.error(error);
  status.textContent =
    "Could not load the HowLongToBeat dataset. Check data/hltb_dataset.csv, then open the site through a local web server.";
  status.classList.add("error");
}