(() => {
  "use strict";

  const WIDTH = 1280;
  const HEIGHT = 720;
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const keys = new Set();
  const levelOnePlatforms = [
    { x: 0, y: 608, w: 1280, h: 112, kind: "floor" },
    { x: 62, y: 552, w: 307, h: 24 },
    { x: 414, y: 497, w: 206, h: 22 },
    { x: 681, y: 548, w: 234, h: 24 },
    { x: 963, y: 476, w: 250, h: 22 },
    { x: 1002, y: 357, w: 147, h: 20 }
  ];
  const levelOneTowers = [
    { x: 185, y: 282, w: 131, h: 267 },
    { x: 620, y: 265, w: 137, h: 284 },
    { x: 1031, y: 235, w: 142, h: 314 }
  ];
  const player = {
    x: 111,
    y: 488,
    w: 28,
    h: 60,
    vx: 0,
    vy: 0,
    speed: 245,
    jump: 570,
    grounded: false,
    facing: 1
  };
  const levelTwoPlatforms = [
    { x: 0, y: 608, w: 1280, h: 112, kind: "floor" },
    { x: 490, y: 548, w: 150, h: 22 },
    { x: 530, y: 488, w: 145, h: 22 },
    { x: 570, y: 428, w: 145, h: 22 },
    { x: 620, y: 360, w: 660, h: 22 }
  ];
  const levelTwoTowers = [
    { x: 135, y: 340, w: 120, h: 195 },
    { x: 365, y: 340, w: 120, h: 195 },
    { x: 720, y: 145, w: 120, h: 135 },
    { x: 1035, y: 145, w: 130, h: 135 }
  ];
  let platforms = levelOnePlatforms;
  let turbineTowers = levelOneTowers;

  function createEquipment(towers, settings) {
    return towers.map((tower, index) => {
      const setting = settings[index];
      return {
        x: tower.x + tower.w / 2,
        y: tower.y + tower.h - 39,
        collisionBounds: tower,
        interactionBounds: {
          x: tower.x - 30,
          y: setting.interactionY === undefined ? tower.y + tower.h - 100 : setting.interactionY,
          w: 30,
          h: 42
        },
        active: true,
        targetWindSpeed: setting.targetWindSpeed,
        windSpeed: 0,
        rotation: 0,
        rotorAngle: 0,
        requiredAngle: setting.requiredAngle,
        name: `TURBINE 0${index + 1}`
      };
    });
  }

  let equipment = createEquipment(levelOneTowers, [
    { targetWindSpeed: 8, requiredAngle: 40 },
    { targetWindSpeed: 12, requiredAngle: 140 },
    { targetWindSpeed: 16, requiredAngle: 270 }
  ]);
  let calibrationGroups = [
    { name: "ALL TOWERS", stationIndexes: [0, 1, 2], targetWindSpeed: null, progress: 0 }
  ];
  let lastTime = 0;
  let elapsed = 0;
  let calibrationProgress = 0;
  let lastCalibrationReady = false;
  let gameState = "playing";
  let generatorActivationTime = 0;
  let level = 1;
  const calibrationDuration = 3;
  const generatorActivationDuration = 3;
  const windTolerance = 0.5;

  function resizeCanvas() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = WIDTH * ratio;
    canvas.height = HEIGHT * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.imageSmoothingEnabled = true;
  }

  function roundedRect(x, y, w, h, r, fill, stroke) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
  }

  function line(x1, y1, x2, y2, color, width) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function drawBackground() {
    const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    sky.addColorStop(0, "#15232c");
    sky.addColorStop(0.52, "#26363a");
    sky.addColorStop(1, "#17292d");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    const haze = ctx.createRadialGradient(660, 315, 20, 660, 315, 560);
    haze.addColorStop(0, "rgba(120, 157, 145, 0.17)");
    haze.addColorStop(1, "rgba(120, 157, 145, 0)");
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Distant powerhouse walls and repeating steel ribs.
    ctx.fillStyle = "#202d30";
    ctx.fillRect(0, 108, WIDTH, 441);
    ctx.fillStyle = "#293638";
    ctx.fillRect(0, 108, WIDTH, 12);
    for (let x = 20; x < WIDTH; x += 94) {
      ctx.fillStyle = x % 188 === 20 ? "#293738" : "#253234";
      ctx.fillRect(x, 120, 9, 424);
      line(x + 4, 121, x + 89, 205, "rgba(121, 145, 134, 0.12)", 2);
      line(x + 89, 205, x + 4, 289, "rgba(121, 145, 134, 0.09)", 2);
    }
    line(0, 190, WIDTH, 190, "rgba(150, 170, 156, 0.14)", 3);
    line(0, 325, WIDTH, 325, "rgba(150, 170, 156, 0.11)", 3);
    line(0, 445, WIDTH, 445, "rgba(150, 170, 156, 0.13)", 4);

    drawWindows();
    drawTurbineTowers();
    drawOverheadPipes();
    drawCoilAssembly(279, 393, 0.94);
    drawCoilAssembly(770, 399, 0.75);
    drawCoilAssembly(1115, 304, 0.58);
    if (level === 2) {
      drawCoilAssembly(548, 298, 0.57);
      drawCoilAssembly(936, 469, 0.62);
      drawFlywheel(573, 394, 27, elapsed * 1.1);
      drawFlywheel(944, 405, 24, -elapsed * 0.85);
    }
    drawGauges();
    drawWaterPit();
    drawForegroundStructure();
  }

  function drawWindows() {
    const windows = [
      [67, 147, 104, 150], [523, 147, 105, 150], [922, 147, 118, 150]
    ];
    windows.forEach(([x, y, w, h]) => {
      roundedRect(x, y, w, h, 3, "#142328", "#59655d");
      const glass = ctx.createLinearGradient(x, y, x + w, y + h);
      glass.addColorStop(0, "rgba(111, 157, 147, 0.16)");
      glass.addColorStop(1, "rgba(69, 107, 102, 0.03)");
      ctx.fillStyle = glass;
      ctx.fillRect(x + 7, y + 7, w - 14, h - 14);
      line(x + w / 2, y + 5, x + w / 2, y + h - 5, "#4a5753", 3);
      line(x + 5, y + h / 2, x + w - 5, y + h / 2, "#4a5753", 3);
      line(x + 13, y + h - 18, x + w - 15, y + 16, "rgba(173, 194, 170, 0.16)", 2);
    });
  }

  function drawTurbineTowers() {
    turbineTowers.forEach((tower, index) => {
      const { x, y, w, h } = tower;
      const metal = ctx.createLinearGradient(x, y, x + w, y);
      metal.addColorStop(0, "#303d3b");
      metal.addColorStop(0.22, "#657064");
      metal.addColorStop(0.5, "#313e3d");
      metal.addColorStop(0.82, "#59645a");
      metal.addColorStop(1, "#293738");
      roundedRect(x, y, w, h, 8, metal, "#859081");

      ctx.fillStyle = "rgba(14, 24, 27, 0.62)";
      ctx.fillRect(x + 13, y + 29, w - 26, h - 43);
      ctx.fillStyle = index === 1 ? "#ae7545" : "#77836f";
      ctx.fillRect(x + 11, y + 15, w - 22, 7);
      ctx.fillStyle = "#263332";
      ctx.fillRect(x + 20, y + 42, w - 40, h - 70);
      ctx.strokeStyle = "rgba(180, 193, 165, 0.28)";
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 25, y + 47, w - 50, h - 80);

      const wheelY = y + h - 75;
      const turbine = equipment[index];
      drawCupRotor(x + w / 2, y + 80, 20, turbine);
      drawFlywheel(
        x + w / 2,
        wheelY,
        Math.min(w * 0.34, 43),
        turbine.rotation * (index % 2 ? -1 : 1)
      );
      if (turbine.active) {
        ctx.fillStyle = "rgba(224, 179, 99, 0.2)";
        ctx.beginPath();
        ctx.arc(x + w / 2, wheelY, 8, 0, Math.PI * 2);
        ctx.fill();
      }
      drawEquipmentConsole(turbine, turbine.interactionBounds.x, turbine.interactionBounds.y);
      ctx.fillStyle = "#1a292b";
      ctx.fillRect(x + 32, y + h - 23, w - 64, 15);
      for (let bolt = 0; bolt < 4; bolt += 1) {
        drawBolt(x + 13 + bolt * (w - 26) / 3, y + 12);
        drawBolt(x + 13 + bolt * (w - 26) / 3, y + h - 12);
      }

      // Service pipes running down each turbine casing.
      ctx.strokeStyle = "#9c865f";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x + 9, y + 75);
      ctx.lineTo(x - 9, y + 75);
      ctx.lineTo(x - 9, y + h - 16);
      ctx.stroke();
      ctx.strokeStyle = "rgba(225, 195, 126, 0.35)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 10, y + 78);
      ctx.lineTo(x - 6, y + 78);
      ctx.lineTo(x - 6, y + h - 16);
      ctx.stroke();
    });
  }

  function drawEquipmentConsole(station, x, y) {
    roundedRect(x, y, 30, 42, 4, "#263332", "#859080");
    ctx.fillStyle = "#52625a";
    ctx.fillRect(x + 4, y + 5, 22, 16);
    ctx.fillStyle = station.active ? "#9dc98a" : "#c98768";
    ctx.beginPath();
    ctx.arc(x + 15, y + 12, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#9c865f";
    ctx.fillRect(x + 5, y + 26, 20, 3);
    ctx.fillStyle = station.active ? "#c2945a" : "#55625a";
    ctx.fillRect(x + 5, y + 33, station.active ? 13 : 5, 3);
    drawBolt(x + 4, y + 4);
    drawBolt(x + 26, y + 38);
  }

  function drawCupRotor(x, y, radius, station) {
    const aligned = isAligned(station);
    const stateColor = aligned ? "#8ec28b" : "#c77b59";
    const targetAngle = station.requiredAngle * Math.PI / 180;

    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.arc(0, 0, radius + 7, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(12, 20, 23, 0.86)";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = stateColor;
    ctx.stroke();

    const targetX = Math.cos(targetAngle) * (radius + 12);
    const targetY = Math.sin(targetAngle) * (radius + 12);
    line(0, 0, targetX, targetY, "#e1c47b", 2);
    ctx.beginPath();
    ctx.arc(targetX, targetY, 3, 0, Math.PI * 2);
    ctx.fillStyle = "#e1c47b";
    ctx.fill();

    ctx.rotate((station.rotorAngle * Math.PI / 180) + station.rotation * 0.7);
    ctx.lineWidth = 2;
    ctx.strokeStyle = stateColor;
    ctx.fillStyle = aligned ? "#a5ce8d" : "#c68e65";
    for (let cup = 0; cup < 3; cup += 1) {
      const angle = cup * Math.PI * 2 / 3;
      const cupX = Math.cos(angle) * radius;
      const cupY = Math.sin(angle) * radius;
      line(0, 0, cupX, cupY, "#b8aa7b", 2);
      ctx.beginPath();
      ctx.arc(cupX, cupY, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cupX + Math.cos(angle) * 2, cupY + Math.sin(angle) * 2, 2, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(30, 43, 39, 0.7)";
      ctx.fill();
      ctx.fillStyle = aligned ? "#a5ce8d" : "#c68e65";
    }
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fillStyle = "#d9c487";
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = stateColor;
    ctx.fillRect(x - 4, y + radius + 9, 8, 3);
  }

  function angleDifference(angle, target) {
    return Math.abs(((angle - target + 540) % 360) - 180);
  }

  function isAligned(station) {
    return angleDifference(station.rotorAngle, station.requiredAngle) <= 10;
  }

  function adjustRotor(station, amount) {
    if (station) {
      station.rotorAngle = (station.rotorAngle + amount + 360) % 360;
    }
  }

  function drawFlywheel(x, y, radius, rotation) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fillStyle = "#253333";
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = "#a08c62";
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.72, 0, Math.PI * 2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#6b7868";
    ctx.stroke();
    for (let spoke = 0; spoke < 8; spoke += 1) {
      const angle = spoke * Math.PI / 4;
      line(Math.cos(angle) * radius * 0.2, Math.sin(angle) * radius * 0.2,
        Math.cos(angle) * radius * 0.9, Math.sin(angle) * radius * 0.9, "#9a906b", 3);
    }
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = "#c29a5e";
    ctx.fill();
    ctx.restore();
  }

  function drawCoilAssembly(x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    roundedRect(-74, -12, 148, 79, 6, "#263436", "#738071");
    ctx.fillStyle = "#172629";
    ctx.fillRect(-66, -4, 132, 60);
    for (let i = 0; i < 7; i += 1) {
      const coilX = -53 + i * 17;
      ctx.beginPath();
      ctx.ellipse(coilX, 26, 7, 28, 0, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 ? "#99744d" : "#b18a58";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#d1b27b";
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(coilX, 26, 3, 21, 0, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(48, 42, 33, 0.75)";
      ctx.stroke();
    }
    ctx.fillStyle = "#657366";
    ctx.fillRect(-80, -19, 160, 9);
    ctx.fillRect(-80, 65, 160, 8);
    drawBolt(-66, -8);
    drawBolt(66, -8);
    drawBolt(-66, 60);
    drawBolt(66, 60);
    ctx.restore();
  }

  function drawOverheadPipes() {
    const pipes = [
      { x: 0, y: 99, w: 1280, h: 17, color: "#56615a" },
      { x: 329, y: 172, w: 690, h: 12, color: "#78806b" },
      { x: 441, y: 180, w: 17, h: 154, color: "#687566" },
      { x: 1007, y: 116, w: 17, h: 108, color: "#606f67" }
    ];
    pipes.forEach(({ x, y, w, h, color }) => {
      roundedRect(x, y, w, h, h / 2, color, "#a09b79");
      line(x + 5, y + 4, x + w - 5, y + 4, "rgba(230, 215, 164, 0.34)", 2);
      if (w > h) {
        for (let clampX = x + 47; clampX < x + w; clampX += 145) {
          ctx.fillStyle = "#303d3c";
          ctx.fillRect(clampX, y - 5, 5, h + 10);
        }
      }
    });
    for (let x = 88; x < WIDTH; x += 256) {
      line(x, 116, x, 146, "#56635c", 6);
      roundedRect(x - 11, 140, 22, 10, 3, "#81816a", "#b0a078");
    }
  }

  function drawGauges() {
    if (level === 1) {
      drawGauge(78, 365, 35, equipment[0].windSpeed, "T1", "m/s", equipment[0].targetWindSpeed);
      drawGauge(501, 263, 29, 9 + Math.cos(elapsed * 0.5) * 1.5, "FLOW", "m³/s");
      drawGauge(869, 323, 31, equipment[1].windSpeed, "T2", "m/s", equipment[1].targetWindSpeed);
      drawGauge(1196, 398, 26, equipment[2].windSpeed, "T3", "m/s", equipment[2].targetWindSpeed);
      return;
    }

    equipment.forEach((station, index) => {
      const tower = turbineTowers[index];
      drawGauge(
        tower.x + tower.w - 10,
        tower.y + 83,
        22,
        station.windSpeed,
        `T${index + 1}`,
        "m/s",
        station.targetWindSpeed
      );
    });
  }

  function drawGauge(x, y, r, value, label, unit, target) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.arc(0, 0, r + 5, 0, Math.PI * 2);
    ctx.fillStyle = "#222e2e";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#87907a";
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r, Math.PI * 1.05, Math.PI * 1.95);
    ctx.lineWidth = 7;
    ctx.strokeStyle = "#53645b";
    ctx.stroke();
    for (let i = 0; i <= 8; i += 1) {
      const angle = Math.PI * 1.05 + (Math.PI * 0.9 * i / 8);
      line(Math.cos(angle) * (r - 7), Math.sin(angle) * (r - 7),
        Math.cos(angle) * (r - 2), Math.sin(angle) * (r - 2), "#b0ad88", 1.5);
    }
    if (target !== undefined) {
      const targetAngle = Math.PI * 1.05 + (Math.PI * 0.9 * target / 30);
      line(Math.cos(targetAngle) * (r - 1), Math.sin(targetAngle) * (r - 1),
        Math.cos(targetAngle) * (r + 5), Math.sin(targetAngle) * (r + 5), "#e8c879", 3);
    }
    const needleAngle = Math.PI * 1.05 + (Math.PI * 0.9 * value / 30);
    line(0, 0, Math.cos(needleAngle) * (r - 8), Math.sin(needleAngle) * (r - 8), "#d18c56", 2);
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, Math.PI * 2);
    ctx.fillStyle = "#d8bc82";
    ctx.fill();
    ctx.textAlign = "center";
    ctx.fillStyle = "#b8c2ac";
    ctx.font = "700 7px Segoe UI, sans-serif";
    ctx.fillText(label, 0, r + 14);
    ctx.fillStyle = "#d4bd86";
    ctx.font = "8px Segoe UI, sans-serif";
    ctx.fillText(value.toFixed(0), 0, 5);
    ctx.fillStyle = "#b8c2ac";
    ctx.font = "7px Segoe UI, sans-serif";
    ctx.fillText(unit, 0, r + 22);
    ctx.restore();
  }

  function drawWaterPit() {
    const waterY = 583;
    const water = ctx.createLinearGradient(0, waterY, 0, HEIGHT);
    water.addColorStop(0, "#274b4b");
    water.addColorStop(0.22, "#1c393d");
    water.addColorStop(1, "#12262e");
    ctx.fillStyle = water;
    ctx.fillRect(0, waterY, WIDTH, HEIGHT - waterY);
    for (let i = 0; i < 22; i += 1) {
      const x = (i * 79 + elapsed * (18 + i % 5 * 6)) % (WIDTH + 120) - 60;
      const y = waterY + 13 + (i * 29) % 105;
      const length = 18 + (i * 17) % 55;
      line(x, y, x + length, y, "rgba(119, 168, 151, 0.2)", i % 4 === 0 ? 2 : 1);
    }
    line(0, waterY, WIDTH, waterY, "#6d8d79", 4);
    line(0, waterY + 5, WIDTH, waterY + 5, "rgba(195, 183, 132, 0.42)", 1);
  }

  function drawForegroundStructure() {
    // Heavy gantry frame, suspended hooks, and safety lamps.
    ctx.fillStyle = "#1c2829";
    ctx.fillRect(0, 0, 1280, 30);
    ctx.fillStyle = "#637063";
    ctx.fillRect(0, 26, 1280, 8);
    for (let x = 44; x < WIDTH; x += 190) {
      ctx.fillStyle = "#334141";
      ctx.fillRect(x, 0, 10, 110);
      ctx.fillStyle = x % 3 ? "#d19a58" : "#a8ad7b";
      ctx.beginPath();
      ctx.arc(x + 5, 48, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let x = 48; x < WIDTH; x += 210) {
      ctx.fillStyle = "#111a1d";
      ctx.fillRect(x, 31, 18, 5);
      ctx.fillStyle = "#c67d44";
      ctx.fillRect(x + 2, 32, 4, 3);
      ctx.fillRect(x + 10, 32, 4, 3);
    }
    if (level === 2) {
      line(620, 329, WIDTH, 329, "#6e796b", 5);
      line(620, 338, WIDTH, 338, "#394743", 3);
      for (let x = 632; x < WIDTH; x += 76) {
        line(x, 329, x, 360, "#59675f", 3);
      }
      for (const x of [650, 860, 1070, 1240]) {
        line(x, 382, x, 603, "rgba(91, 112, 101, 0.7)", 7);
        line(x - 9, 430, x + 9, 446, "rgba(153, 165, 133, 0.4)", 2);
      }
      turbineTowers.forEach((tower, index) => {
        const laneFloor = index < 2 ? 608 : 360;
        const bodyBottom = tower.y + tower.h;
        for (const legX of [tower.x + 8, tower.x + tower.w - 8]) {
          line(legX, bodyBottom, legX, laneFloor, "rgba(113, 128, 112, 0.78)", 6);
        }
        line(tower.x + 8, bodyBottom + 18, tower.x + tower.w - 8, laneFloor - 12,
          "rgba(143, 151, 119, 0.46)", 2);
      });
      line(487, 536, 620, 368, "rgba(130, 143, 119, 0.62)", 4);
      line(500, 546, 633, 378, "rgba(130, 143, 119, 0.4)", 2);
      ctx.fillStyle = "#b49a67";
      ctx.font = "700 9px Segoe UI, sans-serif";
      ctx.fillText("UPPER TRANSFER LANE", 842, 319);
      ctx.fillStyle = "#819187";
      ctx.fillText("LOWER SERVICE LANE", 56, 590);
      return;
    }
    // Lower service ledges and striped hazard fascia.
    ctx.fillStyle = "#303c39";
    ctx.fillRect(0, 538, WIDTH, 10);
    ctx.fillStyle = "#a67a48";
    for (let x = -22; x < WIDTH; x += 46) {
      ctx.beginPath();
      ctx.moveTo(x, 548);
      ctx.lineTo(x + 18, 548);
      ctx.lineTo(x + 8, 558);
      ctx.lineTo(x - 10, 558);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = "#242f30";
    ctx.fillRect(0, 558, WIDTH, 10);
    for (let x = 0; x < WIDTH; x += 110) {
      ctx.fillStyle = "#354241";
      ctx.fillRect(x, 568, 4, 40);
    }
  }

  function drawBolt(x, y) {
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fillStyle = "#c3ae7c";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, 1, 0, Math.PI * 2);
    ctx.fillStyle = "#545b4e";
    ctx.fill();
  }

  function drawPlatforms() {
    platforms.forEach((platform) => {
      if (platform.kind === "floor") return;
      ctx.fillStyle = "#263332";
      ctx.fillRect(platform.x, platform.y, platform.w, platform.h);
      ctx.fillStyle = "#9a8056";
      ctx.fillRect(platform.x, platform.y, platform.w, 5);
      ctx.fillStyle = "#687368";
      ctx.fillRect(platform.x + 7, platform.y + 7, platform.w - 14, 3);
      for (let x = platform.x + 12; x < platform.x + platform.w - 5; x += 31) {
        drawBolt(x, platform.y + 3);
      }
      for (let x = platform.x + 18; x < platform.x + platform.w; x += 78) {
        ctx.fillStyle = "#374443";
        ctx.fillRect(x, platform.y + platform.h, 5, 19);
      }
    });
    const floor = platforms[0];
    ctx.fillStyle = "#273331";
    ctx.fillRect(floor.x, floor.y, floor.w, floor.h);
    ctx.fillStyle = "#899078";
    ctx.fillRect(0, floor.y, WIDTH, 6);
    ctx.fillStyle = "#a57b49";
    ctx.fillRect(0, floor.y + 6, WIDTH, 5);
    for (let x = 30; x < WIDTH; x += 66) {
      ctx.fillStyle = "#394644";
      ctx.fillRect(x, floor.y + 23, 3, 88);
      drawBolt(x + 1, floor.y + 18);
    }
  }

  function drawPlayer() {
    const x = Math.round(player.x);
    const y = Math.round(player.y);
    ctx.save();
    ctx.translate(x + player.w / 2, y);
    ctx.scale(player.facing, 1);
    const moving = Math.abs(player.vx) > 5 && player.grounded;
    const stride = moving ? Math.sin(elapsed * 15) * 4 : 0;
    const airborne = !player.grounded;
    const armSwing = moving ? Math.sin(elapsed * 15) * 3 : 0;

    // Small maintenance worker silhouette with hard hat and utility suit.
    ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
    ctx.beginPath();
    ctx.ellipse(0, player.h + 3, 18, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    roundedRect(-11, 25, 22, 25, 5, "#bd7548", "#e0aa68");
    ctx.fillStyle = "#364440";
    ctx.fillRect(-10, 30, 20, 5);
    ctx.fillStyle = "#e7c780";
    ctx.fillRect(-9, 37, 4, 7);
    ctx.fillRect(5, 37, 4, 7);
    ctx.fillStyle = "#8b6044";
    ctx.fillRect(-15, 29 + (airborne ? -3 : armSwing), 5, 18);
    ctx.fillRect(10, 29 - (airborne ? 5 : armSwing), 5, 18);
    ctx.fillStyle = "#a77a57";
    ctx.beginPath();
    ctx.arc(0, 17, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#d2a35c";
    ctx.beginPath();
    ctx.arc(0, 15, 10, Math.PI, Math.PI * 2);
    ctx.lineTo(10, 17);
    ctx.lineTo(-10, 17);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#efc47b";
    ctx.fillRect(-12, 16, 24, 3);
    ctx.fillStyle = "#1b2b2d";
    ctx.fillRect(3, 18, 2, 2);
    ctx.fillStyle = "#34403b";
    ctx.fillRect(-8, 49 + (airborne ? 1 : 0), 7, 9 + stride);
    ctx.fillRect(2, 49 + (airborne ? 3 : 0), 7, 9 - stride);
    ctx.fillStyle = "#d1b77f";
    ctx.fillRect(-10, 56 + stride + (airborne ? 1 : 0), 11, 4);
    ctx.fillRect(1, 56 - stride + (airborne ? 3 : 0), 11, 4);
    ctx.restore();
  }

  function drawHud() {
    roundedRect(28, 48, 214, 75, 7, "rgba(14, 23, 27, 0.82)", "rgba(164, 177, 151, 0.42)");
    ctx.fillStyle = "#d3b77b";
    ctx.fillRect(28, 48, 4, 75);
    ctx.fillStyle = "#c5d0bf";
    ctx.font = "700 12px Segoe UI, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("HYDRO STATION  /  SECTOR 04", 43, 69);
    ctx.fillStyle = "#e1c487";
    ctx.font = "700 21px Segoe UI, sans-serif";
    ctx.fillText(level === 1 ? "LEVEL 01" : "LEVEL 02", 43, 99);
    ctx.fillStyle = "#88988d";
    ctx.font = "10px Segoe UI, sans-serif";
    ctx.fillText(level === 1 ? "THE TURBINE PIT" : "UPSTREAM GATE", 142, 98);

    roundedRect(1052, 48, 199, 48, 7, "rgba(14, 23, 27, 0.82)", "rgba(164, 177, 151, 0.35)");
    ctx.fillStyle = "#86978c";
    ctx.font = "700 9px Segoe UI, sans-serif";
    ctx.fillText("GENERATOR OUTPUT", 1066, 66);
    const alignedCount = equipment.filter((station) => station.active && isAligned(station)).length;
    const totalWind = equipment.reduce((sum, station) => sum + station.windSpeed, 0);
    const totalTargetWind = equipment.reduce((sum, station) => sum + station.targetWindSpeed, 0);
    const startupProgress = Math.min(1, generatorActivationTime / generatorActivationDuration);
    let output = Math.round(22 + totalWind / Math.max(totalTargetWind, 1) * 72);
    if (gameState === "generatorStarting") output = Math.round(94 + startupProgress * 6);
    if (gameState === "victory") output = 100;
    ctx.fillStyle = "#dbbd79";
    ctx.font = "700 15px Segoe UI, sans-serif";
    ctx.fillText(`${output}%`, 1066, 86);
    ctx.fillStyle = "#2c3b39";
    roundedRect(1104, 76, 130, 8, 4, "#2c3b39");
    roundedRect(1104, 76, Math.min(130, output * 1.3) + Math.sin(elapsed * 0.6) * 4, 8, 4, "#b28c58");

    ctx.fillStyle = alignedCount === equipment.length ? "#9dc98a" : "rgba(206, 220, 206, 0.65)";
    ctx.font = "10px Segoe UI, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(`TOWERS ${alignedCount}/${equipment.length} ALIGNED  ·  WIND ${totalWind.toFixed(1)} / ${totalTargetWind.toFixed(1)} m/s`, 1247, 116);
    ctx.textAlign = "left";

    const nearby = getNearbyEquipment();
    drawAirflowPanel(nearby);
    drawCalibrationHud();
    drawGroupCalibrationHud();
    if (nearby) {
      const prompt = nearby.active ? `E  STOP ${nearby.name}` : `E  START ${nearby.name}`;
      ctx.font = "700 11px Segoe UI, sans-serif";
      const width = ctx.measureText(prompt).width + 26;
      const promptX = Math.max(12, Math.min(WIDTH - width - 12, player.x + player.w / 2 - width / 2));
      const promptY = Math.max(136, player.y - 36);
      roundedRect(promptX, promptY, width, 25, 5, "rgba(13, 23, 26, 0.92)", "#b8955d");
      ctx.fillStyle = "#e3c782";
      ctx.textAlign = "center";
      ctx.fillText(prompt, promptX + width / 2, promptY + 16);
      ctx.textAlign = "left";
    }
    if (gameState === "generatorStarting" || gameState === "victory") drawCompletionOverlay();
  }

  function getGroupMetrics(group) {
    const stations = group.stationIndexes.map((index) => equipment[index]);
    const readings = stations.map((station) => station.windSpeed);
    const average = readings.reduce((sum, reading) => sum + reading, 0) / readings.length;
    const spread = Math.max(...readings) - Math.min(...readings);
    const targetError = group.targetWindSpeed === null
      ? 0
      : Math.abs(average - group.targetWindSpeed);
    const aligned = stations.every((station) => station.active && isAligned(station));
    return {
      average,
      spread,
      targetError,
      aligned,
      ready: aligned && spread <= windTolerance && targetError <= windTolerance
    };
  }

  function isCalibrationReady() {
    return calibrationGroups.every((group) => getGroupMetrics(group).ready);
  }

  function updateCalibration(delta) {
    if (gameState !== "playing") return;
    const groupStates = calibrationGroups.map((group) => {
      const metrics = getGroupMetrics(group);
      if (metrics.ready) {
        group.progress = Math.min(1, group.progress + delta / calibrationDuration);
      } else {
        group.progress = Math.max(0, group.progress - delta * 0.55);
      }
      return metrics.ready;
    });
    calibrationProgress = calibrationGroups.reduce((sum, group) => sum + group.progress, 0) /
      calibrationGroups.length;
    lastCalibrationReady = groupStates.every(Boolean);
    if (lastCalibrationReady && calibrationGroups.every((group) => group.progress >= 1)) {
      gameState = "generatorStarting";
      generatorActivationTime = 0;
    }
  }

  function drawCalibrationHud() {
    const x = 28;
    const y = 137;
    const width = 270;
    roundedRect(x, y, width, 134, 7, "rgba(14, 23, 27, 0.91)", "rgba(164, 177, 151, 0.46)");
    ctx.fillStyle = "#d3b77b";
    ctx.fillRect(x, y, 4, 134);
    ctx.textAlign = "left";
    ctx.fillStyle = "#c5d0bf";
    ctx.font = "700 10px Segoe UI, sans-serif";
    ctx.fillText(level === 1 ? "TOWER WIND CALIBRATION" : "SPLIT-LANE CALIBRATION", x + 15, y + 18);

    equipment.forEach((station, index) => {
      const rowY = y + 39 + index * 19;
      const aligned = isAligned(station);
      ctx.fillStyle = aligned ? "#9dc98a" : "#c98768";
      ctx.font = "700 9px Segoe UI, sans-serif";
      ctx.fillText(`T${index + 1}`, x + 16, rowY);
      ctx.fillStyle = "#dce3d6";
      ctx.font = "10px Segoe UI, sans-serif";
      ctx.fillText(`${station.windSpeed.toFixed(1)} m/s`, x + 46, rowY);

      const barX = x + 112;
      const barWidth = 94;
      roundedRect(barX, rowY - 7, barWidth, 6, 3, "#273633");
      roundedRect(barX, rowY - 7, station.windSpeed / 30 * barWidth, 6, 3,
        aligned ? "#9dc98a" : "#c98768");
      ctx.fillStyle = "#849187";
      ctx.font = "8px Segoe UI, sans-serif";
      ctx.fillText(`SET ${station.targetWindSpeed.toFixed(0)}`, x + 216, rowY);
    });

    const alignedCount = equipment.filter((station) => station.active && isAligned(station)).length;
    const groupStates = calibrationGroups.map((group) => getGroupMetrics(group));
    const readyGroups = groupStates.filter((group) => group.ready).length;
    let status;
    let statusColor;
    if (gameState !== "playing") {
      status = "CALIBRATION COMPLETE";
      statusColor = "#9dc98a";
    } else if (alignedCount < equipment.length) {
    status = `ALIGN ROTORS  ${alignedCount}/${equipment.length}`;
      statusColor = "#d28b68";
    } else if (readyGroups < calibrationGroups.length) {
    status = `CALIBRATE GROUPS  ${readyGroups}/${calibrationGroups.length}`;
      statusColor = "#d28b68";
    } else if (lastCalibrationReady) {
      status = `HOLD STEADY  ${Math.round(calibrationProgress * 100)}%`;
      statusColor = "#9dc98a";
    } else if (calibrationProgress > 0) {
      status = "BALANCE LOST  /  RESETTING";
      statusColor = "#d28b68";
    } else {
      status = "READINGS WITHIN RANGE";
      statusColor = "#c8aa70";
    }
    ctx.fillStyle = "#283633";
    roundedRect(x + 15, y + 108, width - 30, 7, 4, "#283633");
    roundedRect(x + 15, y + 108, (width - 30) * calibrationProgress, 7, 4, statusColor);
    ctx.fillStyle = statusColor;
    ctx.font = "700 8px Segoe UI, sans-serif";
    ctx.fillText(status, x + 15, y + 128);
    ctx.fillStyle = "#89968b";
    ctx.textAlign = "right";
    const spreadSummary = calibrationGroups.map((group, index) =>
      `${level === 2 ? `G${index + 1}` : "Δ"} ${getGroupMetrics(group).spread.toFixed(1)}`
    ).join("  ");
    ctx.fillText(`${spreadSummary} m/s`, x + width - 15, y + 128);
    ctx.textAlign = "left";
  }

  function drawGroupCalibrationHud() {
    if (level !== 2) return;
    const positions = [340, 660];
    calibrationGroups.forEach((group, index) => {
      const x = positions[index];
      const y = 48;
      const width = 300;
      const metrics = getGroupMetrics(group);
      const color = metrics.ready ? "#9dc98a" : "#c98768";
      roundedRect(x, y, width, 76, 7, "rgba(14, 23, 27, 0.88)", "rgba(164, 177, 151, 0.42)");
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 4, 76);
      ctx.textAlign = "left";
      ctx.fillStyle = "#c5d0bf";
      ctx.font = "700 9px Segoe UI, sans-serif";
      ctx.fillText(`${group.name}  /  TARGET ${String.fromCharCode(65 + index)}`, x + 13, y + 16);
      ctx.fillStyle = "#e3c782";
      ctx.font = "700 19px Segoe UI, sans-serif";
      ctx.fillText(`${metrics.average.toFixed(1)} m/s`, x + 13, y + 43);
      ctx.fillStyle = "#aab5a8";
      ctx.font = "9px Segoe UI, sans-serif";
      ctx.fillText(`SET ${group.targetWindSpeed.toFixed(1)}  ·  Δ ${metrics.spread.toFixed(1)}`, x + 130, y + 41);
      ctx.fillStyle = color;
      ctx.font = "700 8px Segoe UI, sans-serif";
      ctx.fillText(metrics.ready ? "BALANCED" : metrics.aligned ? "MATCH BOTH READINGS" : "ALIGN BOTH ROTORS", x + 13, y + 61);
      roundedRect(x + 150, y + 54, 136, 6, 3, "#273633");
      roundedRect(x + 150, y + 54, 136 * group.progress, 6, 3, color);
    });
  }

  function drawCompletionOverlay() {
    if (gameState === "generatorStarting") {
      const progress = Math.min(1, generatorActivationTime / generatorActivationDuration);
      roundedRect(398, 260, 484, 200, 10, "rgba(12, 21, 24, 0.96)", "#d2ae6c");
      ctx.textAlign = "center";
      ctx.fillStyle = "#d2ae6c";
      ctx.font = "700 12px Segoe UI, sans-serif";
      ctx.fillText(`ALL ${equipment.length} TOWERS SYNCHRONIZED`, WIDTH / 2, 290);
      ctx.fillStyle = "#e3c782";
      ctx.font = "700 24px Segoe UI, sans-serif";
      ctx.fillText("STARTER GENERATOR", WIDTH / 2, 324);

      const glow = ctx.createRadialGradient(WIDTH / 2, 365, 4, WIDTH / 2, 365, 54);
      glow.addColorStop(0, `rgba(233, 193, 111, ${0.42 + Math.sin(elapsed * 8) * 0.12})`);
      glow.addColorStop(1, "rgba(233, 193, 111, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(WIDTH / 2, 365, 54, 0, Math.PI * 2);
      ctx.fill();
      drawFlywheel(WIDTH / 2, 365, 31, generatorActivationTime * 8);
      ctx.beginPath();
      ctx.arc(WIDTH / 2, 365, 7 + progress * 5, 0, Math.PI * 2);
      ctx.fillStyle = "#f0d48a";
      ctx.fill();

      ctx.fillStyle = "#293833";
      roundedRect(472, 414, 336, 9, 5, "#293833");
      roundedRect(472, 414, 336 * progress, 9, 5, "#d2ae6c");
      ctx.fillStyle = "#c5d0bf";
      ctx.font = "10px Segoe UI, sans-serif";
      ctx.fillText(`GENERATOR SPIN-UP  ${Math.round(progress * 100)}%`, WIDTH / 2, 445);
      ctx.textAlign = "left";
      return;
    }

    roundedRect(398, 286, 484, 142, 10, "rgba(12, 21, 24, 0.96)", "#9dc98a");
    ctx.textAlign = "center";
    ctx.fillStyle = "#9dc98a";
    ctx.font = "700 12px Segoe UI, sans-serif";
    ctx.fillText("STARTER TURBINE ONLINE", WIDTH / 2, 323);
    ctx.fillStyle = "#e3c782";
    ctx.font = "700 30px Segoe UI, sans-serif";
    ctx.fillText(level === 1 ? "LEVEL 01 VICTORY" : "LEVEL 02 COMPLETE", WIDTH / 2, 365);
    ctx.fillStyle = "#c5d0bf";
    ctx.font = "12px Segoe UI, sans-serif";
    ctx.fillText(
      level === 1 ? "Readings equalized  ·  Press ENTER to access Level 2" : "All tower readings equalized  ·  Calibration locked",
      WIDTH / 2,
      395
    );
    ctx.textAlign = "left";
  }

  function startLevelTwo() {
    level = 2;
    gameState = "playing";
    calibrationProgress = 0;
    lastCalibrationReady = false;
    generatorActivationTime = 0;
    platforms = levelTwoPlatforms;
    turbineTowers = levelTwoTowers;
    equipment = createEquipment(levelTwoTowers, [
      { targetWindSpeed: 10, requiredAngle: 60, interactionY: 520 },
      { targetWindSpeed: 14, requiredAngle: 150, interactionY: 520 },
      { targetWindSpeed: 18, requiredAngle: 240, interactionY: 270 },
      { targetWindSpeed: 22, requiredAngle: 330, interactionY: 270 }
    ]);
    calibrationGroups = [
      { name: "LOWER LANE", stationIndexes: [0, 1], targetWindSpeed: 12, progress: 0 },
      { name: "UPPER LANE", stationIndexes: [2, 3], targetWindSpeed: 18, progress: 0 }
    ];
    player.x = 45;
    player.y = 548;
    player.vx = 0;
    player.vy = 0;
    player.grounded = false;
    keys.clear();
  }

  function drawAirflowPanel(nearby) {
    const x = 1015;
    const y = level === 1 ? 132 : 430;
    roundedRect(x, y, 237, 157, 7, "rgba(14, 23, 27, 0.92)", "rgba(164, 177, 151, 0.45)");
    ctx.fillStyle = "#85968b";
    ctx.font = "700 9px Segoe UI, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("ANEMOMETER  /  AIRFLOW", x + 13, y + 18);

    if (!nearby) {
      ctx.fillStyle = "#b88a5b";
      ctx.font = "11px Segoe UI, sans-serif";
      ctx.fillText("Move close to a rotor to tune it", x + 13, y + 44);
      ctx.fillStyle = "#78867e";
      ctx.font = "9px Segoe UI, sans-serif";
      ctx.fillText("Q / R AIRFLOW   ·   Z / C ALIGNMENT", x + 13, y + 68);
      ctx.textAlign = "left";
      return;
    }

    ctx.fillStyle = nearby.active ? "#c8aa70" : "#7f8a82";
    ctx.font = "700 10px Segoe UI, sans-serif";
    ctx.fillText(`${nearby.name}  ·  ${nearby.active ? "RUNNING" : "STANDBY"}`, x + 13, y + 38);
    ctx.fillStyle = "#e3c782";
    ctx.font = "700 21px Segoe UI, sans-serif";
    ctx.fillText(nearby.windSpeed.toFixed(1), x + 13, y + 69);
    ctx.fillStyle = "#9eab9e";
    ctx.font = "9px Segoe UI, sans-serif";
    ctx.fillText("m/s", x + 63, y + 68);
    ctx.fillStyle = "#b6c0b1";
    ctx.font = "9px Segoe UI, sans-serif";
    ctx.fillText(`TARGET ${nearby.targetWindSpeed.toFixed(1)}`, x + 81, y + 68);

    const minus = { x: x + 150, y: y + 48, w: 29, h: 27 };
    const plus = { x: x + 193, y: y + 48, w: 29, h: 27 };
    drawAirflowButton(minus, "−");
    drawAirflowButton(plus, "+");
    ctx.fillStyle = "#849187";
    ctx.font = "8px Segoe UI, sans-serif";
    ctx.fillText("Q", minus.x + 10, minus.y + 39);
    ctx.fillText("R", plus.x + 10, plus.y + 39);

    const aligned = isAligned(nearby);
    const difference = Math.round(angleDifference(nearby.rotorAngle, nearby.requiredAngle));
    ctx.fillStyle = aligned ? "#9dc98a" : "#d28b68";
    ctx.font = "700 9px Segoe UI, sans-serif";
    ctx.fillText(aligned ? "ALIGNMENT  /  LOCKED" : `ALIGNMENT  /  ${difference}° OFF TARGET`, x + 13, y + 102);
    ctx.fillStyle = "#e3c782";
    ctx.font = "700 13px Segoe UI, sans-serif";
    ctx.fillText(`${Math.round(nearby.rotorAngle)}°  →  ${nearby.requiredAngle}°`, x + 13, y + 126);

    const rotateLeft = { x: x + 150, y: y + 108, w: 29, h: 26 };
    const rotateRight = { x: x + 193, y: y + 108, w: 29, h: 26 };
    drawAirflowButton(rotateLeft, "‹");
    drawAirflowButton(rotateRight, "›");
    ctx.fillStyle = "#849187";
    ctx.font = "8px Segoe UI, sans-serif";
    ctx.fillText("Z", rotateLeft.x + 10, rotateLeft.y + 37);
    ctx.fillText("C", rotateRight.x + 10, rotateRight.y + 37);

    ctx.fillStyle = "#273633";
    roundedRect(x + 13, y + 143, 209, 5, 3, "#273633");
    const fillWidth = nearby.windSpeed / 30 * 209;
    roundedRect(x + 13, y + 143, fillWidth, 5, 3, "#c2945a");
  }

  function drawAirflowButton(button, label) {
    roundedRect(button.x, button.y, button.w, button.h, 4, "#34413c", "#869079");
    ctx.fillStyle = "#e4c782";
    ctx.font = "700 17px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(label, button.x + button.w / 2, button.y + 19);
    ctx.textAlign = "left";
  }

  function adjustAirflow(station, amount) {
    if (station) {
      station.targetWindSpeed = Math.max(0, Math.min(30, station.targetWindSpeed + amount));
    }
  }

  function getNearbyEquipment() {
    const playerBounds = getPlayerBounds();
    let nearest = null;
    let nearestDistance = Infinity;
    for (const station of equipment) {
      const bounds = expandRect(station.interactionBounds, 34);
      const overlapsRange = rectanglesOverlap(playerBounds, bounds);
      const distance = Math.hypot(
        playerBounds.x + playerBounds.w / 2 - (station.interactionBounds.x + station.interactionBounds.w / 2),
        playerBounds.y + playerBounds.h / 2 - (station.interactionBounds.y + station.interactionBounds.h / 2)
      );
      if (overlapsRange && distance < nearestDistance) {
        nearest = station;
        nearestDistance = distance;
      }
    }
    return nearest;
  }

  function getPlayerBounds() {
    return { x: player.x, y: player.y, w: player.w, h: player.h };
  }

  function expandRect(rect, padding) {
    return {
      x: rect.x - padding,
      y: rect.y - padding,
      w: rect.w + padding * 2,
      h: rect.h + padding * 2
    };
  }

  function rectanglesOverlap(first, second) {
    return first.x < second.x + second.w &&
      first.x + first.w > second.x &&
      first.y < second.y + second.h &&
      first.y + first.h > second.y;
  }

  function draw() {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    drawBackground();
    drawPlatforms();
    drawPlayer();
    drawHud();
  }

  function movePlayer(delta) {
    const left = keys.has("ArrowLeft") || keys.has("KeyA");
    const right = keys.has("ArrowRight") || keys.has("KeyD");
    player.vx = (right ? 1 : 0) - (left ? 1 : 0);
    player.vx *= player.speed;
    if (player.vx !== 0) player.facing = Math.sign(player.vx);

    player.x += player.vx * delta;
    player.x = Math.max(12, Math.min(WIDTH - player.w - 12, player.x));
    const solidEquipment = equipment.map((station) => station.collisionBounds);
    if (player.vx !== 0) {
      for (const obstacle of solidEquipment) {
        if (rectanglesOverlap(getPlayerBounds(), obstacle)) {
          player.x = player.vx > 0 ? obstacle.x - player.w : obstacle.x + obstacle.w;
        }
      }
    }

    const previousY = player.y;
    const previousBottom = player.y + player.h;
    player.vy = Math.min(player.vy + 1450 * delta, 900);
    player.y += player.vy * delta;
    player.grounded = false;

    if (player.vy >= 0) {
      let landingY = Infinity;
      for (const platform of platforms) {
        const platformRect = { x: platform.x, y: platform.y, w: platform.w, h: platform.h };
        const crossedTop = previousBottom <= platform.y && player.y + player.h >= platform.y;
        if (rectanglesOverlap(getPlayerBounds(), { ...platformRect, y: platform.y - 0.01, h: 0.02 }) && crossedTop) {
          landingY = Math.min(landingY, platform.y);
        }
      }
      for (const obstacle of solidEquipment) {
        const horizontalOverlap = player.x < obstacle.x + obstacle.w && player.x + player.w > obstacle.x;
        const crossedTop = previousBottom <= obstacle.y && player.y + player.h >= obstacle.y;
        if (horizontalOverlap && crossedTop) landingY = Math.min(landingY, obstacle.y);
      }
      if (landingY !== Infinity) {
        player.y = landingY - player.h;
        player.vy = 0;
        player.grounded = true;
      }
    } else {
      for (const obstacle of solidEquipment) {
        const horizontalOverlap = player.x < obstacle.x + obstacle.w && player.x + player.w > obstacle.x;
        const obstacleBottom = obstacle.y + obstacle.h;
        if (horizontalOverlap && previousY >= obstacleBottom && player.y < obstacleBottom) {
          player.y = obstacleBottom;
          player.vy = 0;
          break;
        }
      }
    }
  }

  function frame(timestamp) {
    const delta = lastTime ? Math.min((timestamp - lastTime) / 1000, 0.033) : 0;
    lastTime = timestamp;
    elapsed += delta;
    if (gameState === "playing") {
      equipment.forEach((station) => {
        const alignmentEfficiency = isAligned(station) ? 1 : 0.35;
        const measuredWindSpeed = station.active ? station.targetWindSpeed * alignmentEfficiency : 0;
        station.windSpeed += (measuredWindSpeed - station.windSpeed) * Math.min(1, delta * 3);
        station.rotation += station.windSpeed * delta * 0.22;
      });
      movePlayer(delta);
      updateCalibration(delta);
    } else if (gameState === "generatorStarting") {
      generatorActivationTime = Math.min(generatorActivationDuration, generatorActivationTime + delta);
      equipment.forEach((station) => {
        station.rotation += station.windSpeed * delta * (0.22 + generatorActivationTime * 0.8);
      });
      if (generatorActivationTime >= generatorActivationDuration) gameState = "victory";
    }
    draw();
    window.requestAnimationFrame(frame);
  }

  function onKeyDown(event) {
    const controlled = ["ArrowLeft", "ArrowRight", "ArrowUp", "Space", "KeyA", "KeyD", "KeyW", "KeyE", "KeyQ", "KeyR", "KeyZ", "KeyC", "Enter"];
    if (controlled.includes(event.code)) event.preventDefault();
    keys.add(event.code);
    if (gameState === "victory" && level === 1 && event.code === "Enter" && !event.repeat) {
      startLevelTwo();
      return;
    }
    if (gameState !== "playing") return;
    if (event.code === "KeyE" && !event.repeat) {
      const nearby = getNearbyEquipment();
      if (nearby) nearby.active = !nearby.active;
    }
    if (event.code === "KeyQ" && !event.repeat) adjustAirflow(getNearbyEquipment(), -1);
    if (event.code === "KeyR" && !event.repeat) adjustAirflow(getNearbyEquipment(), 1);
    if (event.code === "KeyZ" && !event.repeat) adjustRotor(getNearbyEquipment(), -10);
    if (event.code === "KeyC" && !event.repeat) adjustRotor(getNearbyEquipment(), 10);
    if ((event.code === "ArrowUp" || event.code === "KeyW" || event.code === "Space") &&
        !event.repeat && player.grounded) {
      player.vy = -player.jump;
      player.grounded = false;
    }
  }

  window.addEventListener("resize", resizeCanvas);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", (event) => keys.delete(event.code));
  window.addEventListener("blur", () => keys.clear());
  canvas.addEventListener("click", (event) => {
    if (gameState !== "playing") return;
    const nearby = getNearbyEquipment();
    if (!nearby) return;
    const bounds = canvas.getBoundingClientRect();
    const x = (event.clientX - bounds.left) * WIDTH / bounds.width;
    const y = (event.clientY - bounds.top) * HEIGHT / bounds.height;
    const panelX = 1015;
    const panelY = level === 1 ? 132 : 430;
    if (x >= panelX + 150 && x <= panelX + 179 && y >= panelY + 48 && y <= panelY + 75) {
      adjustAirflow(nearby, -1);
    } else if (x >= panelX + 193 && x <= panelX + 222 && y >= panelY + 48 && y <= panelY + 75) {
      adjustAirflow(nearby, 1);
    } else if (x >= panelX + 150 && x <= panelX + 179 && y >= panelY + 108 && y <= panelY + 134) {
      adjustRotor(nearby, -10);
    } else if (x >= panelX + 193 && x <= panelX + 222 && y >= panelY + 108 && y <= panelY + 134) {
      adjustRotor(nearby, 10);
    }
  });
  resizeCanvas();
  window.requestAnimationFrame(frame);
})();