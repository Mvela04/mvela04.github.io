import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";

const status = document.querySelector("#top-status");
const search = document.querySelector("#top-search");
const tableBody = document.querySelector("#top-games-list");
const count = document.querySelector("#top-count");

let games = [];

function render() {
  const term = search.value.trim().toLowerCase();

  const filtered = games.filter((game) =>
    game.title.toLowerCase().includes(term) ||
    String(game.year).includes(term)
  );

  tableBody.replaceChildren(
    ...filtered.map((game) => {
      const row = document.createElement("tr");

      for (const value of [
        game.rank,
        game.title,
        game.year,
        game.reports.toLocaleString()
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
    cell.textContent = "No games match your search.";
    row.append(cell);
    tableBody.append(row);
  }
}

try {
  const rows = await d3.csv(
    new URL("./data/top_100_played.csv", import.meta.url)
  );

  games = rows
    .map((row) => ({
      rank: Number(row.rank),
      title: row.title || "Untitled",
      year: Number(row.year),
      reports: Number(row.playtime_reports)
    }))
    .filter((game) => Number.isFinite(game.rank));

  search.addEventListener("input", render);
  render();
  status.textContent = "Ranked list loaded.";
} catch (error) {
  console.error(error);
  status.textContent =
    "Could not load the ranked list. Check that data/top_100_played.csv is present and open the site through a local web server.";
  status.classList.add("error");
}