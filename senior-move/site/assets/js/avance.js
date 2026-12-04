/* Avance immédiate : simulateur, parcours en 5 étapes, liste à cocher, questions
   Tout le mouvement lié au défilement passe par le moteur commun (window.SM) : aucun écouteur de défilement ici */
(() => {
  const d = document;
  const $ = (s, c = d) => c.querySelector(s);
  const $$ = (s, c = d) => [...c.querySelectorAll(s)];
  const SM = window.SM || {};
  const calm = SM.calm !== undefined ? SM.calm : matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Simulateur : tableau à volets, anneau et moitiés qui se fendent ----------
     Les montants justes sont affichés dès le départ. Au changement d'offre, tous les volets se ferment ensemble,
     la valeur change pendant qu'ils sont de profil, puis ils se rouvrent : aucun montant faux n'est lisible */
  const sim = $('[data-sim]');
  if (sim) {
    const SIZE = 3;
    const board = $('.sb', sim);
    const P = 'perspective(5em) ';
    const flaps = {};
    $$('[data-roll]', sim).forEach((el) => {
      const now = el.textContent.trim();
      el.textContent = '';
      const faces = [];
      for (let i = 0; i < SIZE; i++) {
        const cell = d.createElement('span');
        cell.className = 'dg';
        const face = d.createElement('i');
        face.className = 'dg__f';
        cell.append(face);
        el.append(cell);
        faces.push(face);
      }
      flaps[el.dataset.roll] = { amt: el.closest('.amt'), faces, now: '', next: now, out: null, ins: [] };
    });
    const put = (r) => {
      r.now = r.next;
      r.amt.style.setProperty('--n', r.now.length);
      r.faces.forEach((f, i) => { f.textContent = r.now[i] || ''; });
    };
    const flip = (key, value, live, then) => {
      const r = flaps[key];
      if (!r) return;
      r.next = String(value);
      if (then) r.then = then;
      const end = () => { put(r); if (r.then) { r.then(); r.then = null; } };
      if (!live || calm || !r.faces[0].animate) { end(); return; }
      if (r.out) return;
      if (r.next === r.now) { end(); return; }
      r.ins.forEach((a) => a.cancel());
      r.out = r.faces.map((f) => f.animate([{ transform: `${P}rotateX(0deg)` }, { transform: `${P}rotateX(-90deg)` }], { duration: 150, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'forwards' }));
      r.out[0].onfinish = () => {
        end();
        r.out.forEach((a) => a.cancel());
        r.out = null;
        r.ins = r.faces.map((f) => f.animate([{ transform: `${P}rotateX(90deg)` }, { transform: `${P}rotateX(0deg)` }], { duration: 460, easing: 'cubic-bezier(.3, 1.3, .4, 1)' }));
      };
    };
    const txt = (sel, v) => { const n = $(sel, sim); if (n && n.textContent !== v) n.textContent = v; };
    const again = (cls) => {
      board.classList.remove(cls);
      void board.offsetWidth;
      board.classList.add(cls);
    };
    const show = (input, live) => {
      const o = input.dataset;
      /* Les libellés changent au même instant que les chiffres, quand les volets sont de profil */
      const words = () => {
        txt('[data-sim-kind]', o.kind);
        txt('[data-sim-sessions]', o.sessions);
        txt('[data-sim-line]', o.line);
        if (live && !calm) again('is-swap');
      };
      flip('total', o.total, live, words); flip('urssaf', o.urssaf, live); flip('you', o.you, live);
      $$('[data-sim-sr]', sim).forEach((n) => { n.textContent = `${o[n.dataset.simSr]} €`; });
      sim.dataset.offer = input.value;
      if (live) {
        txt('[data-sim-say]', o.say);
        if (!calm) again('is-hit');
      }
    };
    const inputs = $$('input[name="offre"]', sim);
    inputs.forEach((i) => i.addEventListener('change', () => i.checked && show(i, true)));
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
