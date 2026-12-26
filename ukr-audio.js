/*
 * Українська озвучка за замовчуванням — плагін для Lampa (claudespace).
 *
 * Коли плеєр отримує список аудіодоріжок, шукає українську
 * (мова uk/ukr або «укр/україн/ukr» у назві) і вмикає її — так само,
 * як це робить меню «Аудіодоріжки» самої Lampa. Немає української —
 * нічого не чіпає. Якщо користувач сам переключив доріжку в цьому
 * відео — більше не втручається, а в наступних серіях, які йдуть
 * слідом, вмикає ту саму мову (так само й із субтитрами).
 *
 * Субтитри: вмикає лише українські ПРИМУСОВІ (forced / «написи» /
 * signs) — не повні. Немає таких — субтитри не чіпає.
 *
 * Джерела назв: дані TorrServer (ffprobe: data.translate.tracks,
 * data.ffprobe для субтитрів) і самі доріжки плеєра (language/name/label).
 */
(function () {
  'use strict';

  if (window.claudespaceUkrAudio) return;
  window.claudespaceUkrAudio = true;

  var TAG = '[ukr-audio]';
  var LANG_RE = /^(?:uk|ukr|uk[-_]ua|ua|ukrainian|українська)$/i;
  var NAME_RE = /укр(?![а-яіїєґ])|україн|украин|ukr(?![a-z])|ukrain/i;
  var UA_RE = /(?:^|[^A-Za-z.])UA(?![A-Za-z])/;
  // Доріжка без мови (Matroska тоді каже «eng»), а підпис український: «Дубльований | Postmodern».
  var HINT_RE = /дубльован|багатоголос|двоголос|одноголосий|озвучення|hurtom|гуртом|le ?doyen|postmodern|постмодерн|цікава ідея|dnipro ?film|дніпрофільм|незупиняй|так треба/i;
  var OTHER_RE = /original|оригінал|оригинал|engl|англ|\brus|росій|русск/i;
  var SUBS_RE = /суб(?:титр|и|ы)|\bsub(?:title)?s?\b/i;
  var COMMENT_RE = /коментар|комментар|comment/i;
  var BLIND_RE = /тифло|аудіоопис|аудиоопис|audio ?desc|descriptive|незряч|слабозор/i;   // фільм з голосом, що описує картинку

  var translateTracks = null; // з Player 'start' (ffprobe TorrServer)
  var ffSubs = null;          // субтитри з ffprobe: [{language,title,forced}]
  var done = false;           // уже вибрали доріжку в цьому відео
  var subsDone = false;       // уже вибрали субтитри в цьому відео
  var turn = 0;               // номер відео: відкладене вмикання з попереднього не чіпає нового
  var picked = null;          // що ввімкнув плагін: {list, idx}
  var pickedSubs = null;      // те саме для субтитрів; idx -1 — не вмикав
  var wish = null;            // доріжка, яку вибрав глядач: {lang, text, i, n}
  var ownSubs = false;        // субтитри вибрав глядач
  var left = 0;               // коли закрилось попереднє відео

  function log() {
    try { console.log.apply(console, [TAG].concat([].slice.call(arguments))); } catch (e) {}
  }

  function isUkr(info) {
    if (!info) return false;
    var lang = String(info.language || info.lang || '').trim();
    if (lang && LANG_RE.test(lang)) return true;
    return NAME_RE.test(textOf(info));
  }

  function textOf(info) {
    // «3 / eng / Original» — це рядок меню, його дописує в доріжку сама Lampa.
    var title = info && !/^\d+ \/ /.test(info.title || '') ? info.title : '';
    return info ? [info.name, info.label, title].filter(Boolean).join(' ') : '';
  }
  function langOf(info) {
    var lang = String(info && (info.language || info.lang) || '').trim().toLowerCase();
    return /^(?:und|unknown|mul|mis|zxx|\(null\))?$/.test(lang) ? '' : lang;
  }

  // Мова й підпис кожної доріжки. Дані роздачі (ffprobe) описують лише один її файл: якщо в цій серії порядок
  // доріжок інший, вірити самим доріжкам плеєра.
  function describe(tracks) {
    var told = translateTracks || [];
    var same = tracks.every(function (t, i) {
      var own = langOf(t), ff = langOf(told[i]);
      return !own || !ff || LANG_RE.test(own) === LANG_RE.test(ff);
    });
    return tracks.map(function (t, i) {
      var ff = same ? told[i] : null;
      return { lang: langOf(t) || langOf(ff), text: (textOf(ff) + ' ' + textOf(t)).trim() };
    });
  }

  // Наскільки це українська озвучка: 0 — ні. Коментарі режисера — не озвучка; опис для незрячих — лише коли іншої нема.
  function rate(d) {
    var blind = BLIND_RE.test(d.text), other = OTHER_RE.test(d.text), n = 0;
    if (!blind && COMMENT_RE.test(d.text)) return 0;
    if (LANG_RE.test(d.lang)) n = other ? 4 : 5;
    else if (SUBS_RE.test(d.text)) return 0;
    else if (NAME_RE.test(d.text) || UA_RE.test(d.text)) n = other ? 2 : 4;
    else if (!other && (!d.lang || d.lang === 'eng' || d.lang === 'en') && HINT_RE.test(d.text)) n = 3;
    return n && blind ? 1 : n;
  }

  // Індекс української доріжки або -1. З кількох однаково певних — перша у файлі.
  function findUkr(tracks) {
    var best = -1, top = 0;
    describe(tracks).forEach(function (d, i) { var n = rate(d); if (n > top) { top = n; best = i; } });
    return best;
  }

  // ---- Якою мовою дивитись: 'ua', 'ru', 'any' (не чіпати) або інша, яку глядач сам увімкнув у цьому фільмі. ----
  // cs_lang: {all: для всіх, one: {'tv123': для цього}}; пишуть phone.js (вибір у телефоні) і learn().
  var RU_LANG = /^(?:ru|rus|ru-ru|russian|русский)$/i;
  var RU_NAME = /(?:^|[^a-zа-яіїєґ])(?:rus?|рус|дубл|dub|mvo|dvo|avo|дб|пм)(?![a-zа-яіїєґ])|русск|росій|дубляж|дублир|многоголос|двухголос|одноголосый|закадров/i;
  var title = '';             // фільм, який зараз грає
  function langs() { var s; try { s = window.Lampa.Storage.get('cs_lang', '{}'); } catch (e) {} return s && typeof s === 'object' ? s : {}; }
  function wanted() { var s = langs(); return s.one && s.one[title] || s.all || 'ua'; }
  function cardOf() {
    try { var a = window.Lampa.Activity.active() || {}, c = a.movie || a.card; return c && c.id ? (c.name ? 'tv' : 'movie') + c.id : ''; } catch (e) { return ''; }
  }
  // Глядач увімкнув іншу доріжку: цей фільм чи серіал і надалі йде цією мовою.
  function learn(d) {
    var s = langs(), lang = rate(d) ? 'ua' : rateRus(d) ? 'ru' : d.lang, keys;
    if (!title || !lang) return;
    s.one = s.one || {};
    delete s.one[title]; s.one[title] = lang;
    keys = Object.keys(s.one);
    keys.slice(0, Math.max(0, keys.length - 200)).forEach(function (k) { delete s.one[k]; });
    try { window.Lampa.Storage.set('cs_lang', s); } catch (e) {}
  }

  // Наскільки це російська озвучка: дубляж, багатоголоса, просто російська, одноголоса, опис для незрячих; 0 — ні.
  function rateRus(d) {
    var blind = BLIND_RE.test(d.text);
    if (!blind && COMMENT_RE.test(d.text)) return 0;
    if (!RU_LANG.test(d.lang) && (d.lang && d.lang !== 'eng' && d.lang !== 'en' || SUBS_RE.test(d.text) || rate(d) || !RU_NAME.test(d.text))) return 0;
    return blind ? 1 : /дубл|(?:^|[^a-z])dub|лиценз|itunes|red ?head/i.test(d.text) ? 5 : /mvo|многоголос|(?:^|[^а-я])пм(?![а-я])/i.test(d.text) ? 4 : /(?:^|[^a-zd])a?vo(?![a-z])|одноголос|автор/i.test(d.text) ? 2 : 3;
  }
  function findRus(tracks) {
    var best = -1, top = 0;
    describe(tracks).forEach(function (d, i) { var n = rateRus(d); if (n > top) { top = n; best = i; } });
    return best;
  }
  function findVoice(tracks) {
    var want = wanted(), all, idx, i;
    if (want === 'any') return -1;
    if (want === 'ru') { idx = findRus(tracks); return idx < 0 ? findUkr(tracks) : idx; }
    if (want !== 'ua') for (all = describe(tracks), i = 0; i < all.length; i++) if (all[i].lang === want && !COMMENT_RE.test(all[i].text)) return i;
    idx = findUkr(tracks);
    if (idx >= 0 || want !== 'ua') return idx;
    // Української нема, а перша доріжка — корейська чи англійська: краще російська. Російська перша — грає й так.
    all = describe(tracks);
    return rateRus(all[0]) ? -1 : findRus(tracks);
  }

  // Доріжка, яку глядач вибрав у попередній серії, або -1.
  function findWish(tracks) {
    if (!wish) return -1;
    var all = describe(tracks), i;
    function same(d) { return d && d.lang === wish.lang && d.text === wish.text && (d.lang || d.text); }
    if (same(all[wish.i])) return wish.i;
    for (i = 0; i < all.length; i++) if (same(all[i])) return i;
    for (i = 0; i < all.length; i++) if (wish.lang && all[i].lang === wish.lang && !COMMENT_RE.test(all[i].text)) return i;
    return !wish.lang && !wish.text && all.length === wish.n ? wish.i : -1;
  }

  function selected(list) {
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].selected === true) return i;
    return -1;
  }

  // Відео закривається: запам'ятати, що глядач переключив сам.
  function remember() {
    var now;
    if (picked && (now = selected(picked.list)) >= 0 && now !== picked.idx) {
      wish = describe(picked.list)[now];
      wish.i = now; wish.n = picked.list.length;
      learn(wish);
    }
    if (pickedSubs && (now = selected(pickedSubs.list)) >= 0) {
      if (pickedSubs.idx >= 0) ownSubs = now !== pickedSubs.idx;
      else if (pickedSubs.list[now].index !== -1) ownSubs = true;
    }
    fresh();
  }
  // У наступній серії Lampa, щойно відео завантажилось, сама вмикає доріжку з тим самим номером, що був у попередній.
  // Якщо порядок тут інший, це не вибір глядача: повертаємо позначку, а доріжку поверне keep(), коли відео піде.
  function loaded() {
    var p = picked, s = pickedSubs;
    if (p && selected(p.list) !== p.idx) p = null;                  // глядач уже переключив сам
    if (s && (s.idx < 0 || selected(s.list) !== s.idx)) s = null;
    if (p || s) setTimeout(function () {
      if (p && p === picked && selected(p.list) !== p.idx) {
        p.list.forEach(function (t, i) { t.selected = i === p.idx; });
        keep(p.list, p.idx);
      }
      if (s && s === pickedSubs) s.idx = selected(s.list);
    }, 0);
  }
  function fresh() { turn++; done = false; subsDone = false; picked = null; pickedSubs = null; }

  function toArray(list) {
    var arr = [];
    if (!list) return arr;
    for (var i = 0; i < list.length; i++) arr.push(list[i]);
    return arr;
  }

  function choose(list, source) {
    if (done) return;
    var tracks = toArray(list);
    if (tracks.length < 2) return; // одна доріжка — нема з чого вибирати

    var idx = findWish(tracks), mine = turn;
    if (idx < 0) idx = findVoice(tracks);
    if (idx < 0) { log(source, 'доріжку не чіпаю,', tracks.length, 'доріжок'); return; }

    // Невелика пауза: на webOS доріжку перемикає системний плеєр, він має встигнути стартувати.
    setTimeout(function () {
      if (done || mine !== turn) return;
      done = true;
      picked = { list: tracks, idx: idx };
      try {
        tracks.forEach(function (t) {
          if (t === tracks[idx]) return;
          try { t.enabled = false; } catch (e) {}
          t.selected = false;
        });
        var t = tracks[idx];
        t.enabled = true;
        t.selected = true;
        if (typeof t.onSelect === 'function') t.onSelect(t);
        log(source, 'увімкнено доріжку', idx + 1, 'з', tracks.length);
        keep(tracks, idx);
      } catch (e) {
        log('помилка перемикання', e && e.message);
      }
    }, 1500);
  }

  // webOS: системний плеєр, стартуючи (довге передзавантаження торента), може повернути першу доріжку —
  // позначка в меню лишається, а звучить інша (19.12, «Доктор Стрендж» 4K: стояла ukr, грала rus).
  // Після старту відео ~30 с перевіряємо (раз на секунду, лише читання позначок) і, якщо доріжку скинуто,
  // вмикаємо знову так само, як меню Lampa (track.enabled = true → selectTrack системного плеєра), без
  // перемотки й лише коли відео вже йде 2 с: перемикання зі стрибком на 0:00 повісило плеєр ТВ (24.12,
  // «Легенда про Аанґа» 4K, двічі з двох; дані на приставці були). Перемкнув людина доріжку сама (у списку Lampa «вибрано» стоїть на іншій) — більше не
  // втручаємося.
  var keepTimer = null;
  function keep(list, idx) {
    clearInterval(keepTimer);
    var mine = list[idx], checks = 0, fixes = 0, until = Date.now() + 600000, from = -1, last = -1;
    var real = typeof mine.index === 'number' && mine.index >= 0 ? mine.index : idx;   // номер у самому відео
    function userPicked() {
      if (mine.selected === false) return true;
      for (var i = 0; i < list.length; i++) if (list[i] !== mine && list[i].selected === true) return true;
      return false;
    }
    keepTimer = setInterval(function () {
      var v = document.querySelector('video'), a = v && v.audioTracks;
      if (!v || fixes >= 3 || Date.now() > until || userPicked()) { clearInterval(keepTimer); return; }
      if (v.paused && v.currentTime === 0) return;                                  // ще не стартувало
      var now = v.currentTime;
      if (from < 0 || now < last || now - last > 4) from = now;                       // старт або перемотка
      last = now;
      if (v.seeking || v.readyState < 3 || now - from < 2) return;
      if (++checks > 30) { clearInterval(keepTimer); return; }
      if (!a || !a[real] || a[real].enabled) return;
      fixes++;
      try { mine.enabled = true; } catch (e) {}
      for (var j = 0; j < a.length; j++) { try { a[j].enabled = j === real; } catch (e) {} }
      log('плеєр скинув доріжку — вмикаю знову', real + 1);
    }, 1000);
  }

  // ---- Субтитри: лише українські ПРИМУСОВІ (forced, «написи»), не повні ----

  function subsFromFfprobe(streams) {
    if (!streams || !streams.filter) return null;
    return streams.filter(function (s) { return s && s.codec_type == 'subtitle'; }).map(function (s) {
      var tags = s.tags || {};
      var title = String(tags.title || tags.TITLE || '');
      return {
        language: tags.language || tags.LANGUAGE || '',
        title: title,
        forced: !!(s.disposition && s.disposition.forced) || forcedName(title)
      };
    });
  }

  // «Повні + написи» — це повні.
  function forcedName(text) {
    return /forced|форс/i.test(text) || /напис|надпис|\bsigns?\b/i.test(text) && !/повн|полн|full/i.test(text);
  }

  function isUkrForced(info) {
    if (!info) return false;
    return (info.forced === true || forcedName(textOf(info))) && isUkr(info);
  }

  function chooseSubs(list, source) {
    if (subsDone) return;
    var subs = toArray(list), mine = turn;
    var idx = -1;
    pickedSubs = { list: subs, idx: -1 };
    if (ownSubs) return; // вибір глядача з попередньої серії вмикає сама Lampa
    for (var i = 0; i < subs.length; i++) {
      var s = subs[i];
      if (!s || s.index === -1) continue; // пункт «Вимкнено»
      var n = typeof s.index == 'number' ? s.index : i;
      var ff = ffSubs && ffSubs[n];
      // Мова самої доріжки плеєра, якщо є, має не суперечити ffprobe
      var ownLang = String(s.language || s.lang || s.srclang || '').trim();
      if (ff && ownLang && !LANG_RE.test(ownLang) && LANG_RE.test(ff.language)) ff = null;
      if (isUkrForced(ff) || isUkrForced(s)) { idx = i; break; }
    }
    if (idx < 0) { log(source, 'українських примусових субтитрів немає'); return; }

    setTimeout(function () {
      if (subsDone || mine !== turn) return;
      subsDone = true;
      pickedSubs = { list: subs, idx: idx };
      try {
        subs.forEach(function (e) { try { e.mode = 'disabled'; } catch (x) {} e.selected = false; });
        var t = subs[idx];
        t.mode = 'showing';
        t.selected = true;
        if (typeof t.onSelect === 'function') t.onSelect(t);
        var L = window.Lampa;
        if (L.PlayerPanel && L.PlayerPanel.listener) L.PlayerPanel.listener.send('subsview', { status: true });
        log(source, 'увімкнено примусові укр. субтитри, пункт', idx);
      } catch (e) {
        log('помилка субтитрів', e && e.message);
      }
    }, 2500);
  }

  function start() {
    var L = window.Lampa;
    if (!L || !L.Player || !L.PlayerVideo) return false;

    L.Player.listener.follow('start', function (data) {
      clearInterval(keepTimer);
      fresh();
      title = cardOf();
      // Наступна серія йде одразу за попередньою; усе інше — новий перегляд, вибір глядача на нього не поширюється.
      if (!(data && data.continue_play && Date.now() - left < 60000)) { wish = null; ownSubs = false; }
      translateTracks = data && data.translate && data.translate.tracks || null;
      ffSubs = subsFromFfprobe(data && data.ffprobe);
    });
    L.Player.listener.follow('destroy', function () {
      clearInterval(keepTimer);
      remember();
      left = Date.now();
      translateTracks = null;
      ffSubs = null;
    });
    // Інша якість того самого відео: плеєр створюється наново й знову починає з першої доріжки.
    L.PlayerVideo.listener.follow('destroy', function (e) { if (e && e.savemeta) remember(); });

    L.PlayerVideo.listener.follow('webos_subs', function (e) {
      chooseSubs(e && e.subs, 'webos');
    });
    L.PlayerVideo.listener.follow('subs', function (e) {
      chooseSubs(e && e.subs, 'html5');
    });

    L.PlayerVideo.listener.follow('loadeddata', loaded);

    // webOS: доріжки системного плеєра
    L.PlayerVideo.listener.follow('webos_tracks', function (e) {
      choose(e && e.tracks, 'webos');
    });
    // інші плеєри (HTML5 audioTracks, HLS)
    L.PlayerVideo.listener.follow('tracks', function (e) {
      choose(e && e.tracks, 'html5');
    });

    log('готовий');
    return true;
  }

  if (!start()) {
    var tries = 0;
    var timer = setInterval(function () {
      if (start() || ++tries > 60) clearInterval(timer);
    }, 500);
  }
})();
