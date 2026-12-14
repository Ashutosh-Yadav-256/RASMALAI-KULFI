export const GOLF_MODES = {
  COUPLE_MATCH: 'couple_match',
  SHARED_POTATO: 'shared_potato',
  PRACTICE: 'practice'
};

export const GOLF_PHASES = {
  LOBBY: 'lobby',
  READY: 'ready',
  AIMING: 'aiming',
  SIMULATING: 'simulating',
  TURN_RESULT: 'turn_result',
  HOLE_RESULT: 'hole_result',
  MATCH_RESULT: 'match_result',
  PAUSED: 'paused'
};

export const BALL_STATES = {
  READY: 'ready',
  MOVING: 'moving',
  SETTLED: 'settled',
  HOLED: 'holed',
  OUT_OF_BOUNDS: 'out_of_bounds'
};

export const MAX_STROKES_CAP = 10;
export const MAX_POWER = 1.0;
export const MIN_POWER = 0.05;
export const POTATO_RADIUS = 14;
export const POTATO_MASS = 1.0;
export const FRICTION_COEFF = 0.982;
export const MIN_SPEED_THRESHOLD = 0.08;
export const MAX_LAUNCH_SPEED = 22.0;

export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export function distSq(p1, p2) {
  const dx = p1.x - p2.x;
  const dy = p1.y - p2.y;
  return dx * dx + dy * dy;
}

export function dist(p1, p2) {
  return Math.sqrt(distSq(p1, p2));
}

export function dot(v1, v2) {
  return v1.x * v2.x + v1.y * v2.y;
}

export function closestPointOnSegment(p, a, b) {
  const abx = b.x - a.x;
  const handy = b.y - a.y;
  const apx = p.x - a.x;
  const apy = p.y - a.y;

  const lenSq = abx * abx + handy * handy;
  if (lenSq === 0) return { x: a.x, y: a.y };

  const t = clamp((apx * abx + apy * handy) / lenSq, 0, 1);
  return {
    x: a.x + t * abx,
    y: a.y + t * handy
  };
}

export const GOLF_COURSES = [
  {
    id: 'sunny_start',
    name: 'Sunny Start',
    subtitle: 'Gentle green fairway with playful bumper curves',
    difficulty: 'easy',
    par: 2,
    bounds: { width: 440, height: 600 },
    tee: { x: 220, y: 520 },
    hole: { x: 220, y: 100, radius: 22, maxCaptureSpeed: 6.5 },
    walls: [

      { start: { x: 40, y: 40 }, end: { x: 400, y: 40 }, thickness: 16, restitution: 0.8 },
      { start: { x: 400, y: 40 }, end: { x: 400, y: 570 }, thickness: 16, restitution: 0.8 },
      { start: { x: 400, y: 570 }, end: { x: 40, y: 570 }, thickness: 16, restitution: 0.8 },
      { start: { x: 40, y: 570 }, end: { x: 40, y: 40 }, thickness: 16, restitution: 0.8 },

      { start: { x: 40, y: 180 }, end: { x: 120, y: 220 }, thickness: 14, restitution: 0.85 },
      { start: { x: 400, y: 180 }, end: { x: 320, y: 220 }, thickness: 14, restitution: 0.85 }
    ],
    obstacles: [
      { id: 'peg_left', type: 'circle', center: { x: 160, y: 350 }, radius: 20, restitution: 0.88, material: 'wood' },
      { id: 'peg_right', type: 'circle', center: { x: 280, y: 350 }, radius: 20, restitution: 0.88, material: 'wood' }
    ]
  },
  {
    id: 'little_bridge',
    name: 'The Little Bridge',
    subtitle: 'Wooden barrier requiring a sweet bank shot or tunnel putt',
    difficulty: 'medium',
    par: 3,
    bounds: { width: 440, height: 600 },
    tee: { x: 140, y: 520 },
    hole: { x: 300, y: 100, radius: 22, maxCaptureSpeed: 6.5 },
    walls: [

      { start: { x: 40, y: 40 }, end: { x: 400, y: 40 }, thickness: 16, restitution: 0.8 },
      { start: { x: 400, y: 40 }, end: { x: 400, y: 570 }, thickness: 16, restitution: 0.8 },
      { start: { x: 400, y: 570 }, end: { x: 40, y: 570 }, thickness: 16, restitution: 0.8 },
      { start: { x: 40, y: 570 }, end: { x: 40, y: 40 }, thickness: 16, restitution: 0.8 },

      { start: { x: 40, y: 320 }, end: { x: 220, y: 320 }, thickness: 18, restitution: 0.82 },
      { start: { x: 300, y: 240 }, end: { x: 400, y: 240 }, thickness: 18, restitution: 0.82 },

      { start: { x: 350, y: 420 }, end: { x: 400, y: 470 }, thickness: 14, restitution: 0.9 }
    ],
    obstacles: [
      { id: 'bridge_post', type: 'circle', center: { x: 220, y: 320 }, radius: 16, restitution: 0.9, material: 'wood' },
      { id: 'garden_shroom', type: 'circle', center: { x: 140, y: 200 }, radius: 22, restitution: 0.85, material: 'soft' }
    ]
  },
  {
    id: 'picnic_path',
    name: 'Picnic Path',
    subtitle: 'Windmill breeze & flower bumpers guiding you home',
    difficulty: 'tricky',
    par: 3,
    bounds: { width: 440, height: 600 },
    tee: { x: 120, y: 520 },
    hole: { x: 340, y: 110, radius: 22, maxCaptureSpeed: 6.5 },
    walls: [

      { start: { x: 40, y: 40 }, end: { x: 400, y: 40 }, thickness: 16, restitution: 0.8 },
      { start: { x: 400, y: 40 }, end: { x: 400, y: 570 }, thickness: 16, restitution: 0.8 },
      { start: { x: 400, y: 570 }, end: { x: 40, y: 570 }, thickness: 16, restitution: 0.8 },
      { start: { x: 40, y: 570 }, end: { x: 40, y: 40 }, thickness: 16, restitution: 0.8 },

      { start: { x: 140, y: 400 }, end: { x: 340, y: 400 }, thickness: 16, restitution: 0.85 },
      { start: { x: 100, y: 250 }, end: { x: 300, y: 250 }, thickness: 16, restitution: 0.85 }
    ],
    obstacles: [
      { id: 'bumper_1', type: 'circle', center: { x: 360, y: 470 }, radius: 18, restitution: 0.92, material: 'bumper' },
      { id: 'bumper_2', type: 'circle', center: { x: 75, y: 325 }, radius: 18, restitution: 0.92, material: 'bumper' },
      { id: 'bumper_3', type: 'circle', center: { x: 220, y: 175 }, radius: 22, restitution: 0.88, material: 'bumper' }
    ]
  }
];

export function getCourseById(courseId) {
  return GOLF_COURSES.find(c => c.id === courseId) || GOLF_COURSES[0];
}

export function createInitialBall(course) {
  return {
    x: course.tee.x,
    y: course.tee.y,
    vx: 0,
    vy: 0,
    radius: POTATO_RADIUS,
    mass: POTATO_MASS,
    rotation: 0,
    state: BALL_STATES.READY,
    lastSafeX: course.tee.x,
    lastSafeY: course.tee.y
  };
}

export function validateShotParams(angle, power) {
  if (typeof angle !== 'number' || isNaN(angle) || !isFinite(angle)) {
    return { valid: false, error: 'INVALID_ANGLE' };
  }
  if (typeof power !== 'number' || isNaN(power) || !isFinite(power)) {
    return { valid: false, error: 'INVALID_POWER' };
  }
  const clampedPower = clamp(power, MIN_POWER, MAX_POWER);
  return { valid: true, angle, power: clampedPower };
}

export function stepPhysics(ball, course) {
  if (ball.state === BALL_STATES.HOLED || ball.state === BALL_STATES.SETTLED) {
    return { event: null };
  }

  const dToHole = dist(ball, course.hole);
  const currentSpeed = Math.hypot(ball.vx, ball.vy);

  if (dToHole < course.hole.radius + 4) {

    const pullX = (course.hole.x - ball.x) * 0.18;
    const pullY = (course.hole.y - ball.y) * 0.18;
    ball.vx += pullX;
    ball.vy += pullY;

    if (dToHole <= course.hole.radius) {
      if (currentSpeed <= course.hole.maxCaptureSpeed) {

        ball.x = course.hole.x;
        ball.y = course.hole.y;
        ball.vx = 0;
        ball.vy = 0;
        ball.state = BALL_STATES.HOLED;
        return { event: 'hole_in' };
      }

      ball.vx *= 0.94;
      ball.vy *= 0.94;
    }
  }

  ball.x += ball.vx;
  ball.y += ball.vy;
  ball.rotation += (ball.vx * 0.05);

  ball.vx *= FRICTION_COEFF;
  ball.vy *= FRICTION_COEFF;

  let event = null;

  if (course.walls) {
    for (const wall of course.walls) {
      const closest = closestPointOnSegment(ball, wall.start, wall.end);
      const cDist = dist(ball, closest);
      const minDist = ball.radius + (wall.thickness / 2);

      if (cDist < minDist && cDist > 0.0001) {

        const nx = (ball.x - closest.x) / cDist;
        const ny = (ball.y - closest.y) / cDist;
        const overlap = minDist - cDist;

        ball.x += nx * overlap;
        ball.y += ny * overlap;

        const vDotN = ball.vx * nx + ball.vy * ny;
        if (vDotN < 0) {
          const rest = wall.restitution || 0.8;
          ball.vx -= (1 + rest) * vDotN * nx;
          ball.vy -= (1 + rest) * vDotN * ny;
          event = 'wall_hit';
        }
      }
    }
  }

  if (course.obstacles) {
    for (const obs of course.obstacles) {
      if (obs.type === 'circle') {
        const oDist = dist(ball, obs.center);
        const minDist = ball.radius + obs.radius;

        if (oDist < minDist && oDist > 0.0001) {
          const nx = (ball.x - obs.center.x) / oDist;
          const ny = (ball.y - obs.center.y) / oDist;
          const overlap = minDist - oDist;

          ball.x += nx * overlap;
          ball.y += ny * overlap;

          const vDotN = ball.vx * nx + ball.vy * ny;
          if (vDotN < 0) {
            const rest = obs.restitution || 0.88;
            ball.vx -= (1 + rest) * vDotN * nx;
            ball.vy -= (1 + rest) * vDotN * ny;
            event = 'bumper_hit';
          }
        }
      }
    }
  }

  if (ball.x < 10 || ball.x > course.bounds.width - 10 ||
      ball.y < 10 || ball.y > course.bounds.height - 10) {
    ball.x = ball.lastSafeX;
    ball.y = ball.lastSafeY;
    ball.vx = 0;
    ball.vy = 0;
    ball.state = BALL_STATES.SETTLED;
    return { event: 'out_of_bounds' };
  }

  const newSpeed = Math.hypot(ball.vx, ball.vy);
  if (newSpeed < MIN_SPEED_THRESHOLD) {
    ball.vx = 0;
    ball.vy = 0;
    ball.state = BALL_STATES.SETTLED;
    ball.lastSafeX = ball.x;
    ball.lastSafeY = ball.y;
    return { event: 'settled' };
  }

  ball.state = BALL_STATES.MOVING;
  return { event };
}

export function simulateFullShot(startBall, angle, power, course, maxSteps = 450) {
  const ball = {
    x: startBall.x,
    y: startBall.y,
    vx: 0,
    vy: 0,
    radius: startBall.radius || POTATO_RADIUS,
    mass: startBall.mass || POTATO_MASS,
    rotation: startBall.rotation || 0,
    state: BALL_STATES.MOVING,
    lastSafeX: startBall.x,
    lastSafeY: startBall.y
  };

  const validation = validateShotParams(angle, power);
  const launchSpeed = validation.power * MAX_LAUNCH_SPEED;
  ball.vx = Math.cos(angle) * launchSpeed;
  ball.vy = Math.sin(angle) * launchSpeed;

  const trajectory = [];
  const events = [];

  trajectory.push({
    x: ball.x,
    y: ball.y,
    vx: ball.vx,
    vy: ball.vy,
    rotation: ball.rotation,
    state: ball.state
  });

  for (let step = 0; step < maxSteps; step++) {
    const res = stepPhysics(ball, course);
    if (res.event) {
      events.push({ step, type: res.event, x: ball.x, y: ball.y });
    }

    trajectory.push({
      x: ball.x,
      y: ball.y,
      vx: ball.vx,
      vy: ball.vy,
      rotation: ball.rotation,
      state: ball.state
    });

    if (ball.state === BALL_STATES.HOLED || ball.state === BALL_STATES.SETTLED) {
      break;
    }
  }

  if (ball.state === BALL_STATES.MOVING) {
    ball.state = BALL_STATES.SETTLED;
    ball.vx = 0;
    ball.vy = 0;
  }

  return {
    finalBall: ball,
    isHoled: (ball.state === BALL_STATES.HOLED),
    trajectory,
    events
  };
}

export function getNextPlayerId(players, currentActiveId, holeScores) {
  const activePlayers = players.filter(p => {
    const score = holeScores[p.id];
    if (!score) return true;
    return !score.isHoled && score.strokes < MAX_STROKES_CAP;
  });

  if (activePlayers.length === 0) return null;

  const currentIdx = activePlayers.findIndex(p => p.id === currentActiveId);
  if (currentIdx === -1) return activePlayers[0].id;

  return activePlayers[(currentIdx + 1) % activePlayers.length].id;
}

export function isHoleComplete(players, holeScores) {
  return players.every(p => {
    const s = holeScores[p.id];
    return s && (s.isHoled || s.strokes >= MAX_STROKES_CAP);
  });
}

export function getHoleResult(players, holeScores) {
  if (players.length < 2) return { status: 'solo' };
  const s1 = holeScores[players[0].id]?.strokes || 0;
  const s2 = holeScores[players[1].id]?.strokes || 0;

  if (s1 < s2) return { status: 'winner', winnerId: players[0].id, loserId: players[1].id, diff: s2 - s1 };
  if (s2 < s1) return { status: 'winner', winnerId: players[1].id, loserId: players[0].id, diff: s1 - s2 };
  return { status: 'tie', strokes: s1 };
}

export function getMatchResult(players, totalScores) {
  if (players.length < 2) {
    return {
      status: 'solo',
      totalStrokes: totalScores[players[0].id] || 0
    };
  }

  const p1 = players[0];
  const p2 = players[1];
  const t1 = totalScores[p1.id] || 0;
  const t2 = totalScores[p2.id] || 0;

  if (t1 < t2) {
    return {
      status: 'winner',
      winnerId: p1.id,
      winnerName: p1.name,
      loserId: p2.id,
      loserName: p2.name,
      strokesP1: t1,
      strokesP2: t2,
      diff: t2 - t1
    };
  }
  if (t2 < t1) {
    return {
      status: 'winner',
      winnerId: p2.id,
      winnerName: p2.name,
      loserId: p1.id,
      loserName: p1.name,
      strokesP1: t1,
      strokesP2: t2,
      diff: t1 - t2
    };
  }
  return {
    status: 'tie',
    strokes: t1,
    message: "A perfectly matched pair"
  };
}

export const GOLF_COPY = {
  TURN_PROMPT: "Your little potato is up",
  PARTNER_TURN: (name) => `${name} is aiming...`,
  NEAR_MISS: "Almost! Try a softer touch",
  HOLE_IN_ONE: "Hole-in-one! Incredible shot, darling!",
  HOLE_SUNK: "Right in the hole! Sweet putting!",
  TIE_MATCH: "A perfectly matched pair",
  SHARED_COOP_FINISH: "You two made it together! Team Potato forever",
  OUT_OF_BOUNDS: "Potato wandered off! Placed safely back on course",
  STROKE_CAP_REACHED: "Potato took a scenic stroll! Moving to the next green"
};
