/* ==========================================================================
   MINI GAMES REGISTRY & ARCADE HOST
   Add converted p5.js mini-games to MINI_GAMES or via MiniGamesManager.register()
   ========================================================================== */
const MINI_GAMES = [
  // Future mini-games will be registered here, for example:
  // {
  //   id: 'balloon-pop',
  //   title: 'Balloon Pop',
  //   icon: '🎈',
  //   tag: 'Letters & Words',
  //   description: 'Type the letters before the balloons float away!',
  //   mount(stageEl, api) { ... },
  //   unmount() { ... },
  //   onKeyDown(e) { ... },
  //   onKeyUp(e) { ... }
  // }
];

const MiniGamesManager = (() => {
  let activeGame = null;
  let activeCleanup = null;

  function register(gameDefinition) {
    if (!gameDefinition || !gameDefinition.id) return;
    const existingIdx = MINI_GAMES.findIndex(g => g.id === gameDefinition.id);
    if (existingIdx >= 0) {
      MINI_GAMES[existingIdx] = gameDefinition;
    } else {
      MINI_GAMES.push(gameDefinition);
    }
    if (document.getElementById('screen-minigames')?.classList.contains('active')) {
      renderHub();
    }
  }

  function openHub() {
    exitActiveGame(false);
    renderHub();
    if (typeof showScreen === 'function') {
      showScreen('screen-minigames');
    }
  }

  function renderHub() {
    const grid = document.getElementById('minigames-grid');
    if (!grid) return;
    grid.innerHTML = '';

    if (MINI_GAMES.length === 0) {
      grid.innerHTML = `
        <div class="minigames-empty-state">
          <div class="minigames-empty-icon">🕹️</div>
          <h3>Mini Games Arcade Ready!</h3>
          <p>New fun typing games will appear right here as we add them. Check back soon!</p>
        </div>
      `;
      return;
    }

    MINI_GAMES.forEach(game => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'minigame-card';
      card.innerHTML = `
        <span class="minigame-card-icon">${game.icon || '🎮'}</span>
        <span class="minigame-card-title">${escapeText(game.title)}</span>
        <span class="minigame-card-desc">${escapeText(game.description || '')}</span>
        ${game.tag ? `<span class="minigame-card-tag">${escapeText(game.tag)}</span>` : ''}
      `;
      card.addEventListener('click', () => launchGame(game.id));
      grid.appendChild(card);
    });
  }

  function launchGame(gameId) {
    const game = MINI_GAMES.find(g => g.id === gameId);
    if (!game) return;

    exitActiveGame(false);
    activeGame = game;

    const titleBadge = document.getElementById('minigame-title-badge');
    const hudStats = document.getElementById('minigame-hud-stats');
    const stageEl = document.getElementById('minigame-stage');

    if (titleBadge) titleBadge.textContent = `${game.icon || '🎮'} ${game.title}`;
    if (hudStats) hudStats.innerHTML = '';
    if (stageEl) stageEl.innerHTML = '';

    if (typeof showScreen === 'function') {
      showScreen('screen-minigame-play');
    }

    const api = {
      setStats(statsArray) {
        if (!hudStats) return;
        hudStats.innerHTML = statsArray
          .map(s => `
            <div class="stat-box">
              <span class="stat-label">${escapeText(s.label)}</span>
              <span class="stat-value">${escapeText(s.value)}</span>
            </div>
          `)
          .join('');
      },
      playCorrectTone() {
        if (typeof playCorrectTone === 'function') playCorrectTone();
      },
      speak(text) {
        if (typeof speakText === 'function') speakText(text);
      },
      exitToHub() {
        openHub();
      }
    };

    if (typeof game.mount === 'function') {
      const cleanup = game.mount(stageEl, api);
      if (typeof cleanup === 'function') {
        activeCleanup = cleanup;
      }
    }
  }

  function exitActiveGame(navigateToHub = true) {
    if (typeof activeCleanup === 'function') {
      try { activeCleanup(); } catch (_) {}
      activeCleanup = null;
    }
    if (activeGame && typeof activeGame.unmount === 'function') {
      try { activeGame.unmount(); } catch (_) {}
    }
    activeGame = null;

    const stageEl = document.getElementById('minigame-stage');
    if (stageEl) stageEl.innerHTML = '';

    if (navigateToHub) {
      openHub();
    }
  }

  function handleKeyDown(e) {
    if (!activeGame) return;
    if (!document.getElementById('screen-minigame-play')?.classList.contains('active')) return;
    if (typeof activeGame.onKeyDown === 'function') {
      activeGame.onKeyDown(e);
    }
  }

  function handleKeyUp(e) {
    if (!activeGame) return;
    if (!document.getElementById('screen-minigame-play')?.classList.contains('active')) return;
    if (typeof activeGame.onKeyUp === 'function') {
      activeGame.onKeyUp(e);
    }
  }

  function escapeText(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('btn-minigames-back')?.addEventListener('click', () => {
      exitActiveGame(false);
      if (typeof showScreen === 'function') showScreen('screen-welcome');
    });

    document.getElementById('btn-minigame-exit')?.addEventListener('click', () => {
      exitActiveGame(true);
    });

    document.getElementById('btn-minigame-restart')?.addEventListener('click', () => {
      if (activeGame) {
        launchGame(activeGame.id);
      }
    });

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
  });

  return {
    register,
    openHub,
    renderHub,
    launchGame,
    exitActiveGame
  };
})();

window.MiniGamesManager = MiniGamesManager;
