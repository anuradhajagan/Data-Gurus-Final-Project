/* figure 4: ten countries with the largest improvements, 2000–2019 (bar chart) */
(function () {
  const count = 10;

  const width = 900;
  const height = 440;
  const margin = { top: 40, right: 16, bottom: 64, left: 48 };
  const w = width - margin.left - margin.right;
  const h = height - margin.top - margin.bottom;

  const section = d3.select("#figure-4");

  section.insert("div", "#fig4-chart")
    .attr("class", "controls")
    .html(`
      <label for="fig4-region">Region:</label>
      <select id="fig4-region"><option value="">All regions</option></select>
      <span class="swatch-key"><i class="focus"></i>Sub-Saharan Africa</span>
      <span class="swatch-key"><i></i>Other regions</span>
    `);
  section.append("div").attr("id", "fig4-tooltip").attr("class", "tooltip").property("hidden", true);
  section.append("p").attr("id", "fig4-note").attr("class", "callout");

  const svg = d3.select("#fig4-chart")
    .attr("class", "chart-card")
    .text("")
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("role", "img")
    .attr("aria-label", "Bar chart of the change in electricity access from 2000 to 2019 by country");

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3.scaleBand().range([0, w]).padding(0.1);
  const y = d3.scaleLinear().domain([0, 100]).range([h, 0]);

  g.append("g")
    .attr("class", "grid")
    .call(d3.axisLeft(y).ticks(5).tickSize(-w).tickFormat(""));

  g.append("g")
    .attr("class", "axis")
    .call(d3.axisLeft(y).ticks(5).tickFormat((d) => "+" + d))
    .call((axis) => axis.select(".domain").remove());
  g.append("line").attr("class", "reference-line").style("stroke-dasharray", "none").attr("x2", w).attr("y1", h).attr("y2", h);

  g.append("text").attr("class", "axis-title").attr("x", -margin.left + 4).attr("y", -22)
    .text("Percentage points gained, 2000 to 2019");

  const rowsGroup = g.append("g");
  const tooltip = d3.select("#fig4-tooltip");

  let changes = [];

  d3.csv("data/electricity_access.csv", d3.autoType).then((rows) => {
    for (const [country, countryRows] of d3.group(rows, (d) => d.country)) {
      const start = countryRows.find((d) => d.year === 2000)?.access;
      const end = countryRows.find((d) => d.year === 2019)?.access;
      if (start == null || end == null) continue;
      changes.push({ country, region: countryRows[0].region, start, end, change: end - start });
    }

    d3.select("#fig4-region")
      .selectAll("option.region")
      .data([...new Set(changes.map((d) => d.region))].sort())
      .join("option")
      .attr("class", "region")
      .attr("value", (d) => d)
      .text((d) => d);

    draw();
  });

  // Break a long country name into short lines so it fits under its bar.
  function nameLines(name) {
    const lines = [];
    for (const word of name.split(" ")) {
      const last = lines[lines.length - 1];
      if (last && (last + " " + word).length <= 11) lines[lines.length - 1] = last + " " + word;
      else lines.push(word);
    }
    return lines;
  }

  function draw() {
    const region = d3.select("#fig4-region").property("value");
    const rows = changes
      .filter((d) => !region || d.region === region)
      .sort((a, b) => d3.descending(a.change, b.change))
      .slice(0, count);
    const color = (d) => (d.region === "Sub-Saharan Africa" ? "var(--series-2)" : "var(--series-1)");
    const from = () => y(0);
    const to = (d) => y(Math.max(0, d.change));
    const t = svg.transition().duration(800);

    x.domain(rows.map((d) => d.country));
    const center = (d) => x(d.country) + x.bandwidth() / 2;


    const row = rowsGroup.selectAll("g.column")
      .data(rows, (d) => d.country)
      .join(
        (enter) => {
          const e = enter.append("g")
            .attr("class", "column")
            .attr("transform", (d) => `translate(${center(d)},0)`)
            .style("opacity", 0);
          e.append("rect").attr("class", "hit").attr("x", -x.bandwidth() / 2).attr("y", -margin.top).attr("width", x.bandwidth()).attr("height", height);
          e.append("line").attr("class", "span").attr("y1", from).attr("y2", from);
          e.append("text").attr("class", "bar-value").attr("text-anchor", "middle").attr("y", from);
          e.append("text").attr("class", "bar-name").attr("text-anchor", "middle").style("font-size", "11px")
            .selectAll("tspan")
            .data((d) => nameLines(d.country))
            .join("tspan")
            .attr("x", 0)
            .attr("y", (line, i) => h + 18 + i * 13)
            .text((line) => line);
          return e;
        },
        (update) => update,
        (exit) => exit.transition(t).style("opacity", 0).remove()
      );

    row.on("mouseenter", (event, d) => row.style("opacity", (other) => (other === d ? 1 : 0.3)))
      .on("mousemove", (event, d) => showTooltip(event, d))
      .on("mouseleave", () => {
        row.style("opacity", 1);
        tooltip.property("hidden", true);
      })
      .on("click", (event, d) => {
        document.dispatchEvent(new CustomEvent("country-selected", { detail: { name: d.country } }));
      });

    row.transition(t)
      .style("opacity", 1)
      .attr("transform", (d) => `translate(${center(d)},0)`);

    row.select(".span")
      .style("stroke", color)
      .style("stroke-width", x.bandwidth() * 0.6 + "px")
      .style("stroke-linecap", "butt")
      .transition(t)
      .attr("y1", from)
      .attr("y2", to);
    row.select(".bar-value")
      .text((d) => d3.format("+.0f")(d.change) + " pts")
      .transition(t)
      .attr("y", (d) => to(d) - 8);

    d3.select("#fig4-note").text(
      `${rows[0].country} gained the most${region ? " in " + region : ""}: ` +
      `${d3.format("+.0f")(rows[0].change)} pts, from ${rows[0].start.toFixed(0)}% to ${rows[0].end.toFixed(0)}%.`
    );
  }

  function showTooltip(event, d) {
    tooltip
      .property("hidden", false)
      .text(
        `${d.country}\n${d.region}\n2000: ${d.start.toFixed(1)}%\n2019: ${d.end.toFixed(1)}%\n` +
        `Change: ${d3.format("+.1f")(d.change)} points\nClick to add to the line chart`
      );

    const box = tooltip.node().getBoundingClientRect();
    const left = event.clientX + 12 + box.width > window.innerWidth
      ? event.clientX - 12 - box.width
      : event.clientX + 12;
    tooltip.style("left", left + "px").style("top", event.clientY + 12 + "px");
  }
  d3.select("#fig4-region").on("change", draw);
})();