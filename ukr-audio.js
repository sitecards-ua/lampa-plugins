/*
 * Українська озвучка за замовчуванням — плагін для Lampa (claudespace).
 *
 * Коли плеєр отримує список аудіодоріжок, шукає українську
 * (мова uk/ukr або «укр/україн/ukr» у назві) і вмикає її — так само,
 * як це робить меню «Аудіодоріжки» самої Lampa. Немає української —
 * нічого не чіпає. Якщо користувач сам переключив доріжку в цьому
 * відео — більше не втручається.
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
  var LANG_RE = /^(uk|ukr|ukrainian|українська)$/i;
  var NAME_RE = /(укр|україн|ukr\b|ukrain)/i;

  var FORCED_RE = /(forced|форс|напис|надпис|sign)/i;

  var translateTracks = null; // з Player 'start' (ffprobe TorrServer)
  var ffSubs = null;          // субтитри з ffprobe: [{language,title,forced}]
  var done = false;           // уже вибрали доріжку в цьому відео
  var subsDone = false;       // уже вибрали субтитри в цьому відео

  function log() {
    try { console.log.apply(console, [TAG].concat([].slice.call(arguments))); } catch (e) {}
  }

  function isUkr(info) {
    if (!info) return false;
    var lang = String(info.language || info.lang || '').trim();
    if (lang && LANG_RE.test(lang)) return true;
    var text = [info.name, info.label, info.title].filter(Boolean).join(' ');
    return NAME_RE.test(text);
  }

  // Індекс української доріжки або -1.
  function findUkr(tracks) {
    for (var i = 0; i < tracks.length; i++) {
      var fromTranslate = translateTracks && translateTracks[i];
      if (isUkr(fromTranslate) || isUkr(tracks[i])) return i;
    }
    return -1;
  }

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

    var idx = findUkr(tracks);
    if (idx < 0) { log(source, 'української доріжки немає,', tracks.length, 'доріжок'); return; }

    // Невелика пауза: на webOS доріжку перемикає системний плеєр, він має встигнути стартувати.
    setTimeout(function () {
      if (done) return;
      done = true;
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
        forced: !!(s.disposition && s.disposition.forced) || FORCED_RE.test(title)
      };
    });
  }

  function isUkrForced(info) {
    if (!info) return false;
    var forced = info.forced === true || FORCED_RE.test([info.title, info.label, info.name].filter(Boolean).join(' '));
    return forced && isUkr(info);
  }

  function chooseSubs(list, source) {
    if (subsDone) return;
    var subs = toArray(list);
    var idx = -1;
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
      if (subsDone) return;
      subsDone = true;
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
      done = false;
      subsDone = false;
      translateTracks = data && data.translate && data.translate.tracks || null;
      ffSubs = subsFromFfprobe(data && data.ffprobe);
    });
    L.Player.listener.follow('destroy', function () {
      done = false;
      subsDone = false;
      translateTracks = null;
      ffSubs = null;
    });

    L.PlayerVideo.listener.follow('webos_subs', function (e) {
      chooseSubs(e && e.subs, 'webos');
    });
    L.PlayerVideo.listener.follow('subs', function (e) {
      chooseSubs(e && e.subs, 'html5');
    });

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
