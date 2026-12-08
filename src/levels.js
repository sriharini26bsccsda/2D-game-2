(() => {
  "use strict";

  window.DYNAMO_LEVELS = {
    1: {
      title: "LEVEL 01",
      subtitle: "THE TURBINE PIT",
      pageTitle: "G0917: Dynamo Anemometer — Level 1",
      difficulty: "GUIDED STARTER",
      briefing: "Calm turbine pit: align cup rotors and equalize all three wind-speed gauges.",
      timeLimit: 75,
      playerStart: { x: 111, y: 488 },
      torqueSpikes: {
        enabled: false,
        interval: 0,
        warnDuration: 0,
        spikeDuration: 0,
        kickAngle: 0,
        windDrop: 0,
        simultaneousCount: 0
      },
      platforms: [
        { x: 0, y: 608, w: 1280, h: 112, kind: "floor" },
        { x: 62, y: 552, w: 307, h: 24 },
        { x: 414, y: 497, w: 206, h: 22 },
        { x: 681, y: 548, w: 234, h: 24 },
        { x: 963, y: 476, w: 250, h: 22 },
        { x: 1002, y: 357, w: 147, h: 20 }
      ],
      towers: [
        { x: 185, y: 282, w: 131, h: 267 },
        { x: 620, y: 265, w: 137, h: 284 },
        { x: 1031, y: 235, w: 142, h: 314 }
      ],
      towerSettings: [
        { targetWindSpeed: 8, requiredAngle: 40 },
        { targetWindSpeed: 12, requiredAngle: 140 },
        { targetWindSpeed: 16, requiredAngle: 270 }
      ],
      standaloneRotors: [],
      bulkheads: [],
      calibrationGroups: [
        { name: "ALL TOWERS", stationIndexes: [0, 1, 2], targetWindSpeed: null, deadline: 75, progress: 0 }
      ],
      coilAssemblies: [
        { x: 279, y: 393, scale: 0.94, stationIndex: 0 },
        { x: 770, y: 399, scale: 0.75, stationIndex: 1 },
        { x: 1115, y: 304, scale: 0.58, stationIndex: 2 }
      ],
      flywheels: [],
      beltDrives: [],
      pistons: [],
      pipeFlows: [
        { x1: 60, y1: 107, x2: 1220, y2: 107, speed: 36 },
        { x1: 350, y1: 178, x2: 990, y2: 178, speed: 28 }
      ],
      intakeStreams: [
        { x: 250, topY: 548, bottomY: 585, width: 18, stationIndex: 0 },
        { x: 688, topY: 548, bottomY: 585, width: 18, stationIndex: 1 },
        { x: 1102, topY: 548, bottomY: 585, width: 18, stationIndex: 2 }
      ]
    },
    2: {
      title: "LEVEL 02",
      subtitle: "TWIN-LANE CHAMBER",
      pageTitle: "G0917: Dynamo Anemometer — Level 2",
      difficulty: "MEDIUM",
      briefing: "Equalize split-lane arrays while dodging the 3s echo and backspin torque spikes.",
      timeLimit: 100,
      playerStart: { x: 44, y: 548 },
      torqueSpikes: {
        enabled: true,
        interval: 11.5,
        warnDuration: 2.6,
        spikeDuration: 1.6,
        kickAngle: 30,
        windDrop: 0.35,
        simultaneousCount: 1
      },
      platforms: [
        { x: 0, y: 608, w: 1280, h: 112, kind: "floor" },
        { x: 18, y: 542, w: 86, h: 18, lane: "lower" },
        { x: 24, y: 474, w: 82, h: 18, lane: "lower" },
        { x: 30, y: 406, w: 84, h: 18, lane: "lower" },
        { x: 256, y: 542, w: 88, h: 18, lane: "lower" },
        { x: 455, y: 544, w: 118, h: 20, lane: "riser" },
        { x: 475, y: 482, w: 112, h: 20, lane: "riser" },
        { x: 480, y: 420, w: 108, h: 20, lane: "riser" },
        { x: 590, y: 360, w: 585, h: 22, lane: "upper", hasRail: true, solid: true },
        { x: 350, y: 312, w: 185, h: 18, lane: "upper", hasRail: true },
        { x: 115, y: 312, w: 175, h: 18, lane: "upper", hasRail: true },
        { x: 838, y: 286, w: 138, h: 18, lane: "upper", hasRail: true },
        { x: 735, y: 542, w: 175, h: 20, lane: "lower" },
        { x: 945, y: 482, w: 150, h: 20, lane: "riser" },
        { x: 1150, y: 420, w: 118, h: 20, lane: "riser" }
      ],
      bulkheads: [
        { x: 590, y: 382, w: 22, h: 226 }
      ],
      towers: [
        { x: 118, y: 342, w: 124, h: 194, laneFloor: 608 },
        { x: 356, y: 342, w: 124, h: 194, laneFloor: 608 },
        { x: 695, y: 146, w: 126, h: 140, laneFloor: 360 },
        { x: 1025, y: 146, w: 132, h: 140, laneFloor: 360 }
      ],
      towerSettings: [
        { targetWindSpeed: 9, requiredAngle: 60, interactionY: 520, shortName: "T1", lane: "LOWER" },
        { targetWindSpeed: 15, requiredAngle: 150, interactionY: 520, shortName: "T2", lane: "LOWER" },
        { targetWindSpeed: 16, requiredAngle: 240, interactionY: 270, shortName: "T3", lane: "UPPER" },
        { targetWindSpeed: 21, requiredAngle: 330, interactionY: 270, shortName: "T4", lane: "UPPER" }
      ],
      standaloneRotors: [
        {
          name: "ROTOR 05",
          shortName: "R5",
          lane: "LOWER",
          x: 842,
          y: 542,
          interactionBounds: { x: 758, y: 498, w: 30, h: 42 },
          gaugePos: { x: 888, y: 496 },
          targetWindSpeed: 10,
          requiredAngle: 210
        },
        {
          name: "ROTOR 06",
          shortName: "R6",
          lane: "UPPER",
          x: 924,
          y: 286,
          interactionBounds: { x: 850, y: 242, w: 30, h: 42 },
          gaugePos: { x: 960, y: 242 },
          targetWindSpeed: 15,
          requiredAngle: 30
        }
      ],
      calibrationGroups: [
        { name: "LOWER LANE", stationIndexes: [0, 1, 4], targetWindSpeed: 12, deadline: 80, progress: 0 },
        { name: "UPPER LANE", stationIndexes: [2, 3, 5], targetWindSpeed: 18, deadline: 100, progress: 0 }
      ],
      coilAssemblies: [
        { x: 272, y: 416, scale: 0.88, stationIndex: 0 },
        { x: 498, y: 392, scale: 0.62, stationIndex: 1 },
        { x: 642, y: 492, scale: 0.68, stationIndex: 4 },
        { x: 985, y: 526, scale: 0.72, stationIndex: 4 },
        { x: 882, y: 174, scale: 0.56, stationIndex: 2 },
        { x: 1205, y: 224, scale: 0.54, stationIndex: 3 }
      ],
      flywheels: [
        { x: 294, y: 495, r: 28, dir: 1, stationIndex: 0 },
        { x: 562, y: 378, r: 24, dir: -1, stationIndex: 1 },
        { x: 702, y: 472, r: 29, dir: 1, stationIndex: 4 },
        { x: 1068, y: 545, r: 30, dir: -1, stationIndex: 4 },
        { x: 1185, y: 486, r: 23, dir: 1, stationIndex: 3 },
        { x: 944, y: 194, r: 22, dir: -1, stationIndex: 5 }
      ],
      beltDrives: [
        { x1: 240, y1: 495, r1: 18, x2: 294, y2: 495, r2: 28, stationIndex: 0 },
        { x1: 642, y1: 520, r1: 16, x2: 702, y2: 472, r2: 29, stationIndex: 4 },
        { x1: 985, y1: 545, r1: 18, x2: 1068, y2: 545, r2: 30, stationIndex: 4 },
        { x1: 882, y1: 194, r1: 14, x2: 944, y2: 194, r2: 22, stationIndex: 5 }
      ],
      pistons: [
        { x: 648, y: 416, height: 118, phase: 0, stationIndex: 0 },
        { x: 896, y: 392, height: 116, phase: 1.8, stationIndex: 4 },
        { x: 1218, y: 446, height: 112, phase: 3.1, stationIndex: 3 },
        { x: 432, y: 212, height: 88, phase: 0.9, stationIndex: 2 }
      ],
      pipeFlows: [
        { x1: 45, y1: 107, x2: 1235, y2: 107, speed: 44 },
        { x1: 335, y1: 178, x2: 1005, y2: 178, speed: 34 },
        { x1: 449, y1: 188, x2: 449, y2: 330, vertical: true, speed: 30 },
        { x1: 1015, y1: 122, x2: 1015, y2: 220, vertical: true, speed: 36 },
        { x1: 616, y1: 372, x2: 1265, y2: 372, speed: 42 }
      ],
      intakeStreams: [
        { x: 180, topY: 536, bottomY: 585, width: 22, stationIndex: 0 },
        { x: 418, topY: 536, bottomY: 585, width: 22, stationIndex: 1 },
        { x: 758, topY: 286, bottomY: 360, width: 16, stationIndex: 2 },
        { x: 1091, topY: 286, bottomY: 360, width: 16, stationIndex: 3 }
      ],
      trussXs: [635, 815, 1005, 1160],
      riserLines: [
        { x1: 455, y1: 544, x2: 588, y2: 368, width: 3.5 },
        { x1: 945, y1: 542, x2: 1150, y2: 420, width: 3 }
      ],
      archLabels: [
        { text: "UPPER TRANSFER LANE", x: 846, y: 351, color: "#b49a67" },
        { text: "EAST HATCH", x: 1194, y: 351, color: "#91a398" },
        { text: "LOWER-WEST BAY", x: 52, y: 598, color: "#819187" },
        { text: "LOWER-EAST COUPLER BAY", x: 748, y: 598, color: "#819187" }
      ],
      mapLines: [
        { x1: 590, y1: 365, x2: 1175, y2: 365, color: "#b3915a", w: 2.5 },
        { x1: 590, y1: 365, x2: 590, y2: 608, color: "#9e7745", w: 2.5 },
        { x1: 20, y1: 600, x2: 1260, y2: 600, color: "#6d7d74", w: 2 },
        { x1: 115, y1: 312, x2: 535, y2: 312, color: "rgba(179, 145, 90, 0.55)", w: 1.5 },
        { x1: 460, y1: 565, x2: 585, y2: 375, color: "rgba(157, 201, 138, 0.55)", w: 1.2 },
        { x1: 945, y1: 565, x2: 1210, y2: 375, color: "rgba(157, 201, 138, 0.55)", w: 1.2 }
      ]
    },
    3: {
      title: "LEVEL 03",
      subtitle: "COUNTER-TORQUE VAULT",
      pageTitle: "G0917: Dynamo Anemometer — Level 3",
      difficulty: "HARD",
      briefing: "3-tier powerhouse with dual backspin torque spikes across Sump & Gantry arrays.",
      timeLimit: 115,
      playerStart: { x: 48, y: 548 },
      torqueSpikes: {
        enabled: true,
        interval: 8.5,
        warnDuration: 2.3,
        spikeDuration: 1.9,
        kickAngle: 45,
        windDrop: 0.45,
        simultaneousCount: 2
      },
      getSection(cx, bottomY) {
        if (bottomY <= 330) return "GANTRY";
        if (bottomY <= 485) return "MID";
        return "SUMP";
      },
      platforms: [
        { x: 0, y: 608, w: 1280, h: 112, kind: "floor" },
        // Sump-to-Mid risers
        { x: 285, y: 534, w: 95, h: 18, lane: "riser" },
        { x: 1010, y: 534, w: 115, h: 18, lane: "riser" },
        // Mid Conduit Deck
        { x: 355, y: 458, w: 215, h: 20, lane: "mid", hasRail: true },
        { x: 620, y: 458, w: 200, h: 20, lane: "mid", hasRail: true },
        { x: 1000, y: 458, w: 185, h: 20, lane: "mid", hasRail: true },
        // Mid-to-Gantry risers
        { x: 545, y: 380, w: 105, h: 18, lane: "riser" },
        { x: 1055, y: 380, w: 110, h: 18, lane: "riser" },
        // Upper Gantry
        { x: 585, y: 304, w: 245, h: 20, lane: "upper", hasRail: true, solid: true },
        { x: 895, y: 304, w: 285, h: 20, lane: "upper", hasRail: true }
      ],
      bulkheads: [
        { x: 585, y: 324, w: 18, h: 110 }
      ],
      towers: [
        { x: 145, y: 430, w: 116, h: 178, laneFloor: 608 },
        { x: 855, y: 430, w: 120, h: 178, laneFloor: 608 },
        { x: 660, y: 156, w: 122, h: 148, laneFloor: 304 },
        { x: 985, y: 156, w: 126, h: 148, laneFloor: 304 }
      ],
      towerSettings: [
        { targetWindSpeed: 9, requiredAngle: 50, interactionY: 566, shortName: "T1", lane: "SUMP" },
        { targetWindSpeed: 16, requiredAngle: 170, interactionY: 566, shortName: "T2", lane: "SUMP" },
        { targetWindSpeed: 15, requiredAngle: 260, interactionY: 262, shortName: "T3", lane: "GANTRY" },
        { targetWindSpeed: 22, requiredAngle: 320, interactionY: 262, shortName: "T4", lane: "GANTRY" }
      ],
      standaloneRotors: [
        {
          name: "ROTOR 05",
          shortName: "R5",
          lane: "SUMP",
          x: 620,
          y: 608,
          interactionBounds: { x: 548, y: 566, w: 30, h: 42 },
          gaugePos: { x: 672, y: 562 },
          targetWindSpeed: 11,
          requiredAngle: 120
        },
        {
          name: "ROTOR 06",
          shortName: "R6",
          lane: "MID",
          x: 480,
          y: 458,
          interactionBounds: { x: 406, y: 416, w: 30, h: 42 },
          gaugePos: { x: 528, y: 412 },
          targetWindSpeed: 17,
          requiredAngle: 200
        },
        {
          name: "ROTOR 07",
          shortName: "R7",
          lane: "MID",
          x: 745,
          y: 458,
          interactionBounds: { x: 670, y: 416, w: 30, h: 42 },
          gaugePos: { x: 792, y: 412 },
          targetWindSpeed: 21,
          requiredAngle: 80
        }
      ],
      calibrationGroups: [
        { name: "SUMP ARRAY", stationIndexes: [0, 1, 4], targetWindSpeed: 13, deadline: 95, progress: 0 },
        { name: "GANTRY ARRAY", stationIndexes: [2, 3, 5, 6], targetWindSpeed: 19, deadline: 115, progress: 0 }
      ],
      coilAssemblies: [
        { x: 295, y: 405, scale: 0.72, stationIndex: 0 },
        { x: 805, y: 520, scale: 0.68, stationIndex: 1 },
        { x: 530, y: 535, scale: 0.64, stationIndex: 4 },
        { x: 420, y: 340, scale: 0.58, stationIndex: 5 },
        { x: 840, y: 215, scale: 0.56, stationIndex: 2 },
        { x: 1185, y: 230, scale: 0.54, stationIndex: 3 }
      ],
      flywheels: [
        { x: 295, y: 486, r: 24, dir: 1, stationIndex: 0 },
        { x: 785, y: 548, r: 26, dir: -1, stationIndex: 1 },
        { x: 695, y: 545, r: 25, dir: 1, stationIndex: 4 },
        { x: 560, y: 420, r: 20, dir: -1, stationIndex: 5 },
        { x: 910, y: 250, r: 22, dir: 1, stationIndex: 2 },
        { x: 1155, y: 355, r: 24, dir: -1, stationIndex: 3 }
      ],
      beltDrives: [
        { x1: 260, y1: 486, r1: 14, x2: 295, y2: 486, r2: 24, stationIndex: 0 },
        { x1: 710, y1: 548, r1: 15, x2: 785, y2: 548, r2: 26, stationIndex: 1 },
        { x1: 840, y1: 250, r1: 14, x2: 910, y2: 250, r2: 22, stationIndex: 2 }
      ],
      pistons: [
        { x: 382, y: 480, height: 115, phase: 0.4, stationIndex: 5 },
        { x: 1125, y: 470, height: 120, phase: 2.1, stationIndex: 1 },
        { x: 855, y: 325, height: 95, phase: 1.3, stationIndex: 6 }
      ],
      pipes: [
        { x: 0, y: 99, w: 1280, h: 17, color: "#56615a" },
        { x: 329, y: 172, w: 690, h: 12, color: "#78806b" },
        { x: 585, y: 310, w: 590, h: 12, color: "#687566" },
        { x: 360, y: 465, w: 455, h: 10, color: "#606f67" }
      ],
      pipeFlows: [
        { x1: 45, y1: 107, x2: 1235, y2: 107, speed: 48 },
        { x1: 335, y1: 178, x2: 1005, y2: 178, speed: 38 },
        { x1: 590, y1: 314, x2: 1175, y2: 314, speed: 42 },
        { x1: 360, y1: 468, x2: 815, y2: 468, speed: 35 }
      ],
      intakeStreams: [
        { x: 203, topY: 536, bottomY: 585, width: 20, stationIndex: 0 },
        { x: 915, topY: 536, bottomY: 585, width: 20, stationIndex: 1 },
        { x: 721, topY: 230, bottomY: 304, width: 16, stationIndex: 2 },
        { x: 1048, topY: 230, bottomY: 304, width: 16, stationIndex: 3 }
      ],
      trussTopY: 324,
      trussXs: [645, 815, 965, 1145],
      riserLines: [
        { x1: 285, y1: 534, x2: 360, y2: 458, width: 3 },
        { x1: 1010, y1: 534, x2: 1060, y2: 458, width: 3 },
        { x1: 545, y1: 380, x2: 590, y2: 304, width: 3 },
        { x1: 1055, y1: 380, x2: 1110, y2: 304, width: 3 }
      ],
      archLabels: [
        { text: "UPPER GANTRY", x: 790, y: 294, color: "#b49a67" },
        { text: "MID CONDUIT DECK", x: 642, y: 448, color: "#c99f68" },
        { text: "LOWER SUMP BAY", x: 315, y: 598, color: "#819187" }
      ],
      mapLines: [
        { x1: 20, y1: 600, x2: 1260, y2: 600, color: "#6d7d74", w: 2 },
        { x1: 355, y1: 458, x2: 820, y2: 458, color: "#c99f68", w: 2 },
        { x1: 1000, y1: 458, x2: 1185, y2: 458, color: "#c99f68", w: 2 },
        { x1: 585, y1: 304, x2: 1180, y2: 304, color: "#e1c47b", w: 2.5 },
        { x1: 285, y1: 580, x2: 365, y2: 460, color: "rgba(157, 201, 138, 0.55)", w: 1.2 },
        { x1: 545, y1: 450, x2: 595, y2: 308, color: "rgba(157, 201, 138, 0.55)", w: 1.2 }
      ]
    }
  };
})();
