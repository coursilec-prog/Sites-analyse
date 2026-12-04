/* Avance immédiate : simulateur, parcours en 5 étapes, liste à cocher, questions
   Tout le mouvement lié au défilement passe par le moteur commun (window.SM) : aucun écouteur de défilement ici */
(() => {
  const d = document;
  const $ = (s, c = d) => c.querySelector(s);
  const $$ = (s, c = d) => [...c.querySelectorAll(s)];
  const SM = window.SM || {};
  const calm = SM.calm !== undefined ? SM.calm : matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Simulateur : tambours de chiffres, anneau et moitiés qui se fendent ---------- */
  const sim = $('[data-sim]');
  if (sim) {
    const SIZE = 3;
    const board = $('.sb', sim);
    const rolls = {};
    /* Un tambour par chiffre : une case vide puis 0 à 9. Seule la variable --d change, le CSS fait rouler */
    $$('[data-roll]', sim).forEach((el) => {
      el.textContent = '';
      const strips = [];
      for (let i = 0; i < SIZE; i++) {
        const cell = d.createElement('span');
        cell.className = 'dg';
        const strip = d.createElement('span');
        strip.className = 'dg__s';
        strip.style.setProperty('--k', i);
        for (let n = -1; n < 10; n++) { const b = d.createElement('i'); b.textContent = n < 0 ? '' : n; strip.append(b); }
        cell.append(strip);
        el.append(cell);
        strips.push(strip);
      }
      el.classList.add('is-built');
      rolls[el.dataset.roll] = { amt: el.closest('.amt'), strips };
    });
    const roll = (key, value) => {
      const r = rolls[key];
      if (!r) return;
      const s = String(value);
      r.amt.style.setProperty('--n', s.length);
      r.strips.forEach((strip, i) => strip.style.setProperty('--d', i < s.length ? Number(s[i]) + 1 : 0));
    };
    const txt = (sel, v) => { const n = $(sel, sim); if (n && n.textContent !== v) n.textContent = v; };
    const hit = () => {
      board.classList.remove('is-hit');
      void board.offsetWidth;
      board.classList.add('is-hit');
    };
    const show = (input, live) => {
      const o = input.dataset;
      roll('total', o.total); roll('urssaf', o.urssaf); roll('you', o.you);
      $$('[data-sim-sr]', sim).forEach((n) => { n.textContent = `${o[n.dataset.simSr]} €`; });
      txt('[data-sim-kind]', o.kind);
      txt('[data-sim-sessions]', o.sessions);
      txt('[data-sim-line]', o.line);
      sim.dataset.offer = input.value;
      if (live) {
        board.style.setProperty('--w0', '0s');
        txt('[data-sim-say]', o.say);
        if (!calm) hit();
      }
    };
    const inputs = $$('input[name="offre"]', sim);
    inputs.forEach((i) => i.addEventListener('change', () => i.checked && show(i, true)));
    /* À l'entrée dans l'écran, les chiffres attendent que le tableau se soit fendu */
    board.style.setProperty('--w0', '.4s');
    show(inputs.find((i) => i.checked) || inputs[0], false);
  }

  /* ---------- Parcours : chaque étape s'allume au passage du coureur ----------
     La position vient de --p, écrite et lissée par le moteur (data-scrub) : on ne lit aucune mise en page par image */
  const lap = $('[data-lap]');
  if (lap) {
    const steps = $$('.stp', lap);
    const light = (p) => steps.forEach((s, i) => s.classList.toggle('is-done', p >= marks[i]));
    let marks = steps.map(() => 2);
    if (calm || !SM.onFrame) steps.forEach((s) => s.classList.add('is-done'));
    else {
      const measure = () => {
        const box = lap.getBoundingClientRect();
        const h = Math.max(1, box.height - 16);
        marks = steps.map((s) => {
          const n = $('.stp__n', s).getBoundingClientRect();
          return (n.top + n.height / 2 - box.top) / h - 0.012;
        });
        last = -1;
        SM.wake();
      };
      let last = -1;
      SM.onFrame(() => {
        const p = parseFloat(lap.style.getPropertyValue('--p')) || 0;
        if (p === last) return;
        last = p;
        light(p);
      });
      if ('ResizeObserver' in window) new ResizeObserver(measure).observe(lap); else measure();
    }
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
      n.style.setProperty('--d', k);
      bars.forEach((b, i) => b.classList.toggle('is-on', i < k));
      const full = k === inputs.length;
      box.classList.toggle('is-full', full);
      wait.hidden = full;
      done.hidden = !full;
    };
    inputs.forEach((i) => i.addEventListener('change', sync));
    sync();
  });

  /* ---------- Questions : la réponse se déroule, tout ce qui suit glisse avec elle (transform et clip-path seulement) ---------- */
  const list = $('[data-qa]');
  if (list && !calm && 'animate' in Element.prototype) {
    const sec = list.closest('section');
    const ease = 'cubic-bezier(.16, 1, .3, 1)';
    const movers = (det) => {
      const out = [];
      for (let el = det.nextElementSibling; el; el = el.nextElementSibling) out.push(el);
      for (let el = sec.nextElementSibling; el; el = el.nextElementSibling) out.push(el);
      const foot = $('footer.foot');
      if (foot) out.push(foot);
      return out;
    };
    const tops = (els) => els.map((el) => el.getBoundingClientRect().top);
    const busy = new WeakMap();
    list.addEventListener('click', (e) => {
      const sum = e.target.closest('summary');
      if (!sum) return;
      const det = sum.parentElement;
      const ans = $('.faq__a', det);
      e.preventDefault();
      if (busy.has(det)) { busy.get(det)(); return; }
      const els = movers(det);
      const before = tops(els);
      if (!det.open) {
        /* ouverture : la mise en page change tout de suite, les suivants partent de leur ancienne place */
        det.open = true;
        const after = tops(els);
        els.forEach((el, i) => {
          const dy = before[i] - after[i];
          if (Math.abs(dy) > 1) el.animate([{ transform: `translate3d(0, ${dy}px, 0)` }, { transform: 'none' }], { duration: 520, easing: ease });
        });
        ans.animate([{ clipPath: 'inset(0 0 100% 0)', opacity: 0.4 }, { clipPath: 'inset(0 0 0 0)', opacity: 1 }], { duration: 520, easing: ease });
        return;
      }
      /* fermeture : on mesure la place d'arrivée, on y glisse, puis seulement la mise en page change */
      det.open = false;
      const after = tops(els);
      det.open = true;
      det.classList.add('is-closing');
      const opt = { duration: 380, easing: 'cubic-bezier(.3, 0, .2, 1)', fill: 'forwards' };
      const anims = els.map((el, i) => el.animate([{ transform: 'none' }, { transform: `translate3d(0, ${after[i] - before[i]}px, 0)` }], opt));
      anims.push(ans.animate([{ clipPath: 'inset(0 0 0 0)', opacity: 1 }, { clipPath: 'inset(0 0 100% 0)', opacity: 0.4 }], opt));
      let done = false;
      const end = () => {
        if (done) return;
        done = true;
        busy.delete(det);
        det.open = false;
        det.classList.remove('is-closing');
        anims.forEach((a) => a.cancel());
      };
      busy.set(det, end);
      anims[anims.length - 1].finished.then(end, end);
    });
  }
})();
