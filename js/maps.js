/* figures 1 and 2: electricity access world maps, 2000 and 2019 (choropleth)
 *
 * Both maps share one color scale so the two years can be compared directly.
 * Hovering a country highlights it on both maps and shows its 2000 and 2019 values.
 * Clicking a country adds it to the Figure 5 line chart.
 */
(function () {
  const maps = [
    { year: 2000, chart: "#fig1-chart", legend: "#fig1-legend" },
    { year: 2019, chart: "#fig2-chart", legend: "#fig2-legend" },
  ];

  // Share of the population with access, in 5 classes. Most countries are near 100%,
  // so the top class starts at 95% to separate "almost everyone" from "most people".
  const thresholds = [25, 50, 75, 95];
  const classLabels = ["Under 25%", "25–50%", "50–75%", "75–95%", "95% or more"];
  const classColors = d3.range(1, 6).map((i) => `var(--seq-${i})`); // defined in css/style.css
  const color = d3.scaleThreshold().domain(thresholds).range(classColors);

  const width = 900;
  const height = 440;

  const tooltip = d3.select("#map-tooltip");
  const percent = (v) => (v == null ? "no data" : v.toFixed(1) + "%");

  Promise.all([
    d3.json("data/world_countries.geojson"),
    d3.csv("data/electricity_access.csv", d3.autoType),
  ]).then(([world, rows]) => {
    // code -> { name, byYear: Map(year -> access) }
    const countries = new Map();
    for (const [code, countryRows] of d3.group(rows, (d) => d.code)) {
      countries.set(code, {
        name: countryRows[0].country,
        byYear: new Map(countryRows.map((d) => [d.year, d.access])),
      });
    }
    const valueFor = (code, year) => countries.get(code)?.byYear.get(year) ?? null;
    const nameFor = (f) => countries.get(f.id)?.name ?? f.properties.name;

    const projection = d3.geoEqualEarth().fitSize([width, height], world);
    const path = d3.geoPath(projection);

    for (const m of maps) {
      const svg = d3.select(m.chart)
        .attr("class", null) // remove the "In progress" placeholder style
        .text("")
        .append("svg")
        .attr("class", "map")
        .attr("viewBox", `0 0 ${width} ${height}`)
        .attr("role", "img")
        .attr("aria-label", `World map of electricity access in ${m.year}`);

      // Diagonal hatch for countries with no data for this year.
      svg.append("defs")
        .append("pattern")
        .attr("id", `no-data-${m.year}`)
        .attr("width", 5)
        .attr("height", 5)
        .attr("patternUnits", "userSpaceOnUse")
        .attr("patternTransform", "rotate(45)")
        .call((p) => p.append("rect").attr("width", 5).attr("height", 5).attr("class", "no-data-bg"))
        .call((p) => p.append("line").attr("y2", 5).attr("class", "no-data-line"));

      svg.append("path")
        .attr("class", "sphere")
        .attr("d", path({ type: "Sphere" }));

      svg.append("g")
        .selectAll("path")
        .data(world.features)
        .join("path")
        .attr("class", "country")
        .attr("d", path)
        .attr("fill", (f) => {
          const v = valueFor(f.id, m.year);
          return v == null ? `url(#no-data-${m.year})` : color(v);
        })
        .on("mouseenter", (event, f) => {
          highlight(f.id);
          showTooltip(event, f);
        })
        .on("mousemove", (event, f) => showTooltip(event, f))
        .on("mouseleave", () => {
          highlight(null);
          tooltip.property("hidden", true);
        })
        .on("click", (event, f) => {
          if (!countries.has(f.id)) return;
          document.dispatchEvent(new CustomEvent("country-selected", { detail: { name: nameFor(f) } }));
        });

      drawLegend(m.legend);
    }

    // Outline the hovered country on both maps and bring it to the front.
    function highlight(code) {
      d3.selectAll(".map .country")
        .classed("active", (f) => f.id === code)
        .filter((f) => f.id === code)
        .raise();
    }

    function showTooltip(event, f) {
      const start = valueFor(f.id, 2000);
      const end = valueFor(f.id, 2019);
      const change = start != null && end != null
        ? `\nChange: ${d3.format("+.1f")(end - start)} points`
        : "";
      const hint = countries.has(f.id) ? "\nClick to add to the line chart" : "";

      tooltip
        .property("hidden", false)
        .text(`${nameFor(f)}\n2000: ${percent(start)}\n2019: ${percent(end)}${change}${hint}`);

      // Keep the tooltip on screen: flip to the left of the mouse near the right edge.
      const box = tooltip.node().getBoundingClientRect();
      const left = event.clientX + 12 + box.width > window.innerWidth
        ? event.clientX - 12 - box.width
        : event.clientX + 12;
      tooltip.style("left", left + "px").style("top", event.clientY + 12 + "px");
    }
  });

  function drawLegend(selector) {
    const items = d3.select(selector)
      .selectAll("li")
      .data([...classLabels.map((label, i) => ({ label, fill: classColors[i] })),
             { label: "No data", noData: true }])
      .join("li");

    items.append("span")
      .attr("class", (d) => (d.noData ? "swatch no-data" : "swatch"))
      .style("background", (d) => d.fill ?? null);

    items.append("span").text((d) => d.label);
  }
})();