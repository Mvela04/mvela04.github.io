import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";

const status = document.querySelector("#status");
const search = document.querySelector("#search");
const yearSelect = document.querySelector("#year");
const minHours = document.querySelector("#min-hours");
const maxHours = document.querySelector("#max-hours");
const tableBody = document.querySelector("#games-list");
const count = document.querySelector("#results-count");

let games = [];
let sortKey = "title";
let sortDirection = 1;

const requestedYear = new URLSearchParams(location.search).get("year");
if (["2005", "2006", "2007", "2008"].includes(requestedYear)) {
  yearSelect.value = requestedYear;
}

function render() {
  const term = search.value.trim().toLowerCase();
  const min = minHours.value === "" ? -Infinity : Number(minHours.value);
  const max = maxHours.value === "" ? Infinity : Number(maxHours.value);
  const selectedYear = yearSelect.value;

  const filtered = games.filter((game) =>
    (selectedYear === "all" || String(game.year) === selectedYear) &&
    (game.title.toLowerCase().includes(term) || game.console.toLowerCase().includes(term)) &&
    game.hours >= min &&
    game.hours <= max
  );

  filtered.sort((a, b) => {
    const left = a[sortKey];
    const right = b[sortKey];

    return (
      (typeof left === "string" ? left.localeCompare(right) : left - right) *
      sortDirection
    );
  });

  tableBody.replaceChildren(
    ...filtered.map((game) => {
      const row = document.createElement("tr");

      for (const value of [
        game.title,
        game.console,
        game.year,
        game.hours.toFixed(1)
      ]) {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.append(cell);
      }

      return row;
    })
  );

  count.textContent = `Showing ${filtered.length} of ${games.length} games`;

  if (!filtered.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");

    cell.colSpan = 4;
    cell.className = "empty";
    cell.textContent = "No games match these filters.";
    row.append(cell);
    tableBody.append(row);
  }
}

try {
  const rows = await d3.csv(new URL("./data/video_games.csv", import.meta.url));

  games = rows
    .map((row) => ({
      title: row.Title || "Untitled",
      console: row["Release.Console"] || "Unknown",
      year: Number(row["Release.Year"]),
      hours: Number(row["Length.Main Story.Median"])
    }))
    .filter((game) =>
      [2005, 2006, 2007, 2008].includes(game.year) &&
      Number.isFinite(game.hours) &&
      game.hours > 0
    );

  for (const control of [search, yearSelect, minHours, maxHours]) {
    control.addEventListener(
      control.tagName === "SELECT" ? "change" : "input",
      render
    );
  }

  document.querySelectorAll("[data-sort]").forEach((button) => {
    button.addEventListener("click", () => {
      const key = button.dataset.sort;
      sortDirection = sortKey === key ? sortDirection * -1 : 1;
      sortKey = key;
      render();
    });
  });

  render();
  status.textContent = "Game data loaded. Use the controls to explore the releases.";
} catch (error) {
  console.error(error);
  status.textContent = "Could not load the chart data. Check that data/video_games.csv is present and open this site through a local web server.";
  status.classList.add("error");
}