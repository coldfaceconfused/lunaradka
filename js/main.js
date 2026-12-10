/* ════════════════════════════════════════════════════════════
   Luna Radka — main.js
   Czysty JavaScript (bez bibliotek). Każdy moduł sam sprawdza,
   czy jego elementy istnieją na danej stronie, więc jeden plik
   obsługuje wszystkie podstrony.
   ════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  /* ── Menu mobilne ──────────────────────────────────────── */
  function initNav() {
    var nav = document.querySelector('.lr-nav');
    if (!nav) return;
    var toggle = nav.querySelector('.lr-nav-toggle');
    var label = nav.querySelector('.lr-nav-toggle-label');

    function setOpen(open) {
      nav.classList.toggle('is-open', open);
      if (toggle) toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (label) label.textContent = open ? 'zamknij' : 'menu';
      document.body.style.overflow = open ? 'hidden' : '';
    }

    if (toggle) {
      toggle.addEventListener('click', function () {
        setOpen(!nav.classList.contains('is-open'));
      });
    }
    // klik w tło overlay zamyka menu
    var overlay = nav.querySelector('.lr-nav-overlay');
    if (overlay) overlay.addEventListener('click', function (e) {
      if (e.target === overlay) setOpen(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && nav.classList.contains('is-open')) setOpen(false);
    });

    // tło pod nawigacją po przewinięciu, żeby nie nachodziła na treść
    var scrolled = null;
    function onScroll() {
      var s = window.scrollY > 40;
      if (s !== scrolled) { scrolled = s; nav.classList.toggle('is-scrolled', s); }
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* ── Reveal przy przewijaniu ───────────────────────────── */
  function initReveal() {
    var items = document.querySelectorAll('.lr-tile, .lr-reveal');
    if (!items.length) return;
    if (!('IntersectionObserver' in window)) {
      items.forEach(function (el) { el.classList.add('in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
    items.forEach(function (el) { io.observe(el); });
  }

  /* ── Hero: parallax + przygaszanie + zjazd do galerii ──── */
  function initHero() {
    var hero = document.querySelector('.lr-hero');
    if (!hero) return;
    var wrap = hero.querySelector('.lr-hero-img-wrap');
    var cue = hero.querySelector('.lr-scroll-cue');
    var gallery = document.querySelector('#galeria');

    var raf = null;
    function onScroll() {
      if (raf) return;
      raf = requestAnimationFrame(function () {
        var y = window.scrollY;
        if (wrap) wrap.style.transform = 'translateY(' + (y * 0.18) + 'px) scale(' + (1 + y * 0.00006) + ')';
        hero.style.opacity = Math.max(0, 1 - y / 620);
        raf = null;
      });
    }
    window.addEventListener('scroll', onScroll, { passive: true });

    if (cue && gallery) {
      cue.addEventListener('click', function () {
        gallery.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }

  /* ── Typografia opisów ─────────────────────────────────── */
  var NBSP = ' ';
  // po tych słowach wiersz się nie łamie (twarda spacja zamiast zwykłej)
  var NO_BREAK = /(^|[\s(„“" ])(których|którego|więc|która|który|oraz|czy|do|od|i|w|a|o) +/gi;

  function normTitle(s) {
    return s.replace(/ /g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  }
  function escapeHtml(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  // " - " → twarda spacja + kreska + zwykła spacja
  function dashes(s) {
    return s.replace(/[ \t]+[-–―][ \t]+/g, NBSP + '― ').replace(/[ \t]+—[ \t]+/g, NBSP + '— ');
  }
  function noBreak(s) {
    // dwa przebiegi, bo sąsiednie słowa („i w”) dzielą jeden znak odstępu
    return s.replace(NO_BREAK, '$1$2' + NBSP).replace(NO_BREAK, '$1$2' + NBSP);
  }
  // działa tylko na tekst poza znacznikami HTML
  function eachText(html, fn) {
    return html.split(/(<[^>]+>)/).map(function (part, i) {
      return i % 2 ? part : fn(part);
    }).join('');
  }
  function linkTitles(html, self, index) {
    return eachText(html, function (text) {
      return text.replace(/([„“"])([^„“”"\n]{2,80}?)([”"“])/g, function (m, open, inner, close) {
        var w = index[normTitle(inner)];
        if (!w || w === self) return m;
        return open + '<a class="lr-note-link" href="#praca/' + w.id + '">' + inner + '</a>' + close;
      });
    });
  }
  function formatNote(w, index) {
    var html = w.opis || '';
    if (w.linki) html = linkTitles(html, w, index);
    html = eachText(html, function (t) { return noBreak(dashes(t)); });
    return html.replace(/\n{2,}/g, '<span class="lr-note-gap"></span>').replace(/\n/g, '<br>');
  }
  function formatTitle(s) { return dashes(s); }

  /* ── Galeria: kafelki z listy prac (js/prace.js) ───────── */
  function shortTech(t) { return (t || '').split(' na ')[0]; }

  function initGallery() {
    var grid = document.querySelector('.lr-grid');
    var works = window.LR_PRACE;
    if (!grid || !works) return;
    var html = works.map(function (w, i) {
      var meta = [w.rok, shortTech(w.technika), w.wymiary].filter(Boolean).join(' · ');
      var title = escapeHtml(formatTitle(w.tytul));
      return '<figure class="lr-tile" style="transition-delay:' + ((i % 4) * 0.06).toFixed(2) + 's" data-id="' + w.id + '"' +
        ' tabindex="0" role="button" aria-label="' + title + (meta ? ', ' + escapeHtml(meta) : '') + '">' +
        '<div class="lr-tile-frame">' +
          '<img src="' + w.miniatura + '" alt="' + title + '" loading="lazy" decoding="async" />' +
          '<div class="lr-tile-veil"></div>' +
          '<div class="lr-tile-view mono">zobacz</div>' +
        '</div>' +
        '<figcaption class="lr-cap">' +
          '<span class="lr-cap-title">' + title + '</span>' +
          '<span class="lr-cap-meta mono">' + escapeHtml(meta) + '</span>' +
        '</figcaption>' +
      '</figure>';
    }).join('');
    grid.innerHTML = html;
  }

  /* ── Lightbox galerii ──────────────────────────────────── */
  function initLightbox() {
    var lb = document.querySelector('.lr-lightbox');
    var works = window.LR_PRACE;
    var tiles = Array.prototype.slice.call(document.querySelectorAll('.lr-tile'));
    if (!lb || !works || !tiles.length) return;

    var imgEl   = lb.querySelector('.lr-lb-img img');
    var metaEl  = lb.querySelector('.lr-lb-meta');
    var idxEl   = lb.querySelector('.lr-lb-index');
    var titleEl = lb.querySelector('.lr-lb-title');
    var rokEl   = lb.querySelector('[data-spec="rok"]');
    var techEl  = lb.querySelector('[data-spec="technika"]');
    var dimEl   = lb.querySelector('[data-spec="wymiary"]');
    var noteEl  = lb.querySelector('.lr-lb-note');
    var statusEl = lb.querySelector('.lr-lb-status');
    var total   = works.length;
    var current = 0;

    var index = {}, byId = {};
    works.forEach(function (w, i) {
      byId[w.id] = i;
      index[normTitle(w.tytul)] = w;
      (w.aliasy || []).forEach(function (a) { index[normTitle(a)] = w; });
    });

    function render(i) {
      var w = works[i];
      imgEl.src = w.plik;
      imgEl.alt = w.tytul;
      idxEl.textContent = pad(i + 1) + ' / ' + pad(total);
      titleEl.textContent = formatTitle(w.tytul);
      rokEl.textContent = w.rok || '—';
      techEl.textContent = w.technika;
      dimEl.textContent = w.wymiary;
      noteEl.innerHTML = formatNote(w, index);
      if (statusEl) statusEl.textContent = w.niedostepna
        ? '— praca niedostępna —'
        : '— praca dostępna · zapytaj o cenę —';
      if (metaEl) metaEl.scrollTop = 0;
    }
    function pad(n) { return n < 10 ? '0' + n : '' + n; }
    function setHash(i) {
      var h = '#praca/' + works[i].id;
      if (location.hash !== h) history.replaceState(null, '', h);
    }

    // wczytaj z wyprzedzeniem sąsiednie obrazy, żeby strzałki działały bez czekania
    var preloaded = {};
    function preload(i) {
      var src = works[(i + total) % total].plik;
      if (preloaded[src]) return;
      preloaded[src] = true;
      new Image().src = src;
    }

    var lastFocus = null;
    function open(i) {
      current = i;
      render(i);
      setHash(i);
      if (lb.hidden) {
        lastFocus = document.activeElement;
        lb.hidden = false;
        lb.classList.add('is-open');
        document.body.style.overflow = 'hidden';
        closeBtn.focus({ preventScroll: true });
      }
      preload(i + 1); preload(i - 1);
    }
    function close() {
      lb.hidden = true;
      lb.classList.remove('is-open');
      document.body.style.overflow = '';
      if (location.hash.indexOf('#praca/') === 0) {
        history.replaceState(null, '', location.pathname + location.search);
      }
      // wróć fokusem do kafelka ostatnio oglądanej pracy
      var tile = document.querySelector('.lr-tile[data-id="' + works[current].id + '"]');
      var target = tile || lastFocus;
      if (target && target.focus) target.focus({ preventScroll: !tile });
      if (tile && tile.scrollIntoView) tile.scrollIntoView({ block: 'nearest' });
    }
    function nav(dir) {
      current = (current + dir + total) % total;
      render(current);
      setHash(current);
      preload(current + dir);
    }
    // adres #praca/<id> otwiera daną pracę (linki w opisach, udostępnione adresy)
    function fromHash() {
      var m = location.hash.match(/^#praca\/(.+)$/);
      if (m && byId[decodeURIComponent(m[1])] !== undefined) {
        open(byId[decodeURIComponent(m[1])]);
        return true;
      }
      if (!lb.hidden) close();
      return false;
    }

    var closeBtn = lb.querySelector('.lr-lb-close');
    tiles.forEach(function (tile) {
      tile.addEventListener('click', function () { open(byId[tile.dataset.id]); });
      tile.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(byId[tile.dataset.id]); }
      });
    });
    lb.addEventListener('click', function (e) { if (e.target === lb) close(); });
    closeBtn.addEventListener('click', close);
    lb.querySelector('.lr-lb-prev').addEventListener('click', function (e) { e.stopPropagation(); nav(-1); });
    lb.querySelector('.lr-lb-next').addEventListener('click', function (e) { e.stopPropagation(); nav(1); });
    document.addEventListener('keydown', function (e) {
      if (lb.hidden) return;
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowRight') nav(1);
      else if (e.key === 'ArrowLeft') nav(-1);
      else if (e.key === 'Tab') {
        // fokus zostaje w podglądzie
        var f = Array.prototype.filter.call(lb.querySelectorAll('button, a[href]'), function (el) {
          return el.offsetParent !== null;
        });
        if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
    // przesunięcie palcem po obrazie = następna / poprzednia praca
    var tx = null, ty = null;
    var imgBox = lb.querySelector('.lr-lb-img');
    imgBox.addEventListener('touchstart', function (e) {
      tx = e.touches[0].clientX; ty = e.touches[0].clientY;
    }, { passive: true });
    imgBox.addEventListener('touchend', function (e) {
      if (tx === null) return;
      var dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty;
      tx = ty = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) nav(dx < 0 ? 1 : -1);
    }, { passive: true });
    window.addEventListener('hashchange', fromHash);
    fromHash();
  }

  /* ── Formularz kontaktowy ──────────────────────────────── */
  // Strona jest statyczna (bez serwera), więc formularz przygotowuje
  // wiadomość w programie pocztowym odwiedzającego.
  var MAIL_TO = 'studio@lunaradka.pl,magdalunaradka@gmail.com';
  function initForm() {
    var form = document.querySelector('.lr-form');
    if (!form) return;
    var sent = document.querySelector('.lr-form-sent');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = form.elements.imie.value.trim();
      var email = form.elements.email.value.trim();
      var msg = form.elements.wiadomosc.value.trim();
      var subject = 'Wiadomość ze strony — ' + name;
      var body = msg + '\n\n—\n' + name + '\n' + email;
      window.location.href = 'mailto:' + MAIL_TO +
        '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
      if (sent) {
        form.hidden = true;
        sent.hidden = false;
      }
    });
  }

  /* ── Portret na stronie „o artystce" ───────────────────── */
  function initPortrait() {
    var frame = document.querySelector('.lr-portrait-frame');
    if (!frame) return;
    var img = frame.querySelector('img');
    if (!img) return;
    // jeśli pliku portretu brak — pokaż komunikat zastępczy
    img.addEventListener('error', function () {
      img.style.display = 'none';
      frame.classList.add('is-empty');
    });
    if (img.complete && img.naturalWidth === 0) {
      img.style.display = 'none';
      frame.classList.add('is-empty');
    }
  }

  /* ── Start ─────────────────────────────────────────────── */
  /* ── Prace alfabetycznie (polska kolejność liter) ────────── */
  function sortWorks() {
    var works = window.LR_PRACE;
    if (!works) return;
    var col = window.Intl && Intl.Collator
      ? new Intl.Collator('pl', { sensitivity: 'base', numeric: true, ignorePunctuation: true })
      : null;
    works.sort(function (x, y) {
      return col ? col.compare(x.tytul, y.tytul) : x.tytul.localeCompare(y.tytul, 'pl');
    });
  }

  function init() {
    initNav();
    sortWorks();
    initGallery();
    initReveal();
    initHero();
    initLightbox();
    initForm();
    initPortrait();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
