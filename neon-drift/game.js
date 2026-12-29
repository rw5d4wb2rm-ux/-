const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');
const startButton = document.getElementById('startButton');
const scoreEl = document.getElementById('score');
const bestEl = document.getElementById('best');
const livesEl = document.getElementById('lives');
const titleEl = document.getElementById('title');
const eyebrowEl = document.getElementById('eyebrow');
const messageEl = document.getElementById('message');
const soundButton = document.getElementById('soundButton');

let W = 960;
let H = 600;
let running = false;
let muted = false;
let score = 0;
let lives = 3;
let best = Number(localStorage.getItem('neonDriftBest') || 0);
let lastTime = 0;
let spawnTimer = 0;
let gemTimer = 0;
let flash = 0;
let keys = {};
let audioCtx = null;
let obstacles = [];
let gems = [];
let particles = [];
let stars = [];

const player = { x: 170, y: 300, r: 12, speed: 280, invulnerable: 0, trailTimer: 0 };

function resize() {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  W = rect.width;
  H = rect.height;
  player.x = Math.min(player.x, W * .45);
  player.y = Math.max(55, Math.min(player.y, H - 30));
  stars = Array.from({ length: 75 }, () => ({
    x: Math.random() * W,
    y: Math.random() * H,
    s: Math.random() * 1.4 + .2,
    a: Math.random() * .5 + .15
  }));
}

function beep(frequency, duration, volume = .025) {
  if (muted) return;
  audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.frequency.value = frequency;
  osc.type = 'triangle';
  gain.gain.setValueAtTime(volume, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(.001, audioCtx.currentTime + duration);
  osc.connect(gain).connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}

function updateLives() {
  livesEl.innerHTML = '';
  for (let i = 0; i < 3; i++) {
    const life = document.createElement('span');
    life.className = 'life' + (i >= lives ? ' lost' : '');
    livesEl.appendChild(life);
  }
}

function reset() {
  score = 0;
  lives = 3;
  obstacles = [];
  gems = [];
  particles = [];
  spawnTimer = 0.8;
  gemTimer = 1.4;
  flash = 0;
  player.x = W * .18;
  player.y = H * .5;
  player.invulnerable = 0;
  updateLives();
  scoreEl.textContent = '0000';
  bestEl.textContent = String(best).padStart(4, '0');
}

function startGame() {
  reset();
  running = true;
  overlay.classList.add('hidden');
  lastTime = performance.now();
  requestAnimationFrame(loop);
  beep(220, .12);
}

function endGame() {
  running = false;
  best = Math.max(best, Math.floor(score));
  localStorage.setItem('neonDriftBest', best);
  bestEl.textContent = String(best).padStart(4, '0');
  eyebrowEl.textContent = 'СВЯЗЬ ПОТЕРЯНА';
  titleEl.innerHTML = 'ИГРА<br><em>ОКОНЧЕНА</em>';
  messageEl.innerHTML = `Счёт ${String(Math.floor(score)).padStart(4, '0')} <br>Рекорд ${String(best).padStart(4, '0')}`;
  startButton.querySelector('span').textContent = 'ЕЩЁ РАЗ';
  overlay.classList.remove('hidden');
  beep(90, .35, .04);
}

function spawnObstacle() {
  const r = 16 + Math.random() * 18;
  const band = H * .12;
  obstacles.push({
    x: W + r * 2,
    y: band + Math.random() * (H - band * 2),
    r,
    vx: -(210 + Math.min(score * 1.8, 210)),
    phase: Math.random() * Math.PI * 2,
    type: Math.random() < .22 ? 'mine' : 'block'
  });
}

function spawnGem() {
  gems.push({
    x: W + 20,
    y: 70 + Math.random() * (H - 140),
    r: 8,
    vx: -(170 + Math.min(score, 120)),
    spin: 0
  });
}

function burst(x, y, color, count = 12) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 30 + Math.random() * 150;
    particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: .5 + Math.random() * .5, color });
  }
}

function circleHit(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy < (a.r + b.r) ** 2;
}

function update(dt) {
  const dx = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0);
  const dy = (keys.ArrowDown || keys.KeyS ? 1 : 0) - (keys.ArrowUp || keys.KeyW ? 1 : 0);
  const length = Math.hypot(dx, dy) || 1;
  player.x += dx / length * player.speed * dt;
  player.y += dy / length * player.speed * dt;
  player.x = Math.max(35, Math.min(W * .48, player.x));
  player.y = Math.max(55, Math.min(H - 24, player.y));
  player.invulnerable = Math.max(0, player.invulnerable - dt);

  player.trailTimer -= dt;
  if (player.trailTimer <= 0) {
    particles.push({ x: player.x - 12, y: player.y, vx: -50, vy: 0, life: .45, color: '#66f2df', trail: true });
    player.trailTimer = .025;
  }

  spawnTimer -= dt;
  if (spawnTimer <= 0) {
    spawnObstacle();
    spawnTimer = Math.max(.38, 1.05 - score * .0025) * (.7 + Math.random() * .6);
  }
  gemTimer -= dt;
  if (gemTimer <= 0) {
    spawnGem();
    gemTimer = 2.2 + Math.random() * 2.3;
  }

  score += dt * 12;
  scoreEl.textContent = String(Math.floor(score)).padStart(4, '0');

  for (const o of obstacles) {
    o.x += o.vx * dt;
    o.phase += dt * 3;
    if (o.type === 'mine') o.y += Math.sin(o.phase) * 38 * dt;
  }

  for (const g of gems) {
    g.x += g.vx * dt;
    g.spin += dt * 5;
  }

  for (const p of particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= .98;
    p.vy *= .98;
    p.life -= dt;
  }
  particles = particles.filter(p => p.life > 0);

  for (const g of gems) {
    if (circleHit(player, g)) {
      g.dead = true;
      score += 75;
      burst(g.x, g.y, '#d4ff54', 16);
      beep(660, .09);
    }
  }
  gems = gems.filter(g => g.x > -30 && !g.dead);

  if (player.invulnerable <= 0) {
    for (const o of obstacles) {
      if (circleHit(player, o)) {
        o.dead = true;
        lives--;
        player.invulnerable = 1.5;
        flash = .18;
        updateLives();
        burst(player.x, player.y, '#ff5d9e', 22);
        beep(130, .18, .05);
        if (lives <= 0) endGame();
        break;
      }
    }
  }
  obstacles = obstacles.filter(o => o.x > -60 && !o.dead);
  flash = Math.max(0, flash - dt);
}

function drawBackground() {
  ctx.fillStyle = '#090d1a';
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(94, 145, 170, .055)';
  ctx.lineWidth = 1;
  for (let y = 72; y < H; y += 72) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
  for (let x = 40; x < W; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }

  for (const s of stars) {
    s.x -= s.s * .55;
    if (s.x < 0) s.x = W;
    ctx.fillStyle = `rgba(183, 224, 236, ${s.a})`;
    ctx.fillRect(s.x, s.y, s.s, s.s);
  }

  ctx.fillStyle = 'rgba(102, 242, 223, .035)';
  ctx.fillRect(0, H * .17, W, 1);
  ctx.fillRect(0, H * .83, W, 1);
}

function drawPlayer() {
  ctx.save();
  ctx.translate(player.x, player.y);
  if (player.invulnerable > 0 && Math.floor(player.invulnerable * 12) % 2) ctx.globalAlpha = .35;

  ctx.shadowColor = '#66f2df';
  ctx.shadowBlur = 20;
  ctx.fillStyle = '#66f2df';
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-11, -10);
  ctx.lineTo(-5, 0);
  ctx.lineTo(-11, 10);
  ctx.closePath();
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.fillStyle = '#08131a';
  ctx.beginPath();
  ctx.moveTo(8, 0);
  ctx.lineTo(-4, -5);
  ctx.lineTo(-2, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawObstacles() {
  for (const o of obstacles) {
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(o.phase * .7);
    ctx.shadowColor = '#ff4f88';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#ff4f88';
    if (o.type === 'mine') {
      ctx.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = i * Math.PI / 8;
        const r = i % 2 ? o.r * .72 : o.r;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#4d1028';
      ctx.beginPath();
      ctx.arc(0, 0, o.r * .35, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-o.r * .68, -o.r * .68, o.r * 1.36, o.r * 1.36);
      ctx.strokeStyle = '#ff9abd';
      ctx.strokeRect(-o.r * .48, -o.r * .48, o.r * .96, o.r * .96);
    }
    ctx.restore();
  }
}

function drawGems() {
  for (const g of gems) {
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.rotate(g.spin);
    ctx.shadowColor = '#d4ff54';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#d4ff54';
    ctx.beginPath();
    ctx.moveTo(0, -g.r);
    ctx.lineTo(g.r * .72, 0);
    ctx.lineTo(0, g.r);
    ctx.lineTo(-g.r * .72, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawParticles() {
  for (const p of particles) {
    ctx.globalAlpha = Math.min(1, p.life * 2);
    ctx.fillStyle = p.color;
    if (p.trail) {
      ctx.fillRect(p.x - 5, p.y - 1, 10, 2);
    } else {
      ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
    }
  }
  ctx.globalAlpha = 1;
}

function draw() {
  drawBackground();
  drawGems();
  drawObstacles();
  drawParticles();
  drawPlayer();
  if (flash > 0) {
    ctx.fillStyle = `rgba(255, 93, 158, ${flash * 1.8})`;
    ctx.fillRect(0, 0, W, H);
  }
}

function loop(time) {
  if (!running) return;
  const dt = Math.min((time - lastTime) / 1000, .033);
  lastTime = time;
  update(dt);
  draw();
  if (running) requestAnimationFrame(loop);
}

window.addEventListener('keydown', e => {
  if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  if (e.code === 'Enter' && !running) startGame();
  if (e.code === 'Space' && !running) startGame();
});
window.addEventListener('keyup', e => { keys[e.code] = false; });

canvas.addEventListener('pointerdown', e => {
  if (!running) return;
  canvas.setPointerCapture(e.pointerId);
  moveTowardPointer(e);
});
canvas.addEventListener('pointermove', e => {
  if (running && e.buttons) moveTowardPointer(e);
});

function moveTowardPointer(e) {
  const rect = canvas.getBoundingClientRect();
  player.x += ((e.clientX - rect.left) - player.x) * .32;
  player.y += ((e.clientY - rect.top) - player.y) * .32;
}

startButton.addEventListener('click', startGame);
soundButton.addEventListener('click', () => {
  muted = !muted;
  soundButton.textContent = muted ? '×' : '♪';
  soundButton.setAttribute('aria-label', muted ? 'Включить звук' : 'Выключить звук');
});

window.addEventListener('resize', resize);
resize();
reset();
draw();
