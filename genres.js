import { bindNostalgiaToggle, NOSTALGIA_PALETTE } from "./nostalgia.js";

(async () => {
  const d3 = await import("https://cdn.jsdelivr.net/npm/d3@7/+esm");

  const rows = await d3.csv(new URL("./data/video_games.csv", import.meta.url));

  const years = [2005, 2006, 2007, 2008];

  const genres = [
    "Action",
    "Sports",
    "Strategy",
    "Role-Playing (RPG)",
    "Racing / Driving",
    "Simulation",
    "Adventure",
    "Educational"
  ];

  const genreColors = new Map([
    ["Action", "#f87171"],
    ["Sports", "#fb923c"],
    ["Strategy", "#facc15"],
    ["Role-Playing (RPG)", "#4ade80"],
    ["Racing / Driving", "#2dd4bf"],
    ["Simulation", "#60a5fa"],
    ["Adventure", "#a78bfa"],
    ["Educational", "#f472b6"]
  ]);

  // Load the same game releases used in the Pac-Man visualization.
  const games = rows
    .map((row) => ({
      title: row.Title,
      console: row["Release.Console"],
      year: Number(row["Release.Year"]),
      hours: Number(row["Length.Main Story.Average"]),
      genres: String(row["Metadata.Genres"] || "")
        .split(",")
        .map((genre) => genre.trim())
        .filter(Boolean)
    }))
    .filter((game) =>
      years.includes(game.year) &&
      Number.isFinite(game.hours) &&
      game.hours > 0
    );

  // Calculate the overall average for each year.
  // Each game release is counted once.
  const overall = years.map((year) => {
    const matchingGames = games.filter(
      (game) => game.year === year
    );

    return {
      year,
      average: d3.mean(matchingGames, (game) => game.hours),
      count: matchingGames.length
    };
  });

  // Calculate one average per year for each genre.
  const genreSeries = genres.map((genre) => ({
    name: genre,
    color: genreColors.get(genre),

    values: years.map((year) => {
      const matchingGames = games.filter(
        (game) =>
          game.year === year &&
          game.genres.includes(genre)
      );

      return {
        year,
        average: d3.mean(matchingGames, (game) => game.hours),
        count: matchingGames.length
      };
    })
  }));

  // Determine one shared y-axis maximum for all eight charts.
  const allValues = [
    ...overall,
    ...genreSeries.flatMap((series) => series.values)
  ].filter((value) => Number.isFinite(value.average));

  const maxAverage = d3.max(
    allValues,
    (value) => value.average
  ) || 1;

  const columns = 2;
  const rowsOfCharts = 4;

  const panelWidth = 530;
  const panelHeight = 250;

  const gapX = 40;
  const gapY = 30;

  const outerLeft = 80;
  const outerTop = 155;

  const width =
    outerLeft +
    columns * panelWidth +
    (columns - 1) * gapX +
    60;

  const height =
    outerTop +
    rowsOfCharts * panelHeight +
    (rowsOfCharts - 1) * gapY +
    120;

  const margin = {
    top: 40,
    right: 25,
    bottom: 45,
    left: 55
  };

  const plotWidth =
    panelWidth - margin.left - margin.right;

  const plotHeight =
    panelHeight - margin.top - margin.bottom;

  const x = d3.scaleLinear()
    .domain(d3.extent(years))
    .range([0, plotWidth]);

  const y = d3.scaleLinear()
    .domain([0, maxAverage * 1.1])
    .nice()
    .range([plotHeight, 0]);

  // Break the line if a genre has no usable data for a year.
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
      "Eight small charts comparing average video game main-story duration by genre with the overall yearly average from 2005 to 2008"
    )
    .style("background", "#111827")
    .style("font-family", "Arial, sans-serif");

  // Main title.
  svg.append("text")
    .attr("x", width / 2)
    .attr("y", 45)
    .attr("text-anchor", "middle")
    .attr("fill", "white")
    .attr("font-size", 30)
    .attr("font-weight", "bold")
    .text("How Did Game Story Length Change by Genre?");

  svg.append("text")
    .attr("x", width / 2)
    .attr("y", 73)
    .attr("text-anchor", "middle")
    .attr("fill", "#d1d5db")
    .attr("font-size", 15)
    .text(
      "Average of game-level average main-story durations, 2005–2008"
    );

  // Legend.
  const legend = svg.append("g")
    .attr("transform", `translate(${width / 2 - 230}, 105)`);

  legend.append("line")
    .attr("x1", 0)
    .attr("x2", 35)
    .attr("y1", 0)
    .attr("y2", 0)
    .attr("stroke", "#60a5fa")
    .attr("stroke-width", 3);

  legend.append("text")
    .attr("x", 45)
    .attr("y", 5)
    .attr("fill", "white")
    .attr("font-size", 14)
    .text("Genre average");

  legend.append("line")
    .attr("x1", 205)
    .attr("x2", 240)
    .attr("y1", 0)
    .attr("y2", 0)
    .attr("stroke", "white")
    .attr("stroke-width", 5)
    .attr("stroke-dasharray", "8,5");

  legend.append("text")
    .attr("x", 250)
    .attr("y", 5)
    .attr("fill", "white")
    .attr("font-size", 14)
    .text("Overall yearly average");

  // Create a panel for every genre.
  genreSeries.forEach((series, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);

    const panelX =
      outerLeft + column * (panelWidth + gapX);

    const panelY =
      outerTop + row * (panelHeight + gapY);

    const panel = svg.append("g")
      .attr("transform", `translate(${panelX}, ${panelY})`);

    // Panel background.
    panel.append("rect")
      .attr("width", panelWidth)
      .attr("height", panelHeight)
      .attr("rx", 8)
      .attr("fill", "#1f2937");

    // Genre title.
    panel.append("text")
      .attr("class", "genre-title")
      .attr("data-base-color", series.color)
      .attr("data-nostalgia-color", NOSTALGIA_PALETTE[genres.indexOf(series.name) % NOSTALGIA_PALETTE.length])
      .attr("x", 18)
      .attr("y", 26)
      .attr("fill", series.color)
      .attr("font-size", 19)
      .attr("font-weight", "bold")
      .text(series.name);

    const chart = panel.append("g")
      .attr("transform", `translate(${margin.left}, ${margin.top})`);

    // Horizontal grid lines.
    chart.append("g")
      .call(
        d3.axisLeft(y)
          .ticks(4)
          .tickSize(-plotWidth)
          .tickFormat("")
      )
      .call((group) => group.select(".domain").remove())
      .call((group) =>
        group.selectAll(".tick line")
          .attr("stroke", "#4b5563")
          .attr("stroke-opacity", 0.65)
      );

    // Thick overall yearly average.
    chart.append("path")
      .datum(overall)
      .attr("class", "overall-line")
      .attr("fill", "none")
      .attr("stroke", "white")
      .attr("stroke-width", 5)
      .attr("stroke-dasharray", "9,6")
      .attr("stroke-linecap", "round")
      .attr("stroke-linejoin", "round")
      .attr("opacity", 0.9)
      .attr("d", line);

    // Genre average.
    chart.append("path")
      .datum(series.values)
      .attr("class", "genre-line")
      .attr("data-base-color", series.color)
      .attr("data-nostalgia-color", NOSTALGIA_PALETTE[genres.indexOf(series.name) % NOSTALGIA_PALETTE.length])
      .attr("fill", "none")
      .attr("stroke", series.color)
      .attr("stroke-width", 3)
      .attr("stroke-linecap", "round")
      .attr("stroke-linejoin", "round")
      .attr("d", line);

    // Overall points with hover information.
    chart.append("g")
      .selectAll("circle")
      .data(
        overall.filter(
          (value) => Number.isFinite(value.average)
        )
      )
      .join("circle")
      .attr("class", "overall-point")
      .attr("data-year", (value) => value.year)
      .attr("cx", (value) => x(value.year))
      .attr("cy", (value) => y(value.average))
      .attr("r", 4)
      .attr("fill", "white")
      .append("title")
      .text((value) =>
        `Overall — ${value.year}\n` +
        `Average: ${value.average.toFixed(2)} hours\n` +
        `Game releases: ${value.count}`
      );

    // Genre points with hover information.
    chart.append("g")
      .selectAll("circle")
      .data(
        series.values.filter(
          (value) => Number.isFinite(value.average)
        )
      )
      .join("circle")
      .attr("class", "genre-point")
      .attr("data-nostalgia-color", NOSTALGIA_PALETTE[genres.indexOf(series.name) % NOSTALGIA_PALETTE.length])
      .attr("data-year", (value) => value.year)
      .attr("data-base-color", series.color)
      .attr("cx", (value) => x(value.year))
      .attr("cy", (value) => y(value.average))
      .attr("r", 5)
      .attr("fill", series.color)
      .attr("stroke", "#1f2937")
      .attr("stroke-width", 1.5)
      .append("title")
      .text((value) =>
        `${series.name} — ${value.year}\n` +
        `Average: ${value.average.toFixed(2)} hours\n` +
        `Game releases: ${value.count}`
      );

    // Label sample sizes beneath genre points.
    chart.append("g")
      .selectAll("text")
      .data(
        series.values.filter(
          (value) => Number.isFinite(value.average)
        )
      )
      .join("text")
      .attr("class", "sample-label")
      .attr("data-nostalgia-color", NOSTALGIA_PALETTE[genres.indexOf(series.name) % NOSTALGIA_PALETTE.length])
      .attr("data-year", (value) => value.year)
      .attr("data-base-color", series.color)
      .attr("x", (value) => x(value.year))
      .attr("y", (value) => y(value.average) - 10)
      .attr("text-anchor", "middle")
      .attr("fill", series.color)
      .attr("font-size", 10)
      .text((value) => `n=${value.count}`);

    // X-axis.
    chart.append("g")
      .attr("transform", `translate(0, ${plotHeight})`)
      .call(
        d3.axisBottom(x)
          .tickValues(years)
          .tickFormat(d3.format("d"))
          .tickSizeOuter(0)
      )
      .call((group) =>
        group.selectAll("text")
          .attr("fill", "white")
          .attr("class", "year-tick")
          .attr("data-year", function() { return this.textContent; })
          .attr("font-size", 11)
      )
      .call((group) =>
        group.selectAll("path, line")
          .attr("stroke", "#9ca3af")
      );

    // Y-axis.
    chart.append("g")
      .call(
        d3.axisLeft(y)
          .ticks(4)
          .tickSizeOuter(0)
      )
      .call((group) =>
        group.selectAll("text")
          .attr("fill", "white")
          .attr("font-size", 11)
      )
      .call((group) =>
        group.selectAll("path, line")
          .attr("stroke", "#9ca3af")
      );
  });

  // Shared labels and notes.
  svg.append("text")
    .attr("x", width / 2)
    .attr("y", height - 78)
    .attr("text-anchor", "middle")
    .attr("fill", "white")
    .attr("font-size", 15)
    .text("Release year");

  svg.append("text")
    .attr(
      "transform",
      `translate(25, ${outerTop + (rowsOfCharts * panelHeight + 3 * gapY) / 2}) rotate(-90)`
    )
    .attr("text-anchor", "middle")
    .attr("fill", "white")
    .attr("font-size", 15)
    .text("Average main-story duration (hours)");

  svg.append("text")
    .attr("x", width / 2)
    .attr("y", height - 48)
    .attr("text-anchor", "middle")
    .attr("fill", "#d1d5db")
    .attr("font-size", 12)
    .text(
      "n = number of game releases contributing to each genre average."
    );

  svg.append("text")
    .attr("x", width / 2)
    .attr("y", height - 27)
    .attr("text-anchor", "middle")
    .attr("fill", "#9ca3af")
    .attr("font-size", 12)
    .text(
      "Games can belong to multiple genres. Releases without a positive story time are excluded."
    );

  const svgNode = svg.node();
  bindNostalgiaToggle((enabled) => {
    const chartSelection = d3.select(svgNode);

    chartSelection.selectAll(".overall-point")
      .attr("fill", enabled ? NOSTALGIA_PALETTE[0] : "white");

    chartSelection.selectAll(".overall-line")
      .attr("stroke", enabled ? NOSTALGIA_PALETTE[0] : "white");

    chartSelection.selectAll(".genre-title, .genre-point, .sample-label")
      .attr("fill", function() {
        return enabled
          ? this.getAttribute("data-nostalgia-color")
          : this.getAttribute("data-base-color");
      });

    chartSelection.selectAll(".genre-line")
      .attr("stroke", function() {
        return enabled
          ? this.getAttribute("data-nostalgia-color")
          : this.getAttribute("data-base-color");
      });
  });

  return svgNode;
})()
.then((chart) => {
  document.querySelector("#genre-chart").append(chart);
  document.querySelector("#status").textContent = "";a
})
.catch((error) => {
  console.error(error);
  document.querySelector("#status").textContent =
    `Could not load the genre chart. Check data/video_games.csv and open the page through a local web server. ${error.message}`;
});