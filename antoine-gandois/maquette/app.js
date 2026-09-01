/* ANTOINE GANDOIS — maquette refonte : interactions */

// Preloader
window.addEventListener('load', () => {
  setTimeout(() => document.querySelector('.preloader').classList.add('done'), 1000);
});

// Scroll progress + header shadow
const progress = document.querySelector('.scroll-progress');
const header = document.querySelector('.header');
window.addEventListener('scroll', () => {
  const h = document.documentElement;
  const pct = h.scrollTop / (h.scrollHeight - h.clientHeight) * 100;
  progress.style.width = pct + '%';
  header.classList.toggle('scrolled', h.scrollTop > 10);
}, { passive: true });

// Mobile menu
const burger = document.querySelector('.burger');
const mmenu = document.querySelector('.mmenu');
burger.addEventListener('click', () => {
  const open = mmenu.classList.toggle('open');
  burger.classList.toggle('open', open);
  mmenu.setAttribute('aria-hidden', String(!open));
  document.body.style.overflow = open ? 'hidden' : '';
});
mmenu.querySelectorAll('a').forEach(a => a.addEventListener('click', () => {
  mmenu.classList.remove('open');
  burger.classList.remove('open');
  document.body.style.overflow = '';
}));

// Reveal on scroll
const io = new IntersectionObserver(entries => {
  entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
}, { threshold: 0.14 });
document.querySelectorAll('.reveal').forEach(el => io.observe(el));

// Counters
const cio = new IntersectionObserver(entries => {
  entries.forEach(e => {
    if (!e.isIntersecting) return;
    const el = e.target, to = +el.dataset.to, t0 = performance.now();
    const tick = now => {
      const p = Math.min((now - t0) / 1400, 1);
      el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    cio.unobserve(el);
  });
}, { threshold: 0.6 });
document.querySelectorAll('.count').forEach(el => cio.observe(el));

// Témoignages : carrousel auto + dots
const quotes = [...document.querySelectorAll('.quote')];
const dots = [...document.querySelectorAll('.qd')];
let qi = 0, qTimer;
function showQuote(i) {
  qi = i;
  quotes.forEach((q, k) => q.classList.toggle('active', k === i));
  dots.forEach((d, k) => d.classList.toggle('active', k === i));
}
function autoQuote() { qTimer = setInterval(() => showQuote((qi + 1) % quotes.length), 5000); }
dots.forEach((d, k) => d.addEventListener('click', () => { clearInterval(qTimer); showQuote(k); autoQuote(); }));
autoQuote();
