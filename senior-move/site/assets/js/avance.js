/* Avance immédiate : simulateur, parcours en 5 étapes, liste à cocher */
(() => {
  const d = document;
  const $ = (s, c = d) => c.querySelector(s);
  const $$ = (s, c = d) => [...c.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const seen = (el, fn, margin = '0px 0px -12% 0px') => {
    if (!('IntersectionObserver' in window)) return fn();
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) { io.disconnect(); fn(); }
    }, { rootMargin: margin, threshold: 0.01 });
    io.observe(el);
  };

  /* ---------- Simulateur ---------- */
  const sim = $('[data-sim]');
  if (sim) {
    const SIZE = 3;
    const rolls = {};
    /* Un tambour de 0 à 9 par chiffre, façon tableau d'affichage */
    $$('[data-roll]', sim).forEach((el) => {
      el.textContent = '';
      const cells = [];
      for (let i = 0; i < SIZE; i++) {
        const cell = d.createElement('span');
        cell.className = 'dg is-off';
        const strip = d.createElement('span');
        strip.className = 'dg__s';
        strip.style.setProperty('--k', SIZE - 1 - i);
        for (let n = 0; n < 10; n++) { const b = d.createElement('i'); b.textContent = n; strip.append(b); }
        cell.append(strip);
        el.append(cell);
        cells.push(cell);
      }
      cells[SIZE - 1].classList.remove('is-off');
      rolls[el.dataset.roll] = { el, cells };
    });
    const roll = (key, value) => {
      const r = rolls[key];
      if (!r) return;
      const txt = String(value).padStart(SIZE, ' ');
      r.cells.forEach((cell, i) => {
        const ch = txt[i];
        cell.classList.toggle('is-off', ch === ' ');
        cell.dataset.d = ch.trim();
        cell.firstChild.style.transform = `translateY(-${(ch === ' ' ? 0 : Number(ch)) * 10}%)`;
      });
      r.el.dataset.value = value;
    };

    const ring = $('.sb__ring', sim);
    const split = () => {
      ring.classList.remove('is-go');
      void ring.offsetWidth;
      ring.classList.add('is-go');
    };
    const txt = (sel, v) => { const n = $(sel, sim); if (n && n.textContent !== v) n.textContent = v; };
    const show = (input, announce) => {
      const o = input.dataset;
      roll('total', o.total); roll('urssaf', o.urssaf); roll('you', o.you);
      $$('[data-sim-sr]', sim).forEach((n) => { n.textContent = `${o[n.dataset.simSr]} €`; });
      txt('[data-sim-kind]', o.kind);
      txt('[data-sim-sessions]', o.sessions);
      txt('[data-sim-line]', o.line);
      sim.dataset.offer = input.value;
      if (announce) { txt('[data-sim-say]', o.say); split(); }
    };
    const inputs = $$('input[name="offre"]', sim);
    inputs.forEach((i) => i.addEventListener('change', () => i.checked && show(i, true)));
    const start = () => { show(inputs.find((i) => i.checked) || inputs[0], false); split(); };
    /* Les chiffres partent de zéro quand le tableau entre dans l'écran */
    if (calm) start(); else seen($('.sb', sim), () => setTimeout(start, 250));
  }

  /* ---------- Parcours : chaque étape s'allume au passage de la balle ---------- */
  const lap = $('[data-lap]');
  if (lap) {
    const steps = $$('.stp', lap);
    const at = Number(lap.dataset.scrubStart || 0.6);
    let wait = false;
    const mark = () => {
      wait = false;
      const line = innerHeight * at;
      steps.forEach((s) => {
        const r = $('.stp__n', s).getBoundingClientRect();
        s.classList.toggle('is-done', calm || r.top + r.height * 0.5 <= line);
      });
    };
    const ask = () => { if (!wait) { wait = true; requestAnimationFrame(mark); } };
    addEventListener('scroll', ask, { passive: true });
    addEventListener('resize', ask);
    mark();
  }

  /* ---------- Conditions : la liste à cocher ---------- */
  $$('[data-chk]').forEach((box) => {
    const inputs = $$('input[type="checkbox"]', box);
    const n = $('[data-chk-n]', box);
    const bars = $$('.chk__bar i', box);
    const wait = $('[data-chk-wait]', box);
    const done = $('[data-chk-done]', box);
    const sync = () => {
      const k = inputs.filter((i) => i.checked).length;
      n.textContent = k;
      bars.forEach((b, i) => b.classList.toggle('is-on', i < k));
      const full = k === inputs.length;
      box.classList.toggle('is-full', full);
      wait.hidden = full;
      done.hidden = !full;
    };
    inputs.forEach((i) => i.addEventListener('change', sync));
    sync();
  });
})();
