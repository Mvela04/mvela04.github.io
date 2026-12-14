import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";
import { bindNostalgiaToggle, getNostalgiaMode, NOSTALGIA_COLORS } from "./nostalgia.js";

const FIRST_YEAR = 2000;
const LAST_YEAR = 2008;
const DATA_URL = "./data/hltb_dataset.csv";

const genreFilter = document.querySelector("#genre-filter");
const yearFilter = document.querySelector("#year-filter");
const searchInput = document.querySelector("#search-input");
const chartContainer = document.querySelector("#chart");
const chartLegend = document.querySelector("#chart-legend");
const chartAlt = document.querySelector("#chart-alt");
const scopeNote = document.querySelector("#scope-note");
const status = document.querySelector("#status");

let qualifyingGames = [];
let nostalgiaMode = getNostalgiaMode();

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

function hideRemovedPageElements() {
  // Keep older page markup from showing the year selector and game-table area.
  const yearLabel = yearFilter?.closest("label");
  if (yearLabel && !yearLabel.contains(genreFilter)) yearLabel.remove();
  else if (yearFilter) yearFilter.hidden = true;
  searchInput?.closest("label")?.remove();
  searchInput?.remove();

  const tableBody = document.querySelector("#games-body");
  const tableSection = tableBody?.closest("section");
  if (tableSection && !tableSection.contains(chartContainer)) {
    tableSection.remove();
  } else {
    tableBody?.closest("table")?.remove();
  }

  for (const selector of ["#table-summary", "#page-status", "#page-number", "#previous-page", "#next-page", "#selected-year-label"]) {
    document.querySelector(selector)?.remove();
  }

  const style = document.createElement("style");
  style.textContent = `
    #chart { width: 100%; }
    #chart svg { display: block; width: 100%; height: auto; }
  `;
  document.head.append(style);
}

function renderChart() {
  const width = Math.max(300, Math.floor(chartContainer.getBoundingClientRect().width));
  const height = width < 520 ? 330 : 420;
  const margin = { top: 30, right: 22, bottom: 54, left: 70 };
  const innerWidth = width - margin.left - margin.right;
  const innerHeight = height - margin.top - margin.bottom;
  const genre = getSelectedGenre();
  const data = getYearStats(genre);
  const maxAverage = d3.max(data, (d) => d.average) || 1;
  const x = d3.scaleLinear().domain([FIRST_YEAR, LAST_YEAR]).range([0, innerWidth]);
  const y = d3.scaleLinear().domain([0, maxAverage * 1.14]).nice().range([innerHeight, 0]);

  const svg = d3.select(chartContainer).selectAll("svg").data([null]).join("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("role", "img")
    .attr("aria-labelledby", "chart-svg-title chart-svg-desc");
  svg.selectAll("*").remove();
  svg.append("title").attr("id", "chart-svg-title")
    .text(`Average HowLongToBeat main-story duration by year for ${genre}`);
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
  plot.selectAll(".axis .tick text")
    .style("fill", (year) => NOSTALGIA_COLORS.get(Number(year)) && nostalgiaMode
      ? NOSTALGIA_COLORS.get(Number(year))
      : null);
  plot.append("text").attr("class", "axis-label")
    .attr("transform", "rotate(-90)").attr("x", -innerHeight / 2).attr("y", -51)
    .attr("text-anchor", "middle").text("Average main story (hours)");

  const line = d3.line().defined((d) => d.average !== null)
    .x((d) => x(d.year)).y((d) => y(d.average));
  plot.append("path").datum(data).attr("class", "avg-line").attr("d", line)
    .style("stroke", nostalgiaMode ? NOSTALGIA_COLORS.get(2005) : null);

  const points = plot.selectAll("g.year-point")
    .data(data.filter((d) => d.average !== null), (d) => d.year)
    .join("g").attr("class", "year-point")
    .attr("transform", (d) => `translate(${x(d.year)},${y(d.average)})`);
  points.append("circle")
    .attr("class", "point")
    .attr("r", 6)
    .style("fill", (d) => nostalgiaMode ? NOSTALGIA_COLORS.get(d.year) || null : null)
    .style("stroke", (d) => nostalgiaMode ? NOSTALGIA_COLORS.get(d.year) || null : null)
    .attr("aria-label", (d) => `${d.year}: ${formatHours(d.average)} average hours from ${formatCount(d.count)} titles`)
    .append("title")
    .text((d) => `${d.year}: ${formatHours(d.average)} hours · n = ${formatCount(d.count)}`);
  points.append("text").attr("class", "point-label")
    .style("fill", (d) => nostalgiaMode ? NOSTALGIA_COLORS.get(d.year) || null : null)
    .attr("y", -14).text((d) => `n=${formatCount(d.count)}`);

  chartLegend.textContent = `${genre} · average main-story hours by release year · n labels show title records`;
  chartAlt.textContent = data.map((d) =>
    `${d.year}: ${d.average === null ? "no values" : `${formatHours(d.average)} hours, n=${d.count}`}`
  ).join("; ");
}

function populateGenreControl() {
  const genreCounts = new Map();
  for (const game of qualifyingGames) {
    for (const genre of game.genres) genreCounts.set(genre, (genreCounts.get(genre) || 0) + 1);
  }
  const genres = ["All genres", ...[...genreCounts.keys()].sort((a, b) =>
    d3.ascending(a.toLocaleLowerCase(), b.toLocaleLowerCase())
  )];
  genreFilter.replaceChildren(...genres.map((genre) => new Option(genre, genre)));
  genreFilter.disabled = false;
  scopeNote.textContent = `${formatCount(qualifyingGames.length)} qualifying title records · 2000–2008`;
}

function parseGames(rows) {
  return rows.flatMap((row) => {
    const yearText = String(row.release_year ?? "").trim();
    const year = /^\d{4}$/.test(yearText) ? Number(yearText) : NaN;
    const mainStory = Number(String(row.main_story ?? "").trim());
    if (!Number.isInteger(year) || year < FIRST_YEAR || year > LAST_YEAR || !Number.isFinite(mainStory) || mainStory <= 0) return [];

    const genres = [...new Set(String(row.genres ?? "").split(",").map((genre) => genre.trim()).filter(Boolean))];
    return [{ year, mainStory, genres }];
  });
}

hideRemovedPageElements();
genreFilter.addEventListener("change", renderChart);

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
  populateGenreControl();
  renderChart();
  bindNostalgiaToggle((enabled) => {
    nostalgiaMode = enabled;
    renderChart();
  });
  status.textContent = "";
} catch (error) {
  console.error(error);
  status.textContent = `Could not load ${DATA_URL}. Open this page through a local web server or GitHub Pages and confirm the CSV is in the project's data folder. ${error.message}`;
}