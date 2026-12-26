// Lampa: назва українською, а якщо в TMDB її нема — російською (замість турецької, гінді, англійської тощо).
// Міняє лише текст на екрані (картки й заголовок сторінки тайтлу); дані картки, за якими шукаються торенти
// й онлайн-джерела, не чіпає. Російська назва береться з TMDB лише для назв без кирилиці й запам'ятовується.
(function () {
  'use strict';
  if (window.cs_title_fallback) return;
  window.cs_title_fallback = true;

  var CACHE_KEY = 'cs_title_ru', MAX = 3000, AGAIN = 14 * 86400000;
  var cyr = /[а-яіїєґё]/i;
  var cache = {};
  try { cache = Lampa.Storage.get(CACHE_KEY, '{}') || {}; } catch (e) {}
  var waiting = {}, saveTimer;

  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      var keys = Object.keys(cache);
      if (keys.length > MAX) keys.slice(0, keys.length - MAX).forEach(function (k) { delete cache[k]; });
      Lampa.Storage.set(CACHE_KEY, cache);
    }, 2000);
  }
  function kind(d) {
    if (d.media_type === 'tv' || d.media_type === 'movie') return d.media_type;
    // Серіал — те, що має name, як у самій Lampa: title у його картку вона дописує сама, а дати в анонса ще нема.
    // Інакше серіалу дістанеться назва фільму з тим самим номером.
    return d.name || d.original_name || d.first_air_date ? 'tv' : 'movie';
  }
  // Актор у пошуку — теж картка з номером, а рядки «Головної UA» без TMDB мають номер «cs-…».
  function titled(d) {
    return !!d && /^\d+$/.test(d.id) && (!d.source || d.source === 'tmdb') && d.media_type !== 'person' &&
      typeof d.gender === 'undefined' && !d.profile_path && !d.known_for_department;
  }
  // done(назва російською або '').
  function russian(d, done) {
    if (!titled(d)) return done('');
    var key = kind(d) + d.id, none = key + '?';
    if (cache[key]) return done(cache[key]);
    // Назви не було: до прем'єри її часто додають пізніше, тож питаємо знову через 2 тижні.
    if (Date.now() - (cache[none] || 0) < AGAIN) return done('');
    if (waiting[key]) return waiting[key].push(done);
    waiting[key] = [done];
    function finish(title) {
      delete cache[key]; delete cache[none];
      if (title) cache[key] = title; else cache[none] = Date.now();
      save();
      var list = waiting[key]; delete waiting[key];
      list.forEach(function (f) { f(title); });
    }
    $.getJSON(Lampa.TMDB.api(kind(d) + '/' + d.id + '?language=ru&api_key=' + Lampa.TMDB.key()), function (r) {
      var t = (r && (r.title || r.name)) || '';
      finish(cyr.test(t) ? t : '');
    }).fail(function () { delete waiting[key]; });
  }
  function fixCard(el) {
    if (el.cs_title_done) return;
    var d = el.card_data;
    if (!d) return;
    var node = el.querySelector('.card__title');
    if (!node) return;
    el.cs_title_done = true;
    if (cyr.test(node.textContent)) return;
    russian(d, function (t) { if (t) node.textContent = t; });
  }
  function scan(root) {
    if (!root || root.nodeType !== 1) return;
    if (root.classList.contains('card')) fixCard(root);
    var cards = root.getElementsByClassName('card');
    for (var i = 0; i < cards.length; i++) fixCard(cards[i]);
  }
  // card_data з'являється одразу після вставки картки — тому трохи пізніше.
  var pending = [], timer;
  new MutationObserver(function (records) {
    for (var i = 0; i < records.length; i++) for (var j = 0; j < records[i].addedNodes.length; j++) pending.push(records[i].addedNodes[j]);
    clearTimeout(timer);
    timer = setTimeout(function () { var list = pending; pending = []; list.forEach(scan); }, 50);
  }).observe(document.body, {childList: true, subtree: true});
  scan(document.body);

  // Заголовок на сторінці тайтлу.
  Lampa.Listener.follow('full', function (e) {
    if (e.type !== 'complite' || !e.data || !e.data.movie) return;
    var head = e.object && e.object.activity && e.object.activity.render ? e.object.activity.render().find('.full-start-new__title, .full-start__title') : $('.full-start-new__title, .full-start__title');
    var node = head && head[0];
    if (!node || cyr.test(node.textContent)) return;
    russian(e.data.movie, function (t) { if (t) node.textContent = t; });
  });
}());
