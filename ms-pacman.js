import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";

const FIRST_YEAR = 2000;
const LAST_YEAR = 2008;
const PAGE_SIZE = 25;
const DATA_URL = "./data/hltb_dataset.csv";

const genreFilter = document.querySelector("#genre-filter");
const yearFilter = document.querySelector("#year-filter");
const searchInput = document.querySelector("#search-input");
const chartContainer = document.querySelector("#chart");
const chartLegend = document.querySelector("#chart-legend");
const chartAlt = document.querySelector("#chart-alt");
const scopeNote = document.querySelector("#scope-note");
const selectedYearLabel = document.querySelector("#selected-year-label");
const tableSummary = document.querySelector("#table-summary");
const gamesBody = document.querySelector("#games-body");
const pageStatus = document.querySelector("#page-status");
const pageNumber = document.querySelector("#page-number");
const previousButton = document.querySelector("#previous-page");
const nextButton = document.querySelector("#next-page");
const status = document.querySelector("#status");

let qualifyingGames = [];
let selectedYear = FIRST_YEAR;
let currentPage = 1;
let sortKey = "name";
let sortDirection = 1;

const years = d3.range(FIRST_YEAR, LAST_YEAR + 1);
const formatHours = d3.format(".1f");
const formatCount = d3.format(",d");

function normalize(value) {
  return String(value ?? "").trim().toLocaleLowerCase();
}

function getSelectedGenre() {
  return genreFilter.value || "All genres";
}

function getYearStats(genre) {
  return years.map((year) => {
    const rows = qualifyingGames.filter((game) =>
      game.year === year && (genre === "All genres" || game.genres.includes(genre))
    );
    return {
      year,
      count: rows.length,
      average: rows.length ? d3.mean(rows, (game) => game.mainStory) : null
    };
  });
}

function setSelectedYear(year) {
  selectedYear = Number(year);
  yearFilter.value = String(selectedYear);
  currentPage = 1;
  renderChart();
  renderTable();
}

function renderChart() {
  const width = Math.max(300, Math.floor(chartContainer.getBoundingClientRect().width));
  const height = width < 520 ? 250 : 310;
  const margin = { top: 27, right: 18, bottom: 48, left: 66 };
  const innerWidth = width - margin.left - margin.right;
  const innerHeight = height - margin.top - margin.bottom;
  const data = getYearStats(getSelectedGenre());
  const maxAverage = d3.max(data, (d) => d.average) || 1;
  const x = d3.scaleLinear().domain([FIRST_YEAR, LAST_YEAR]).range([0, innerWidth]);
  const y = d3.scaleLinear().domain([0, maxAverage * 1.14]).nice().range([innerHeight, 0]);

  const svg = d3.select(chartContainer).selectAll("svg").data([null]).join("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("role", "img")
    .attr("aria-labelledby", "chart-svg-title chart-svg-desc");
  svg.selectAll("*").remove();
  svg.append("title").attr("id", "chart-svg-title")
    .text(`Average HowLongToBeat main-story duration by year for ${getSelectedGenre()}`);
  svg.append("desc").attr("id", "chart-svg-desc")
    .text("Average positive main-story hours by release year from 2000 through 2008. Each point label shows the number of title records included in that average.");

  const plot = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);
  plot.append("g").attr("class", "grid")
    .call(d3.axisLeft(y).ticks(5).tickSize(-innerWidth).tickFormat(""));
  plot.append("g").attr("class", "axis")
    .call(d3.axisLeft(y).ticks(5).tickFormat((value) => `${value}h`));
  plot.append("g").attr("class", "axis")
    .attr("transform", `translate(0,${innerHeight})`)
    .call(d3.axisBottom(x).tickValues(years).tickFormat(d3.format("d")).tickSizeOuter(0));
  plot.append("text").attr("class", "axis-label")
    .attr("transform", "rotate(-90)").attr("x", -innerHeight / 2).attr("y", -48)
    .attr("text-anchor", "middle").text("Average main story (hours)");

  const line = d3.line().defined((d) => d.average !== null)
    .x((d) => x(d.year)).y((d) => y(d.average));
  plot.append("path").datum(data).attr("class", "avg-line").attr("d", line);

  const points = plot.selectAll("g.year-point")
    .data(data.filter((d) => d.average !== null), (d) => d.year)
    .join("g").attr("class", "year-point")
    .attr("transform", (d) => `translate(${x(d.year)},${y(d.average)})`);
  points.append("circle")
    .attr("class", (d) => `point${d.year === selectedYear ? " selected" : ""}`)
    .attr("r", (d) => d.year === selectedYear ? 7 : 5)
    .attr("tabindex", 0).attr("role", "button")
    .attr("aria-label", (d) => `${d.year}: ${formatHours(d.average)} average hours from ${formatCount(d.count)} titles. Select year.`)
    .on("click", (_event, d) => setSelectedYear(d.year))
    .on("keydown", (event, d) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        setSelectedYear(d.year);
      }
    })
    .append("title")
    .text((d) => `${d.year}: ${formatHours(d.average)} hours · n = ${formatCount(d.count)}`);
  points.append("text").attr("class", "point-label")
    .attr("y", -12).text((d) => `n=${formatCount(d.count)}`);

  const selected = data.find((d) => d.year === selectedYear);
  chartLegend.textContent = selected?.count
    ? `${getSelectedGenre()} · ${selected.year}: ${formatHours(selected.average)} hours average · n = ${formatCount(selected.count)} title records`
    : `${getSelectedGenre()} · no qualifying values for ${selectedYear}`;
  chartAlt.textContent = data.map((d) =>
    `${d.year}: ${d.average === null ? "no values" : `${formatHours(d.average)} hours, n=${d.count}`}`
  ).join("; ");
}

function getVisibleRows() {
  const query = normalize(searchInput.value);
  return qualifyingGames.filter((game) => {
    if (game.year !== selectedYear) return false;
    if (getSelectedGenre() !== "All genres" && !game.genres.includes(getSelectedGenre())) return false;
    return !query || game.searchText.includes(query);
  }).sort((a, b) => {
    const comparison = sortKey === "main_story"
      ? d3.ascending(a.mainStory, b.mainStory)
      : d3.ascending(normalize(a.name), normalize(b.name));
    return comparison * sortDirection;
  });
}

function renderTable() {
  const rows = getVisibleRows();
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  currentPage = Math.min(currentPage, pageCount);
  const startIndex = (currentPage - 1) * PAGE_SIZE;
  const pageRows = rows.slice(startIndex, startIndex + PAGE_SIZE);
  selectedYearLabel.textContent = String(selectedYear);
  tableSummary.textContent = `${getSelectedGenre()} · ${formatCount(rows.length)} matching title records with positive main-story values`;
  gamesBody.replaceChildren();

  if (!pageRows.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 4;
    cell.className = "hltb-empty";
    cell.textContent = "No games match this year, genre, and search.";
    row.append(cell);
    gamesBody.append(row);
  } else {
    const fragment = document.createDocumentFragment();
    for (const game of pageRows) {
      const row = document.createElement("tr");
      const cells = [
        [game.name, ""],
        [game.genres.join(", ") || "—", ""],
        [game.platform || "—", ""],
        [formatHours(game.mainStory), "numeric"]
      ];
      for (const [value, className] of cells) {
        const cell = document.createElement("td");
        cell.textContent = value;
        if (className) cell.className = className;
        row.append(cell);
      }
      fragment.append(row);
    }
    gamesBody.append(fragment);
  }

  const first = rows.length ? startIndex + 1 : 0;
  const last = Math.min(startIndex + PAGE_SIZE, rows.length);
  pageStatus.textContent = `Showing ${formatCount(first)}–${formatCount(last)} of ${formatCount(rows.length)}`;
  pageNumber.textContent = `Page ${currentPage} of ${pageCount}`;
  previousButton.disabled = currentPage <= 1;
  nextButton.disabled = currentPage >= pageCount;
}

function populateControls() {
  const genreCounts = new Map();
  for (const game of qualifyingGames) {
    for (const genre of game.genres) genreCounts.set(genre, (genreCounts.get(genre) || 0) + 1);
  }
  const genres = ["All genres", ...[...genreCounts.keys()].sort((a, b) =>
    d3.ascending(a.toLocaleLowerCase(), b.toLocaleLowerCase())
  )];
  genreFilter.replaceChildren(...genres.map((genre) => new Option(genre, genre)));
  yearFilter.replaceChildren(...years.map((year) => new Option(String(year), String(year))));
  yearFilter.value = String(selectedYear);
  genreFilter.disabled = false;
  yearFilter.disabled = false;
  searchInput.disabled = false;
  scopeNote.textContent = `${formatCount(qualifyingGames.length)} qualifying title records · 2000–2008`;
}

function parseGames(rows) {
  return rows.flatMap((row) => {
    const yearText = String(row.release_year ?? "").trim();
    const year = /^\d{4}$/.test(yearText) ? Number(yearText) : NaN;
    const mainStory = Number(String(row.main_story ?? "").trim());
    if (!Number.isInteger(year) || year < FIRST_YEAR || year > LAST_YEAR || !Number.isFinite(mainStory) || mainStory <= 0) return [];

    const genres = [...new Set(String(row.genres ?? "").split(",").map((genre) => genre.trim()).filter(Boolean))];
    const name = String(row.name ?? "Untitled").trim() || "Untitled";
    const platform = String(row.platform ?? "").trim();
    const developer = String(row.developer ?? "").trim();
    return [{
      year,
      mainStory,
      name,
      platform,
      developer,
      genres,
      searchText: normalize([name, platform, developer].join(" "))
    }];
  });
}

genreFilter.addEventListener("change", () => {
  currentPage = 1;
  renderChart();
  renderTable();
});
yearFilter.addEventListener("change", () => setSelectedYear(yearFilter.value));
searchInput.addEventListener("input", () => {
  currentPage = 1;
  renderTable();
});
previousButton.addEventListener("click", () => {
  if (currentPage > 1) {
    currentPage -= 1;
    renderTable();
  }
});
nextButton.addEventListener("click", () => {
  currentPage += 1;
  renderTable();
});
document.querySelectorAll(".hltb-sort").forEach((button) => {
  button.addEventListener("click", () => {
    const nextSort = button.dataset.sort;
    if (sortKey === nextSort) sortDirection *= -1;
    else {
      sortKey = nextSort;
      sortDirection = 1;
    }
    currentPage = 1;
    renderTable();
  });
});

let resizeFrame;
new ResizeObserver(() => {
  cancelAnimationFrame(resizeFrame);
  resizeFrame = requestAnimationFrame(() => {
    if (qualifyingGames.length) renderChart();
  });
}).observe(chartContainer);

try {
  const rows = await d3.csv(DATA_URL);
  qualifyingGames = parseGames(rows);
  if (!qualifyingGames.length) throw new Error("No qualifying title rows were found in the 2000–2008 range.");
  populateControls();
  renderChart();
  renderTable();
  status.textContent = "";
} catch (error) {
  console.error(error);
  status.textContent = `Could not load ${DATA_URL}. Open this page through a local web server or GitHub Pages and confirm the CSV is in the project's data folder. ${error.message}`;
}