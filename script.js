// ---------- Settings ----------
const parts  = ["distance", "traffic", "fees", "start", "tip", "tolls"];
const labels = { start: "Start charge", distance: "Distance", traffic: "Traffic time",
                 fees: "Fees & taxes", tolls: "Tolls", tip: "Tip" };
// Blue = traffic everywhere (bars, key, tooltip)
const colors = { start: "#c8c8c8", distance: "#f47230", traffic: "#257de0",
                 fees: "#6a4ce2", tolls: "#9c9c9c", tip: "#00b894" };

const plotW = 440, plotH = 280;
const margin = { top: 34, right: 12, bottom: 40, left: 52 };
const hours = d3.range(24);
const hourLabel = h => h === 0 ? "12 AM" : h < 12 ? h + " AM" : h === 12 ? "12 PM" : (h - 12) + " PM";

const trafficShare = d => d.traffic / d.total;   // share of the fare spent in traffic
let color;                                        // set after data loads

const tooltip = d3.select("#tooltip");
const panels = [];
let weekdayRows, weekendRows;

// ---------- Color key ----------
function drawKey(maxShare) {
  const w = 180, h = 10, kx = 290;
  const svg = d3.select("#key").append("svg").attr("width", 520).attr("height", 40);

  const grad = svg.append("defs").append("linearGradient").attr("id", "trafficGrad");
  d3.range(0, 1.01, 0.25).forEach(t => grad.append("stop")
    .attr("offset", t * 100 + "%").attr("stop-color", color(t * maxShare)));

  svg.append("text").attr("class", "key-text").attr("x", 0).attr("y", 25)
     .text("Bar color = share of the fare spent in traffic:");
  svg.append("rect").attr("x", kx).attr("y", 16).attr("width", w).attr("height", h)
     .attr("rx", 2).attr("fill", "url(#trafficGrad)");
  svg.append("text").attr("class", "key-text").attr("x", kx).attr("y", 38).text("0%");
  svg.append("text").attr("class", "key-text").attr("x", kx + w).attr("y", 38)
     .attr("text-anchor", "end").text(d3.format(".0%")(maxShare));
}

// ---------- One panel (weekday or weekend) ----------
function drawPanel(rows, title, y) {
  const width  = margin.left + plotW + margin.right;
  const height = margin.top + plotH + margin.bottom;
  const x = d3.scaleBand().domain(hours)
              .range([margin.left, margin.left + plotW]).padding(0.2);

  const svg = d3.select("#chart").append("svg").attr("width", width).attr("height", height);

  const bars = svg.append("g").selectAll("rect").data(rows).join("rect")
    .attr("class", "bar")
    .attr("x", d => x(d.hour)).attr("width", x.bandwidth())
    .attr("y", d => y(d.median_miles))
    .attr("height", d => y(0) - y(d.median_miles))
    .attr("fill", d => color(trafficShare(d)));

  svg.append("g").attr("class", "axis")
     .attr("transform", `translate(0,${margin.top + plotH})`)
     .call(d3.axisBottom(x).tickValues([0, 3, 6, 9, 12, 15, 18, 21]).tickFormat(hourLabel));
  svg.append("g").attr("class", "axis")
     .attr("transform", `translate(${margin.left},0)`)
     .call(d3.axisLeft(y).ticks(5).tickFormat(d => d + " mi"));

  svg.append("text").attr("class", "panel-title")
     .attr("x", margin.left).attr("y", 16).text(title);
  svg.append("text").attr("class", "axis-title")
     .attr("x", margin.left + plotW / 2).attr("y", height - 4)
     .attr("text-anchor", "middle").text("Pickup hour");

  // Invisible full-height hover columns (easier to hit than short bars)
  svg.append("g").selectAll("rect").data(hours).join("rect")
    .attr("x", h => x(h) - x.step() * x.paddingInner() / 2)
    .attr("width", x.step())
    .attr("y", margin.top).attr("height", plotH)
    .attr("fill", "transparent")
    .on("mousemove", (event, h) => showHour(h, event))
    .on("mouseleave", hideHour);

  panels.push({ bars, svg, x, y });
}

// ---------- Annotations ----------
// Bracket above a range of hours, with text on top
function bracket(p, h1, h2, miles, lines) {
  const x1 = p.x(h1), x2 = p.x(h2) + p.x.bandwidth(), yy = p.y(miles);
  const g = p.svg.append("g").attr("class", "note");
  g.append("path").attr("d", `M${x1},${yy + 5}V${yy}H${x2}V${yy + 5}`);
  g.selectAll("text").data(lines).join("text")
    .attr("x", (x1 + x2) / 2).attr("text-anchor", "middle")
    .attr("y", (d, i) => yy - 8 - (lines.length - 1 - i) * 14)
    .text(d => d);
}

// Text to the right of one bar, with a short leader line
function callout(p, hour, row, lines) {
  const bx = p.x(hour) + p.x.bandwidth(), by = p.y(row.median_miles);
  const tx = bx + 14;
  const g = p.svg.append("g").attr("class", "note");
  g.append("path").attr("d", `M${bx + 2},${by + 6}L${tx - 3},${by + 6}`);
  g.selectAll("text").data(lines).join("text")
    .attr("x", tx).attr("y", (d, i) => by + 10 + i * 14)
    .text(d => d);
}

// ---------- Hover: same hour in both panels + breakdown tooltip ----------
function showHour(hour, event) {
  panels.forEach(p => p.bars.classed("active", d => d.hour === hour));

  const wd = weekdayRows[hour], we = weekendRows[hour];
  const money = v => "$" + v.toFixed(2);
  const pct = (row, k) => Math.round(row[k] / row.total * 100) + "%";
  const num = d3.format(",");

  let html = `<strong>${hourLabel(hour)} pickups: what you pay for</strong>
    <table><tr><td></td><td colspan="2"><b>Weekday</b></td><td colspan="2"><b>Weekend</b></td></tr>`;
  parts.forEach(k => {
    html += `<tr><td><span class="swatch" style="background:${colors[k]}"></span>${labels[k]}</td>
      <td>${money(wd[k])}</td><td class="pct">${pct(wd, k)}</td>
      <td>${money(we[k])}</td><td class="pct">${pct(we, k)}</td></tr>`;
  });
  html += `
    <tr class="sep"><td><b>Total paid</b></td><td colspan="2"><b>${money(wd.total)}</b></td><td colspan="2"><b>${money(we.total)}</b></td></tr>
    <tr class="sep ctx"><td>Typical trip distance</td><td colspan="2">${wd.median_miles.toFixed(2)} mi</td><td colspan="2">${we.median_miles.toFixed(2)} mi</td></tr>
    <tr class="ctx"><td>Typical trip time</td><td colspan="2">${Math.round(wd.median_minutes)} min</td><td colspan="2">${Math.round(we.median_minutes)} min</td></tr>
    <tr class="ctx"><td>Median speed</td><td colspan="2">${wd.median_speed.toFixed(1)} mph</td><td colspan="2">${we.median_speed.toFixed(1)} mph</td></tr>
    <tr class="ctx"><td>Trips in sample</td><td colspan="2">${num(wd.trips)}</td><td colspan="2">${num(we.trips)}</td></tr>
    </table>`;

  tooltip.html(html).style("opacity", 1);
  const box = tooltip.node().getBoundingClientRect();
  const left = event.pageX + 16 + box.width > window.scrollX + window.innerWidth
               ? event.pageX - 16 - box.width : event.pageX + 16;
  tooltip.style("left", left + "px").style("top", (event.pageY + 16) + "px");
}

function hideHour() {
  panels.forEach(p => p.bars.classed("active", false));
  tooltip.style("opacity", 0);
}

// ---------- Load data and draw ----------
d3.csv("fare_by_hour.csv", d3.autoType).then(data => {
  const byType = type => data.filter(d => d.day_type === type).sort((a, b) => a.hour - b.hour);
  weekdayRows = byType("weekday");
  weekendRows = byType("weekend");

  // ONE shared color scale: 0% → light blue, highest share → dark blue
  const maxShare = d3.max(data, trafficShare);
  color = d3.scaleLinear().domain([0, maxShare]).range(["#dcebfb", "#0b4a9e"]);

  // ONE shared y-scale (miles), starting at 0
  const y = d3.scaleLinear()
              .domain([0, d3.max(data, d => d.median_miles)]).nice()
              .range([margin.top + plotH, margin.top]);

  drawKey(maxShare);
  drawPanel(weekdayRows, "Weekdays: typical trip distance", y);
  drawPanel(weekendRows, "Weekends: typical trip distance", y);

  const [wdP, weP] = panels;
  bracket(wdP, 11, 15, 1.65, ["Shortest trips, darkest bars:", "traffic crawls at about 6–7 mph"]);
  callout(weP, 5, weekendRows[5], ["Early morning: longer, faster trips,",
                                   "so little of the fare goes to traffic"]);
});