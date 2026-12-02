/* figure 3: ten countries with the lowest electricity access, by year (bar chart) */
(function () {
  const firstYear = 2000;
  const lastYear = 2019;
  const count = 10;
  const focusRegion = "Sub-Saharan Africa";

  const width = 900;
  const height = 400;
  const margin = { top: 28, right: 60, bottom: 36, left: 190 };
  const w = width - margin.left - margin.right;
  const h = height - margin.top - margin.bottom;

  const section = d3.select("#figure-3");
  const heading = section.select("h2");

  section.insert("div", "#fig3-chart")
    .attr("class", "controls")
    .html(`
      <button id="fig3-play" type="button">Play</button>
      <input id="fig3-year" type="range" min="2000" max="2019" step="1" value="2019" aria-label="Year">
      <span id="fig3-year-label" class="year-readout">2019</span>
      <span class="swatch-key"><i class="focus"></i>Sub-Saharan Africa</span>
      <span class="swatch-key"><i></i>Other regions</span>
    `);
  section.append("div").attr("id", "fig3-tooltip").attr("class", "tooltip").property("hidden", true);
  section.append("p").attr("id", "fig3-note").attr("class", "callout");

  const svg = d3.select("#fig3-chart")
    .attr("class", "chart-card")
    .text("")
    .append("svg")
    .attr("viewBox", `0 0 ${width} ${height}`)
    .attr("role", "img")
    .attr("aria-label", "Bar chart of the ten countries with the lowest electricity access");

  const g = svg.append("g").attr("transform", `translate(${margin.left},${margin.top})`);

  const x = d3.scaleLinear().domain([0, 100]).range([0, w]);
  const y = d3.scaleBand().range([0, h]).padding(0.25);

  g.append("g")
    .attr("class", "grid")
    .call(d3.axisBottom(x).ticks(5).tickSize(h).tickFormat(""));

  g.append("g")
    .attr("class", "axis")
    .attr("transform", `translate(0,${h})`)
    .call(d3.axisBottom(x).ticks(5).tickFormat((d) => d + "%"));

  const barsGroup = g.append("g");

  const worldLine = g.append("line").attr("class", "reference-line").attr("y1", -6).attr("y2", h);
  const worldLabel = g.append("text").attr("class", "annotation").attr("y", -12).attr("text-anchor", "end");

  const tooltip = d3.select("#fig3-tooltip");
  const slider = d3.select("#fig3-year");
  const playButton = d3.select("#fig3-play");

  let byYear = new Map();
  let worldByYear = new Map();
  let startByCountry = new Map();
  let timer = null;

  Promise.all([
    d3.csv("data/electricity_access.csv", d3.autoType),
    d3.csv("data/electricity_access_world.csv", d3.autoType),
  ]).then(([rows, worldRows]) => {
    for (const [year, yearRows] of d3.group(rows.filter((d) => d.access != null), (d) => d.year)) {
      byYear.set(year, yearRows.slice().sort((a, b) => d3.ascending(a.access, b.access)));
    }
    worldByYear = new Map(worldRows.map((d) => [d.year, d.access]));
    startByCountry = new Map(rows.filter((d) => d.year === firstYear).map((d) => [d.country, d.access]));
    draw(lastYear, false);
  });

  function draw(year, animate) {
    const rows = byYear.get(year).slice(0, count);
    const t = svg.transition().duration(animate ? 500 : 0);

    y.domain(rows.map((d) => d.country));

    const row = barsGroup.selectAll("g.bar-row")
      .data(rows, (d) => d.country)
      .join(
        (enter) => {
          const e = enter.append("g")
            .attr("class", "bar-row")
            .attr("transform", (d) => `translate(0,${y(d.country)})`)
            .style("opacity", 0);
          e.append("rect").attr("class", "bar").attr("height", y.bandwidth()).attr("width", 0);
          e.append("text").attr("class", "bar-name").attr("x", -8).attr("dy", "0.35em").attr("text-anchor", "end");
          e.append("text").attr("class", "bar-value").attr("dy", "0.35em");
          return e;
        },
        (update) => update,
        (exit) => exit.transition(t).style("opacity", 0).remove()
      );

    row.on("mousemove", (event, d) => showTooltip(event, d, year))
      .on("mouseleave", () => tooltip.property("hidden", true))
      .on("click", (event, d) => {
        document.dispatchEvent(new CustomEvent("country-selected", { detail: { name: d.country } }));
      });

    row.transition(t)
      .style("opacity", 1)
      .attr("transform", (d) => `translate(0,${y(d.country)})`);

    row.select("rect")
      .classed("focus", (d) => d.region === focusRegion)
      .transition(t)
      .attr("height", y.bandwidth())
      .attr("width", (d) => x(d.access));

    row.select(".bar-name")
      .attr("y", y.bandwidth() / 2)
      .text((d) => d.country);

    row.select(".bar-value")
      .attr("y", y.bandwidth() / 2)
      .text((d) => d.access.toFixed(1) + "%")
      .transition(t)
      .attr("x", (d) => x(d.access) + 6);

    const world = worldByYear.get(year);
    worldLine.transition(t).attr("x1", x(world)).attr("x2", x(world));
    worldLabel.transition(t).attr("x", x(world) + 4).text(`World average: ${Math.round(world)}%`);

    const inFocus = rows.filter((d) => d.region === focusRegion).length;
    d3.select("#fig3-year-label").text(year);
    heading.text(`Ten countries with the lowest electricity access in ${year}`);
    d3.select("#fig3-note").text(
      `In ${year}, ${inFocus} of the ${count} countries with the lowest access were in ${focusRegion}. ` +
      `The highest of the ten had ${rows[rows.length - 1].access.toFixed(1)}% access, ` +
      `while the world average was ${Math.round(world)}%.`
    );
  }

  function showTooltip(event, d, year) {
    const start = startByCountry.get(d.country);
    const startText = start == null ? "no data" : start.toFixed(1) + "%";
    tooltip
      .property("hidden", false)
      .text(`${d.country}\n${d.region}\n${year}: ${d.access.toFixed(1)}%\n2000: ${startText}\nClick to add to the line chart`);

    const box = tooltip.node().getBoundingClientRect();
    const left = event.clientX + 12 + box.width > window.innerWidth
      ? event.clientX - 12 - box.width
      : event.clientX + 12;
    tooltip.style("left", left + "px").style("top", event.clientY + 12 + "px");
  }

  slider.on("input", (event) => {
    stop();
    draw(+event.target.value, true);
  });

  playButton.on("click", () => {
    if (timer) return stop();
    let year = +slider.property("value") >= lastYear ? firstYear : +slider.property("value") + 1;
    playButton.text("Pause");
    const step = () => {
      slider.property("value", year);
      draw(year, true);
      if (year >= lastYear) return stop();
      year += 1;
    };
    step();
    timer = d3.interval(step, 800);
  });

  function stop() {
    if (timer) timer.stop();
    timer = null;
    playButton.text("Play");
  }
})();