import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";

const status = document.querySelector("#status");
const chartContainer = document.querySelector("#genre-chart");
const years = d3.range(2000, 2009);
const numberOfGenres = 8;

try {
  const rows = await d3.csv(
    new URL("./data/hltb_dataset.csv", import.meta.url)
  );

  const games = rows
    .map((row) => ({
      title: row.name || "Untitled",
      year: Number(row.release_year),
      hours: Number(row.main_story),
      genres: String(row.genres || "")
        .split(",")
        .map((genre) => genre.trim())
        .filter(Boolean)
    }))
    .filter((game) =>
      years.includes(game.year) &&
      Number.isFinite(game.hours) &&
      game.hours > 0
    );

  // Count each genre tag once per game.
  const genreCounts = d3.rollup(
    games.flatMap((game) => [...new Set(game.genres)]),
    (values) => values.length,
    (genre) => genre
  );

  // Choose the eight most common tags that have story-duration data.
  const topGenres = [...genreCounts]
    .sort((a, b) =>
      d3.descending(a[1], b[1]) || d3.ascending(a[0], b[0])
    )
    .slice(0, numberOfGenres)
    .map(([name]) => name);

  const overall = years.map((year) => {
    const matchingGames = games.filter((game) => game.year === year);

    return {
      year,
      average: d3.mean(matchingGames, (game) => game.hours),
      count: matchingGames.length
    };
  });

  const series = topGenres.map((genre) => ({
    name: genre,
    values: years.map((year) => {
      const matchingGames = games.filter(
        (game) => game.year === year && game.genres.includes(genre)
      );

      return {
        year,
        average: d3.mean(matchingGames, (game) => game.hours),
        count: matchingGames.length
      };
    })
  }));

  const allValues = [...overall, ...series.flatMap((item) => item.values)]
    .filter((value) => Number.isFinite(value.average));

  const maxAverage = d3.max(allValues, (value) => value.average) || 1;

  const columns = 2;
  const panelWidth = 530;
  const panelHeight = 250;
  const gapX = 36;
  const gapY = 26;
  const outerLeft = 78;
  const outerTop = 142;
  const rowsOfCharts = Math.ceil(series.length / columns);

  const width = outerLeft + columns * panelWidth + gapX + 36;
  const height =
    outerTop +
    rowsOfCharts * panelHeight +
    (rowsOfCharts - 1) * gapY +
    102;

  const margin = { top: 42, right: 24, bottom: 42, left: 58 };
  const plotWidth = panelWidth - margin.left - margin.right;
  const plotHeight = panelHeight - margin.top - margin.bottom;

  const x = d3.scaleLinear()
    .domain(d3.extent(years))
    .range([0, plotWidth]);

  const y = d3.scaleLinear()
    .domain([0, maxAverage * 1.08])
    .nice()
    .range([plotHeight, 0]);

  const color = d3.scaleOrdinal(topGenres, d3.schemeTableau10);

  const line = d3.line()
    .defined((value) => Number.isFinite(value.average))
    .x((value) => x(value.year))
    .y((value) => y(value.average));

  const svg = d3.create("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("width", width)
    .attr("height", height)
    .attr("role", "img")
    .attr(
      "aria-label",
      `Small charts of main-story duration for the eight most common game genre tags from ${years[0]} to ${years.at(-1)}`
    )
    .style("background", "#000000")
    .style("font-family", "Arial, sans-serif");

  svg.append("text")
    .attr("x", width / 2)
    .attr("y", 42)
    .attr("text-anchor", "middle")
    .attr("fill", "white")
    .attr("font-size", 29)
    .attr("font-weight", "bold")
    .text("How Did Game Lengths Change by Genre?");

  svg.append("text")
    .attr("x", width / 2)
    .attr("y", 70)
    .attr("text-anchor", "middle")
    .attr("fill", "#d1d5db")
    .attr("font-size", 15)
    .text("Average main-story duration by release year, 2000–2008");

  const legend = svg.append("g")
    .attr("transform", `translate(${width / 2 - 142}, 104)`);

  legend.append("line")
    .attr("x1", 0)
    .attr("x2", 34)
    .attr("y1", 0)
    .attr("y2", 0)
    .attr("stroke", "#60a5fa")
    .attr("stroke-width", 3);

  legend.append("text")
    .attr("x", 43)
    .attr("y", 5)
    .attr("fill", "white")
    .attr("font-size", 14)
    .text("Genre average");

  legend.append("line")
    .attr("x1", 195)
    .attr("x2", 229)
    .attr("y1", 0)
    .attr("y2", 0)
    .attr("stroke", "white")
    .attr("stroke-width", 4)
    .attr("stroke-dasharray", "7,5");

  legend.append("text")
    .attr("x", 238)
    .attr("y", 5)
    .attr("fill", "white")
    .attr("font-size", 14)
    .text("All games");

  series.forEach((item, index) => {
    const panelX = outerLeft + (index % columns) * (panelWidth + gapX);
    const panelY =
      outerTop + Math.floor(index / columns) * (panelHeight + gapY);

    const panel = svg.append("g")
      .attr("transform", `translate(${panelX}, ${panelY})`);

    panel.append("rect")
      .attr("width", panelWidth)
      .attr("height", panelHeight)
      .attr("rx", 9)
      .attr("fill", "#111318")
      .attr("stroke", "#292d36");

    panel.append("text")
      .attr("x", 18)
      .attr("y", 27)
      .attr("fill", color(item.name))
      .attr("font-size", 18)
      .attr("font-weight", "bold")
      .text(item.name);

    const plot = panel.append("g")
      .attr("transform", `translate(${margin.left}, ${margin.top})`);

    plot.append("g")
      .call(d3.axisLeft(y).ticks(4).tickSize(-plotWidth).tickFormat(""))
      .call((group) => group.select(".domain").remove())
      .call((group) =>
        group.selectAll(".tick line").attr("stroke", "#343842")
      );

    // Dashed line shows the average for all qualifying games.
    plot.append("path")
      .datum(overall)
      .attr("fill", "none")
      .attr("stroke", "#f9fafb")
      .attr("stroke-width", 3)
      .attr("stroke-dasharray", "7,5")
      .attr("d", line);

    // Colored line shows the average for this genre.
    plot.append("path")
      .datum(item.values)
      .attr("fill", "none")
      .attr("stroke", color(item.name))
      .attr("stroke-width", 3)
      .attr("stroke-linecap", "round")
      .attr("stroke-linejoin", "round")
      .attr("d", line);

    plot.selectAll(`.genre-point-${index}`)
      .data(item.values.filter((value) => Number.isFinite(value.average)))
      .join("circle")
      .attr("cx", (value) => x(value.year))
      .attr("cy", (value) => y(value.average))
      .attr("r", 5)
      .attr("fill", color(item.name))
      .append("title")
      .text((value) =>
        `${item.name}, ${value.year}\n` +
        `Average: ${value.average.toFixed(1)} hours\n` +
        `Games: ${value.count}`
      );

    plot.selectAll(`.overall-point-${index}`)
      .data(overall.filter((value) => Number.isFinite(value.average)))
      .join("circle")
      .attr("cx", (value) => x(value.year))
      .attr("cy", (value) => y(value.average))
      .attr("r", 3.5)
      .attr("fill", "#ffffff")
      .append("title")
      .text((value) =>
        `All games, ${value.year}\n` +
        `Average: ${value.average.toFixed(1)} hours\n` +
        `Games: ${value.count}`
      );

    plot.append("g")
      .attr("transform", `translate(0, ${plotHeight})`)
      .call(
        d3.axisBottom(x)
          .tickValues(years)
          .tickFormat(d3.format("d"))
          .tickSizeOuter(0)
      )
      .call((group) =>
        group.selectAll("text")
          .attr("fill", "#e5e7eb")
          .attr("font-size", 10)
      )
      .call((group) =>
        group.selectAll("path, line").attr("stroke", "#9ca3af")
      );

    plot.append("g")
      .call(d3.axisLeft(y).ticks(4).tickSizeOuter(0))
      .call((group) =>
        group.selectAll("text")
          .attr("fill", "#e5e7eb")
          .attr("font-size", 10)
      )
      .call((group) =>
        group.selectAll("path, line").attr("stroke", "#9ca3af")
      );
  });

  svg.append("text")
    .attr(
      "transform",
      `translate(24, ${outerTop + rowsOfCharts * panelHeight / 2 + (rowsOfCharts - 1) * gapY / 2}) rotate(-90)`
    )
    .attr("text-anchor", "middle")
    .attr("fill", "white")
    .attr("font-size", 14)
    .text("Average main-story hours");

  svg.append("text")
    .attr("x", width / 2)
    .attr("y", height - 42)
    .attr("text-anchor", "middle")
    .attr("fill", "#9ca3af")
    .attr("font-size", 12)
    .text(
      "Top 8 genre tags are selected by frequency among games with a recorded main-story duration."
    );

  chartContainer.replaceChildren(svg.node());
  status.textContent =
    `${games.length.toLocaleString()} games loaded. ` +
    `Showing the ${series.length} most common genre tags.`;
} catch (error) {
  console.error(error);
  status.textContent =
    "Could not load genre data. Check that data/hltb_2000_2008.csv is present and open the site through a local web server.";
  status.classList.add("error");
}