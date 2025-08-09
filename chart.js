async function drawChart() {
  // 1. Access data

  let dataset = await d3.json("data_ulric_2024.json");
  const localeFR = await d3.json(
    "https://cdn.jsdelivr.net/npm/d3-time-format@3/locale/fr-FR.json"
  );

  const temperatureMinAccessor = (d) => d.tempmin;
  const temperatureMaxAccessor = (d) => d.tempmax;
  const uvAccessor = (d) => d.uvindex;
  const precipitationAccessor = (d) => d.precip;
  const cloudAccessor = (d) => d.cloudcover;
  const dateParser = d3.timeParse("%Y-%m-%d");
  const dateAccessor = (d) => dateParser(d.datetime);
  const precipitationTypeAccessor = (d) => {
    if (!d.preciptype || d.preciptype.length === 0) {
      // Pas de précipitation enregistrée
      return null;
    }
    // Ici, preciptype est un tableau, exemple : ["rain"], ["snow"], ["rain,snow"]
    let typesStr = d.preciptype[0]; // on prend la chaîne du premier élément
    let types = typesStr
      .split(",")
      .map((s) => s.trim())
      .sort();
    // Retourne une chaîne normalisée qui correspond aux clés de la scaleOrdinal
    return types.join(",");
  };

  // 2. Create chart dimensions

  const width = 600;
  let dimensions = {
    width: width,
    height: width,
    radius: width / 2,
    margin: {
      top: 120,
      right: 120,
      bottom: 120,
      left: 120,
    },
  };
  dimensions.boundedWidth =
    dimensions.width - dimensions.margin.left - dimensions.margin.right;
  dimensions.boundedHeight =
    dimensions.height - dimensions.margin.top - dimensions.margin.bottom;
  dimensions.boundedRadius =
    dimensions.radius - (dimensions.margin.left + dimensions.margin.right) / 2;

  // 3. Draw canvas

  const wrapper = d3
    .select("#wrapper")
    .append("svg")
    .attr("width", dimensions.width)
    .attr("height", dimensions.height);

  const bounds = wrapper
    .append("g")
    .style(
      "transform",
      `translate(${dimensions.margin.left + dimensions.boundedRadius}px, ${
        dimensions.margin.top + dimensions.boundedRadius
      }px)`
    )
    .attr("class", "bounds");

  const defs = wrapper.append("defs");

  const gradientId = "temperature-gradient";
  const gradient = defs.append("radialGradient").attr("id", gradientId);

  const numberOfStops = 10;

  const minTemp = d3.min(dataset, temperatureMinAccessor);
  const maxTemp = d3.max(dataset, temperatureMaxAccessor);

  // Création d'une échelle divergente personnalisée allant du bleu au blanc au rouge orangé
  const colorScale = d3
    .scaleDiverging()
    .domain([minTemp, 0, maxTemp])
    .interpolator((t) => {
      if (t < 0.5) {
        // du bleu foncé (#2166ac) au blanc (#f7f7f7)
        return d3.interpolateRgb("#0986d4ff", "#f7f7f7")(t * 2);
      } else {
        // du blanc (#f7f7f7) au rouge orangé (#d73027)
        return d3.interpolateRgb("#f7f7f7", "#fd0d00ff")((t - 0.5) * 2);
      }
    });

  // Création des stops pour le gradient radial selon cette échelle
  d3.range(numberOfStops).forEach((i) => {
    gradient
      .append("stop")
      .attr("offset", `${(i * 100) / (numberOfStops - 1)}%`)
      .attr(
        "stop-color",
        colorScale(minTemp + (i * (maxTemp - minTemp)) / (numberOfStops - 1))
      );
  });

  // 4. Create scales

  const angleScale = d3
    .scaleTime()
    .domain(d3.extent(dataset, dateAccessor))
    .range([0, Math.PI * 2]);

  const radiusScale = d3
    .scaleLinear()
    .domain(
      d3.extent([
        ...dataset.map(temperatureMinAccessor),
        ...dataset.map(temperatureMaxAccessor),
      ])
    )
    .range([0, dimensions.boundedRadius])
    .nice();

  const cloudRadiusScale = d3
    .scaleSqrt()
    .domain(d3.extent(dataset, cloudAccessor))
    .range([1, 8]);

  const precipitationRadiusScale = d3
    .scaleSqrt()
    .domain(d3.extent(dataset, precipitationAccessor))
    .range([1, 10]);

  const precipitationTypes = ["rain", "mixte", "snow"];
  const precipitationTypeColorScale = d3
    .scaleOrdinal()
    .domain(precipitationTypes)
    .range(["#159ee3ff", "#20a9a0ff", "#d8e5ebff"]);

  // 5. Draw peripherals
  // Annotations et légende
  annotationGroup = bounds.append("g");

  const drawAnnotation = (angle, offset, text) => {
    const [x1, y1] = getCoordinatesForAngle(angle, offset);
    const [x2, y2] = getCoordinatesForAngle(angle, 1.6);

    annotationGroup
      .append("line")
      .attr("class", "annotation-line")
      .attr("x1", x1)
      .attr("x2", x2)
      .attr("y1", y1)
      .attr("y2", y2);

    annotationGroup
      .append("text")
      .attr("class", "annotation-text")
      .attr("x", x2 + 6)
      .attr("y", y2)
      .text(text);
  };

  // Tracer les 12 rayons

  const frenchTimeFormat = d3.timeFormatLocale(localeFR);

  const peripherals = bounds.append("g");

  const months = d3.timeMonth.range(...angleScale.domain());

  const getCoordinatesForAngle = (angle, offset = 1) => [
    Math.cos(angle - Math.PI / 2) * dimensions.boundedRadius * offset,
    Math.sin(angle - Math.PI / 2) * dimensions.boundedRadius * offset,
  ];

  const gridLines = months.forEach((month) => {
    const angle = angleScale(month);
    const [x, y] = getCoordinatesForAngle(angle);

    peripherals
      .append("line")
      .attr("x2", x)
      .attr("y2", y)
      .attr("class", "grid-line");

    //Ajouter les étiquettes de mois (en français)
    const [labelX, labelY] = getCoordinatesForAngle(angle, 1.38);
    peripherals
      .append("text")
      .attr("x", labelX)
      .attr("y", labelY)
      .attr("class", "tick-label")
      .text(frenchTimeFormat.format("%b")(month).toUpperCase())
      .style(
        "text-anchor",
        Math.abs(labelX) < 5 ? "middle" : labelX > 0 ? "start" : "end"
      );
  });

  const getXFromDataPoint = (d, offset = 1.4) =>
    getCoordinatesForAngle(angleScale(dateAccessor(d)), offset)[0];
  const getYFromDataPoint = (d, offset = 1.4) =>
    getCoordinatesForAngle(angleScale(dateAccessor(d)), offset)[1];

  const temperatureTicks = radiusScale.ticks(4);
  const gridCircles = temperatureTicks.map((d) =>
    peripherals
      .append("circle")
      .attr("r", radiusScale(d))
      .attr("class", "grid-line")
  );
  // cercles concentriques et étiquettes de tempértures
  const tickLabelBackgrounds = temperatureTicks.map((d) => {
    return peripherals
      .append("rect")
      .attr("y", -radiusScale(d) - 10)
      .attr("width", 40)
      .attr("height", 20)
      .attr("fill", "#00091a");
  });

  const tickLabels = temperatureTicks.map((d) => {
    return peripherals
      .append("text")
      .attr("x", 4)
      .attr("y", -radiusScale(d) + 2)
      .attr("class", "tick-label-temperature")
      .text(`${d3.format(".0f")(d)}°C`);
  });

  // 6. Draw data
  //Ajout du cercle sous zéro degré

  const containsFreezing = radiusScale.domain()[0] < 0;
  if (containsFreezing) {
    const freezingCircle = bounds
      .append("circle")
      .attr("r", radiusScale(0))
      .attr("class", "freezing-circle");
  }

  //Data - température min-max
  const areaGenerator = d3
    .areaRadial()
    .angle((d) => angleScale(dateAccessor(d)))
    .innerRadius((d) => radiusScale(temperatureMinAccessor(d)))
    .outerRadius((d) => radiusScale(temperatureMaxAccessor(d)));

  const area = bounds
    .append("path")
    .attr("class", "area")
    .attr("d", areaGenerator(dataset))
    .style("fill", `url(#${gradientId})`);

  //Data - indice UV
  const uvIndexTheshold = 8;
  const uvGroup = bounds.append("g");
  const UvOffset = 0.95;

  const highUvDays = uvGroup
    .selectAll("line")
    .data(dataset.filter((d) => uvAccessor(d) > uvIndexTheshold))
    .enter()
    .append("line")
    .attr("class", "uv-line")
    .attr("x1", (d) => getXFromDataPoint(d, UvOffset))
    .attr("x2", (d) => getXFromDataPoint(d, UvOffset + 0.1))
    .attr("y1", (d) => getYFromDataPoint(d, UvOffset))
    .attr("y2", (d) => getYFromDataPoint(d, UvOffset + 0.1));

  //Data - Couvert nuageux
  const cloudGroup = bounds.append("g");
  const cloudOffset = 1.27;

  const cloudDots = cloudGroup
    .selectAll("circle")
    .data(dataset)
    .enter()
    .append("circle")
    .attr("class", "cloud-dot")
    .attr("cx", (d) => getXFromDataPoint(d, cloudOffset))
    .attr("cy", (d) => getYFromDataPoint(d, cloudOffset))
    .attr("r", (d) => cloudRadiusScale(cloudAccessor(d)));

  //Data - précipitations
  const precipitationGroup = bounds.append("g");
  const precipitationOffset = 1.14;
  const precipitationDots = precipitationGroup
    .selectAll("circle")
    .data(dataset.filter((d) => precipitationTypeAccessor(d) !== null))
    .enter()
    .append("circle")
    .attr("class", "precipitation-dot")
    .attr("cx", (d) => getXFromDataPoint(d, precipitationOffset))
    .attr("cy", (d) => getYFromDataPoint(d, precipitationOffset))
    .attr("r", (d) => precipitationRadiusScale(precipitationAccessor(d)))
    .style("opacity", 0.6)
    .style("fill", (d) =>
      precipitationTypeColorScale(precipitationTypeAccessor(d))
    );

  //Annotation
  drawAnnotation(Math.PI * 0.11, cloudOffset, "Couverture nuageuse");
  drawAnnotation(Math.PI * 0.23, precipitationOffset, "Précipitations");
  drawAnnotation(
    Math.PI * 0.734,
    UvOffset + 0.05,
    `Indice UV au-dessus de ${uvIndexTheshold}`
  );
  drawAnnotation(Math.PI * 0.7, 0.5, "Température");
  if (containsFreezing) {
    drawAnnotation(
      Math.PI * 0.9,
      radiusScale(0) / dimensions.boundedRadius,
      "Point de congélation"
    );
  }

  const precipitationTypeLabelsFR = {
    rain: "Pluie",
    snow: "Neige",
    mixte: "Mixte",
  };

  precipitationTypes.forEach((precipitationType, index) => {
    const labelCoordinates = getCoordinatesForAngle(Math.PI * 0.23, 1.6);
    annotationGroup
      .append("circle")
      .attr("cx", labelCoordinates[0] + 15)
      .attr("cy", labelCoordinates[1] + 16 * (index + 1))
      .attr("r", 4)
      .style("opacity", 0.7)
      .attr("fill", precipitationTypeColorScale(precipitationType));
    annotationGroup
      .append("text")
      .attr("class", "annotation-text")
      .attr("x", labelCoordinates[0] + 25)
      .attr("y", labelCoordinates[1] + 16 * (index + 1))
      .text(precipitationTypeLabelsFR[precipitationType]); // <-- ici la traduction
  });

  // 7. Set up interactions
  const listenerCircle = bounds
    .append("circle")
    .attr("class", "listener-circle")
    .attr("r", dimensions.width / 2)
    .on("mousemove", onMouseMove)
    .on("mouseleave", onMouseLeave);

  const tooltip = d3.select("#tooltip");
  const tooltipLine = bounds.append("path").attr("class", "tooltip-line");

  function onMouseMove(event) {
    const [x, y] = d3.pointer(event, bounds.node());

    let angle = Math.atan2(y, x) + Math.PI / 2;
    if (angle < 0) angle += Math.PI * 2;

    const tooltipArcGenerator = d3
      .arc()
      .innerRadius(0)
      .outerRadius(dimensions.boundedRadius * 1.6)
      .startAngle(angle - 0.015)
      .endAngle(angle + 0.015);

    tooltipLine.attr("d", tooltipArcGenerator()).style("opacity", 1);

    const outerCoordinates = getCoordinatesForAngle(angle, 1.6);
    const [offsetX, offsetY] = outerCoordinates;

    const baseX = offsetX + dimensions.margin.left + dimensions.boundedRadius;
    const baseY = offsetY + dimensions.margin.top + dimensions.boundedRadius;

    // Détection gauche/droite par offsetX
    const isLeftSide = offsetX < 0;

    // Décalages pour tooltip et ligne
    let tooltipX, lineX;
    const gap = 10; // espace entre tooltip et ligne horizontalement

    if (isLeftSide) {
      // Tooltip à gauche hors du cercle, line juste à droite du tooltip
      tooltipX = baseX - 250; // décale le tooltip plus à gauche
      lineX = tooltipX + 160; // ligne à droite du tooltip
    } else {
      // Tooltip à droite (position standard)
      tooltipX = baseX + 20; // décale le tooltip à droite du cercle
      lineX = tooltipX - 10; // ligne juste à gauche du tooltip
    }

    // Position verticale (corrigée pour ne pas trop dépasser en haut ou bas)
    let tooltipY = baseY;
    if (tooltipY < 60) tooltipY += 40;
    else if (tooltipY > dimensions.height - 60) tooltipY -= 40;

    // Appliquer styles CSS : tooltip positionné, ligne déplacée
    tooltip
      .style("opacity", 0.8)
      .style("transform", `translate(${tooltipX}px, ${tooltipY}px)`);

    // Positionner la ligne (path) avec un translateX pour la décaler horizontalement
    // Note : La ligne est dans SVG, on applique ici le translate par une transformation SVG
    tooltipLine.attr("transform", `translate(${lineX - baseX},0)`);

    const date = angleScale.invert(angle);
    const dateString = d3.timeFormat("%Y-%m-%d")(date);
    const dataPoint = dataset.filter((d) => d.datetime == dateString)[0];
    if (!dataPoint) return;

    const frenchTimeFormatDate = d3.timeFormatLocale(localeFR);
    tooltip
      .select("#tooltip-date")
      .text(frenchTimeFormatDate.format("%d %B ")(date));
    tooltip
      .select("#tooltip-temperature-min")
      .html(`${d3.format(".1f")(temperatureMinAccessor(dataPoint))}°C`);
    tooltip
      .select("#tooltip-temperature-max")
      .html(`${d3.format(".1f")(temperatureMaxAccessor(dataPoint))}°C`);
    tooltip.select("#tooltip-uv").text(uvAccessor(dataPoint));
    tooltip.select("#tooltip-cloud").text(cloudAccessor(dataPoint));
    tooltip
      .select("#tooltip-precipitation")
      .text(d3.format(".1f")(precipitationAccessor(dataPoint)));
    tooltip.select("#tooltip-precipitation-type");
    const precipTypeKey = precipitationTypeAccessor(dataPoint);
    tooltip
      .select("#tooltip-precipitation-type")
      .text(
        precipTypeKey
          ? precipitationTypeLabelsFR[precipTypeKey] || precipTypeKey
          : ""
      );
    tooltip
      .select(".tooltip-precipitation-type")
      .style(
        "color",
        precipitationTypeAccessor(dataPoint)
          ? precipitationTypeColorScale(precipitationTypeAccessor(dataPoint))
          : "#dadadd"
      );
    tooltip
      .select("#tooltip-temperature-min")
      .style("color", colorScale(temperatureMinAccessor(dataPoint)));
    tooltip
      .select("#tooltip-temperature-max")
      .style("color", colorScale(temperatureMaxAccessor(dataPoint)));
  }

  function onMouseLeave() {
    tooltipLine.style("opacity", 0);
    tooltip.style("opacity", 0);
  }
}
drawChart();
