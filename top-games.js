import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";

const status = document.querySelector("#longest-status");
const yearFilter = document.querySelector("#year-filter");
const tableBody = document.querySelector("#longest-games-list");
const summary = document.querySelector("#longest-summary");
const count = document.querySelector("#longest-count");

let games = [];

function render() {
  const selectedYear = yearFilter.value;

  const filtered = games.filter((game) =>
    selectedYear === "all" || String(game.year) === selectedYear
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

  count.textContent =
    `Showing ${filtered.length.toLocaleString()} games`;

  if (filtered.length) {
    const longest = filtered[0];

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
}

try {
  const [hltbRows, videoRows] = await Promise.all([
    d3.csv(new URL("./data/hltb_dataset.csv", import.meta.url)),
    d3.csv(new URL("./data/video_games.csv", import.meta.url))
  ]);

  const hltbGames = hltbRows
    .filter((row) => row.type === "game")
    .map((row) => ({
      title: row.name || "Untitled",
      year: Number(row.release_year),
      hours: Number(row.main_story),
      source: "HowLongToBeat"
    }))
    .filter((game) =>
      game.year >= 2000 &&
      game.year <= 2004 &&
      Number.isFinite(game.hours) &&
      game.hours > 0
    );

  const corgisGames = videoRows
    .map((row) => ({
      title: row.Title || "Untitled",
      year: Number(row["Release.Year"]),
      hours: Number(row["Length.Main Story.Median"]),
      source: "CORGIS Video Games"
    }))
    .filter((game) =>
      game.year >= 2005 &&
      game.year <= 2008 &&
      Number.isFinite(game.hours) &&
      game.hours > 0
    );

  games = [...hltbGames, ...corgisGames].sort((a, b) =>
    d3.descending(a.hours, b.hours) ||
    d3.ascending(a.year, b.year) ||
    d3.ascending(a.title, b.title)
  );

  yearFilter.addEventListener("change", render);
  render();
  status.textContent = "Game data loaded.";
} catch (error) {
  console.error(error);
  status.textContent =
    "Could not load the datasets. Check data/hltb_dataset.csv and data/video_games.csv, then open the site through a local web server.";
  status.classList.add("error");
}