import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";

const status = document.querySelector("#status");
const nostalgiaButton = document.querySelector("#nostalgia-toggle");
const isMsPacman = true;
const startInNostalgiaMode = new URLSearchParams(location.search).get("nostalgia") === "1";

try {
  const rows = await d3.csv(new URL("hltb_dataset.csv", import.meta.url));

  const years = [
    { year: 2000, color: "#FF0000" },
    { year: 2001, color: "#FFB8FF" },
    { year: 2002, color: "#00FFFF" },
    { year: 2003, color: "#FFB852" },
    { year: 2004, color: "#A78BFA" }
  ];

  const yearIndex = new Map(years.map((item, index) => [item.year, index]));
  const originalColors = new Map(years.map((item) => [item.year, item.color]));
  const nostalgiaColors = new Map([
    [2000, "#7F7F7F"],
    [2001, "#634194"],
    [2002, "#FFFD61"],
    [2003, "#ED8433"],
    [2004, "#4F9D69"]
  ]);
  const colors = new Map(originalColors);
  const yearOffsets = new Map([
    [2000, -28],
    [2001, -42],
    [2002, 18],
    [2003, -12],
    [2004, 20]
  ]);

  const games = rows
    .map((row) => ({
      id: row.id,
      title: row.name,
      console: row.platform,
      year: Number(row.release_year),
      hours: Number(row.main_story_hours)
    }))
    .filter((game) =>
      colors.has(game.year) &&
      Number.isFinite(game.hours) &&
      game.hours > 0
    );

  document.querySelector("#chart-title").textContent =
    "Ms. Pac-Man Game Lengths, 2000–2004";

  const width = 1000;
  const height = 850;
  const centerX = 520;
  const centerY = 415;
  const pacmanRadius = 320;
  const mouthAngle = Math.PI / 5;

  const top = centerY - pacmanRadius;
  const bottom = centerY + pacmanRadius;
  const layerHeight = (bottom - top) / years.length;
  const maxHours = d3.max(games, (game) => game.hours) || 1;

  const radiusScale = d3.scaleSqrt()
    .domain([0, 60])
    .range([0, 15])
    .clamp(true);

  function horizontalBounds(y, padding) {
    const dy = y - centerY;
    const safeRadius = pacmanRadius - padding;
    const circleWidth = Math.sqrt(
      Math.max(0, safeRadius * safeRadius - dy * dy)
    );

    const left = centerX - circleWidth;
    const circleRight = centerX + circleWidth;
    const mouthRight =
      centerX +
      Math.abs(dy) / Math.tan(mouthAngle) -
      padding / Math.sin(mouthAngle);

    return {
      left,
      right: Math.max(left, Math.min(circleRight, mouthRight))
    };
  }

  function randomPointInLayer(layer, radius) {
    const padding = radius + 1;
    const layerTop = top + layer * layerHeight;
    const layerBottom = layerTop + layerHeight;
    const minY = layerTop + padding;
    const maxY = layerBottom - padding;
    const y = minY + Math.random() * (maxY - minY);
    const bounds = horizontalBounds(y, padding);

    return {
      x: bounds.left + Math.random() * (bounds.right - bounds.left),
      y
    };
  }

  const nodes = games.map((game) => {
    const layer = yearIndex.get(game.year);
    const radius = radiusScale(game.hours);
    const point = randomPointInLayer(layer, radius);

    return {
      ...game,
      layer,
      radius,
      x: point.x,
      y: point.y
    };
  });

  // Use the same 5 px edge-to-edge spacing target for every pair of dots.
  function forceSameYear() {
    let simulationNodes = [];
    let nearestByNode = new WeakMap();
    let ticks = 0;

    function force() {
      ticks += 1;

      // Refresh nearest neighbors every fourth tick to reduce repeated searches.
      if (ticks % 4 === 1) {
        const trees = new Map(
          years.map(({ year }) => [
            year,
            d3.quadtree(
              simulationNodes.filter((node) => node.year === year),
              (node) => node.x,
              (node) => node.y
            )
          ])
        );

        nearestByNode = new WeakMap();

        for (const node of simulationNodes) {
          const tree = trees.get(node.year);
          let nearest = null;
          let nearestDistanceSquared = Infinity;
          const searchRadius = 200;
          const searchRadiusSquared = searchRadius * searchRadius;

          tree.visit((quad, x0, y0, x1, y1) => {
            const dx = Math.max(0, x0 - node.x, node.x - x1);
            const dy = Math.max(0, y0 - node.y, node.y - y1);

            if (dx * dx + dy * dy > searchRadiusSquared) return true;

            if (!quad.length) {
              let leaf = quad;

              do {
                const other = leaf.data;

                if (other !== node) {
                  const otherDx = other.x - node.x;
                  const otherDy = other.y - node.y;
                  const distanceSquared =
                    otherDx * otherDx + otherDy * otherDy;

                  if (distanceSquared < nearestDistanceSquared) {
                    nearest = other;
                    nearestDistanceSquared = distanceSquared;
                  }
                }

                leaf = leaf.next;
              } while (leaf);
            }

            return false;
          });

          nearestByNode.set(node, nearest);
        }
      }

      for (const node of simulationNodes) {
        const nearest = nearestByNode.get(node);
        if (!nearest) continue;

        const dx = nearest.x - node.x;
        const dy = nearest.y - node.y;
        const distanceSquared = dx * dx + dy * dy;

        // Center-to-center distance = both radii + the shared 5 px gap.
        const preferredDistance = node.radius + nearest.radius + 6;

        if (distanceSquared <= preferredDistance * preferredDistance) continue;

        const distance = Math.sqrt(distanceSquared);
        const pull = Math.min((distance - preferredDistance) * 0.5, 1);
        node.vx += (dx / distance) * pull;
        node.vy += (dy / distance) * pull;
      }
    }

    force.initialize = (nodes) => {
      simulationNodes = nodes;
    };

    return force;
  }

  function constrainNodes() {
    for (const node of nodes) {
      const padding = node.radius + 2;
      const maxDy = pacmanRadius - padding;

      node.y = Math.max(
        centerY - maxDy,
        Math.min(centerY + maxDy, node.y)
      );

      const bounds = horizontalBounds(node.y, padding);
      node.x = Math.max(bounds.left, Math.min(bounds.right, node.x));
    }
  }

  const simulation = d3.forceSimulation(nodes)
    .force(
      "spread",
      d3.forceManyBody()
        .strength(-1.2)
        .distanceMax(120)
    )
    .force(
      "collision",
      d3.forceCollide((node) => node.radius + 3)
        .strength(1)
        .iterations(12)
    )
    .force("sameYear", forceSameYear())
    .force(
      "centerX",
      d3.forceX((node) =>
        centerX
      ).strength(0.015)
    )
    .force(
      "centerY",
      d3.forceY((node) => {
        const layerCenter = top + (node.layer + 0.5) * layerHeight;
        return layerCenter + yearOffsets.get(node.year);
      }).strength(0.1)
    )
    .stop();

  while (simulation.alpha() > 0.002) {
    simulation.tick();
    constrainNodes();
  }

  const svg = d3.create("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("width", width)
    .attr("height", height)
    .attr("role", "img")
    .attr(
      "aria-label",
      "Ms. Pac-Man-shaped visualization of game main-story lengths, grouped by release year from 2000 to 2004"
    )
    .style("background", "#000000")
    .style("font-family", "Arial, sans-serif");

  svg.append("text")
    .attr("x", width / 2)
    .attr("y", 38)
    .attr("text-anchor", "middle")
    .attr("fill", "white")
    .attr("font-size", 28)
    .attr("font-weight", "bold")
    .text("Ms. Pac-Man: Game Lengths, 2000–2004");

  svg.append("text")
    .attr("x", width / 2)
    .attr("y", 64)
    .attr("text-anchor", "middle")
    .attr("fill", "#cbd5e1")
    .attr("font-size", 15)
    .text("Each dot is a game release. Dot area represents estimated main-story hours; sizes cap at 60 hours.");

  const mouthDirection = isMsPacman ? -1 : 1;
  const upperMouthX =
    centerX + mouthDirection * pacmanRadius * Math.cos(-mouthAngle);
  const upperMouthY = centerY + pacmanRadius * Math.sin(-mouthAngle);
  const lowerMouthX =
    centerX + mouthDirection * pacmanRadius * Math.cos(mouthAngle);
  const lowerMouthY = centerY + pacmanRadius * Math.sin(mouthAngle);

  const pacmanPath = `
    M ${centerX} ${centerY}
    L ${upperMouthX} ${upperMouthY}
    A ${pacmanRadius} ${pacmanRadius} 0 1 ${isMsPacman ? 1 : 0} ${lowerMouthX} ${lowerMouthY}
    Z
  `;

  svg.append("defs")
    .append("clipPath")
    .attr("id", "pacman-clip")
    .append("path")
    .attr("d", pacmanPath);

  svg.append("path")
    .attr("class", "pacman-outline")
    .attr("d", pacmanPath)
    .attr("fill", "#000000")
    .attr("stroke", "#facc15")
    .attr("stroke-width", 4);

  const inside = svg.append("g")
    .attr("clip-path", "url(#pacman-clip)");

  inside.selectAll(".layer-line")
    .data([1, 2, 3])
    .join("line")
    .attr("x1", centerX - pacmanRadius)
    .attr("x2", centerX + pacmanRadius)
    .attr("y1", (d) => top + d * layerHeight)
    .attr("y2", (d) => top + d * layerHeight)
    .attr("stroke", "white")
    .attr("stroke-width", 1)
    .attr("stroke-opacity", 0.09)
    .attr("stroke-dasharray", "3,8");

  const dotSelection = inside.append("g")
    .selectAll("circle")
    .data(nodes)
    .join("circle")
    .attr("class", "game-dot")
    .attr("cx", (game) => 2 * centerX - game.x)
    .attr("cy", (game) => game.y)
    .attr("r", (game) => game.radius)
    .attr("fill", (game) => colors.get(game.year))
    .attr("fill-opacity", 0.95);

  dotSelection.append("title")
    .text((game) =>
      `${game.title}\n` +
      `Platform: ${game.console || "Not listed"}\n` +
      `Year: ${game.year}\n` +
      `Main story: ${game.hours.toFixed(1)} hours\n` +
      "Click a duration checkpoint in the legend to hide/show its group."
    );

  const counts = d3.rollup(
    games,
    (group) => group.length,
    (game) => game.year
  );

  const labels = svg.append("g")
    .selectAll("g")
    .data(years)
    .join("g")
    .attr("transform", (d, i) => {
      const layerCenter = top + (i + 0.5) * layerHeight;
      const labelOffset = yearOffsets.get(d.year);
      return `translate(80, ${layerCenter + labelOffset})`;
    });

  labels.append("text")
    .attr("class", "year-number")
    .attr("fill", (d) => d.color)
    .attr("font-size", 22)
    .attr("font-weight", "bold")
    .text((d) => d.year);

  labels.append("text")
    .attr("y", 22)
    .attr("fill", "#d1d5db")
    .attr("font-size", 13)
    .text((d) => `${counts.get(d.year) || 0} games`);

  const maxHoursSlider = document.querySelector("#max-hours");
  const maxHoursValue = document.querySelector("#max-hours-value");
  const resetSizeFiltersButton = document.querySelector("#reset-size-filters");
  const sizeFilterStatus = document.querySelector("#size-filter-status");
  const defaultMaxHours = 60;
  const enabledSizeGroups = new Set(["under10", "10to30", "over30"]);

  maxHoursSlider.max = String(Math.ceil(maxHours));
  maxHoursSlider.value = String(Math.min(defaultMaxHours, Math.ceil(maxHours)));
  maxHoursSlider.disabled = false;
  resetSizeFiltersButton.disabled = false;

  function sizeGroup(hours) {
    if (hours <= 10) return "under10";
    if (hours <= 30) return "10to30";
    return "over30";
  }

  function applySizeFilters() {
    const selectedMax = Number(maxHoursSlider.value);
    const isVisible = (game) =>
      game.hours <= selectedMax && enabledSizeGroups.has(sizeGroup(game.hours));

    dotSelection.attr("display", (game) => isVisible(game) ? null : "none");

    for (const year of years) {
      const visibleCount = games.filter(
        (game) => game.year === year.year && isVisible(game)
      ).length;

      labels.filter((item) => item.year === year.year)
        .select("text:last-child")
        .text(`${visibleCount.toLocaleString()} games`);
    }

    const visibleCount = games.filter(isVisible).length;
    maxHoursValue.textContent = `${selectedMax} hours`;
    sizeFilterStatus.textContent =
      `${visibleCount.toLocaleString()} of ${games.length.toLocaleString()} games shown`;

    sizeItems
      .attr("aria-pressed", (item) => String(enabledSizeGroups.has(item.group)))
      .attr("opacity", (item) => enabledSizeGroups.has(item.group) ? 1 : 0.35);
  }

  maxHoursSlider.addEventListener("input", applySizeFilters);
  resetSizeFiltersButton.addEventListener("click", () => {
    maxHoursSlider.value = String(Math.min(defaultMaxHours, Math.ceil(maxHours)));
    enabledSizeGroups.clear();
    ["under10", "10to30", "over30"].forEach((group) => enabledSizeGroups.add(group));
    applySizeFilters();
  });

  if (isMsPacman) {
    const bow = svg.append("g")
      .attr("transform", "translate(747, 127) rotate(12)")
      .attr("aria-hidden", "true");

    bow.append("path")
      .attr(
        "d",
        "M 0 0 C -31 -39 -65 -18 -38 7 C -62 29 -34 51 0 10 C 33 51 61 29 38 7 C 65 -18 31 -39 0 0 Z"
      )
      .attr("fill", "#FF0000")
      .attr("stroke", "#B91C1C")
      .attr("stroke-width", 4);

    bow.append("circle")
      .attr("r", 8)
      .attr("fill", "#FF0000");
  }

  function applyPalette(palette) {
    for (const [year, color] of palette) {
      colors.set(year, color);
    }

    inside.selectAll("circle")
      .attr("fill", (game) => colors.get(game.year));

    labels.selectAll(".year-number")
      .attr("fill", (year) => colors.get(year.year));

    svg.select(".pacman-outline")
      .attr(
        "stroke",
        palette === nostalgiaColors ? nostalgiaColors.get(2000) : "#facc15"
      );
  }

  if (startInNostalgiaMode) {
    applyPalette(nostalgiaColors);
    nostalgiaButton?.setAttribute("aria-pressed", "true");
    document.body.classList.add("nostalgia-mode");
  }

  if (nostalgiaButton) {
    nostalgiaButton.addEventListener("click", () => {
      const enabled = nostalgiaButton.getAttribute("aria-pressed") !== "true";
      nostalgiaButton.setAttribute("aria-pressed", String(enabled));
      applyPalette(enabled ? nostalgiaColors : originalColors);
      document.body.classList.toggle("nostalgia-mode", enabled);
    });
  }

  const sizeLegend = svg.append("g")
    .attr("transform", `translate(${width / 2}, 780)`);

  sizeLegend.append("text")
    .attr("text-anchor", "middle")
    .attr("y", -20)
    .attr("fill", "white")
    .attr("font-size", 16)
    .attr("font-weight", "bold")
    .text("Estimated main-story length (dot sizes cap at 60 hours)");

  const exampleHours = [
    { hours: 10, group: "under10", label: "≤10 hours" },
    { hours: 30, group: "10to30", label: ">10–30 hours" },
    { hours: 60, group: "over30", label: ">30 hours (size cap: 60)" }
  ];
  const itemSpacing = 190;

  const sizeItems = sizeLegend.selectAll(".size-item")
    .data(exampleHours)
    .join("g")
    .attr("class", "size-item")
    .attr("role", "button")
    .attr("tabindex", 0)
    .attr("aria-label", (item) => `Toggle ${item.label}`)
    .style("cursor", "pointer")
    .attr(
      "transform",
      (item, i) =>
        `translate(${(i - (exampleHours.length - 1) / 2) * itemSpacing}, 8)`
    );

  function toggleSizeGroup(item) {
    if (enabledSizeGroups.has(item.group)) {
      enabledSizeGroups.delete(item.group);
    } else {
      enabledSizeGroups.add(item.group);
    }
    applySizeFilters();
  }

  sizeItems
    .on("click", (event, item) => toggleSizeGroup(item))
    .on("keydown", (event, item) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        toggleSizeGroup(item);
      }
    });

  sizeItems.append("circle")
    .attr("cx", -34)
    .attr("r", (item) => radiusScale(item.hours))
    .attr("fill", "none")
    .attr("stroke", "white");

  sizeItems.append("text")
    .attr("x", -15)
    .attr("y", 5)
    .attr("fill", "white")
    .attr("font-size", 14)
    .text((item) => item.label);

  applySizeFilters();

  svg.append("text")
    .attr("x", width / 2)
    .attr("y", 835)
    .attr("text-anchor", "middle")
    .attr("fill", "#9ca3af")
    .attr("font-size", 12)
    .text(
      "Source: HowLongToBeat dataset. Original game entries with a positive main-story estimate, released 2000–2004."
    );

  document.querySelector("#chart").replaceChildren(svg.node());
  status.textContent =
    `${games.length.toLocaleString()} HowLongToBeat games loaded for 2000–2004. Hover over a dot for details.`;
} catch (error) {
  console.error(error);
  status.textContent =
    "Could not load the chart. Make sure ms_pacman_games.csv is next to this script and open ms-pacman.html through a local web server.";
  status.classList.add("error");
}