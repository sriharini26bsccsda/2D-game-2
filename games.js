(() => {
  "use strict";

  const WIDTH = 1280;
  const HEIGHT = 720;
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const keys = new Set();

  const calibrationDuration = 2.5;
  const generatorActivationDuration = 3;
  const windTolerance = 0.5;
  const SHADOW_DELAY = 3;
  const SHADOW_ARM_GRACE = 0.6;
  const HAZARD_INTERRUPT_DURATION = 0.85;
  const HAZARD_RECOVERY_DURATION = 1.65;

  const LEVEL_CONFIGS = window.DYNAMO_LEVELS;
  const particles = window.DynamoParticles;
  const audio = window.DynamoAudio;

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
    facing: 1,
    dropThroughTimer: 0,
    coyoteTimer: 0,
    jumpBufferTimer: 0
  };

  const shadow = {
    x: 111,
    y: 488,
    w: 28,
    h: 60,
    vx: 0,
    vy: 0,
    facing: 1,
    grounded: false,
    active: false,
    armed: false,
    armTimer: 0,
    timer: 0,
    trailClock: 0
  };

  const hazard = {
    state: "WARMING",
    distance: Infinity,
    proximity: 0,
    interruptTimer: 0,
    recoveryTimer: 0,
    collisions: 0,
    impactX: 0,
    impactY: 0,
    impactTimer: 0
  };

  const torqueCycle = {
    cooldown: 0,
    totalSpikes: 0,
    dampenedCount: 0
  };

  let level = 1;
  let platforms = [];
  let turbineTowers = [];
  let bulkheads = [];
  let equipment = [];
  let calibrationGroups = [];
  let playerHistory = [];
  let shadowTrail = [];
  let lastTime = 0;
  let elapsed = 0;
  let calibrationProgress = 0;
  let lastCalibrationReady = false;
  let gameState = "playing";
  let generatorActivationTime = 0;
  let timeRemaining = 65;
  let totalTimeLimit = 65;
  let timeoutReason = "";
  let showGuide = false;
  const levelStats = {};

  function computeRunGrade(timeLeft, limit, hits, dampened) {
    const ratio = timeLeft / Math.max(1, limit);
    if (hits === 0 && ratio >= 0.28) return "S";
    if (hits <= 1 && (ratio >= 0.14 || dampened >= 2)) return "A";
    if (hits <= 3) return "B";
    return "C";
  }

  function createStation(config) {
    return {
      kind: config.kind,
      x: config.x,
      y: config.y,
      collisionBounds: config.collisionBounds || null,
      interactionBounds: config.interactionBounds,
      gaugePos: config.gaugePos || null,
      active: true,
      targetWindSpeed: config.targetWindSpeed,
      windSpeed: 0,
      rotation: 0,
      rotorAngle: 0,
      requiredAngle: config.requiredAngle,
      name: config.name,
      shortName: config.shortName,
      lane: config.lane || "ALL",
      flywheelVel: 0,
      alignmentEfficiency: 0,
      torqueState: "NORMAL",
      torqueTimer: 0,
      dampened: false,
      coilCharge: 0
    };
  }

  function buildLevelEquipment(config) {
    const towerStations = config.towers.map((tower, index) => {
      const setting = config.towerSettings[index];
      return createStation({
        kind: "tower",
        x: tower.x + tower.w / 2,
        y: tower.y + tower.h - 39,
        collisionBounds: tower,
        interactionBounds: {
          x: tower.x - 30,
          y: setting.interactionY === undefined ? tower.y + tower.h - 100 : setting.interactionY,
          w: 30,
          h: 42
        },
        targetWindSpeed: setting.targetWindSpeed,
        requiredAngle: setting.requiredAngle,
        name: `TURBINE 0${index + 1}`,
        shortName: setting.shortName || `T${index + 1}`,
        lane: setting.lane || "ALL"
      });
    });

    const rotorStations = config.standaloneRotors.map((rotor) => createStation({
      kind: "rotor",
      x: rotor.x,
      y: rotor.y,
      collisionBounds: null,
      interactionBounds: rotor.interactionBounds,
      gaugePos: rotor.gaugePos,
      targetWindSpeed: rotor.targetWindSpeed,
      requiredAngle: rotor.requiredAngle,
      name: rotor.name,
      shortName: rotor.shortName,
      lane: rotor.lane
    }));

    return [...towerStations, ...rotorStations];
  }

  function startLevel(targetLevel) {
    const config = LEVEL_CONFIGS[targetLevel] || LEVEL_CONFIGS[1];
    level = targetLevel;
    gameState = "playing";
    calibrationProgress = 0;
    lastCalibrationReady = false;
    generatorActivationTime = 0;
    totalTimeLimit = config.timeLimit || 65;
    timeRemaining = totalTimeLimit;
    timeoutReason = "";
    platforms = config.platforms;
    turbineTowers = config.towers;
    bulkheads = config.bulkheads || [];
    equipment = buildLevelEquipment(config);
    calibrationGroups = config.calibrationGroups.map((group) => ({
      ...group,
      stationIndexes: [...group.stationIndexes],
      deadline: group.deadline || totalTimeLimit,
      timeRemaining: group.deadline || totalTimeLimit,
      locked: false,
      progress: 0
    }));
    player.x = config.playerStart.x;
    player.y = config.playerStart.y;
    player.vx = 0;
    player.vy = 0;
    player.grounded = false;
    player.facing = 1;
    player.dropThroughTimer = 0;
    player.coyoteTimer = 0;
    player.jumpBufferTimer = 0;
    resetShadow(config);
    torqueCycle.cooldown = config.torqueSpikes && config.torqueSpikes.enabled
      ? Math.max(4.5, config.torqueSpikes.interval * 0.65)
      : 0;
    torqueCycle.totalSpikes = 0;
    torqueCycle.dampenedCount = 0;
    if (particles) particles.clear();
    keys.clear();
    document.title = config.pageTitle;
  }

  function resetShadow(config) {
    shadow.x = config.playerStart.x;
    shadow.y = config.playerStart.y;
    shadow.vx = 0;
    shadow.vy = 0;
    shadow.facing = 1;
    shadow.grounded = false;
    shadow.active = false;
    shadow.armed = false;
    shadow.armTimer = 0;
    shadow.timer = 0;
    shadow.trailClock = 0;
    hazard.state = "WARMING";
    hazard.distance = Infinity;
    hazard.proximity = 0;
    hazard.interruptTimer = 0;
    hazard.recoveryTimer = 0;
    hazard.collisions = 0;
    hazard.impactX = 0;
    hazard.impactY = 0;
    hazard.impactTimer = 0;
    playerHistory = [{
      time: 0,
      x: player.x,
      y: player.y,
      vx: 0,
      vy: 0,
      facing: player.facing,
      grounded: player.grounded
    }];
    shadowTrail = [];
  }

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

  function getStationPower(stationIndex) {
    const station = equipment[stationIndex];
    if (!station || !station.active) return 0;
    return Math.min(1, station.windSpeed / 20);
  }

  function getStationRotation(stationIndex, dir = 1) {
    const station = equipment[stationIndex];
    if (!station) return elapsed * 0.6 * dir;
    return station.rotation * dir;
  }

  function drawBackground() {
    const config = LEVEL_CONFIGS[level];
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
    drawOverheadCrane();
    drawIntakeStreams(config.intakeStreams);
    drawBeltDrives(config.beltDrives);
    drawTurbineTowers();
    drawOverheadPipes(config.pipeFlows);

    config.coilAssemblies.forEach((coil, index) => {
      const station = equipment[coil.stationIndex];
      const energize = station && station.active ? (isAligned(station) ? 1 : 0.4) : 0.08;
      drawCoilAssembly(coil.x, coil.y, coil.scale, energize, elapsed * 3.4 + index * 1.1);
    });

    config.flywheels.forEach((wheel) => {
      drawFlywheel(wheel.x, wheel.y, wheel.r, getStationRotation(wheel.stationIndex, wheel.dir));
    });

    config.pistons.forEach((piston) => {
      drawHydraulicPiston(
        piston.x,
        piston.y,
        piston.height,
        piston.phase,
        getStationPower(piston.stationIndex)
      );
    });

    drawStandaloneRotorStations();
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

  function drawOverheadCrane() {
    const railY = 34;
    const travel = level > 1
      ? 640 + Math.sin(elapsed * 0.24) * 410
      : 640 + Math.sin(elapsed * 0.16) * 280;
    const sway = Math.cos(elapsed * 0.48) * 3;

    // Trolley carriage on upper girder
    roundedRect(travel - 24, railY, 48, 14, 3, "#3b4946", "#8d9884");
    drawBolt(travel - 15, railY + 7);
    drawBolt(travel + 15, railY + 7);
    ctx.fillStyle = "#d8a45e";
    ctx.beginPath();
    ctx.arc(travel, railY + 7, 3, 0, Math.PI * 2);
    ctx.fill();

    // Suspended hoist cable & pulley block
    const hookY = level > 1 ? 78 : 70;
    line(travel - 7, railY + 14, travel - 7 + sway, hookY, "#7b897e", 2);
    line(travel + 7, railY + 14, travel + 7 + sway, hookY, "#7b897e", 2);
    roundedRect(travel - 11 + sway, hookY, 22, 10, 3, "#54625c", "#c3ae7c");
    ctx.beginPath();
    ctx.arc(travel + sway, hookY + 14, 5, 0, Math.PI * 1.4);
    ctx.strokeStyle = "#d4b97e";
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  function drawIntakeStreams(streams) {
    streams.forEach((stream, index) => {
      const station = equipment[stream.stationIndex];
      const activeRatio = station && station.active ? 0.35 + Math.min(0.65, station.windSpeed / 22) : 0.12;
      const w = stream.width;
      const x = stream.x - w / 2;
      const h = stream.bottomY - stream.topY;

      ctx.save();
      ctx.fillStyle = `rgba(54, 106, 104, ${0.22 + activeRatio * 0.25})`;
      ctx.fillRect(x, stream.topY, w, h);

      // Animated falling water streaks
      for (let i = 0; i < 5; i += 1) {
        const streakX = x + 3 + (i * (w - 6)) / 4;
        const offset = (elapsed * (55 + activeRatio * 95) + i * 19 + index * 11) % h;
        const segLen = 10 + (i % 3) * 5;
        const yStart = stream.topY + offset;
        const yEnd = Math.min(stream.bottomY, yStart + segLen);
        line(streakX, yStart, streakX, yEnd, `rgba(147, 202, 187, ${0.25 + activeRatio * 0.35})`, 1.5);
      }

      // Splash foam at base
      const splashRadius = 6 + Math.sin(elapsed * 7 + index) * 2;
      ctx.beginPath();
      ctx.ellipse(stream.x, stream.bottomY, w * 0.72 + splashRadius * 0.3, 3.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(155, 206, 191, ${0.24 + activeRatio * 0.24})`;
      ctx.fill();
      ctx.restore();
    });
  }

  function drawBeltDrives(drives) {
    drives.forEach((drive) => {
      const rotation = getStationRotation(drive.stationIndex, 1);
      ctx.save();
      ctx.strokeStyle = "#1b2628";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(drive.x1, drive.y1 - drive.r1);
      ctx.lineTo(drive.x2, drive.y2 - drive.r2);
      ctx.moveTo(drive.x1, drive.y1 + drive.r1);
      ctx.lineTo(drive.x2, drive.y2 + drive.r2);
      ctx.stroke();

      ctx.strokeStyle = "#7a8574";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(drive.x1, drive.y1 - drive.r1);
      ctx.lineTo(drive.x2, drive.y2 - drive.r2);
      ctx.moveTo(drive.x1, drive.y1 + drive.r1);
      ctx.lineTo(drive.x2, drive.y2 + drive.r2);
      ctx.stroke();

      // Animated belt rivets along upper and lower belt span
      const phase = ((rotation * 14) % 1 + 1) % 1;
      for (let i = 0; i < 4; i += 1) {
        const tTop = (i / 4 + phase) % 1;
        const tBot = (i / 4 - phase + 1) % 1;
        ctx.fillStyle = "#c9b37c";
        ctx.fillRect(
          drive.x1 + (drive.x2 - drive.x1) * tTop - 1.5,
          drive.y1 - drive.r1 + (drive.y2 - drive.r2 - (drive.y1 - drive.r1)) * tTop - 1.5,
          3,
          3
        );
        ctx.fillRect(
          drive.x1 + (drive.x2 - drive.x1) * tBot - 1.5,
          drive.y1 + drive.r1 + (drive.y2 + drive.r2 - (drive.y1 + drive.r1)) * tBot - 1.5,
          3,
          3
        );
      }

      // Small pulley wheel at x1, y1
      drawFlywheel(drive.x1, drive.y1, drive.r1, rotation * (drive.r2 / Math.max(drive.r1, 1)));
      ctx.restore();
    });
  }

  function drawHydraulicPiston(x, y, height, phase, powerRatio) {
    const speed = 1.6 + powerRatio * 4.4;
    const stroke = (Math.sin(elapsed * speed + phase) * 0.5 + 0.5) * 20;
    const housingH = height * 0.56;

    ctx.save();
    // Outer cylinder sleeve
    roundedRect(x - 10, y, 20, housingH, 3, "#273536", "#6c7a6e");
    ctx.fillStyle = "#9b8459";
    ctx.fillRect(x - 12, y + 6, 24, 5);
    ctx.fillRect(x - 12, y + housingH - 10, 24, 5);

    // Reciprocating chrome shaft
    const rodTop = y + housingH - 4 + stroke;
    const rodBottom = y + height;
    ctx.fillStyle = "#a6b3aa";
    ctx.fillRect(x - 4, rodTop, 8, Math.max(8, rodBottom - rodTop));
    ctx.fillStyle = "#e1c47b";
    ctx.fillRect(x - 2, rodTop, 2, Math.max(8, rodBottom - rodTop));

    // Anchor collar + steam puff on top stroke
    roundedRect(x - 11, rodBottom - 8, 22, 9, 2, "#394745", "#8a9481");
    if (stroke < 4 && powerRatio > 0.1) {
      const puffAlpha = (1 - stroke / 4) * 0.25;
      ctx.fillStyle = `rgba(176, 206, 198, ${puffAlpha})`;
      ctx.beginPath();
      ctx.arc(x - 12 - stroke * 2, y + housingH - 6, 4 + stroke, 0, Math.PI * 2);
      ctx.arc(x + 12 + stroke * 2, y + housingH - 6, 4 + stroke, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawTurbineTowers() {
    const nearby = getNearbyEquipment();
    turbineTowers.forEach((tower, index) => {
      const { x, y, w, h } = tower;
      const turbine = equipment[index];
      const aligned = isAligned(turbine);
      const metal = ctx.createLinearGradient(x, y, x + w, y);
      metal.addColorStop(0, "#303d3b");
      metal.addColorStop(0.22, "#657064");
      metal.addColorStop(0.5, "#313e3d");
      metal.addColorStop(0.82, "#59645a");
      metal.addColorStop(1, "#293738");
      roundedRect(x, y, w, h, 8, metal, nearby === turbine ? "#e1c47b" : "#859081");

      ctx.fillStyle = "rgba(14, 24, 27, 0.62)";
      ctx.fillRect(x + 13, y + 29, w - 26, h - 43);
      ctx.fillStyle = aligned && turbine.active ? "#75a26d" : (index % 2 ? "#ae7545" : "#77836f");
      ctx.fillRect(x + 11, y + 15, w - 22, 7);
      ctx.fillStyle = "#263332";
      ctx.fillRect(x + 20, y + 42, w - 40, h - 70);
      ctx.strokeStyle = "rgba(180, 193, 165, 0.28)";
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 25, y + 47, w - 50, h - 80);

      const wheelY = y + h - 75;
      drawCupRotor(x + w / 2, y + 80, 20, turbine);
      drawFlywheel(
        x + w / 2,
        wheelY,
        Math.min(w * 0.34, 43),
        turbine.rotation * (index % 2 ? -1 : 1)
      );
      if (turbine.active) {
        ctx.fillStyle = aligned ? "rgba(157, 201, 138, 0.28)" : "rgba(224, 179, 99, 0.2)";
        ctx.beginPath();
        ctx.arc(x + w / 2, wheelY, 8, 0, Math.PI * 2);
        ctx.fill();
      }
      drawEquipmentConsole(turbine, turbine.interactionBounds.x, turbine.interactionBounds.y, nearby === turbine);

      // Station tag badge on casing
      ctx.fillStyle = "#1a292b";
      ctx.fillRect(x + 32, y + h - 23, w - 64, 15);
      ctx.fillStyle = aligned && turbine.active ? "#a6cf92" : "#d9be83";
      ctx.font = "700 9px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(turbine.shortName, x + w / 2, y + h - 12);
      ctx.textAlign = "left";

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

  function drawStandaloneRotorStations() {
    const nearby = getNearbyEquipment();
    equipment.forEach((station) => {
      if (station.kind !== "rotor") return;
      const { x, y } = station;
      const aligned = isAligned(station);
      const isNearby = nearby === station;

      // Pedestal frame & twin coil core mounted on platform
      roundedRect(x - 36, y - 56, 72, 56, 6, "#253334", isNearby ? "#e1c47b" : "#808e7e");
      ctx.fillStyle = "#172325";
      ctx.fillRect(x - 28, y - 48, 56, 40);
      drawCoilAssembly(x, y - 34, 0.36, station.active ? (aligned ? 1 : 0.45) : 0.1, elapsed * 4);

      // Mounted flywheel & cup rotor head
      drawFlywheel(x - 16, y - 24, 15, station.rotation);
      drawCupRotor(x + 8, y - 72, 16, station);

      // Status nameplate
      roundedRect(x - 24, y - 14, 48, 12, 3, "#1a282a", "#6e7d70");
      ctx.fillStyle = aligned && station.active ? "#a6cf92" : "#e1c47b";
      ctx.font = "700 8px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(station.shortName, x, y - 5);
      ctx.textAlign = "left";

      drawEquipmentConsole(station, station.interactionBounds.x, station.interactionBounds.y, isNearby);
    });
  }

  function drawEquipmentConsole(station, x, y, highlighted) {
    roundedRect(x, y, 30, 42, 4, "#263332", highlighted ? "#e6c97e" : "#859080");
    ctx.fillStyle = "#52625a";
    ctx.fillRect(x + 4, y + 5, 22, 16);
    const aligned = isAligned(station);
    ctx.fillStyle = !station.active ? "#c98768" : (aligned ? "#9dc98a" : "#e1c47b");
    ctx.beginPath();
    ctx.arc(x + 15, y + 12, 3.2, 0, Math.PI * 2);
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

    if (station.torqueState === "WARNING" || station.torqueState === "SPIKING") {
      const isWarn = station.torqueState === "WARNING";
      const ringColor = station.dampened
        ? "#9de0c2"
        : (isWarn ? "#e8b85b" : "#ff6b57");
      const pulse = 0.55 + Math.sin(elapsed * (isWarn ? 11 : 18)) * 0.45;
      ctx.save();
      ctx.strokeStyle = ringColor;
      ctx.globalAlpha = 0.45 + pulse * 0.45;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y, radius + 14 + pulse * 3, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalAlpha = 0.95;
      roundedRect(x - 31, y - radius - 26, 62, 14, 3, "rgba(20, 14, 15, 0.92)", ringColor);
      ctx.fillStyle = ringColor;
      ctx.font = "700 7px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(
        station.dampened ? "DAMPENED" : (isWarn ? `⚡ ${station.torqueTimer.toFixed(1)}s` : "↺ BACKSPIN"),
        x,
        y - radius - 16
      );
      ctx.restore();
    }
  }

  function angleDifference(angle, target) {
    return Math.abs(((angle - target + 540) % 360) - 180);
  }

  function isAligned(station) {
    return angleDifference(station.rotorAngle, station.requiredAngle) <= 10;
  }

  function getAlignmentEfficiency(station) {
    if (!station) return 0;
    if (isAligned(station)) return 1;
    const diff = angleDifference(station.rotorAngle, station.requiredAngle);
    const cosFactor = Math.max(0, Math.cos((diff * Math.PI) / 180));
    return 0.18 + 0.72 * Math.pow(cosFactor, 1.35);
  }

  function updateStationPhysics(station, delta) {
    const eff = getAlignmentEfficiency(station);
    station.alignmentEfficiency = eff;
    const baseTarget = station.active ? station.targetWindSpeed * eff : 0;

    if (station.torqueState === "SPIKING") {
      const config = LEVEL_CONFIGS[level];
      const windDrop = (config.torqueSpikes && config.torqueSpikes.windDrop) || 0.35;
      const dampedScale = station.dampened ? 0.3 : 1;
      const spikeTarget = baseTarget * Math.max(0.15, 1 - windDrop * dampedScale);
      station.flywheelVel += (spikeTarget - station.flywheelVel) * Math.min(1, delta * 5.2);
      const backspinRate = station.dampened ? -1.4 : -6.5;
      station.rotation += backspinRate * delta * 0.45;
      station.windSpeed = Math.max(0, station.flywheelVel);
      station.coilCharge = Math.min(1, station.coilCharge + delta * 4);
    } else {
      station.flywheelVel += (baseTarget - station.flywheelVel) * Math.min(1, delta * 3.6);
      station.windSpeed = Math.max(0, station.flywheelVel);
      station.rotation += station.windSpeed * delta * 0.24;
      const targetCharge = station.active ? eff : 0.08;
      station.coilCharge += (targetCharge - station.coilCharge) * Math.min(1, delta * 3);
    }
  }

  function adjustRotor(station, amount) {
    if (station) {
      station.rotorAngle = (station.rotorAngle + amount + 360) % 360;
      if (audio) audio.playRotorClick(isAligned(station));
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
    ctx.lineWidth = Math.max(3, radius * 0.17);
    ctx.strokeStyle = "#a08c62";
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.72, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(2, radius * 0.1);
    ctx.strokeStyle = "#6b7868";
    ctx.stroke();
    for (let spoke = 0; spoke < 8; spoke += 1) {
      const angle = spoke * Math.PI / 4;
      line(Math.cos(angle) * radius * 0.2, Math.sin(angle) * radius * 0.2,
        Math.cos(angle) * radius * 0.9, Math.sin(angle) * radius * 0.9, "#9a906b", Math.max(1.5, radius * 0.1));
    }
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = "#c29a5e";
    ctx.fill();
    ctx.restore();
  }

  function drawCoilAssembly(x, y, scale, energize = 0.5, phase = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    roundedRect(-74, -12, 148, 79, 6, "#263436", "#738071");
    ctx.fillStyle = "#172629";
    ctx.fillRect(-66, -4, 132, 60);

    // Subtle induction glow inside coil housing
    if (energize > 0.15) {
      const pulse = 0.55 + Math.sin(phase) * 0.3;
      const glow = ctx.createRadialGradient(0, 26, 6, 0, 26, 64);
      glow.addColorStop(0, `rgba(224, 180, 96, ${0.22 * energize * pulse})`);
      glow.addColorStop(1, "rgba(224, 180, 96, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(-66, -4, 132, 60);
    }

    const activeCoilIndex = Math.floor(((phase * 1.4) % 7 + 7) % 7);
    for (let i = 0; i < 7; i += 1) {
      const coilX = -53 + i * 17;
      const lit = energize > 0.2 && i === activeCoilIndex;
      ctx.beginPath();
      ctx.ellipse(coilX, 26, 7, 28, 0, 0, Math.PI * 2);
      ctx.fillStyle = lit ? "#cf9d5f" : (i % 2 ? "#99744d" : "#b18a58");
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = lit ? "#f2d68d" : "#d1b27b";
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

  function drawOverheadPipes(pipeFlows) {
    const config = LEVEL_CONFIGS[level];
    const pipes = config.pipes || [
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

    // Animated pressure pulse markers flowing through conduit lines
    pipeFlows.forEach((flow, idx) => {
      const len = flow.vertical ? flow.y2 - flow.y1 : flow.x2 - flow.x1;
      const count = Math.max(2, Math.floor(len / 140));
      for (let i = 0; i < count; i += 1) {
        const offset = ((elapsed * flow.speed + i * (len / count) + idx * 37) % len);
        ctx.fillStyle = "rgba(225, 196, 123, 0.65)";
        if (flow.vertical) {
          ctx.fillRect(flow.x1 - 2, flow.y1 + offset, 4, 9);
        } else {
          ctx.fillRect(flow.x1 + offset, flow.y1 - 1.5, 10, 3);
        }
      }
    });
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
      if (station.kind === "tower") {
        const tower = turbineTowers[index];
        drawGauge(
          tower.x + tower.w - 10,
          tower.y + 78,
          21,
          station.windSpeed,
          station.shortName,
          "m/s",
          station.targetWindSpeed
        );
      } else if (station.gaugePos) {
        drawGauge(
          station.gaugePos.x,
          station.gaugePos.y,
          19,
          station.windSpeed,
          station.shortName,
          "m/s",
          station.targetWindSpeed
        );
      }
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

    if (level > 1) {
      const config = LEVEL_CONFIGS[level];
      // Safety railings along upper transfer platforms
      platforms.forEach((platform) => {
        if (!platform.hasRail) return;
        const railTop = platform.y - 28;
        line(platform.x + 6, railTop, platform.x + platform.w - 6, railTop, "rgba(118, 132, 115, 0.65)", 3);
        line(platform.x + 6, railTop + 11, platform.x + platform.w - 6, railTop + 11, "rgba(67, 83, 78, 0.7)", 2);
        for (let x = platform.x + 12; x < platform.x + platform.w - 6; x += 68) {
          line(x, railTop, x, platform.y, "rgba(89, 103, 95, 0.72)", 2.5);
        }
      });

      // Heavy steel trusses supporting upper transfer decks
      const trussXs = config.trussXs || [635, 815, 1005, 1160];
      const trussTopY = config.trussTopY || 382;
      for (const x of trussXs) {
        line(x, trussTopY, x, 608, "rgba(91, 112, 101, 0.72)", 7);
        line(x - 10, trussTopY + 48, x + 10, trussTopY + 64, "rgba(153, 165, 133, 0.36)", 2);
        line(x - 10, trussTopY + 128, x + 10, trussTopY + 144, "rgba(153, 165, 133, 0.36)", 2);
      }

      // Structural legs from elevated turbine casings down to their lane decks
      turbineTowers.forEach((tower) => {
        const bodyBottom = tower.y + tower.h;
        for (const legX of [tower.x + 8, tower.x + tower.w - 8]) {
          line(legX, bodyBottom, legX, tower.laneFloor, "rgba(113, 128, 112, 0.78)", 6);
        }
        line(tower.x + 8, bodyBottom + 14, tower.x + tower.w - 8, tower.laneFloor - 10,
          "rgba(143, 151, 119, 0.42)", 2);
      });

      // Diagonal riser stringers
      (config.riserLines || []).forEach((r) => {
        line(r.x1, r.y1, r.x2, r.y2, "rgba(130, 143, 119, 0.52)", r.width || 3);
      });

      drawBulkheads();

      if (level === 4) {
        const readyRatio = equipment.filter((_, idx) => isStationCalibrated(idx)).length / Math.max(1, equipment.length);
        const corePulse = 0.55 + Math.sin(elapsed * (3 + readyRatio * 5)) * 0.35;
        const coreGlow = ctx.createRadialGradient(640, 416, 12, 640, 416, 120 + readyRatio * 45);
        coreGlow.addColorStop(0, `rgba(232, 200, 121, ${(0.18 + readyRatio * 0.32) * corePulse})`);
        coreGlow.addColorStop(0.55, `rgba(110, 178, 152, ${0.12 + readyRatio * 0.14})`);
        coreGlow.addColorStop(1, "rgba(232, 200, 121, 0)");
        ctx.fillStyle = coreGlow;
        ctx.beginPath();
        ctx.arc(640, 416, 165, 0, Math.PI * 2);
        ctx.fill();
      }

      // Lane architectural labels
      (config.archLabels || []).forEach((lbl) => {
        ctx.fillStyle = lbl.color || "#91a398";
        ctx.font = "700 9px Segoe UI, sans-serif";
        ctx.fillText(lbl.text, lbl.x, lbl.y);
      });
      return;
    }

    // Lower service ledges and striped hazard fascia for Level 1.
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

  function drawBulkheads() {
    bulkheads.forEach((wall) => {
      roundedRect(wall.x, wall.y, wall.w, wall.h, 2, "#243133", "#7d8979");
      ctx.fillStyle = "#192527";
      ctx.fillRect(wall.x + 4, wall.y + 8, wall.w - 8, wall.h - 16);

      // Hazard warning bands on bulkhead divider
      ctx.fillStyle = "#b1824a";
      for (let y = wall.y + 20; y < wall.y + wall.h - 24; y += 34) {
        ctx.fillRect(wall.x + 2, y, wall.w - 4, 10);
        ctx.fillStyle = "#2b3939";
        ctx.fillRect(wall.x + 5, y + 3, wall.w - 10, 4);
        ctx.fillStyle = "#b1824a";
      }
      drawBolt(wall.x + wall.w / 2, wall.y + 10);
      drawBolt(wall.x + wall.w / 2, wall.y + wall.h - 10);
    });
  }

  function drawPlatforms() {
    platforms.forEach((platform) => {
      if (platform.kind === "floor") return;
      ctx.fillStyle = platform.solid ? "#212e30" : "#263332";
      ctx.fillRect(platform.x, platform.y, platform.w, platform.h);
      ctx.fillStyle = platform.solid ? "#c2995b" : (platform.lane === "upper" ? "#b3915a" : "#9a8056");
      ctx.fillRect(platform.x, platform.y, platform.w, 5);
      ctx.fillStyle = platform.solid ? "#7c887a" : "#687368";
      ctx.fillRect(platform.x + 7, platform.y + 7, platform.w - 14, platform.solid ? 5 : 3);
      if (platform.solid) {
        ctx.fillStyle = "#485652";
        ctx.fillRect(platform.x, platform.y + platform.h - 4, platform.w, 4);
      }
      for (let x = platform.x + 12; x < platform.x + platform.w - 5; x += 31) {
        drawBolt(x, platform.y + 3);
      }
      for (let x = platform.x + 18; x < platform.x + platform.w; x += 78) {
        ctx.fillStyle = "#374443";
        ctx.fillRect(x, platform.y + platform.h, 5, platform.solid ? 10 : 19);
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

  const PLAYER_PALETTE = {
    shadowAlpha: 0.28,
    suit: "#bd7548",
    suitStroke: "#e0aa68",
    belt: "#364440",
    pockets: "#e7c780",
    arms: "#8b6044",
    head: "#a77a57",
    hat: "#d2a35c",
    brim: "#efc47b",
    eye: "#1b2b2d",
    legs: "#34403b",
    boots: "#d1b77f"
  };

  function drawWorkerSilhouette(x, y, vx, grounded, facing, palette) {
    ctx.save();
    ctx.translate(Math.round(x) + player.w / 2, Math.round(y));
    ctx.scale(facing, 1);
    const moving = Math.abs(vx) > 5 && grounded;
    const stride = moving ? Math.sin(elapsed * 15) * 4 : 0;
    const airborne = !grounded;
    const armSwing = moving ? Math.sin(elapsed * 15) * 3 : 0;

    ctx.fillStyle = `rgba(0, 0, 0, ${palette.shadowAlpha})`;
    ctx.beginPath();
    ctx.ellipse(0, player.h + 3, 18, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    roundedRect(-11, 25, 22, 25, 5, palette.suit, palette.suitStroke);
    ctx.fillStyle = palette.belt;
    ctx.fillRect(-10, 30, 20, 5);
    ctx.fillStyle = palette.pockets;
    ctx.fillRect(-9, 37, 4, 7);
    ctx.fillRect(5, 37, 4, 7);
    ctx.fillStyle = palette.arms;
    ctx.fillRect(-15, 29 + (airborne ? -3 : armSwing), 5, 18);
    ctx.fillRect(10, 29 - (airborne ? 5 : armSwing), 5, 18);
    ctx.fillStyle = palette.head;
    ctx.beginPath();
    ctx.arc(0, 17, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = palette.hat;
    ctx.beginPath();
    ctx.arc(0, 15, 10, Math.PI, Math.PI * 2);
    ctx.lineTo(10, 17);
    ctx.lineTo(-10, 17);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = palette.brim;
    ctx.fillRect(-12, 16, 24, 3);
    ctx.fillStyle = palette.eye;
    ctx.fillRect(3, 18, 2, 2);
    ctx.fillStyle = palette.legs;
    ctx.fillRect(-8, 49 + (airborne ? 1 : 0), 7, 9 + stride);
    ctx.fillRect(2, 49 + (airborne ? 3 : 0), 7, 9 - stride);
    ctx.fillStyle = palette.boots;
    ctx.fillRect(-10, 56 + stride + (airborne ? 1 : 0), 11, 4);
    ctx.fillRect(1, 56 - stride + (airborne ? 3 : 0), 11, 4);
    ctx.restore();
  }

  function drawPlayer() {
    const interrupted = hazard.interruptTimer > 0;
    const recovering = hazard.recoveryTimer > 0;
    const cx = player.x + player.w / 2;
    const cy = player.y + player.h / 2;

    // Impact shockwave burst at collision site
    if (hazard.impactTimer > 0) {
      const t = 1 - hazard.impactTimer / 0.55;
      const radius = 14 + t * 44;
      ctx.save();
      ctx.strokeStyle = `rgba(255, 118, 87, ${(1 - t) * 0.85})`;
      ctx.lineWidth = 3 * (1 - t) + 1;
      ctx.beginPath();
      ctx.arc(hazard.impactX, hazard.impactY, radius, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 6; i += 1) {
        const angle = i * Math.PI / 3 + t * 2.2;
        line(
          hazard.impactX + Math.cos(angle) * (radius * 0.5),
          hazard.impactY + Math.sin(angle) * (radius * 0.5),
          hazard.impactX + Math.cos(angle) * (radius + 9),
          hazard.impactY + Math.sin(angle) * (radius + 9),
          `rgba(242, 214, 141, ${(1 - t) * 0.9})`,
          2
        );
      }
      ctx.restore();
    }

    if (interrupted) {
      const jitter = Math.sin(elapsed * 55) * 2.2;
      ctx.save();
      ctx.translate(cx + jitter, cy);
      ctx.rotate(-player.facing * 0.16);
      ctx.translate(-cx, -cy);
      drawWorkerSilhouette(player.x, player.y, 0, false, player.facing, {
        ...PLAYER_PALETTE,
        suitStroke: "#ff7b5a",
        brim: "#ff8f73"
      });
      // Electrical disruption arcs around interrupted worker
      ctx.strokeStyle = "rgba(255, 123, 90, 0.85)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, 24 + Math.sin(elapsed * 32) * 3, 0.2, Math.PI * 1.15);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (recovering) {
      const progress = 1 - hazard.recoveryTimer / HAZARD_RECOVERY_DURATION;
      const pulseAlpha = 0.62 + Math.sin(elapsed * 24) * 0.25;
      // Expanding recovery stabilization ring
      ctx.save();
      ctx.strokeStyle = `rgba(142, 206, 178, ${0.75 * (1 - progress * 0.45)})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, 22 + Math.sin(progress * Math.PI) * 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - progress));
      ctx.stroke();
      ctx.globalAlpha = pulseAlpha;
      drawWorkerSilhouette(player.x, player.y, player.vx, player.grounded, player.facing, {
        ...PLAYER_PALETTE,
        suitStroke: "#9de0c2",
        brim: "#b9eed6"
      });
      ctx.restore();
      return;
    }

    drawWorkerSilhouette(player.x, player.y, player.vx, player.grounded, player.facing, PLAYER_PALETTE);
  }

  function drawShadow() {
    const config = LEVEL_CONFIGS[level];
    if (!shadow.active) {
      // Show subtle coalescing ring at spawn during the 3-second delay warmup
      if (gameState === "playing") {
        const progress = Math.min(1, shadow.timer / SHADOW_DELAY);
        const cx = config.playerStart.x + player.w / 2;
        const cy = config.playerStart.y + player.h / 2;
        ctx.save();
        ctx.strokeStyle = `rgba(224, 109, 83, ${0.28 + progress * 0.45})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, 24 - progress * 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
        ctx.stroke();
        ctx.restore();
      }
      return;
    }

    const shadowPalette = {
      shadowAlpha: 0.44,
      suit: "#141d26",
      suitStroke: shadow.armed ? "#e06d53" : "#d9b66c",
      belt: "#23323e",
      pockets: shadow.armed ? "#c95b48" : "#b89658",
      arms: "#1a2530",
      head: "#141e27",
      hat: "#1f2b36",
      brim: shadow.armed ? "#e06d53" : "#d9b66c",
      eye: "#ff7b5a",
      legs: "#111921",
      boots: "#8e4a41"
    };

    // Draw trailing afterimages
    shadowTrail.forEach((ghost) => {
      const alpha = Math.max(0, 1 - ghost.age / 0.36) * 0.28;
      if (alpha <= 0.01) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      drawWorkerSilhouette(ghost.x, ghost.y, ghost.vx, ghost.grounded, ghost.facing, shadowPalette);
      ctx.restore();
    });

    // Draw incoming path ribbon ahead of shadow (next ~0.45s of delayed playback)
    const targetTime = shadow.timer - SHADOW_DELAY;
    const futureSamples = playerHistory.filter((s) => s.time >= targetTime && s.time <= targetTime + 0.45);
    if (futureSamples.length > 1) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(shadow.x + shadow.w / 2, shadow.y + shadow.h / 2);
      futureSamples.forEach((s) => ctx.lineTo(s.x + player.w / 2, s.y + player.h / 2));
      ctx.strokeStyle = "rgba(224, 109, 83, 0.32)";
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // Pulsing spectral aura
    const cx = shadow.x + shadow.w / 2;
    const cy = shadow.y + shadow.h / 2;
    const aura = ctx.createRadialGradient(cx, cy, 4, cx, cy, 34);
    aura.addColorStop(0, shadow.armed ? "rgba(224, 109, 83, 0.28)" : "rgba(217, 182, 108, 0.22)");
    aura.addColorStop(1, "rgba(224, 109, 83, 0)");
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, cy, 34, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.globalAlpha = shadow.armed ? 0.92 : 0.65;
    drawWorkerSilhouette(shadow.x, shadow.y, shadow.vx, shadow.grounded, shadow.facing, shadowPalette);
    ctx.restore();

    // Floating world-space hazard indicator above shadow when close to player
    const dist = getShadowDistance();
    if (dist <= 190 && gameState === "playing") {
      const bob = Math.sin(elapsed * 9) * 2.5;
      const wx = cx;
      const wy = shadow.y - 16 + bob;
      ctx.save();
      roundedRect(wx - 28, wy - 10, 56, 15, 3, "rgba(28, 13, 14, 0.92)", "#e06d53");
      ctx.fillStyle = "#ff8f73";
      ctx.font = "700 8px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("⚠ HAZARD", wx, wy + 0.5);
      ctx.restore();
    }
  }

  function getLevelSelectorRects() {
    const cardX = level === 1 ? 28 : 24;
    const y = level === 1 ? 52 : 48;
    const cardY = level === 1 ? 48 : 44;
    return {
      retry: { x: cardX + 101, y, w: 24, h: 18 },
      l1: { x: cardX + 128, y, w: 21, h: 18 },
      l2: { x: cardX + 151, y, w: 21, h: 18 },
      l3: { x: cardX + 174, y, w: 21, h: 18 },
      l4: { x: cardX + 197, y, w: 21, h: 18 },
      mute: { x: cardX + 148, y: cardY + 55, w: 36, h: 15 },
      guide: { x: cardX + 188, y: cardY + 55, w: 30, h: 15 }
    };
  }

  function getTimeoutRestartButton() {
    return { x: 545, y: 408, w: 190, h: 36 };
  }

  function formatCountdown(seconds) {
    const clamped = Math.max(0, seconds);
    if (clamped < 10) return `${clamped.toFixed(1)}s`;
    const mins = Math.floor(clamped / 60);
    const secs = Math.floor(clamped % 60);
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function getUrgentTimeRemaining() {
    const activeGroupTimes = calibrationGroups
      .filter((group) => !group.locked)
      .map((group) => group.timeRemaining);
    return Math.min(timeRemaining, ...activeGroupTimes);
  }

  function getAnemometerPanelRect() {
    return level === 1
      ? { x: 1015, y: 132, w: 237, h: 164 }
      : { x: 324, y: 132, w: 238, h: 164 };
  }

  function getAirflowButtons(panel) {
    return {
      minus: { x: panel.x + 150, y: panel.y + 44, w: 29, h: 26 },
      plus: { x: panel.x + 193, y: panel.y + 44, w: 29, h: 26 },
      rotateLeft: { x: panel.x + 150, y: panel.y + 104, w: 29, h: 25 },
      rotateRight: { x: panel.x + 193, y: panel.y + 104, w: 29, h: 25 }
    };
  }

  function drawHud() {
    const config = LEVEL_CONFIGS[level];
    const cardX = level === 1 ? 28 : 24;
    const cardY = level === 1 ? 48 : 44;
    const cardW = 226;
    const cardH = 76;

    roundedRect(cardX, cardY, cardW, cardH, 7, "rgba(14, 23, 27, 0.86)", "rgba(164, 177, 151, 0.42)");
    ctx.fillStyle = "#d3b77b";
    ctx.fillRect(cardX, cardY, 4, cardH);
    ctx.fillStyle = "#c5d0bf";
    ctx.font = "700 11px Segoe UI, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("G0917 DYNAMO", cardX + 12, cardY + 21);

    // Clickable RST / L1..L4 selector pills
    const pills = getLevelSelectorRects();
    [
      { rect: pills.retry, label: "RST", active: false, accent: true },
      { rect: pills.l1, label: "L1", active: level === 1 },
      { rect: pills.l2, label: "L2", active: level === 2 },
      { rect: pills.l3, label: "L3", active: level === 3 },
      { rect: pills.l4, label: "L4", active: level === 4 }
    ].forEach(({ rect, label, active, accent }) => {
      roundedRect(
        rect.x,
        rect.y,
        rect.w,
        rect.h,
        4,
        active ? "#9f7f4e" : "#223030",
        active ? "#e3c782" : (accent ? "rgba(211, 183, 123, 0.45)" : "rgba(154, 169, 154, 0.35)")
      );
      ctx.fillStyle = active ? "#121b1e" : (accent ? "#d3b77b" : "#95a399");
      ctx.font = "700 8px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(label, rect.x + rect.w / 2, rect.y + 12);
    });
    ctx.textAlign = "left";

    ctx.fillStyle = "#e1c487";
    ctx.font = "700 18px Segoe UI, sans-serif";
    ctx.fillText(config.title, cardX + 12, cardY + 49);
    ctx.fillStyle = "#88988d";
    ctx.font = "8px Segoe UI, sans-serif";
    ctx.fillText(config.subtitle, cardX + 98, cardY + 48);

    if (level > 1) {
      const playerLane = player.y + player.h <= 390 ? "UPPER LANE" : (player.y + player.h <= 490 && level >= 3 ? "MID DECK" : "LOWER LANE");
      ctx.fillStyle = playerLane === "UPPER LANE" ? "#e1c487" : (playerLane === "MID DECK" ? "#e0a56c" : "#9dc98a");
      ctx.font = "700 8px Segoe UI, sans-serif";
      ctx.fillText(`SECTOR · ${playerLane}`, cardX + 12, cardY + 66);
    } else {
      ctx.fillStyle = "#9dc98a";
      ctx.font = "700 8px Segoe UI, sans-serif";
      ctx.fillText("GUIDED STARTER", cardX + 12, cardY + 66);
    }

    const isMuted = audio ? audio.muted : false;
    [
      { rect: pills.mute, label: isMuted ? "MUTE" : "SND", active: !isMuted },
      { rect: pills.guide, label: "? H", active: showGuide }
    ].forEach(({ rect, label, active }) => {
      roundedRect(rect.x, rect.y, rect.w, rect.h, 3, active ? "#293b39" : "#1c2627", active ? "#8ca894" : "rgba(154,169,154,0.35)");
      ctx.fillStyle = active ? "#d9e8e4" : "#7e8d84";
      ctx.font = "700 7px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(label, rect.x + rect.w / 2, rect.y + 10);
    });
    ctx.textAlign = "left";

    // Generator output card
    const outX = level === 1 ? 1052 : 932;
    const outY = level === 1 ? 48 : 44;
    const outW = level === 1 ? 199 : 184;
    const outH = 76;
    roundedRect(outX, outY, outW, outH, 7, "rgba(14, 23, 27, 0.86)", "rgba(164, 177, 151, 0.35)");
    ctx.fillStyle = "#86978c";
    ctx.font = "700 9px Segoe UI, sans-serif";
    ctx.fillText(level === 1 ? "GENERATOR OUTPUT" : "CHAMBER OUTPUT", outX + 14, outY + 18);

    const alignedCount = equipment.filter((station) => station.active && isAligned(station)).length;
    const totalWind = equipment.reduce((sum, station) => sum + station.windSpeed, 0);
    const totalGoalWind = level === 1
      ? equipment.reduce((sum, station) => sum + station.targetWindSpeed, 0)
      : calibrationGroups.reduce((sum, group) => sum + group.targetWindSpeed * group.stationIndexes.length, 0);
    const startupProgress = Math.min(1, generatorActivationTime / generatorActivationDuration);
    let output = Math.round(22 + Math.min(1, totalWind / Math.max(totalGoalWind, 1)) * 72);
    if (gameState === "generatorStarting") output = Math.round(94 + startupProgress * 6);
    if (gameState === "victory") output = 100;

    ctx.fillStyle = "#dbbd79";
    ctx.font = "700 17px Segoe UI, sans-serif";
    ctx.fillText(`${output}%`, outX + 14, outY + 41);

    const barX = outX + 58;
    const barW = outW - 72;
    roundedRect(barX, outY + 31, barW, 8, 4, "#2c3b39");
    roundedRect(barX, outY + 31, Math.min(barW, (output / 100) * barW) + Math.sin(elapsed * 0.6) * 2, 8, 4, "#b28c58");

    if (level === 2) {
      const mw = (totalWind * 1.45).toFixed(1);
      const hz = (59.2 + (output / 100) * 0.8).toFixed(1);
      ctx.fillStyle = "#c8d3c3";
      ctx.font = "700 8px Segoe UI, sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(`${mw} MW · ${hz} Hz`, outX + outW - 12, outY + 18);
      ctx.textAlign = "left";
    }

    ctx.fillStyle = alignedCount === equipment.length ? "#9dc98a" : "rgba(206, 220, 206, 0.72)";
    ctx.font = "8px Segoe UI, sans-serif";
    const stationWord = level === 1 ? "TOWERS" : "STATIONS";
    ctx.fillText(
      `${stationWord} ${alignedCount}/${equipment.length} · ${totalWind.toFixed(1)}/${totalGoalWind.toFixed(1)} m/s`,
      outX + 14,
      outY + 62
    );

    drawCountdownHud();

    const nearby = getNearbyEquipment();
    if (level === 1 && gameState === "playing") {
      drawLevel1GuideBanner(nearby);
    }
    drawObjectiveMarkers(nearby);
    drawAirflowPanel(nearby);
    drawCalibrationHud(nearby);
    drawGroupCalibrationHud();
    if (level > 1) {
      drawChamberMapHud();
      drawObjectiveSummaryHud();
    }
    drawShadowHazardHud();
    drawTorqueMonitorHud();
    if (nearby && gameState === "playing") {
      const interrupted = hazard.interruptTimer > 0;
      const canDampen = nearby.torqueState === "WARNING" && !nearby.dampened;
      const prompt = interrupted
        ? "⚡ MOVEMENT INTERRUPTED"
        : canDampen
          ? `F  DAMPEN SURGE   ·   E  ${nearby.active ? "STOP" : "START"} ${nearby.shortName}`
          : (nearby.active ? `E  STOP ${nearby.name}` : `E  START ${nearby.name}`);
      ctx.font = "700 11px Segoe UI, sans-serif";
      const width = ctx.measureText(prompt).width + 26;
      const promptX = Math.max(12, Math.min(WIDTH - width - 12, player.x + player.w / 2 - width / 2));
      const promptY = Math.max(136, player.y - 36);
      roundedRect(
        promptX,
        promptY,
        width,
        25,
        5,
        interrupted ? "rgba(28, 14, 15, 0.94)" : "rgba(13, 23, 26, 0.92)",
        interrupted ? "#e06d53" : "#b8955d"
      );
      ctx.fillStyle = interrupted ? "#ff8f73" : "#e3c782";
      ctx.textAlign = "center";
      ctx.fillText(prompt, promptX + width / 2, promptY + 16);
      ctx.textAlign = "left";
    }
    if (gameState === "timeout" || gameState === "generatorStarting" || gameState === "victory") {
      drawCompletionOverlay();
    }
    if (showGuide) {
      drawFieldGuideOverlay();
    }
  }

  function drawFieldGuideOverlay() {
    const cfg = LEVEL_CONFIGS[level];
    ctx.save();
    ctx.fillStyle = "rgba(8, 14, 17, 0.72)";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    const x = 310;
    const y = 148;
    const w = 660;
    const h = 420;
    roundedRect(x, y, w, h, 10, "rgba(14, 23, 27, 0.97)", "#d3b77b");
    ctx.fillStyle = "#d3b77b";
    ctx.fillRect(x, y, w, 4);

    ctx.fillStyle = "#9dc98a";
    ctx.font = "700 10px Segoe UI, sans-serif";
    ctx.fillText("G0917: DYNAMO ANEMOMETER  ·  OPERATOR FIELD GUIDE", x + 24, y + 32);

    ctx.fillStyle = "#e3c782";
    ctx.font = "700 22px Segoe UI, sans-serif";
    ctx.fillText(`${cfg.title}: ${cfg.subtitle} (${cfg.difficulty || "MEDIUM"})`, x + 24, y + 60);

    ctx.fillStyle = "#c5d0bf";
    ctx.font = "12px Segoe UI, sans-serif";
    ctx.fillText(cfg.briefing || "", x + 24, y + 84);

    const sections = [
      ["1. ANGLE-DRIVEN ANEMOMETER", "Walk near a console and angle its cup rotor [Z / C] toward the golden target line for 100% coil induction."],
      ["2. EQUALIZE WIND GAUGES", "Tune valve airflow [Q / R] (or click - / +) so all stations in each array match within ±0.5 m/s and hold 2.5s."],
      ["3. TRAILING SHADOW ECHO", "A shadow hazard retraces your exact path 3.0s behind you. Crossing it interrupts movement and resets lock."],
      ["4. BACKSPIN TORQUE SPIKES", "In Levels 2–4, coils telegraph torque surges. Press [F] near a warning console to dampen the reverse kick!"]
    ];

    sections.forEach(([head, body], idx) => {
      const sy = y + 122 + idx * 54;
      roundedRect(x + 24, sy - 14, w - 48, 44, 5, "rgba(25, 38, 40, 0.85)", "rgba(134, 152, 138, 0.3)");
      ctx.fillStyle = "#e1c487";
      ctx.font = "700 10px Segoe UI, sans-serif";
      ctx.fillText(head, x + 36, sy + 2);
      ctx.fillStyle = "#c8d5cd";
      ctx.font = "11px Segoe UI, sans-serif";
      ctx.fillText(body, x + 36, sy + 20);
    });

    ctx.fillStyle = "#91a398";
    ctx.font = "700 10px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("KEYS: A/D MOVE · W/SPACE JUMP · S DROP · E POWER · Q/R FLOW · Z/C ANGLE · F DAMPEN · M AUDIO · H CLOSE", WIDTH / 2, y + 364);
    ctx.fillStyle = "#e3c782";
    ctx.font = "700 12px Segoe UI, sans-serif";
    ctx.fillText("Press H or ESC or click [? H] to resume", WIDTH / 2, y + 394);
    ctx.restore();
  }

  function drawCountdownHud() {
    const x = level === 1 ? 882 : 1124;
    const y = level === 1 ? 48 : 44;
    const w = level === 1 ? 156 : 132;
    const h = 76;

    const urgent = getUrgentTimeRemaining();
    const isCritical = gameState === "playing" && urgent <= 12;
    const isWarning = gameState === "playing" && urgent <= 25;
    const pulse = 0.55 + Math.sin(elapsed * (isCritical ? 12 : 6)) * 0.45;
    const lockedGroups = calibrationGroups.filter((group) => group.locked).length;
    const accent = gameState === "victory" || gameState === "generatorStarting"
      ? "#9dc98a"
      : (isCritical ? "#ff6b57" : (isWarning ? "#e8b85b" : "#e1c487"));
    const bg = isCritical ? "rgba(32, 15, 16, 0.92)" : "rgba(14, 23, 27, 0.88)";
    const border = isCritical
      ? `rgba(255, 107, 87, ${0.55 + pulse * 0.4})`
      : (isWarning ? "rgba(232, 184, 91, 0.68)" : "rgba(164, 177, 151, 0.42)");

    // Timer critical warning vignette pulse at screen edges
    if (isCritical) {
      ctx.save();
      ctx.strokeStyle = `rgba(232, 118, 82, ${0.14 + pulse * 0.16})`;
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, WIDTH - 8, HEIGHT - 8);
      ctx.restore();
    }

    roundedRect(x, y, w, h, 7, bg, border);
    ctx.fillStyle = accent;
    ctx.fillRect(x, y, 4, h);

    ctx.fillStyle = isCritical ? "#ff927d" : "#91a398";
    ctx.font = "700 8px Segoe UI, sans-serif";
    ctx.fillText(isCritical ? "⚠ TIME CRITICAL" : "DEADLINE", x + 12, y + 17);

    ctx.fillStyle = accent;
    ctx.font = `700 ${isCritical ? 21 : 20}px Segoe UI, sans-serif`;
    ctx.fillText(formatCountdown(timeRemaining), x + 12, y + 43);

    // Dual-target group lock indicator pips + countdown bar
    ctx.fillStyle = "#b8c7b8";
    ctx.font = "700 8px Segoe UI, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(`GRP ${lockedGroups}/${calibrationGroups.length}`, x + w - 11, y + 17);
    ctx.textAlign = "left";

    const ratio = Math.max(0, Math.min(1, timeRemaining / Math.max(totalTimeLimit, 1)));
    roundedRect(x + 12, y + 54, w - 24, 6, 3, "#273633");
    roundedRect(x + 12, y + 54, (w - 24) * ratio, 6, 3, accent);

    if (isWarning) {
      ctx.fillStyle = accent;
      ctx.font = "700 7px Segoe UI, sans-serif";
      ctx.fillText(isCritical ? "SYNC NOW!" : "LOW TIME", x + 12, y + 70);
    } else {
      ctx.fillStyle = "#88988d";
      ctx.font = "700 7px Segoe UI, sans-serif";
      ctx.fillText("X TO RESTART", x + 12, y + 70);
    }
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
    const alignedCount = stations.filter((station) => station.active && isAligned(station)).length;
    return {
      average,
      spread,
      targetError,
      aligned,
      alignedCount,
      totalCount: stations.length,
      ready: aligned && spread <= windTolerance && targetError <= windTolerance
    };
  }

  function getStationLaneTarget(stationIndex) {
    for (const group of calibrationGroups) {
      if (group.stationIndexes.includes(stationIndex) && group.targetWindSpeed !== null) {
        return group.targetWindSpeed;
      }
    }
    return null;
  }

  function updateCalibration(delta) {
    if (gameState !== "playing") return;
    timeRemaining = Math.max(0, timeRemaining - delta);

    const groupStates = calibrationGroups.map((group) => {
      if (group.locked) {
        group.progress = 1;
        return true;
      }
      const wasLocked = group.locked;
      const metrics = getGroupMetrics(group);
      if (metrics.ready) {
        group.progress = Math.min(1, group.progress + delta / calibrationDuration);
      } else {
        group.progress = Math.max(0, group.progress - delta * 0.55);
      }
      group.locked = metrics.ready && group.progress >= 1;
      if (!wasLocked && group.locked) {
        if (audio) audio.playGroupLock();
        if (particles) {
          group.stationIndexes.forEach((idx) => {
            const st = equipment[idx];
            if (st) particles.emitBurst(st.x, st.y - 30, 10, "#9dc98a");
          });
        }
      }
      if (!group.locked) {
        group.timeRemaining = Math.max(0, group.timeRemaining - delta);
      }
      return group.locked;
    });

    calibrationProgress = calibrationGroups.reduce((sum, group) => sum + group.progress, 0) /
      calibrationGroups.length;
    lastCalibrationReady = calibrationGroups.every((group) => getGroupMetrics(group).ready);

    if (groupStates.every(Boolean)) {
      gameState = "generatorStarting";
      generatorActivationTime = 0;
      return;
    }

    const expiredGroup = calibrationGroups.find((group) => !group.locked && group.timeRemaining <= 0);
    if (expiredGroup || timeRemaining <= 0) {
      gameState = "timeout";
      timeoutReason = expiredGroup
        ? `${expiredGroup.name} DEADLINE EXPIRED`
        : "CHAMBER CALIBRATION DEADLINE EXPIRED";
      keys.clear();
    }
  }

  function drawCalibrationHud(nearby) {
    if (level === 1) {
      const x = 28;
      const y = 137;
      const width = 270;
      roundedRect(x, y, width, 134, 7, "rgba(14, 23, 27, 0.91)", "rgba(164, 177, 151, 0.46)");
      ctx.fillStyle = "#d3b77b";
      ctx.fillRect(x, y, 4, 134);
      ctx.textAlign = "left";
      ctx.fillStyle = "#c5d0bf";
      ctx.font = "700 10px Segoe UI, sans-serif";
      ctx.fillText("TOWER WIND CALIBRATION", x + 15, y + 18);

      equipment.forEach((station, index) => {
        const rowY = y + 39 + index * 19;
        const aligned = isAligned(station);
        ctx.fillStyle = aligned ? "#9dc98a" : "#c98768";
        ctx.font = "700 9px Segoe UI, sans-serif";
        ctx.fillText(station.shortName, x + 16, rowY);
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

      const metrics = getGroupMetrics(calibrationGroups[0]);
      const avgX = x + 112 + (metrics.average / 30) * 94;
      ctx.save();
      ctx.setLineDash([2, 2]);
      line(avgX, y + 30, avgX, y + 84, "#e8c879", 1.5);
      ctx.restore();

      drawCalibrationFooter(x, y, width, 108, 128);
      return;
    }

    // Multi-group Split-Lane Calibration Matrix
    const x = 24;
    const y = 132;
    const width = 286;
    const rowStep = equipment.length > 6 ? 13 : 15;
    const headerStep = equipment.length > 6 ? 13 : 15;
    const totalRowsHeight = calibrationGroups.reduce(
      (sum, g, gi) => sum + headerStep + g.stationIndexes.length * rowStep + (gi < calibrationGroups.length - 1 ? 4 : 0),
      0
    );
    const height = Math.max(150, 32 + totalRowsHeight + 34);
    roundedRect(x, y, width, height, 7, "rgba(14, 23, 27, 0.92)", "rgba(164, 177, 151, 0.46)");
    ctx.fillStyle = "#d3b77b";
    ctx.fillRect(x, y, 4, height);
    ctx.textAlign = "left";
    ctx.fillStyle = "#c5d0bf";
    ctx.font = "700 10px Segoe UI, sans-serif";
    ctx.fillText(calibrationGroups.length > 2 ? "MULTI-ZONE CALIBRATION" : "SPLIT-LANE CALIBRATION", x + 14, y + 17);

    let cursorY = y + 32;
    calibrationGroups.forEach((group, groupIndex) => {
      ctx.fillStyle = "#91a398";
      ctx.font = "700 8px Segoe UI, sans-serif";
      ctx.fillText(`${group.name}  ·  GOAL ${group.targetWindSpeed.toFixed(1)} m/s`, x + 14, cursorY);
      cursorY += headerStep;

      group.stationIndexes.forEach((stationIndex) => {
        const station = equipment[stationIndex];
        const aligned = station.active && isAligned(station);
        const speedOk = Math.abs(station.windSpeed - group.targetWindSpeed) <= windTolerance;
        const rowReady = aligned && speedOk;

        if (nearby === station) {
          roundedRect(x + 9, cursorY - 10, width - 18, rowStep - 1, 3, "rgba(225, 196, 123, 0.11)");
        }

        ctx.fillStyle = rowReady ? "#9dc98a" : (aligned ? "#e1c47b" : "#c98768");
        ctx.font = "700 9px Segoe UI, sans-serif";
        ctx.fillText(station.shortName, x + 14, cursorY);

        ctx.fillStyle = "#dce3d6";
        ctx.font = "9px Segoe UI, sans-serif";
        ctx.fillText(`${station.windSpeed.toFixed(1)}`, x + 38, cursorY);

        const barX = x + 68;
        const barW = 134;
        roundedRect(barX, cursorY - 6, barW, 5, 2.5, "#273633");
        roundedRect(barX, cursorY - 6, Math.min(barW, (station.windSpeed / 30) * barW), 5, 2.5,
          rowReady ? "#9dc98a" : (aligned ? "#d2ae6c" : "#c98768"));

        // Golden tick mark indicating the lane's target wind speed on the bar
        const tickX = barX + (group.targetWindSpeed / 30) * barW;
        line(tickX, cursorY - 8, tickX, cursorY, "#f0d48a", 1.5);

        const diff = Math.round(angleDifference(station.rotorAngle, station.requiredAngle));
        ctx.fillStyle = aligned ? "#9dc98a" : "#d28b68";
        ctx.font = "700 8px Segoe UI, sans-serif";
        ctx.textAlign = "right";
        ctx.fillText(station.active ? (aligned ? "LOCK" : `${diff}°`) : "OFF", x + width - 14, cursorY);
        ctx.textAlign = "left";

        cursorY += rowStep;
      });
      if (groupIndex < calibrationGroups.length - 1) cursorY += 4;
    });

    drawCalibrationFooter(x, y, width, height - 24, height - 7);
  }

  function drawLevel1GuideBanner(nearby) {
    const x = 310;
    const y = 48;
    const w = 556;
    const h = 48;
    const alignedCount = equipment.filter((s) => s.active && isAligned(s)).length;
    const metrics = getGroupMetrics(calibrationGroups[0]);

    let stepTag = "GUIDED STARTER · STEP 1/4";
    let msg = "Walk to a tower console [A / D / W] to begin tuning its anemometer.";
    let accent = "#e1c487";

    if (metrics.ready) {
      stepTag = "GUIDED STARTER · STEP 4/4";
      msg = `Hold equalized (${Math.round(calibrationProgress * 100)}%) & evade your 3.0s Shadow Echo!`;
      accent = "#9dc98a";
    } else if (alignedCount === equipment.length) {
      stepTag = "GUIDED STARTER · STEP 3/4";
      msg = `Equalize wind speeds [Q / R] across T1, T2, T3 (current spread Δ ${metrics.spread.toFixed(1)} m/s).`;
      accent = "#e8b85b";
    } else if (nearby && !isAligned(nearby)) {
      stepTag = "GUIDED STARTER · STEP 2/4";
      msg = `Angle ${nearby.shortName} cup rotor [Z / C] to ${nearby.requiredAngle}° for 100% induction.`;
      accent = "#e1c487";
    } else if (nearby && isAligned(nearby)) {
      stepTag = "GUIDED STARTER · STEP 3/4";
      msg = `${nearby.shortName} aligned! Tune airflow [Q / R] toward ~12 m/s, then visit next tower.`;
      accent = "#9dc98a";
    }

    roundedRect(x, y, w, h, 7, "rgba(14, 23, 27, 0.88)", "rgba(164, 177, 151, 0.42)");
    ctx.fillStyle = accent;
    ctx.fillRect(x, y, 4, h);
    ctx.textAlign = "left";
    ctx.fillStyle = accent;
    ctx.font = "700 8px Segoe UI, sans-serif";
    ctx.fillText(stepTag, x + 13, y + 17);
    ctx.fillStyle = "#dce3d6";
    ctx.font = "11px Segoe UI, sans-serif";
    ctx.fillText(msg, x + 13, y + 36);
  }

  function drawCalibrationFooter(x, y, width, barOffsetY, textOffsetY) {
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
      status = `BALANCE LANES  ${readyGroups}/${calibrationGroups.length}`;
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

    roundedRect(x + 14, y + barOffsetY, width - 28, 6, 3, "#283633");
    roundedRect(x + 14, y + barOffsetY, (width - 28) * calibrationProgress, 6, 3, statusColor);
    ctx.fillStyle = statusColor;
    ctx.font = "700 8px Segoe UI, sans-serif";
    ctx.fillText(status, x + 14, y + textOffsetY);

    ctx.fillStyle = "#89968b";
    ctx.textAlign = "right";
    const spreadSummary = calibrationGroups.map((group, index) =>
      `${level > 1 ? `G${index + 1}` : "Δ"} ${getGroupMetrics(group).spread.toFixed(1)}`
    ).join("  ");
    ctx.fillText(`${spreadSummary} m/s`, x + width - 14, y + textOffsetY);
    ctx.textAlign = "left";
  }

  function drawGroupCalibrationHud() {
    if (level <= 1) return;
    const count = calibrationGroups.length;
    const totalSpan = 656;
    const gap = count >= 3 ? 10 : 14;
    const width = Math.floor((totalSpan - gap * (count - 1)) / count);
    calibrationGroups.forEach((group, index) => {
      const x = 260 + index * (width + gap);
      const y = 44;
      const metrics = getGroupMetrics(group);
      const isCrit = !group.locked && group.timeRemaining <= 12;
      const isWarn = !group.locked && group.timeRemaining <= 25;
      const color = group.locked
        ? "#9dc98a"
        : (isCrit ? "#ff6b57" : (metrics.ready ? "#e1c47b" : "#c98768"));
      const border = isCrit
        ? `rgba(255, 107, 87, ${0.55 + Math.sin(elapsed * 12) * 0.35})`
        : (isWarn ? "rgba(232, 184, 91, 0.58)" : "rgba(164, 177, 151, 0.42)");

      roundedRect(x, y, width, 76, 7, "rgba(14, 23, 27, 0.88)", border);
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 4, 76);
      ctx.textAlign = "left";
      ctx.fillStyle = "#c5d0bf";
      ctx.font = "700 9px Segoe UI, sans-serif";
      ctx.fillText(`${group.name}  ·  TARGET ${String.fromCharCode(65 + index)}`, x + 13, y + 17);

      ctx.fillStyle = group.locked ? "#9dc98a" : (isCrit ? "#ff8f73" : (isWarn ? "#e8b85b" : "#91a398"));
      ctx.font = "700 8px Segoe UI, sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(
        group.locked ? "LOCKED" : `DUE ${formatCountdown(group.timeRemaining)}`,
        x + width - 13,
        y + 17
      );
      ctx.textAlign = "left";

      ctx.fillStyle = "#e3c782";
      ctx.font = `700 ${count >= 3 ? 16 : 19}px Segoe UI, sans-serif`;
      ctx.fillText(`${metrics.average.toFixed(1)} m/s`, x + 13, y + 43);
      ctx.fillStyle = "#aab5a8";
      ctx.font = "9px Segoe UI, sans-serif";
      ctx.fillText(
        count >= 3 ? `GOAL ${group.targetWindSpeed.toFixed(0)} · Δ${metrics.spread.toFixed(1)}` : `GOAL ${group.targetWindSpeed.toFixed(1)}  ·  Δ ${metrics.spread.toFixed(1)}`,
        x + (count >= 3 ? 90 : 116),
        y + 41
      );

      // Station pips inside target group card (only when wide enough)
      if (count <= 2) {
        const step = group.stationIndexes.length >= 4 ? 19 : 22;
        const startX = x + width - 12 - (group.stationIndexes.length - 1) * step - 14;
        group.stationIndexes.forEach((stationIndex, pipIndex) => {
          const st = equipment[stationIndex];
          const px = startX + pipIndex * step;
          const ok = isStationCalibrated(stationIndex);
          ctx.fillStyle = ok ? "#9dc98a" : (isAligned(st) ? "#e1c47b" : "#c98768");
          ctx.font = "700 8px Segoe UI, sans-serif";
          ctx.fillText(st.shortName, px, y + 41);
        });
      }

      ctx.fillStyle = color;
      ctx.font = "700 8px Segoe UI, sans-serif";
      ctx.fillText(
        group.locked
          ? "TARGET LOCKED"
          : (metrics.ready
            ? `HOLDING ${Math.round(group.progress * 100)}%`
            : (metrics.aligned ? "MATCH TARGET" : "ALIGN ROTORS")),
        x + 13,
        y + 62
      );
      const barStart = count >= 3 ? 105 : 152;
      const barWidth = width - barStart - 13;
      roundedRect(x + barStart, y + 55, barWidth, 6, 3, "#273633");
      roundedRect(x + barStart, y + 55, barWidth * group.progress, 6, 3, color);
    });
  }

  function drawCompletionOverlay() {
    if (gameState === "timeout") {
      roundedRect(398, 245, 484, 225, 10, "rgba(22, 13, 15, 0.96)", "#e06d53");
      ctx.textAlign = "center";
      ctx.fillStyle = "#ff8f73";
      ctx.font = "700 11px Segoe UI, sans-serif";
      ctx.fillText("⚠  CALIBRATION TIMED OUT", WIDTH / 2, 279);
      ctx.fillStyle = "#f2d68d";
      ctx.font = "700 28px Segoe UI, sans-serif";
      ctx.fillText("DEADLINE EXPIRED", WIDTH / 2, 315);
      ctx.fillStyle = "#d9c4be";
      ctx.font = "11px Segoe UI, sans-serif";
      ctx.fillText(timeoutReason || "Calibration groups not synchronized in time", WIDTH / 2, 342);

      const groupSummary = calibrationGroups
        .map((group) => `${group.name}: ${group.locked ? "LOCKED" : "INCOMPLETE"}`)
        .join("   ·   ");
      ctx.fillStyle = "#aeb8ac";
      ctx.font = "700 10px Segoe UI, sans-serif";
      ctx.fillText(groupSummary, WIDTH / 2, 372);

      const btn = getTimeoutRestartButton();
      roundedRect(btn.x, btn.y, btn.w, btn.h, 6, "#8c4a3c", "#f2a68d");
      ctx.fillStyle = "#fff1e6";
      ctx.font = "700 12px Segoe UI, sans-serif";
      ctx.fillText("RESTART LEVEL", btn.x + btn.w / 2, btn.y + 22);

      ctx.fillStyle = "#95a399";
      ctx.font = "10px Segoe UI, sans-serif";
      ctx.fillText("Press ENTER or X to restart", WIDTH / 2, 458);
      ctx.textAlign = "left";
      return;
    }

    if (gameState === "generatorStarting") {
      const progress = Math.min(1, generatorActivationTime / generatorActivationDuration);
      roundedRect(398, 260, 484, 200, 10, "rgba(12, 21, 24, 0.96)", "#d2ae6c");
      ctx.textAlign = "center";
      ctx.fillStyle = "#d2ae6c";
      ctx.font = "700 12px Segoe UI, sans-serif";
      ctx.fillText(`ALL ${equipment.length} STATIONS SYNCHRONIZED`, WIDTH / 2, 290);
      ctx.fillStyle = "#e3c782";
      ctx.font = "700 24px Segoe UI, sans-serif";
      const genTitles = {
        1: "STARTER GENERATOR",
        2: "DUAL-LANE TURBINE ARRAY",
        3: "COUNTER-TORQUE VAULT",
        4: "GRAND DYNAMO CORE"
      };
      ctx.fillText(genTitles[level] || "HYDRO TURBINE ARRAY", WIDTH / 2, 324);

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

      roundedRect(472, 414, 336, 9, 5, "#293833");
      roundedRect(472, 414, 336 * progress, 9, 5, "#d2ae6c");
      ctx.fillStyle = "#c5d0bf";
      ctx.font = "10px Segoe UI, sans-serif";
      ctx.fillText(`GENERATOR SPIN-UP  ${Math.round(progress * 100)}%`, WIDTH / 2, 445);
      ctx.textAlign = "left";
      return;
    }

    const victoryHeaders = {
      1: "STARTER TURBINE ONLINE",
      2: "TWIN-LANE POWER GRID ONLINE",
      3: "COUNTER-TORQUE VAULT STABILIZED",
      4: "MASTER DYNAMO CORE SYNCHRONIZED"
    };
    const nextLevel = level < 4 ? level + 1 : 1;
    const stats = levelStats[level] || {
      grade: "A",
      clearTime: totalTimeLimit - timeRemaining,
      hits: hazard.collisions,
      dampened: torqueCycle.dampenedCount,
      spikes: torqueCycle.totalSpikes
    };
    const boxH = level === 4 ? 196 : 172;
    const boxY = level === 4 ? 260 : 272;
    roundedRect(378, boxY, 524, boxH, 10, "rgba(12, 21, 24, 0.96)", "#9dc98a");
    ctx.textAlign = "center";
    ctx.fillStyle = "#9dc98a";
    ctx.font = "700 12px Segoe UI, sans-serif";
    ctx.fillText(victoryHeaders[level] || "TURBINE ARRAY ONLINE", WIDTH / 2, boxY + 34);
    ctx.fillStyle = "#e3c782";
    ctx.font = "700 28px Segoe UI, sans-serif";
    ctx.fillText(level === 4 ? "CAMPAIGN COMPLETE" : `LEVEL 0${level} COMPLETE`, WIDTH / 2, boxY + 72);

    roundedRect(430, boxY + 88, 420, 28, 5, "rgba(25, 38, 40, 0.9)", "rgba(157, 201, 138, 0.4)");
    ctx.fillStyle = stats.grade === "S" ? "#f2d68d" : "#9dc98a";
    ctx.font = "700 11px Segoe UI, sans-serif";
    ctx.fillText(
      `RANK ${stats.grade}   ·   TIME ${stats.clearTime.toFixed(1)}s   ·   ECHO HITS ${stats.hits}   ·   DAMPED ${stats.dampened}/${stats.spikes}`,
      WIDTH / 2,
      boxY + 106
    );

    if (level === 4) {
      const summary = [1, 2, 3, 4]
        .map((lvl) => `L${lvl}: ${levelStats[lvl] ? levelStats[lvl].grade : "—"}`)
        .join("   ·   ");
      ctx.fillStyle = "#e1c487";
      ctx.font = "700 10px Segoe UI, sans-serif";
      ctx.fillText(`CAMPAIGN GRADES  |  ${summary}`, WIDTH / 2, boxY + 138);
    }

    ctx.fillStyle = "#c5d0bf";
    ctx.font = "12px Segoe UI, sans-serif";
    ctx.fillText(
      level < 4
        ? `Readings equalized  ·  Press ENTER for Level ${nextLevel}`
        : "All 4 turbine chambers online  ·  Press ENTER to replay from Level 1",
      WIDTH / 2,
      boxY + (level === 4 ? 168 : 144)
    );
    ctx.textAlign = "left";
  }

  function drawAirflowPanel(nearby) {
    const panel = getAnemometerPanelRect();
    const { x, y, w, h } = panel;
    roundedRect(x, y, w, h, 7, "rgba(14, 23, 27, 0.92)", "rgba(164, 177, 151, 0.45)");
    ctx.fillStyle = "#85968b";
    ctx.font = "700 9px Segoe UI, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("ANEMOMETER  /  AIRFLOW", x + 13, y + 18);

    if (!nearby) {
      ctx.fillStyle = "#b88a5b";
      ctx.font = "11px Segoe UI, sans-serif";
      ctx.fillText("Move close to a rotor to tune it", x + 13, y + 48);
      ctx.fillStyle = "#78867e";
      ctx.font = "9px Segoe UI, sans-serif";
      ctx.fillText("Q / R AIRFLOW   ·   Z / C ALIGNMENT", x + 13, y + 74);
      if (level === 2) {
        ctx.fillStyle = "#94a69b";
        ctx.fillText("S / ↓  DROP THROUGH DECK", x + 13, y + 96);
      }
      ctx.textAlign = "left";
      return;
    }

    const stationIndex = equipment.indexOf(nearby);
    const laneGoal = getStationLaneTarget(stationIndex);

    ctx.fillStyle = nearby.active ? "#c8aa70" : "#7f8a82";
    ctx.font = "700 10px Segoe UI, sans-serif";
    ctx.fillText(`${nearby.name}  ·  ${nearby.active ? "RUNNING" : "STANDBY"}`, x + 13, y + 38);
    if (laneGoal !== null) {
      ctx.fillStyle = "#9dc98a";
      ctx.font = "700 9px Segoe UI, sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(`GOAL ${laneGoal.toFixed(0)}`, x + w - 13, y + 38);
      ctx.textAlign = "left";
    }
    ctx.fillStyle = "#e3c782";
    ctx.font = "700 21px Segoe UI, sans-serif";
    ctx.fillText(nearby.windSpeed.toFixed(1), x + 13, y + 69);
    ctx.fillStyle = "#9eab9e";
    ctx.font = "9px Segoe UI, sans-serif";
    ctx.fillText("m/s", x + 61, y + 68);
    ctx.fillStyle = "#b6c0b1";
    ctx.font = "8px Segoe UI, sans-serif";
    ctx.fillText(
      laneGoal !== null
        ? `VALVE ${nearby.targetWindSpeed.toFixed(0)}`
        : `SET ${nearby.targetWindSpeed.toFixed(1)}`,
      x + 84,
      y + 68
    );

    const buttons = getAirflowButtons(panel);
    drawAirflowButton(buttons.minus, "−");
    drawAirflowButton(buttons.plus, "+");
    ctx.fillStyle = "#849187";
    ctx.font = "8px Segoe UI, sans-serif";
    ctx.fillText("Q", buttons.minus.x + 10, buttons.minus.y + 39);
    ctx.fillText("R", buttons.plus.x + 10, buttons.plus.y + 39);

    const aligned = isAligned(nearby);
    const difference = Math.round(angleDifference(nearby.rotorAngle, nearby.requiredAngle));
    const effPct = Math.round(getAlignmentEfficiency(nearby) * 100);
    ctx.fillStyle = aligned ? "#9dc98a" : "#d28b68";
    ctx.font = "700 9px Segoe UI, sans-serif";
    ctx.fillText(aligned ? "ALIGNMENT  /  LOCKED (100%)" : `ALIGNMENT  /  ${difference}° OFF (${effPct}%)`, x + 13, y + 102);
    ctx.fillStyle = "#e3c782";
    ctx.font = "700 13px Segoe UI, sans-serif";
    ctx.fillText(`${Math.round(nearby.rotorAngle)}°  →  ${nearby.requiredAngle}°`, x + 13, y + 126);

    drawAirflowButton(buttons.rotateLeft, "‹");
    drawAirflowButton(buttons.rotateRight, "›");
    ctx.fillStyle = "#849187";
    ctx.font = "8px Segoe UI, sans-serif";
    ctx.fillText("Z", buttons.rotateLeft.x + 10, buttons.rotateLeft.y + 35);
    ctx.fillText("C", buttons.rotateRight.x + 10, buttons.rotateRight.y + 35);

    roundedRect(x + 13, y + 149, 209, 5, 3, "#273633");
    const fillWidth = nearby.windSpeed / 30 * 209;
    roundedRect(x + 13, y + 149, fillWidth, 5, 3, "#c2945a");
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
      if (audio) audio.playAirflowAdjust(amount > 0);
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

  function getShadowBounds() {
    return { x: shadow.x, y: shadow.y, w: shadow.w, h: shadow.h };
  }

  function getShadowDistance() {
    return Math.hypot(
      player.x + player.w / 2 - (shadow.x + shadow.w / 2),
      player.y + player.h / 2 - (shadow.y + shadow.h / 2)
    );
  }

  function shrinkRect(rect, inset) {
    return {
      x: rect.x + inset,
      y: rect.y + inset,
      w: Math.max(2, rect.w - inset * 2),
      h: Math.max(2, rect.h - inset * 2)
    };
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

  function pointInRect(x, y, rect) {
    return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
  }

  function draw() {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    drawBackground();
    drawPlatforms();
    drawShadow();
    drawPlayer();
    if (particles) particles.draw(ctx);
    drawHud();
  }

  function isStationCalibrated(stationIndex) {
    const station = equipment[stationIndex];
    if (!station || !station.active || !isAligned(station)) return false;
    const laneTarget = getStationLaneTarget(stationIndex);
    if (laneTarget !== null) {
      return Math.abs(station.windSpeed - laneTarget) <= windTolerance &&
        Math.abs(station.targetWindSpeed - laneTarget) <= windTolerance;
    }
    // Level 1: all active towers aligned and within tolerance of group average
    const metrics = getGroupMetrics(calibrationGroups[0]);
    return metrics.ready;
  }

  function getPlayerSection() {
    if (level === 1) return "LOWER";
    if (level === 2) {
      if (player.y + player.h <= 375) return "UPPER";
      return player.x + player.w / 2 >= 601 ? "LOWER_EAST" : "LOWER_WEST";
    }
    const config = LEVEL_CONFIGS[level];
    if (config && config.getSection) {
      return config.getSection(player.x + player.w / 2, player.y + player.h);
    }
    return player.y + player.h <= 375 ? "UPPER" : "LOWER";
  }

  function getStationSection(stationIndex) {
    if (level === 1) return "LOWER";
    if (level === 2) {
      if (stationIndex === 0 || stationIndex === 1) return "LOWER_WEST";
      if (stationIndex === 4) return "LOWER_EAST";
      return "UPPER";
    }
    const station = equipment[stationIndex];
    return (station && station.lane) || "LOWER";
  }

  function getObjectiveGuidance() {
    const remaining = equipment
      .map((station, index) => ({ station, index, section: getStationSection(index) }))
      .filter((item) => !isStationCalibrated(item.index));

    if (remaining.length === 0) {
      return {
        remaining,
        routeText: "ALL STATIONS READY · HOLD STEADY",
        routeColor: "#9dc98a",
        nextAnchor: null
      };
    }

    const playerSection = getPlayerSection();
    const inSection = remaining.filter((item) => item.section === playerSection);
    if (inSection.length > 0) {
      const targetList = inSection.map((item) => item.station.shortName).join(", ");
      return {
        remaining,
        routeText: `CALIBRATE IN ZONE: ${targetList}`,
        routeColor: "#e1c47b",
        nextAnchor: null
      };
    }

    if (level >= 3) {
      const next = remaining[0];
      const nextCx = next.station.interactionBounds.x + next.station.interactionBounds.w / 2;
      const nextCy = next.station.interactionBounds.y + next.station.interactionBounds.h / 2;
      const playerCy = player.y + player.h / 2;
      const dirArrow = Math.abs(nextCy - playerCy) > 70
        ? (nextCy < playerCy ? "▲ ASCEND TO" : "▼ DESCEND TO")
        : (nextCx < player.x ? "◀ HEAD WEST TO" : "▶ HEAD EAST TO");
      return {
        remaining,
        routeText: `${dirArrow} ${next.station.shortName} (${next.section})`,
        routeColor: "#d28b68",
        nextAnchor: { x: Math.max(80, Math.min(WIDTH - 80, nextCx)), y: Math.max(150, nextCy - 36), label: `${next.station.shortName}` }
      };
    }

    // Guide player across interconnected lanes in Level 2
    const nextSection = remaining[0].section;
    if (playerSection === "LOWER_WEST") {
      return {
        remaining,
        routeText: "CLIMB WEST RISER ▲ TO UPPER LANE",
        routeColor: "#d28b68",
        nextAnchor: { x: 525, y: 400, label: "▲ UPPER LANE" }
      };
    }
    if (playerSection === "LOWER_EAST") {
      return {
        remaining,
        routeText: "CLIMB EAST STEPWAY ▲ TO UPPER LANE",
        routeColor: "#d28b68",
        nextAnchor: { x: 1210, y: 392, label: "▲ UPPER LANE" }
      };
    }
    if (nextSection === "LOWER_EAST") {
      return {
        remaining,
        routeText: "DESCEND EAST HATCH ▼ TO R5 BAY",
        routeColor: "#d28b68",
        nextAnchor: { x: 1215, y: 336, label: "▼ EAST BAY" }
      };
    }
    return {
      remaining,
      routeText: "CROSS WEST BRIDGE ▼ TO LOWER-WEST",
      routeColor: "#d28b68",
      nextAnchor: { x: 540, y: 336, label: "▼ LOWER-WEST" }
    };
  }

  function drawObjectiveMarkers(nearby) {
    if (gameState !== "playing") return;
    const pulse = Math.sin(elapsed * 5) * 3;

    equipment.forEach((station, index) => {
      const calibrated = isStationCalibrated(index);
      const markerX = station.interactionBounds.x + station.interactionBounds.w / 2;
      const markerY = station.interactionBounds.y - 22 + (calibrated ? 0 : pulse);
      const isNearest = nearby === station;

      if (calibrated) {
        ctx.fillStyle = "rgba(157, 201, 138, 0.85)";
        ctx.beginPath();
        ctx.arc(markerX, markerY + 4, 5, 0, Math.PI * 2);
        ctx.fill();
        return;
      }

      const aligned = isAligned(station);
      const badgeColor = !station.active ? "#c98768" : (aligned ? "#e1c47b" : "#d9825b");
      const taskLabel = !station.active ? "ON" : (aligned ? "FLOW" : "ALIGN");

      // Diamond objective pin
      ctx.save();
      ctx.translate(markerX, markerY);
      ctx.beginPath();
      ctx.moveTo(0, -7);
      ctx.lineTo(7, 0);
      ctx.lineTo(0, 7);
      ctx.lineTo(-7, 0);
      ctx.closePath();
      ctx.fillStyle = isNearest ? "#f2d68d" : badgeColor;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "#111a1d";
      ctx.stroke();

      ctx.fillStyle = "rgba(12, 20, 23, 0.88)";
      roundedRect(-20, -23, 40, 13, 3, "rgba(12, 20, 23, 0.88)", badgeColor);
      ctx.fillStyle = badgeColor;
      ctx.font = "700 7px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`${station.shortName}·${taskLabel}`, 0, -14);
      ctx.restore();
    });

    if (level > 1) {
      const guidance = getObjectiveGuidance();
      if (guidance.nextAnchor) {
        const { x, y, label } = guidance.nextAnchor;
        const bob = Math.sin(elapsed * 6) * 4;
        roundedRect(x - 42, y - 14 + bob, 84, 18, 4, "rgba(14, 23, 27, 0.92)", "#e1c47b");
        ctx.fillStyle = "#f2d68d";
        ctx.font = "700 8px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(label, x, y - 2 + bob);
        ctx.textAlign = "left";
      }
    }
  }

  function drawChamberMapHud() {
    const x = 24;
    const y = 608;
    const w = 264;
    const h = 76;
    roundedRect(x, y, w, h, 7, "rgba(12, 21, 25, 0.9)", "rgba(164, 177, 151, 0.42)");
    ctx.fillStyle = "#d3b77b";
    ctx.fillRect(x, y, 4, h);
    ctx.fillStyle = "#b8c7b8";
    ctx.font = "700 8px Segoe UI, sans-serif";
    ctx.fillText("CHAMBER MAP  ·  SPLIT-LANE ROUTES", x + 12, y + 13);

    // Schematic chamber frame
    const mapX = x + 14;
    const mapY = y + 19;
    const mapW = w - 26;
    const mapH = 49;
    roundedRect(mapX, mapY, mapW, mapH, 4, "rgba(18, 30, 33, 0.95)", "rgba(125, 142, 128, 0.35)");

    const sx = mapW / WIDTH;
    const sy = mapH / 420; // map y=200..620
    const toMapX = (wx) => mapX + wx * sx;
    const toMapY = (wy) => mapY + Math.max(4, Math.min(mapH - 4, (wy - 200) * sy));

    const mapLines = LEVEL_CONFIGS[level].mapLines || [];
    mapLines.forEach((ml) => {
      line(toMapX(ml.x1), toMapY(ml.y1), toMapX(ml.x2), toMapY(ml.y2), ml.color, ml.w || 2);
    });

    // Objective dots for all 6 stations
    equipment.forEach((station, index) => {
      const done = isStationCalibrated(index);
      const px = toMapX(station.interactionBounds.x + 15);
      const py = toMapY(station.interactionBounds.y + 15);
      ctx.fillStyle = done ? "#9dc98a" : (isAligned(station) ? "#e1c47b" : "#d9825b");
      ctx.beginPath();
      ctx.arc(px, py, done ? 2.5 : 3.4, 0, Math.PI * 2);
      ctx.fill();
    });

    // Live player indicator
    const playerMx = toMapX(player.x + player.w / 2);
    const playerMy = toMapY(player.y + player.h / 2);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(playerMx, playerMy, 4.5 + Math.sin(elapsed * 6) * 1, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#f2d68d";
    ctx.beginPath();
    ctx.arc(playerMx, playerMy, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Live shadow indicator on Chamber Map
    if (shadow.active) {
      const shadowMx = toMapX(shadow.x + shadow.w / 2);
      const shadowMy = toMapY(shadow.y + shadow.h / 2);
      ctx.fillStyle = "#e06d53";
      ctx.beginPath();
      ctx.arc(shadowMx, shadowMy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawShadowHazardHud() {
    if (gameState !== "playing") return;
    const x = 445;
    const y = 608;
    const w = 390;
    const h = 36;

    const stateConfig = {
      WARMING: {
        label: "SHADOW ECHO WARMING UP",
        accent: "#d9b66c",
        border: "rgba(217, 182, 108, 0.5)",
        bg: "rgba(14, 23, 27, 0.9)",
        barRatio: Math.min(1, shadow.timer / SHADOW_DELAY),
        rightText: `IN ${(Math.max(0, SHADOW_DELAY - shadow.timer)).toFixed(1)}s`
      },
      CLEAR: {
        label: "HAZARD: CLEAR (-3.0s ECHO)",
        accent: "#8fa396",
        border: "rgba(164, 177, 151, 0.38)",
        bg: "rgba(14, 23, 27, 0.9)",
        barRatio: hazard.proximity,
        rightText: `DIST ${Math.round(hazard.distance)}px · HITS ${hazard.collisions}`
      },
      CAUTION: {
        label: "⚠  HAZARD: SHADOW APPROACHING",
        accent: "#e08758",
        border: "rgba(224, 135, 88, 0.72)",
        bg: "rgba(14, 23, 27, 0.92)",
        barRatio: hazard.proximity,
        rightText: `DIST ${Math.round(hazard.distance)}px · HITS ${hazard.collisions}`
      },
      CRITICAL: {
        label: "⚠  HAZARD: CRITICAL PROXIMITY",
        accent: "#ff6b57",
        border: `rgba(255, 107, 87, ${0.65 + Math.sin(elapsed * 14) * 0.3})`,
        bg: "rgba(28, 15, 16, 0.94)",
        barRatio: hazard.proximity,
        rightText: `DIST ${Math.round(hazard.distance)}px · HITS ${hazard.collisions}`
      },
      INTERRUPTED: {
        label: "⚡ MOVEMENT INTERRUPTED",
        accent: "#ff6b57",
        border: "rgba(255, 107, 87, 0.9)",
        bg: "rgba(34, 14, 16, 0.95)",
        barRatio: hazard.interruptTimer / HAZARD_INTERRUPT_DURATION,
        rightText: `STUN ${hazard.interruptTimer.toFixed(1)}s · HITS ${hazard.collisions}`
      },
      RECOVERING: {
        label: "🛡 RECOVERING · SHIELD ACTIVE",
        accent: "#9de0c2",
        border: "rgba(157, 224, 194, 0.72)",
        bg: "rgba(13, 27, 26, 0.92)",
        barRatio: hazard.recoveryTimer / HAZARD_RECOVERY_DURATION,
        rightText: `SHIELD ${hazard.recoveryTimer.toFixed(1)}s · HITS ${hazard.collisions}`
      }
    };

    const ui = stateConfig[hazard.state] || stateConfig.CLEAR;

    // Screen-edge proximity hazard glow when critical or interrupted
    if (hazard.state === "CRITICAL" || hazard.state === "INTERRUPTED") {
      const pulse = 0.65 + Math.sin(elapsed * 14) * 0.35;
      const edgeAlpha = hazard.state === "INTERRUPTED"
        ? 0.28 * pulse
        : Math.max(0.05, (1 - hazard.distance / 145) * 0.24 * pulse);
      ctx.save();
      ctx.strokeStyle = `rgba(224, 92, 70, ${edgeAlpha})`;
      ctx.lineWidth = 14;
      ctx.strokeRect(7, 7, WIDTH - 14, HEIGHT - 14);
      ctx.restore();
    }

    roundedRect(x, y, w, h, 6, ui.bg, ui.border);
    ctx.fillStyle = ui.accent;
    ctx.fillRect(x, y, 4, h);

    ctx.fillStyle = ui.accent;
    ctx.font = "700 9px Segoe UI, sans-serif";
    ctx.fillText(ui.label, x + 14, y + 17);

    ctx.textAlign = "right";
    ctx.fillStyle = hazard.state === "CLEAR" ? "#b8c7b8" : "#e7ece5";
    ctx.fillText(ui.rightText, x + w - 14, y + 17);
    ctx.textAlign = "left";

    roundedRect(x + 14, y + 23, w - 28, 6, 3, "#253332");
    roundedRect(x + 14, y + 23, Math.max(6, (w - 28) * Math.min(1, ui.barRatio)), 6, 3, ui.accent);
  }

  function drawTorqueMonitorHud() {
    if (gameState !== "playing") return;
    const cfg = LEVEL_CONFIGS[level].torqueSpikes;
    const x = 445;
    const y = 648;
    const w = 390;
    const h = 26;

    if (!cfg || !cfg.enabled) {
      roundedRect(x, y, w, h, 5, "rgba(14, 23, 27, 0.86)", "rgba(157, 201, 138, 0.35)");
      ctx.fillStyle = "#9dc98a";
      ctx.fillRect(x, y, 4, h);
      ctx.font = "700 8px Segoe UI, sans-serif";
      ctx.fillText("COIL TORQUE: CALM SECTOR", x + 12, y + 16);
      ctx.textAlign = "right";
      ctx.fillStyle = "#8d9d92";
      ctx.fillText("TRAINING SAFE ZONE", x + w - 12, y + 16);
      ctx.textAlign = "left";
      return;
    }

    const warningStations = equipment.filter((s) => s.torqueState === "WARNING");
    const spikingStations = equipment.filter((s) => s.torqueState === "SPIKING");
    let label = `COIL TORQUE: STABLE · NEXT ~${Math.ceil(Math.max(0, torqueCycle.cooldown))}s`;
    let accent = "#8fa396";
    let border = "rgba(164, 177, 151, 0.35)";
    let bg = "rgba(14, 23, 27, 0.88)";

    if (spikingStations.length > 0) {
      const names = spikingStations.map((s) => s.shortName).join(", ");
      label = `↺ BACKSPIN TORQUE SPIKE: ${names}`;
      accent = "#ff6b57";
      border = "rgba(255, 107, 87, 0.85)";
      bg = "rgba(32, 14, 15, 0.94)";
    } else if (warningStations.length > 0) {
      const names = warningStations.map((s) => `${s.shortName}${s.dampened ? "(OK)" : ""}`).join(", ");
      label = `⚡ TORQUE SURGE INCOMING: ${names}  [F DAMPEN]`;
      accent = "#e8b85b";
      border = "rgba(232, 184, 91, 0.78)";
      bg = "rgba(25, 20, 12, 0.92)";
    }

    roundedRect(x, y, w, h, 5, bg, border);
    ctx.fillStyle = accent;
    ctx.fillRect(x, y, 4, h);
    ctx.font = "700 8px Segoe UI, sans-serif";
    ctx.fillText(label, x + 12, y + 16);
    ctx.textAlign = "right";
    ctx.fillStyle = "#b8c7b8";
    ctx.fillText(`DAMPED ${torqueCycle.dampenedCount} · SPIKES ${torqueCycle.totalSpikes}`, x + w - 12, y + 16);
    ctx.textAlign = "left";
  }

  function drawObjectiveSummaryHud() {
    const x = 992;
    const y = 608;
    const w = 264;
    const h = 76;
    const guidance = getObjectiveGuidance();
    const calibratedCount = equipment.length - guidance.remaining.length;
    const sectionLabels = {
      LOWER_WEST: "LOWER-WEST BAY",
      UPPER: "UPPER TRANSFER LANE",
      LOWER_EAST: "LOWER-EAST BAY",
      SUMP: "LOWER SUMP BAY",
      MID: "MID CONDUIT DECK",
      GANTRY: "UPPER GANTRY",
      WEST_PIT: "WEST TURBINE PIT",
      CORE: "CENTRAL DYNAMO BRIDGE",
      EAST_PIT: "EAST TURBINE PIT"
    };

    roundedRect(x, y, w, h, 7, "rgba(12, 21, 25, 0.9)", "rgba(164, 177, 151, 0.42)");
    ctx.fillStyle = guidance.routeColor;
    ctx.fillRect(x, y, 4, h);

    ctx.fillStyle = "#b8c7b8";
    ctx.font = "700 8px Segoe UI, sans-serif";
    ctx.fillText(`OBJECTIVE TRACKER  ·  ${calibratedCount}/${equipment.length} READY`, x + 12, y + 15);

    const currentZone = getPlayerSection();
    ctx.fillStyle = "#8d9d92";
    ctx.font = "9px Segoe UI, sans-serif";
    ctx.fillText(`ZONE: ${sectionLabels[currentZone] || currentZone}`, x + 12, y + 31);

    ctx.fillStyle = guidance.routeColor;
    ctx.font = "700 10px Segoe UI, sans-serif";
    ctx.fillText(guidance.routeText, x + 12, y + 48);

    const pendingTags = guidance.remaining.map((item) => item.station.shortName).join(" · ");
    ctx.fillStyle = "#c5d0bf";
    ctx.font = "8px Segoe UI, sans-serif";
    ctx.fillText(
      pendingTags ? `PENDING: ${pendingTags}` : "STATUS: SYNCHRONIZING TURBINES",
      x + 12,
      y + 64
    );
  }

  function movePlayer(delta) {
    if (player.dropThroughTimer > 0) {
      player.dropThroughTimer = Math.max(0, player.dropThroughTimer - delta);
    }
    if (player.coyoteTimer > 0) {
      player.coyoteTimer = Math.max(0, player.coyoteTimer - delta);
    }
    if (player.jumpBufferTimer > 0) {
      player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - delta);
    }

    const interrupted = hazard.interruptTimer > 0;
    if (interrupted) {
      player.vx *= Math.max(0, 1 - delta * 4.5);
      player.jumpBufferTimer = 0;
    } else {
      const left = keys.has("ArrowLeft") || keys.has("KeyA");
      const right = keys.has("ArrowRight") || keys.has("KeyD");
      player.vx = (right ? 1 : 0) - (left ? 1 : 0);
      player.vx *= player.speed;
      if (player.vx !== 0) player.facing = Math.sign(player.vx);
    }

    const solidTowers = equipment.map((station) => station.collisionBounds).filter(Boolean);
    const solidPlatforms = platforms.filter((platform) => platform.solid);
    const solidObstacles = [...solidTowers, ...solidPlatforms, ...bulkheads];

    player.x += player.vx * delta;
    player.x = Math.max(12, Math.min(WIDTH - player.w - 12, player.x));
    if (player.vx !== 0) {
      for (const obstacle of solidObstacles) {
        if (rectanglesOverlap(getPlayerBounds(), obstacle)) {
          player.x = player.vx > 0 ? obstacle.x - player.w : obstacle.x + obstacle.w;
        }
      }
    }

    const previousY = player.y;
    const previousBottom = player.y + player.h;
    const wasGrounded = player.grounded;
    if (wasGrounded) player.coyoteTimer = 0.09;

    // Consume buffered jump if grounded or within coyote grace period
    if (!interrupted && player.jumpBufferTimer > 0 && (wasGrounded || player.coyoteTimer > 0)) {
      player.vy = -player.jump;
      player.grounded = false;
      player.coyoteTimer = 0;
      player.jumpBufferTimer = 0;
      if (audio) audio.playJump();
    }

    player.vy = Math.min(player.vy + 1450 * delta, 900);
    player.y += player.vy * delta;
    player.grounded = false;

    // Overhead ceiling girder restriction
    if (player.y < 34) {
      player.y = 34;
      if (player.vy < 0) player.vy = 0;
    }

    if (player.vy >= 0) {
      let landingY = Infinity;
      for (const platform of platforms) {
        if (platform.kind !== "floor" && !platform.solid && player.dropThroughTimer > 0) continue;
        const platformRect = { x: platform.x, y: platform.y, w: platform.w, h: platform.h };
        const crossedTop = previousBottom <= platform.y + 1 && player.y + player.h >= platform.y;
        if (rectanglesOverlap(getPlayerBounds(), { ...platformRect, y: platform.y - 0.01, h: 0.02 }) && crossedTop) {
          landingY = Math.min(landingY, platform.y);
        }
      }
      for (const obstacle of solidObstacles) {
        const horizontalOverlap = player.x < obstacle.x + obstacle.w && player.x + player.w > obstacle.x;
        const crossedTop = previousBottom <= obstacle.y + 1 && player.y + player.h >= obstacle.y;
        if (horizontalOverlap && crossedTop) landingY = Math.min(landingY, obstacle.y);
      }
      if (landingY !== Infinity) {
        player.y = landingY - player.h;
        player.vy = 0;
        player.grounded = true;
        player.coyoteTimer = 0.09;
      }
    } else {
      for (const obstacle of solidObstacles) {
        const horizontalOverlap = player.x < obstacle.x + obstacle.w && player.x + player.w > obstacle.x;
        const obstacleBottom = obstacle.y + obstacle.h;
        if (horizontalOverlap && previousY >= obstacleBottom - 1 && player.y < obstacleBottom) {
          player.y = obstacleBottom;
          player.vy = 0;
          break;
        }
      }
    }
  }

  function updateShadow(delta) {
    shadow.timer += delta;
    playerHistory.push({
      time: shadow.timer,
      x: player.x,
      y: player.y,
      vx: player.vx,
      vy: player.vy,
      facing: player.facing,
      grounded: player.grounded
    });

    const targetTime = shadow.timer - SHADOW_DELAY;
    // Prune history older than 1.2s before targetTime while retaining bracketing sample
    while (playerHistory.length > 2 && playerHistory[1].time < targetTime - 1.2) {
      playerHistory.shift();
    }

    if (targetTime < 0) {
      shadow.active = false;
      return;
    }

    shadow.active = true;
    let prev = playerHistory[0];
    let next = playerHistory[playerHistory.length - 1];
    for (let i = 0; i < playerHistory.length - 1; i += 1) {
      if (playerHistory[i].time <= targetTime && playerHistory[i + 1].time >= targetTime) {
        prev = playerHistory[i];
        next = playerHistory[i + 1];
        break;
      }
    }

    const span = Math.max(0.0001, next.time - prev.time);
    const t = Math.max(0, Math.min(1, (targetTime - prev.time) / span));
    shadow.x = prev.x + (next.x - prev.x) * t;
    shadow.y = prev.y + (next.y - prev.y) * t;
    shadow.vx = prev.vx + (next.vx - prev.vx) * t;
    shadow.vy = prev.vy + (next.vy - prev.vy) * t;
    shadow.facing = t < 0.5 ? prev.facing : next.facing;
    shadow.grounded = t < 0.5 ? prev.grounded : next.grounded;

    // Update fading afterimage trail
    shadowTrail.forEach((ghost) => { ghost.age += delta; });
    shadowTrail = shadowTrail.filter((ghost) => ghost.age < 0.36);
    shadow.trailClock += delta;
    if (shadow.trailClock >= 0.06) {
      shadow.trailClock = 0;
      shadowTrail.push({
        x: shadow.x,
        y: shadow.y,
        vx: shadow.vx,
        facing: shadow.facing,
        grounded: shadow.grounded,
        age: 0
      });
    }

    if (!shadow.armed) {
      shadow.armTimer += delta;
      if (shadow.armTimer >= SHADOW_ARM_GRACE || getShadowDistance() > 28) {
        shadow.armed = true;
      }
    }

    const canCollide = shadow.armed && hazard.interruptTimer <= 0 && hazard.recoveryTimer <= 0;
    if (canCollide && rectanglesOverlap(shrinkRect(getPlayerBounds(), 4), shrinkRect(getShadowBounds(), 4))) {
      triggerShadowCollision();
    }
  }

  function triggerShadowCollision() {
    const dx = (player.x + player.w / 2) - (shadow.x + shadow.w / 2);
    const pushDir = dx === 0 ? -player.facing : Math.sign(dx);

    hazard.interruptTimer = HAZARD_INTERRUPT_DURATION;
    hazard.recoveryTimer = 0;
    hazard.state = "INTERRUPTED";
    hazard.collisions += 1;
    hazard.impactX = (player.x + player.w / 2 + shadow.x + shadow.w / 2) / 2;
    hazard.impactY = (player.y + player.h / 2 + shadow.y + shadow.h / 2) / 2;
    hazard.impactTimer = 0.55;
    if (audio) audio.playShadowHit();
    if (particles) particles.emitSparks(hazard.impactX, hazard.impactY, 16, "#ff7b5a");

    player.vx = pushDir * 220;
    player.vy = -210;
    player.grounded = false;
    player.jumpBufferTimer = 0;

    // Disrupt ongoing calibration hold when intercepted by the shadow
    calibrationProgress = 0;
    lastCalibrationReady = false;
    calibrationGroups.forEach((group) => {
      group.progress = Math.max(0, group.progress - 0.5);
    });
  }

  function updateHazardState(delta) {
    if (hazard.impactTimer > 0) {
      hazard.impactTimer = Math.max(0, hazard.impactTimer - delta);
    }

    hazard.distance = shadow.active ? getShadowDistance() : Infinity;
    hazard.proximity = shadow.active
      ? Math.max(0, Math.min(1, 1 - (hazard.distance - 40) / 220))
      : 0;

    if (hazard.interruptTimer > 0) {
      hazard.interruptTimer = Math.max(0, hazard.interruptTimer - delta);
      hazard.state = "INTERRUPTED";
      if (hazard.interruptTimer === 0) {
        hazard.recoveryTimer = HAZARD_RECOVERY_DURATION;
        hazard.state = "RECOVERING";
      }
      return;
    }

    if (hazard.recoveryTimer > 0) {
      hazard.recoveryTimer = Math.max(0, hazard.recoveryTimer - delta);
      if (hazard.recoveryTimer > 0) {
        hazard.state = "RECOVERING";
        return;
      }
    }

    if (!shadow.active) {
      hazard.state = "WARMING";
    } else if (hazard.distance <= 95) {
      hazard.state = "CRITICAL";
    } else if (hazard.distance <= 185) {
      hazard.state = "CAUTION";
    } else {
      hazard.state = "CLEAR";
    }
  }

  function updateBackspinTorqueSpikes(delta) {
    const cfg = LEVEL_CONFIGS[level].torqueSpikes;
    if (!cfg || !cfg.enabled) return;

    let anyActiveSpike = false;
    equipment.forEach((station) => {
      if (station.torqueState === "WARNING") {
        anyActiveSpike = true;
        station.torqueTimer = Math.max(0, station.torqueTimer - delta);
        if (station.torqueTimer === 0) {
          station.torqueState = "SPIKING";
          station.torqueTimer = cfg.spikeDuration;
          torqueCycle.totalSpikes += 1;

          if (station.active) {
            const kickDir = (torqueCycle.totalSpikes % 2 === 0) ? 1 : -1;
            const kick = station.dampened ? Math.round(cfg.kickAngle * 0.25) : cfg.kickAngle;
            station.rotorAngle = (station.rotorAngle + kickDir * kick + 360) % 360;
            if (!station.dampened) {
              calibrationProgress = Math.max(0, calibrationProgress - 0.22);
              calibrationGroups.forEach((g) => {
                if (!g.locked && g.stationIndexes.includes(equipment.indexOf(station))) {
                  g.progress = Math.max(0, g.progress - 0.25);
                }
              });
            }
          }
          if (particles) {
            const sx = station.kind === "tower" ? station.x : station.x;
            const sy = station.kind === "tower" ? station.collisionBounds.y + 80 : station.y - 34;
            particles.emitSparks(sx, sy, station.dampened ? 6 : 14, station.dampened ? "#9de0c2" : "#ff8f73");
          }
          if (audio) audio.playTorqueSpike();
        }
      } else if (station.torqueState === "SPIKING") {
        anyActiveSpike = true;
        station.torqueTimer = Math.max(0, station.torqueTimer - delta);
        if (particles && Math.random() < delta * 18) {
          const sx = station.kind === "tower" ? station.x : station.x;
          const sy = station.kind === "tower" ? station.collisionBounds.y + 80 : station.y - 34;
          particles.emitSparks(sx, sy, 2, station.dampened ? "#9de0c2" : "#e8b85b");
        }
        if (station.torqueTimer === 0) {
          station.torqueState = "NORMAL";
          station.dampened = false;
        }
      }
    });

    if (anyActiveSpike) return;

    torqueCycle.cooldown -= delta;
    if (torqueCycle.cooldown <= 0) {
      torqueCycle.cooldown = cfg.interval;
      const candidates = equipment.filter((s, idx) => {
        if (!s.active) return false;
        const groupLocked = calibrationGroups.some((g) => g.locked && g.stationIndexes.includes(idx));
        return !groupLocked;
      });
      const pool = candidates.length > 0 ? candidates : equipment.filter((s) => s.active);
      if (pool.length === 0) return;

      const count = Math.min(cfg.simultaneousCount || 1, pool.length);
      for (let i = 0; i < count; i += 1) {
        const pickIndex = (torqueCycle.totalSpikes + i * 2) % pool.length;
        const target = pool[pickIndex];
        if (target && target.torqueState === "NORMAL") {
          target.torqueState = "WARNING";
          target.torqueTimer = cfg.warnDuration;
          target.dampened = false;
        }
      }
      if (audio) audio.playTorqueWarn();
    }
  }

  function frame(timestamp) {
    const delta = lastTime ? Math.min((timestamp - lastTime) / 1000, 0.033) : 0;
    lastTime = timestamp;
    elapsed += delta;
    if (gameState === "playing" && !showGuide) {
      updateBackspinTorqueSpikes(delta);
      equipment.forEach((station) => {
        updateStationPhysics(station, delta);
      });
      movePlayer(delta);
      updateShadow(delta);
      updateHazardState(delta);
      updateCalibration(delta);
      if (particles) {
        const config = LEVEL_CONFIGS[level];
        equipment.forEach((station) => {
          if (station.active && station.windSpeed > 1 && Math.random() < delta * 6) {
            const rotorY = station.kind === "tower" ? station.collisionBounds.y + 80 : station.y - 72;
            const rotorX = station.kind === "tower" ? station.x : station.x + 8;
            particles.emitWindStream(rotorX, rotorY, station.requiredAngle, Math.min(1, station.windSpeed / 22));
          }
        });
        (config.intakeStreams || []).forEach((stream) => {
          if (Math.random() < delta * 5) {
            particles.emitMist(stream.x, stream.bottomY);
          }
        });
        particles.update(delta);
      }
    } else if (gameState === "generatorStarting") {
      generatorActivationTime = Math.min(generatorActivationDuration, generatorActivationTime + delta);
      equipment.forEach((station) => {
        station.rotation += station.windSpeed * delta * (0.22 + generatorActivationTime * 0.8);
      });
      if (particles) particles.update(delta);
      if (generatorActivationTime >= generatorActivationDuration) {
        gameState = "victory";
        levelStats[level] = {
          grade: computeRunGrade(timeRemaining, totalTimeLimit, hazard.collisions, torqueCycle.dampenedCount),
          clearTime: Math.max(0.1, totalTimeLimit - timeRemaining),
          hits: hazard.collisions,
          dampened: torqueCycle.dampenedCount,
          spikes: torqueCycle.totalSpikes
        };
        if (audio) audio.playVictory();
      }
    } else if (particles) {
      particles.update(delta);
    }
    draw();
    window.requestAnimationFrame(frame);
  }

  function onKeyDown(event) {
    const controlled = [
      "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space",
      "KeyA", "KeyD", "KeyW", "KeyS", "KeyE", "KeyF", "KeyH", "KeyQ", "KeyR", "KeyZ", "KeyC", "KeyX", "KeyM",
      "Enter", "Escape", "Digit1", "Digit2", "Digit3", "Digit4"
    ];
    if (controlled.includes(event.code)) event.preventDefault();
    keys.add(event.code);

    if (event.code === "KeyH" && !event.repeat) {
      showGuide = !showGuide;
      return;
    }
    if (event.code === "Escape" && showGuide && !event.repeat) {
      showGuide = false;
      return;
    }
    if (showGuide) return;

    if (event.code === "KeyM" && !event.repeat && audio) {
      audio.toggleMute();
      return;
    }

    if (event.code === "Digit1" && !event.repeat) {
      startLevel(1);
      return;
    }
    if (event.code === "Digit2" && !event.repeat) {
      startLevel(2);
      return;
    }
    if (event.code === "Digit3" && !event.repeat) {
      startLevel(3);
      return;
    }
    if (event.code === "Digit4" && !event.repeat) {
      startLevel(4);
      return;
    }
    if (event.code === "KeyX" && !event.repeat) {
      startLevel(level);
      return;
    }
    if (gameState === "timeout" && event.code === "Enter" && !event.repeat) {
      startLevel(level);
      return;
    }
    if (gameState === "victory" && event.code === "Enter" && !event.repeat) {
      startLevel(level < 4 ? level + 1 : 1);
      return;
    }
    if (gameState !== "playing" || hazard.interruptTimer > 0) return;

    if (event.code === "KeyE" && !event.repeat) {
      const nearby = getNearbyEquipment();
      if (nearby) {
        nearby.active = !nearby.active;
        if (audio) audio.playToggle(nearby.active);
      }
    }
    if (event.code === "KeyF" && !event.repeat) {
      const nearby = getNearbyEquipment();
      if (nearby && nearby.torqueState === "WARNING" && !nearby.dampened) {
        nearby.dampened = true;
        torqueCycle.dampenedCount += 1;
        if (audio) audio.playDampen();
        if (particles) {
          const sx = nearby.kind === "tower" ? nearby.x : nearby.x;
          const sy = nearby.kind === "tower" ? nearby.collisionBounds.y + 80 : nearby.y - 34;
          particles.emitBurst(sx, sy, 12, "#9de0c2");
        }
      }
    }
    if (event.code === "KeyQ" && !event.repeat) adjustAirflow(getNearbyEquipment(), -1);
    if (event.code === "KeyR" && !event.repeat) adjustAirflow(getNearbyEquipment(), 1);
    if (event.code === "KeyZ" && !event.repeat) adjustRotor(getNearbyEquipment(), -10);
    if (event.code === "KeyC" && !event.repeat) adjustRotor(getNearbyEquipment(), 10);
    if ((event.code === "ArrowDown" || event.code === "KeyS") && !event.repeat) {
      player.dropThroughTimer = 0.24;
    }
    if ((event.code === "ArrowUp" || event.code === "KeyW" || event.code === "Space") && !event.repeat) {
      player.jumpBufferTimer = 0.1;
    }
  }

  window.addEventListener("resize", resizeCanvas);
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", (event) => {
    keys.delete(event.code);
    if ((event.code === "ArrowUp" || event.code === "KeyW" || event.code === "Space") &&
        player.vy < -180) {
      player.vy *= 0.55;
    }
  });
  window.addEventListener("blur", () => keys.clear());
  canvas.addEventListener("click", (event) => {
    const bounds = canvas.getBoundingClientRect();
    const x = (event.clientX - bounds.left) * WIDTH / bounds.width;
    const y = (event.clientY - bounds.top) * HEIGHT / bounds.height;

    const pills = getLevelSelectorRects();
    if (pointInRect(x, y, pills.mute)) {
      if (audio) audio.toggleMute();
      return;
    }
    if (pointInRect(x, y, pills.guide)) {
      showGuide = !showGuide;
      return;
    }
    if (showGuide) {
      showGuide = false;
      return;
    }
    if (pointInRect(x, y, pills.retry)) {
      startLevel(level);
      return;
    }
    if (pointInRect(x, y, pills.l1)) {
      startLevel(1);
      return;
    }
    if (pointInRect(x, y, pills.l2)) {
      startLevel(2);
      return;
    }
    if (pointInRect(x, y, pills.l3)) {
      startLevel(3);
      return;
    }
    if (pointInRect(x, y, pills.l4)) {
      startLevel(4);
      return;
    }
    if (gameState === "timeout" && pointInRect(x, y, getTimeoutRestartButton())) {
      startLevel(level);
      return;
    }

    if (gameState !== "playing" || hazard.interruptTimer > 0) return;
    const nearby = getNearbyEquipment();
    if (!nearby) return;
    const buttons = getAirflowButtons(getAnemometerPanelRect());
    if (pointInRect(x, y, buttons.minus)) {
      adjustAirflow(nearby, -1);
    } else if (pointInRect(x, y, buttons.plus)) {
      adjustAirflow(nearby, 1);
    } else if (pointInRect(x, y, buttons.rotateLeft)) {
      adjustRotor(nearby, -10);
    } else if (pointInRect(x, y, buttons.rotateRight)) {
      adjustRotor(nearby, 10);
    }
  });

  const paramLevel = Number(new URLSearchParams(window.location.search).get("level"));
  const initialLevel = LEVEL_CONFIGS[paramLevel] ? paramLevel : 1;
  startLevel(initialLevel);
  resizeCanvas();
  window.requestAnimationFrame(frame);
})();
