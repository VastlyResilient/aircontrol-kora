// Air Control Mechanical (version B): Kora's motion system on every width.
// Scroll effects read the sticky refs the way Framer's scroll-target transforms do: p = clamp((k*vh - ref.top) / ref.height).
// The loop only runs while something moves (scroll, spring settling, resize), so the page draws ~0 frames at rest.
// Every animation runs for everyone, including Reduce Motion; a persistent "Motion: off" switch in the footer is the explicit opt-out.
(() => {
  const d = document, B = d.body, $ = s => d.querySelector(s), $$ = s => [...d.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const circInOut = t => t < .5 ? (1 - Math.sqrt(1 - 4 * t * t)) / 2 : (Math.sqrt(1 - Math.pow(-2 * t + 2, 2)) + 1) / 2;
  const phone = () => innerWidth < 810;
  let still = false; try { still = localStorage.getItem('acm-motion') === 'off'; } catch (e) {}
  if (still) B.classList.add('still');
  const spring = 'cubic-bezier(.3,1.35,.5,1)';

  // ---------- appear helpers (WAAPI, so Chrome can't drop them like class transitions) ----------
  const appear = (el, delay = 0, kind = 'pop') => {
    if (still) { el.style.opacity = 1; return; }
    const fr = kind === 'word' ? [{ opacity: 0, filter: 'blur(5px)', transform: 'scale(.9) translateY(2px)' }, { opacity: 1, filter: 'blur(0)', transform: 'none' }]
      : kind === 'line' ? [{ opacity: 0, filter: 'blur(5px)', transform: 'scale(.95) translateY(2px)' }, { opacity: 1, filter: 'blur(0)', transform: 'none' }]
      : kind === 'tilt' ? [{ opacity: 0, transform: 'translate(30px,30px) rotate(-5deg) scale(.8)' }, { opacity: 1, transform: 'none' }]
      : [{ opacity: 0, transform: 'scale(.9) translateY(10px)' }, { opacity: 1, transform: 'none' }];
    el.style.transformOrigin = kind === 'word' || kind === 'line' ? '0 50%' : '50% 50%';
    const a = el.animate(fr, { duration: kind === 'word' ? 660 : kind === 'line' ? 860 : 520, delay: delay * 1000, easing: spring, fill: 'both' });
    a.finished.then(() => { el.style.opacity = 1; a.cancel(); }).catch(() => { el.style.opacity = 1; });
  };

  // split words
  $$('[data-split]').forEach(el => {
    const words = el.textContent.trim().split(/\s+/);
    el.innerHTML = words.map((w, i) => `<span class="w">${w}</span>${i < words.length - 1 ? ' ' : ''}`).join('');
  });

  // ---------- intro: tiny photo card zooms into the 20px-inset hero (0.75s, ease .87,0,.13,1) ----------
  const frame = $('.intro-frame');
  const start = () => {
    if (frame && !still) {
      const ease = 'cubic-bezier(.87,0,.13,1)', o = { duration: 750, delay: 300, easing: ease, fill: 'both' };
      const img = $('.intro-img'), dk = $('.intro-dark');
      const anims = [frame.animate([{ width: '50%', height: '50%', transform: 'scale(.3)' }, { width: '100%', height: '100%', transform: 'none' }], o),
        img.animate([{ width: '300%', height: '300%' }, { width: '100%', height: '100%' }], o), dk.animate([{ opacity: 0 }, { opacity: 1 }], o)];
      Promise.all(anims.map(a => a.finished)).then(() => { B.classList.add('ready'); anims.forEach(a => a.cancel()); }).catch(() => B.classList.add('ready'));
    } else B.classList.add('ready');
    // hero copy: words from .65s (per word .02), lines, then buttons/cards (Kora's order, delays capped at ~1.3s)
    $$('.hero h1 .w').forEach((w, i) => appear(w, .65 + i * .02, 'word'));
    $$('.hero [data-line]').forEach((l, i) => appear(l, .85 + i * .1, 'line'));
    $$('.hero .ap').forEach((el, i) => appear(el, 1.05 + i * .05));
    if (!frame) $$('.phead .ap, .phero .ap').forEach((el, i) => appear(el, .05 + i * .07));
    $$('.nav, .acts').forEach(el => el.style.opacity = 1);
  };
  Promise.race([d.fonts ? d.fonts.ready : Promise.resolve(), new Promise(r => setTimeout(r, 700))]).then(() => requestAnimationFrame(start));

  // ---------- in-view family ----------
  const io = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; io.unobserve(e.target); appear(e.target, +(e.target.dataset.d || 0), e.target.dataset.k || 'pop'); }), { threshold: .01, rootMargin: '0px 0px -4% 0px' });
  $$('.iv').forEach(el => io.observe(el));

  // ---------- scroll engine ----------
  const hero = $('.hero'), inside = $('.inside'), problem = $('.problem'), words = $$('.statement .w');
  const head = $('#cmpHead'), w1 = $('#w1'), w2 = $('#w2'), cards = $('#cmpCards'), comp = $('#comp'), trig1 = $('#trig1'), trig2 = $('#trig2');
  const simg = $('.scard .right .im'), footer = $('footer.foot'), circle = $('.circle'), fcard = $('.fcard'), swallow = $('[data-swallow]');
  const cssPar = CSS.supports && CSS.supports('animation-timeline: scroll()');
  if (cssPar && inside) inside.classList.add('cssPar');
  let hs = { p: 0, v: 0, t: 0 }, running = false, lastT = 0, idleAt = 0;
  if (head) new IntersectionObserver(es => es.forEach(e => { hs.t = e.intersectionRatio >= .99 ? 1 : (e.isIntersecting ? hs.t : 0); kick(); }), { threshold: [0, .99] }).observe(head.parentElement);

  function draw(now) {
    const dt = Math.min(.05, (now - lastT) / 1000 || .016); lastT = now;
    const vh = innerHeight, y = scrollY, ph = phone(); let moving = false;
    if (hero && problem) {
      const it = problem.getBoundingClientRect().top, hp = still ? 0 : clamp((.5 * vh - it) / vh);
      hero.style.transform = `scale(${1 + (ph ? .2 : .8) * hp})`;
      if (!cssPar && inside) inside.style.transform = still ? '' : `translateY(${-(ph ? .75 : 1.75) * Math.min(y, vh * 3)}px)`;
      B.classList.toggle('blur-on', it <= .5 * vh);
      const pTop = hero.offsetHeight, st = ph ? pTop : pTop - .5 * vh, P = still ? 1 : clamp((y - st) / problem.offsetHeight), n = words.length, T = .558 + .36;
      words.forEach((w, i) => { const t = circInOut(clamp((P * T - i * .558 / Math.max(1, n - 1)) / .36));
        w.style.opacity = t; w.style.filter = t > .99 ? 'none' : `blur(${5 - 5 * t}px)`; w.style.transform = `scale(${.9 + .1 * t}) translateY(${2 * t}px)`; });
    }
    if (head) {
      if (still) hs.p = hs.t; else { const a = -358 * (hs.p - hs.t) - 100 * hs.v; hs.v += a * dt; hs.p += hs.v * dt; }
      if (Math.abs(hs.p - hs.t) > .001 || Math.abs(hs.v) > .001) moving = true;
      const q = clamp(hs.p, 0, 1.2);
      head.style.opacity = clamp(q); head.style.transform = `translateY(${-300 * (1 - q)}px) scale(${1.1 - .1 * q})`;
      const p1 = still ? 1 : clamp((vh - trig1.getBoundingClientRect().top) / vh), X = ph ? 700 : 2000;
      w1.style.transform = `perspective(1200px) translateX(${-X * p1}px) scale(${1 + .5 * p1}) rotateY(${-60 * p1}deg)`;
      w2.style.transform = `perspective(1200px) translateX(${X * p1}px) scale(${1 + .5 * p1}) rotateY(${60 * p1}deg)`;
      w1.style.opacity = w2.style.opacity = clamp(1 - p1 / .2);
      cards.style.opacity = p1; cards.style.transform = `scale(${.7 + .3 * p1})`;
      comp.classList.toggle('show', still || trig2.getBoundingClientRect().top <= .5 * vh);
    }
    if (simg) { const r = simg.parentElement.getBoundingClientRect(), p = still ? 1 : clamp((vh - r.top) / (vh * .9));
      simg.style.transform = `translate(${30 - 30 * p}px,${30 - 30 * p}px) rotate(${-5 + 5 * p}deg) scale(${1.3 - .3 * p})`; }
    if (footer && circle) { const fr = footer.getBoundingClientRect(), fp = still ? 1 : clamp((vh - fr.top) / fr.height);
      circle.style.transform = `scale(${1 + 9 * fp})`; fcard.style.transform = `scale(${.85 + .15 * fp})`;
      if (swallow) { swallow.style.transform = fp > 0 ? `translateY(${(ph ? 160 : 500) * fp}px) scale(${1 - .2 * fp})` : ''; swallow.style.opacity = clamp(1 - (fp - .3) / .25); swallow.classList.toggle('flooded', fp > .3); } }
    if (moving) idleAt = now;
    if (now - idleAt < 250) requestAnimationFrame(draw); else running = false;
  }
  function kick() { idleAt = performance.now(); if (!running) { running = true; lastT = performance.now(); requestAnimationFrame(draw); } }
  addEventListener('scroll', kick, { passive: true }); addEventListener('resize', kick); kick();

  // Lenis on fine pointers only (phones keep their own native scroller)
  if (window.Lenis && matchMedia('(pointer:fine)').matches && !still) { try { const L = new Lenis({ lerp: .1 }); const raf = t => { L.raf(t); requestAnimationFrame(raf); }; requestAnimationFrame(raf); L.on('scroll', kick); } catch (e) {} }

  // ---------- phases (How it works) ----------
  $$('.phase').forEach(p => p.addEventListener('click', () => { $$('.phase').forEach(q => { q.classList.toggle('on', q === p); q.setAttribute('aria-expanded', q === p); }); }));

  // ---------- FAQ accordion + plain-text tabs ----------
  $$('.qa button').forEach(b => b.addEventListener('click', () => { const q = b.closest('.qa'), on = !q.classList.contains('open'); q.classList.toggle('open', on); b.setAttribute('aria-expanded', on); kick(); }));
  $$('.tabs button').forEach(b => b.addEventListener('click', () => { const g = b.dataset.tab;
    $$('.tabs button').forEach(x => x.setAttribute('aria-selected', x === b)); $$('.qa[data-tab]').forEach(q => q.hidden = g !== 'all' && q.dataset.tab !== g); }));

  // ---------- menu ----------
  const menu = $('#menu'), mb = $$('.ham, .menu .x');
  const setMenu = on => { menu.classList.toggle('open', on); menu.setAttribute('aria-hidden', !on); $$('.ham').forEach(h => h.setAttribute('aria-expanded', on)); };
  mb.forEach(b => b.addEventListener('click', () => setMenu(!menu.classList.contains('open'))));
  if (menu) { menu.addEventListener('click', e => { if (e.target === menu) setMenu(false); }); d.addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); }); }

  // ---------- back to the exact spot in a list ----------
  const pill = $('.backPill');
  $$('a[data-list]').forEach(a => a.addEventListener('click', () => { try { sessionStorage.setItem('acm-back', JSON.stringify({ from: location.pathname, to: new URL(a.href).pathname, y: scrollY, label: a.dataset.list })); } catch (e) {} }));
  try { const bk = JSON.parse(sessionStorage.getItem('acm-back') || 'null');
    if (pill && bk && bk.to.replace(/\/$/, '') === location.pathname.replace(/\/$/, '')) {
      pill.hidden = false; pill.href = bk.from; pill.querySelector('span').textContent = 'Back to ' + bk.label;
      pill.addEventListener('click', e => { e.preventDefault(); sessionStorage.setItem('acm-restore', JSON.stringify(bk)); sessionStorage.removeItem('acm-back'); location.href = bk.from; }); }
    const rs = JSON.parse(sessionStorage.getItem('acm-restore') || 'null');
    if (rs && rs.from.replace(/\/$/, '') === location.pathname.replace(/\/$/, '')) { sessionStorage.removeItem('acm-restore'); history.scrollRestoration = 'manual'; const go = () => scrollTo(0, rs.y); go(); addEventListener('load', () => { go(); setTimeout(go, 60); }); }
  } catch (e) {}

  // ---------- request form: 4 fields, opens a text-ready email to the office (no backend yet, said plainly) ----------
  const rf = $('#reqForm');
  if (rf) rf.addEventListener('submit', e => { e.preventDefault(); const f = rf.elements, st = rf.querySelector('.status');
    if (!f.namedItem('name').value.trim() || !f.namedItem('phone').value.trim()) { st.textContent = 'Please add your name and phone number.'; return; }
    const body = `Name: ${f.namedItem('name').value}\nPhone: ${f.namedItem('phone').value}\nTown: ${f.namedItem('town').value}\n\n${f.namedItem('msg').value}`;
    location.href = `mailto:${rf.dataset.to}?subject=${encodeURIComponent('Service request from the website')}&body=${encodeURIComponent(body)}`;
    st.textContent = 'Your email app is opening with the request filled in. Prefer to talk? Call the office.'; });

  // ---------- gallery: one kind at a time, picker shows which; "Show all N jobs" opens the rest ----------
  const gp = $$('.gpick a');
  const showKind = id => { const k = d.getElementById(id); if (!k) return; $$('.gkind').forEach(x => x.hidden = x !== k); gp.forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + id));
    k.querySelectorAll('.iv').forEach(el => { el.style.opacity = 1; }); kick(); };
  gp.forEach(a => a.addEventListener('click', e => { e.preventDefault(); const id = a.getAttribute('href').slice(1); showKind(id); history.replaceState(null, '', '#' + id); }));
  if (gp.length && location.hash) showKind(location.hash.slice(1));
  $$('.gmore').forEach(b => b.addEventListener('click', () => { b.closest('.gkind').querySelectorAll('[data-more]').forEach(f => { f.hidden = false; f.style.opacity = 1; }); b.remove(); kick(); }));

  // ---------- motion switch ----------
  $$('[data-motion]').forEach(b => { b.textContent = still ? 'Motion: off' : 'Motion: on';
    b.addEventListener('click', () => { try { localStorage.setItem('acm-motion', still ? 'on' : 'off'); } catch (e) {} location.reload(); }); });

  // ---------- prefetch on hover/touch ----------
  const seen = new Set();
  d.addEventListener('pointerover', e => { const a = e.target.closest && e.target.closest('a[href^="/"]'); if (!a || seen.has(a.href)) return; seen.add(a.href); const l = d.createElement('link'); l.rel = 'prefetch'; l.href = a.href; d.head.appendChild(l); }, { passive: true });
})();
