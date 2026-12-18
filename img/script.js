(() => {
  'use strict';

  const canvas = document.querySelector('#game-canvas');
  const ctx = canvas.getContext('2d');
  const overlay = document.querySelector('#game-overlay');
  const overlayKicker = document.querySelector('#overlay-kicker');
  const overlayTitle = document.querySelector('#overlay-title');
  const overlayCopy = document.querySelector('#overlay-copy');
  const overlayHint = document.querySelector('#overlay-hint');
  const launchButton = document.querySelector('#launch-button');
  const launchLabel = document.querySelector('#launch-label');
  const pauseButton = document.querySelector('#pause-button');
  const pauseLabel = document.querySelector('#pause-label');
  const W = canvas.width;
  const H = canvas.height;

  const game = {
    state: 'ready',
    level: 1,
    score: 0,
    destroyed: 0,
    lives: 3,
    spawnTimer: 0,
    fireTimer: 0,
    levelFlash: 0,
    elapsed: 0,
    lastTime: 0
  };

  const player = { x: W / 2, y: H - 47, speed: 310, invulnerable: 0 };
  const keys = new Set();
  const bullets = [];
  const meteors = [];
  const particles = [];
  let pointerFiring = false;

  const stars = Array.from({ length: 112 }, () => ({
    x: Math.random() * W,
    y: Math.random() * H,
    size: Math.random() * 1.5 + .35,
    depth: Math.random() * .8 + .2,
    phase: Math.random() * Math.PI * 2
  }));

  function setState(state) {
    game.state = state;
    overlay.classList.toggle('is-visible', state !== 'running');
    pauseButton.disabled = state === 'ready' || state === 'gameover';

    if (state === 'ready') {
      overlayKicker.textContent = 'LLAMADA DE AUXILIO RECIBIDA';
      overlayTitle.textContent = '¿Despegamos?';
      overlayCopy.textContent = 'Despeja el campo de asteroides y mantén tu nave a salvo.';
      launchLabel.textContent = 'INICIAR MISIÓN';
      overlayHint.textContent = 'PREPARA TU NAVE, PILOTO';
      pauseLabel.textContent = 'PAUSAR';
      pauseButton.setAttribute('aria-label', 'Pausar juego');
    } else if (state === 'paused') {
      overlayKicker.textContent = 'MISIÓN EN PAUSA';
      overlayTitle.textContent = 'Toma aire, piloto';
      overlayCopy.textContent = `Nivel ${game.level} · ${game.score.toString().padStart(6, '0')} puntos · ${game.lives} ${game.lives === 1 ? 'vida' : 'vidas'} restantes.`;
      launchLabel.textContent = 'CONTINUAR';
      overlayHint.textContent = 'PULSA ESC O P PARA REANUDAR';
      pauseLabel.textContent = 'SEGUIR';
      pauseButton.setAttribute('aria-label', 'Continuar juego');
    } else if (state === 'gameover') {
      overlayKicker.textContent = 'SEÑAL DE NAVE PERDIDA';
      overlayTitle.textContent = 'Fin de la misión';
      overlayCopy.textContent = `Destruiste ${game.destroyed} ${game.destroyed === 1 ? 'meteorito' : 'meteoritos'} y conseguiste ${game.score.toString().padStart(6, '0')} puntos.`;
      launchLabel.textContent = 'JUGAR DE NUEVO';
      overlayHint.textContent = 'EL ESPACIO SIEMPRE ESPERA';
      pauseLabel.textContent = 'PAUSAR';
      pauseButton.setAttribute('aria-label', 'Pausar juego');
    }
  }

  function updateHud() {
    document.querySelector('#level-value').textContent = String(game.level).padStart(2, '0');
    document.querySelector('#score-value').textContent = String(game.score).padStart(6, '0');
    document.querySelector('#destroyed-value').textContent = String(game.destroyed).padStart(2, '0');

    const progress = game.destroyed % 6;
    document.querySelector('#progress-count').textContent = String(progress);
    document.querySelector('#progress-fill').style.width = `${(progress / 6) * 100}%`;
    const progressBar = document.querySelector('#level-progress');
    progressBar.setAttribute('aria-valuenow', String(progress));
    progressBar.setAttribute('aria-valuetext', `${progress} de 6 meteoritos`);

    const lifeIcons = document.querySelectorAll('.life-icon');
    lifeIcons.forEach((icon, index) => icon.classList.toggle('is-lost', index >= game.lives));
    document.querySelector('#life-icons').setAttribute('aria-label', `${game.lives} ${game.lives === 1 ? 'vida' : 'vidas'}`);
    document.querySelector('#lives-caption').textContent = game.lives === 3 ? 'NAVE INTACTA' : game.lives > 0 ? 'NAVE DAÑADA' : 'NAVE PERDIDA';
  }

  function startGame() {
    game.level = 1;
    game.score = 0;
    game.destroyed = 0;
    game.lives = 3;
    game.spawnTimer = .55;
    game.fireTimer = 0;
    game.levelFlash = 0;
    game.elapsed = 0;
    player.x = W / 2;
    player.invulnerable = 0;
    bullets.length = 0;
    meteors.length = 0;
    particles.length = 0;
    keys.clear();
    pointerFiring = false;
    updateHud();
    setState('running');
  }

  function togglePause() {
    if (game.state === 'running') {
      keys.clear();
      pointerFiring = false;
      setState('paused');
    } else if (game.state === 'paused') {
      setState('running');
    }
  }

  function makeMeteor() {
    const radius = 15 + Math.random() * 14;
    const sides = 9 + Math.floor(Math.random() * 5);
    const points = Array.from({ length: sides }, () => .72 + Math.random() * .36);
    const palette = Math.random() < .5 ? ['#8a6477', '#d19784', '#4d4058'] : ['#738193', '#b0a292', '#41475b'];
    const levelSpeed = 82 + Math.min(game.level - 1, 12) * 11;

    meteors.push({
      x: radius + 8 + Math.random() * (W - radius * 2 - 16),
      y: -radius - 4,
      radius,
      points,
      speed: levelSpeed + Math.random() * 42,
      drift: (Math.random() - .5) * (18 + Math.min(game.level * 2, 34)),
      rotation: Math.random() * Math.PI * 2,
      spin: (Math.random() - .5) * 1.15,
      palette,
      craters: Array.from({ length: 3 }, () => ({
        x: (Math.random() - .5) * .9,
        y: (Math.random() - .5) * .9,
        r: .09 + Math.random() * .14
      }))
    });
  }

  function shoot() {
    if (game.state !== 'running' || game.fireTimer > 0) return;
    bullets.push({ x: player.x, y: player.y - 20, speed: 440, glow: Math.random() });
    game.fireTimer = .19;
  }

  function burst(x, y, color, amount = 16, power = 1) {
    for (let i = 0; i < amount; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = (35 + Math.random() * 180) * power;
      particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: .35 + Math.random() * .55,
        maxLife: .9,
        size: 1 + Math.random() * 3.2,
        color
      });
    }
  }

  function hitMeteor(index) {
    const meteor = meteors[index];
    burst(meteor.x, meteor.y, '#f0a88f', 17, .8);
    meteors.splice(index, 1);
    game.destroyed += 1;
    game.score += game.level * 100;

    if (game.destroyed % 6 === 0) {
      game.level += 1;
      game.levelFlash = 1.6;
      burst(player.x, player.y - 10, '#70e7e3', 24, .65);
    }
    updateHud();
  }

  function damagePlayer(meteorIndex) {
    if (player.invulnerable > 0) return;
    const meteor = meteors[meteorIndex];
    burst(meteor.x, meteor.y, '#e8948c', 14, .75);
    meteors.splice(meteorIndex, 1);
    burst(player.x, player.y, '#70e7e3', 20, .75);
    game.lives -= 1;
    player.invulnerable = 1.45;
    updateHud();

    if (game.lives <= 0) {
      setState('gameover');
    }
  }

  function update(dt) {
    game.elapsed += dt;
    for (const star of stars) {
      star.y += (9 + star.depth * 20) * dt;
      if (star.y > H) {
        star.y = -2;
        star.x = Math.random() * W;
      }
    }

    if (game.state !== 'running') {
      updateParticles(dt);
      return;
    }

    const left = keys.has('ArrowLeft') || keys.has('a') || keys.has('A');
    const right = keys.has('ArrowRight') || keys.has('d') || keys.has('D');
    if (left !== right) player.x += (left ? -1 : 1) * player.speed * dt;
    player.x = Math.max(25, Math.min(W - 25, player.x));
    player.invulnerable = Math.max(0, player.invulnerable - dt);
    game.fireTimer = Math.max(0, game.fireTimer - dt);

    if (keys.has(' ') || pointerFiring || keys.has('touch-fire')) shoot();

    game.spawnTimer -= dt;
    if (game.spawnTimer <= 0) {
      makeMeteor();
      const interval = Math.max(.43, 1.12 - (game.level - 1) * .065);
      game.spawnTimer = interval * (.72 + Math.random() * .56);
    }

    for (let i = bullets.length - 1; i >= 0; i -= 1) {
      bullets[i].y -= bullets[i].speed * dt;
      if (bullets[i].y < -12) bullets.splice(i, 1);
    }

    for (let i = meteors.length - 1; i >= 0; i -= 1) {
      const meteor = meteors[i];
      meteor.y += meteor.speed * dt;
      meteor.x += meteor.drift * dt;
      if (meteor.x < meteor.radius || meteor.x > W - meteor.radius) meteor.drift *= -1;
      meteor.rotation += meteor.spin * dt;

      let hit = false;
      for (let j = bullets.length - 1; j >= 0; j -= 1) {
        const bullet = bullets[j];
        const dx = bullet.x - meteor.x;
        const dy = bullet.y - meteor.y;
        if (dx * dx + dy * dy < (meteor.radius + 3) ** 2) {
          bullets.splice(j, 1);
          hitMeteor(i);
          hit = true;
          break;
        }
      }
      if (hit) continue;

      const playerDx = meteor.x - player.x;
      const playerDy = meteor.y - player.y;
      if (player.invulnerable <= 0 && playerDx * playerDx + playerDy * playerDy < (meteor.radius + 13) ** 2) {
        damagePlayer(i);
        if (game.state === 'gameover') break;
      } else if (meteor.y - meteor.radius > H + 8) {
        meteors.splice(i, 1);
      }
    }

    updateParticles(dt);
    game.levelFlash = Math.max(0, game.levelFlash - dt);
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const particle = particles[i];
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= Math.pow(.08, dt);
      particle.vy *= Math.pow(.08, dt);
      particle.life -= dt;
      if (particle.life <= 0) particles.splice(i, 1);
    }
  }

  function drawBackground() {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#071024');
    bg.addColorStop(.55, '#080d1b');
    bg.addColorStop(1, '#0a1020');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const nebula = ctx.createRadialGradient(186, 190, 8, 186, 190, 260);
    nebula.addColorStop(0, 'rgba(42, 78, 112, .18)');
    nebula.addColorStop(.6, 'rgba(41, 48, 91, .07)');
    nebula.addColorStop(1, 'rgba(10, 16, 32, 0)');
    ctx.fillStyle = nebula;
    ctx.fillRect(0, 0, W, H);

    for (const star of stars) {
      const twinkle = .42 + (Math.sin(game.elapsed * (1.2 + star.depth) + star.phase) + 1) * .22;
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = star.depth > 1.5 ? '#c8f7f3' : '#9cb8d6';
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.size * (star.depth > 1.5 ? 1.2 : 1), 0, Math.PI * 2);
      ctx.fill();
      if (star.depth > 1.5) {
        ctx.globalAlpha = twinkle * .3;
        ctx.fillRect(star.x - 4, star.y, 8, .5);
      }
    }
    ctx.globalAlpha = 1;

    ctx.strokeStyle = 'rgba(129, 164, 198, .035)';
    ctx.lineWidth = 1;
    for (let y = 42; y < H; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
  }

  function drawPlayer() {
    if (player.invulnerable > 0 && Math.floor(game.elapsed * 13) % 2 === 0) return;
    const x = player.x;
    const y = player.y;
    const flame = 11 + Math.sin(game.elapsed * 28) * 4;

    ctx.save();
    ctx.translate(x, y);
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(0, 4, 2, 0, 4, 36);
    glow.addColorStop(0, 'rgba(86, 224, 228, .18)');
    glow.addColorStop(1, 'rgba(86, 224, 228, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 4, 36, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f6b274';
    ctx.beginPath();
    ctx.moveTo(-6, 14);
    ctx.lineTo(0, 14 + flame);
    ctx.lineTo(6, 14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#71e7e2';
    ctx.beginPath();
    ctx.moveTo(-3, 14);
    ctx.lineTo(0, 14 + flame * .65);
    ctx.lineTo(3, 14);
    ctx.closePath();
    ctx.fill();

    ctx.globalCompositeOperation = 'source-over';
    const hull = ctx.createLinearGradient(-14, 0, 14, 0);
    hull.addColorStop(0, '#7693ba');
    hull.addColorStop(.5, '#e7f6f5');
    hull.addColorStop(1, '#68cbd0');
    ctx.fillStyle = hull;
    ctx.beginPath();
    ctx.moveTo(0, -21);
    ctx.lineTo(7, -7);
    ctx.lineTo(18, 10);
    ctx.lineTo(7, 7);
    ctx.lineTo(0, 15);
    ctx.lineTo(-7, 7);
    ctx.lineTo(-18, 10);
    ctx.lineTo(-7, -7);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(224,255,255,.75)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#23364d';
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(4, -2);
    ctx.lineTo(0, 3);
    ctx.lineTo(-4, -2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#92fff0';
    ctx.fillRect(-15, 8, 4, 2);
    ctx.fillRect(11, 8, 4, 2);
    ctx.restore();
  }

  function drawMeteor(meteor) {
    ctx.save();
    ctx.translate(meteor.x, meteor.y);
    ctx.rotate(meteor.rotation);

    const gradient = ctx.createLinearGradient(-meteor.radius, -meteor.radius, meteor.radius, meteor.radius);
    gradient.addColorStop(0, meteor.palette[1]);
    gradient.addColorStop(.48, meteor.palette[0]);
    gradient.addColorStop(1, meteor.palette[2]);
    ctx.beginPath();
    meteor.points.forEach((scale, index) => {
      const angle = (index / meteor.points.length) * Math.PI * 2;
      const px = Math.cos(angle) * meteor.radius * scale;
      const py = Math.sin(angle) * meteor.radius * scale;
      if (index === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.strokeStyle = 'rgba(227, 187, 165, .52)';
    ctx.lineWidth = 1.15;
    ctx.stroke();

    for (const crater of meteor.craters) {
      ctx.beginPath();
      ctx.ellipse(crater.x * meteor.radius, crater.y * meteor.radius, crater.r * meteor.radius, crater.r * meteor.radius * .72, .3, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(23, 26, 42, .23)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(242, 198, 168, .12)';
      ctx.lineWidth = .8;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBullets() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const bullet of bullets) {
      const gradient = ctx.createLinearGradient(bullet.x, bullet.y - 13, bullet.x, bullet.y + 5);
      gradient.addColorStop(0, 'rgba(114, 250, 242, 0)');
      gradient.addColorStop(.5, '#aafff6');
      gradient.addColorStop(1, '#60dce6');
      ctx.fillStyle = gradient;
      ctx.shadowBlur = 12;
      ctx.shadowColor = '#69e9e5';
      ctx.fillRect(bullet.x - 2, bullet.y - 12, 4, 17);
    }
    ctx.restore();
  }

  function drawParticles() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const particle of particles) {
      ctx.globalAlpha = Math.min(1, particle.life / .35);
      ctx.fillStyle = particle.color;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function drawLevelFlash() {
    if (game.levelFlash <= 0) return;
    const alpha = Math.min(1, game.levelFlash * 2);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.font = '500 11px "DM Mono", monospace';
    ctx.fillStyle = '#76f1e7';
    ctx.shadowBlur = 18;
    ctx.shadowColor = '#3fe3dc';
    ctx.fillText(`✦  NIVEL ${String(game.level).padStart(2, '0')}  ✦`, W / 2, 65);
    ctx.restore();
  }

  function render() {
    drawBackground();
    for (const meteor of meteors) drawMeteor(meteor);
    drawBullets();
    drawParticles();
    drawPlayer();
    drawLevelFlash();
  }

  function loop(time) {
    const dt = game.lastTime ? Math.min((time - game.lastTime) / 1000, .033) : 0;
    game.lastTime = time;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  launchButton.addEventListener('click', () => {
    if (game.state === 'paused') setState('running');
    else startGame();
  });

  pauseButton.addEventListener('click', togglePause);

  window.addEventListener('keydown', (event) => {
    const key = event.key;
    if (key === 'ArrowLeft' || key === 'ArrowRight' || key === ' ' || key === 'Spacebar') event.preventDefault();

    if (key === 'Escape' || key.toLowerCase() === 'p') {
      if (game.state === 'running' || game.state === 'paused') togglePause();
      return;
    }
    if (key === 'Enter' && (game.state === 'ready' || game.state === 'gameover' || game.state === 'paused')) {
      if (game.state === 'paused') setState('running');
      else startGame();
      return;
    }
    if (key === ' ' || key === 'Spacebar') {
      if (game.state === 'ready' || game.state === 'gameover') startGame();
      keys.add(' ');
      shoot();
    } else {
      keys.add(key);
    }
  });

  window.addEventListener('keyup', (event) => keys.delete(event.key));
  window.addEventListener('blur', () => {
    keys.clear();
    pointerFiring = false;
  });

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== undefined && event.button !== 0) return;
    if (game.state === 'ready' || game.state === 'gameover') startGame();
    if (game.state !== 'running') return;
    pointerFiring = true;
    shoot();
    canvas.setPointerCapture?.(event.pointerId);
  });
  window.addEventListener('pointerup', () => { pointerFiring = false; });
  window.addEventListener('pointercancel', () => { pointerFiring = false; });

  document.querySelectorAll('.touch-button').forEach((button) => {
    const control = button.dataset.control;
    const release = () => {
      button.classList.remove('is-pressed');
      if (control === 'left') keys.delete('ArrowLeft');
      if (control === 'right') keys.delete('ArrowRight');
      if (control === 'fire') {
        keys.delete('touch-fire');
        pointerFiring = false;
      }
    };

    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      if (game.state === 'ready' || game.state === 'gameover') startGame();
      if (game.state !== 'running') return;
      button.classList.add('is-pressed');
      if (control === 'left') keys.add('ArrowLeft');
      if (control === 'right') keys.add('ArrowRight');
      if (control === 'fire') {
        keys.add('touch-fire');
        pointerFiring = true;
        shoot();
      }
      button.setPointerCapture?.(event.pointerId);
    });
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
  });

  updateHud();
  setState('ready');
  requestAnimationFrame(loop);
})();
