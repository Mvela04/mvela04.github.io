import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7/+esm";

const status = document.querySelector("#status");
const nostalgiaButton = document.querySelector("#nostalgia-toggle");
const pageParams = new URLSearchParams(location.search);
const isMsPacman = pageParams.get("character") === "ms";
const startInNostalgiaMode = pageParams.get("nostalgia") === "1";

try {
  const rows = await d3.csv(new URL("./data/video_games.csv", import.meta.url));

  const years = [
    { year: 2005, color: "#FF0000" },
    { year: 2006, color: "#FFB8FF" },
    { year: 2007, color: "#00FFFF" },
    { year: 2008, color: "#FFB852" }
  ];

  const yearIndex = new Map(years.map((item, index) => [item.year, index]));
  const originalColors = new Map(years.map((item) => [item.year, item.color]));
  const nostalgiaColors = new Map([
    [2005, "#7F7F7F"],
    [2006, "#634194"],
    [2007, "#FFFD61"],
    [2008, "#ED8433"]
  ]);
  const colors = new Map(originalColors);
  const yearOffsets = new Map([
    [2005, -25],
    [2006, -72],
    [2007, -24],
    [2008, -8]
  ]);

  const games = rows
    .map((row) => ({
      title: row.Title,
      console: row["Release.Console"],
      year: Number(row["Release.Year"]),
      hours: Number(row["Length.Main Story.Average"])
    }))
    .filter((game) =>
      colors.has(game.year) &&
      Number.isFinite(game.hours) &&
      game.hours > 0
    );

  if (isMsPacman) {
    document.querySelector("#chart-title").textContent =
      "Ms. Pac-Man Game Lengths, 2005–2008";
  }

  const width = 1000;
  const height = 850;
  const centerX = 520;
  const centerY = 395;
  const pacmanRadius = 310;
  const mouthAngle = Math.PI / 5;

  const top = centerY - pacmanRadius;
  const bottom = centerY + pacmanRadius;
  const layerHeight = (bottom - top) / years.length;
  const maxHours = d3.max(games, (game) => game.hours) || 1;

  const radiusScale = d3.scaleSqrt()
    .domain([0, maxHours])
    .range([0, 15]);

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
        node.year === 2005 ? centerX + 150 :
        node.year === 2006 ? centerX - 75 :
        node.year === 2007 ? centerX - 95 :
        centerX - 35
      ).strength(0.06)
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
      `${isMsPacman ? "Ms. Pac-Man" : "Pac-Man"}-shaped visualization of video game main-story lengths, grouped by release year from 2005 to 2008`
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
    .text(`${isMsPacman ? "Ms. Pac-Man" : "Pac-Man"}: Game Lengths, 2005–2008`);

  svg.append("text")
    .attr("x", width / 2)
    .attr("y", 64)
    .attr("text-anchor", "middle")
    .attr("fill", "#cbd5e1")
    .attr("font-size", 15)
    .text("Each dot is a game release. Dot area represents average main-story hours.");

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

  inside.append("g")
    .selectAll("circle")
    .data(nodes)
    .join("circle")
    .attr("cx", (game) => isMsPacman ? 2 * centerX - game.x : game.x)
    .attr("cy", (game) => game.y)
    .attr("r", (game) => game.radius)
    .attr("fill", (game) => colors.get(game.year))
    .attr("fill-opacity", 0.95)
    .append("title")
    .text((game) =>
      `${game.title}\n` +
      `Console: ${game.console}\n` +
      `Year: ${game.year}\n` +
      `Average main story: ${game.hours.toFixed(1)} hours`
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
    .text((d) => `${counts.get(d.year) || 0} game releases`);

  if (isMsPacman) {
    const bow = svg.append("g")
      .attr("transform", "translate(747, 127) rotate(12)")
      .attr("aria-hidden", "true");

    bow.append("path")
      .attr(
        "d",
        "M 0 0 C -31 -39 -65 -18 -38 7 C -62 29 -34 51 0 10 C 33 51 61 29 38 7 C 65 -18 31 -39 0 0 Z"
      )
      .attr("fill", "#111318")
      .attr("stroke", "#facc15")
      .attr("stroke-width", 4);

    bow.append("circle")
      .attr("r", 8)
      .attr("fill", "#facc15");

    svg.append("ellipse")
      .attr("cx", 644)
      .attr("cy", 262)
      .attr("rx", 12)
      .attr("ry", 20)
      .attr("fill", "#f9fafb")
      .attr("stroke", "#111318")
      .attr("stroke-width", 3)
      .attr("aria-hidden", "true");

    svg.append("circle")
      .attr("cx", 647)
      .attr("cy", 263)
      .attr("r", 5)
      .attr("fill", "#111318")
      .attr("aria-hidden", "true");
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
        palette === nostalgiaColors ? nostalgiaColors.get(2005) : "#facc15"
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
    .attr("y", -42)
    .attr("fill", "white")
    .attr("font-size", 16)
    .attr("font-weight", "bold")
    .text("Average main-story length");

  sizeLegend.append("text")
    .attr("text-anchor", "middle")
    .attr("y", -22)
    .attr("fill", "#cbd5e1")
    .attr("font-size", 12)
    .text("Click a size group to hide or restore its dots");

  const sizeGroups = [
    { key: "small", exampleHours: 10, label: "≤10 hours" },
    { key: "medium", exampleHours: 30, label: ">10–30 hours" },
    { key: "large", exampleHours: 60, label: ">30 hours" }
  ];

  const activeSizeGroups = new Set(
    sizeGroups.map((group) => group.key)
  );

  const sizeSlider = document.querySelector("#max-hours");
  const sizeSliderValue = document.querySelector("#max-hours-value");
  const sizeResetButton = document.querySelector("#reset-size-filters");
  const sizeFilterStatus = document.querySelector("#size-filter-status");

  let maxHoursShown = Math.ceil(maxHours);

  sizeSlider.max = String(Math.ceil(maxHours));
  sizeSlider.value = String(Math.ceil(maxHours));
  sizeSlider.disabled = false;
  sizeResetButton.disabled = false;

  const sizeItems = sizeLegend.selectAll(".size-item")
    .data(sizeGroups)
    .join("g")
    .attr("class", "size-item size-filter-item")
    .attr("role", "button")
    .attr("tabindex", 0)
    .attr("aria-pressed", "true")
    .attr("transform", (_, index) =>
      `translate(${(index - 1) * 220}, 12)`
    );

  sizeItems.append("circle")
    .attr("cx", -50)
    .attr("r", (group) =>
      radiusScale(Math.min(group.exampleHours, maxHours))
    )
    .attr("fill", "none")
    .attr("stroke", "white")
    .attr("stroke-width", 2);

  sizeItems.append("text")
    .attr("x", -30)
    .attr("y", 5)
    .attr("fill", "white")
    .attr("font-size", 13)
    .text((group) => group.label);

  function sizeGroupFor(hours) {
    if (hours <= 10) return "small";
    if (hours <= 30) return "medium";
    return "large";
  }

  function updateSizeFilters() {
    inside.selectAll("circle")
      .attr("display", (game) => {
        const groupIsSelected =
          activeSizeGroups.has(sizeGroupFor(game.hours));

        return groupIsSelected && game.hours <= maxHoursShown
          ? null
          : "none";
      });

    sizeItems
      .attr("aria-pressed", (group) =>
        String(activeSizeGroups.has(group.key))
      )
      .attr("aria-label", (group) => {
        const selected = activeSizeGroups.has(group.key);

        return `${group.label} dot group. ` +
          `${selected ? "Shown" : "Hidden"}; activate to ` +
          `${selected ? "hide" : "show"} this group.`;
      })
      .style("opacity", (group) =>
        activeSizeGroups.has(group.key) ? 1 : 0.38
      );

    sizeSliderValue.textContent = `${maxHoursShown} hours`;

    const visibleCount = games.filter((game) =>
      activeSizeGroups.has(sizeGroupFor(game.hours)) &&
      game.hours <= maxHoursShown
    ).length;

    sizeFilterStatus.textContent =
      `Showing ${visibleCount.toLocaleString()} of ` +
      `${games.length.toLocaleString()} games.`;
  }

  function toggleSizeGroup(groupKey) {
    if (activeSizeGroups.has(groupKey)) {
      activeSizeGroups.delete(groupKey);
    } else {
      activeSizeGroups.add(groupKey);
    }

    updateSizeFilters();
  }

  sizeItems
    .on("click", (event, group) => toggleSizeGroup(group.key))
    .on("keydown", (event, group) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        toggleSizeGroup(group.key);
      }
    });

  sizeSlider.addEventListener("input", () => {
    maxHoursShown = Number(sizeSlider.value);
    updateSizeFilters();
  });

  sizeResetButton.addEventListener("click", () => {
    for (const group of sizeGroups) {
      activeSizeGroups.add(group.key);
    }

    maxHoursShown = Math.ceil(maxHours);
    sizeSlider.value = String(maxHoursShown);
    updateSizeFilters();
  });

  updateSizeFilters();

  svg.append("text")
    .attr("x", width / 2)
    .attr("y", 835)
    .attr("text-anchor", "middle")
    .attr("fill", "#9ca3af")
    .attr("font-size", 12)
    .text(
      "Source: CORGIS Video Games dataset. Entries without a positive story length are excluded."
    );

  document.querySelector("#chart").replaceChildren(svg.node());

  status.textContent =
    `${games.length} games loaded. Hover over a dot for game details.` +
    (isMsPacman
      ? " Ms. Pac-Man uses the same releases and visualization."
      : "");
} catch (error) {
  console.error(error);
  status.textContent =
    "Could not load the chart. Make sure data/video_games.csv is present and open the page through a local web server.";
  status.classList.add("error");
}