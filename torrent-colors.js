/* Торенти: кольорові цифри (Claude, для Lampa 2).
   Те саме, що малює «Інтерфейс +» у звичайній Lampa (роздають / качають /
   бітрейт у кольорових рамках, рамка картки за кількістю роздачів), але легко:
   - без MutationObserver на весь екран — фарбуємо рядок один раз,
     коли Lampa сама каже «намалювала торент» (Listener 'torrent' → 'render');
   - без тіней і світіння (text-shadow / box-shadow) — старий ТВ їх рахує повільно.
   Пороги як у «Інтерфейс +»: роздають ≤5 червоний, ≤19 жовтий, більше — зелений;
   бітрейт ≤10 жовтий, ≤60 зелений, більше — червоний (може не тягнути). */
(function () {
  'use strict';
  if (window.claudespaceTorrentColors) return;
  window.claudespaceTorrentColors = true;

  var css =
    '.tc-b{border-radius:.3em!important;padding:.15em .45em!important;font-weight:700!important;border:2px solid!important}' +
    '.tc-r{color:#ff5f6d!important;border-color:rgba(255,95,109,.55)!important;background:rgba(255,95,109,.12)!important}' +
    '.tc-y{color:#ffc371!important;border-color:rgba(255,195,113,.55)!important;background:rgba(255,195,113,.12)!important}' +
    '.tc-g{color:#77cdb2!important;border-color:rgba(119,205,178,.55)!important;background:rgba(119,205,178,.12)!important}' +
    '.tc-c{color:#4db6ff!important;border-color:rgba(77,182,255,.55)!important;background:rgba(77,182,255,.12)!important}' +
    '.torrent-item.tc-ir{border:2px solid rgba(255,95,109,.45);border-radius:.6em}' +
    '.torrent-item.tc-iy{border:2px solid rgba(255,195,113,.45);border-radius:.6em}' +
    '.torrent-item.tc-ig{border:2px solid rgba(119,205,178,.45);border-radius:.6em}';

  var style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);

  window.__tcStat = { n: 0, ms: 0 }; // для замірів: скільки рядків і скільки мс разом

  function paint(e) {
    if (!e || e.type !== 'render' || !e.item || !e.element) return;
    var t = Date.now();
    var el = e.element, item = e.item[0] || e.item;
    var seeds = parseInt(el.Seeders, 10) || 0;
    var grabs = parseInt(el.Peers, 10) || 0;
    var rate = parseFloat(el.bitrate) || 0;
    var s = seeds <= 5 ? 'r' : seeds <= 19 ? 'y' : 'g';
    var q = function (sel) { return item.querySelector ? item.querySelector(sel) : null; };
    var sp = q('.torrent-item__seeds span');
    if (sp) sp.className = 'tc-b tc-' + s;
    var gp = q('.torrent-item__grabs span');
    if (gp) gp.className = 'tc-b tc-c';
    var bp = q('.torrent-item__bitrate span');
    if (bp && rate) bp.className = 'tc-b tc-' + (rate <= 10 ? 'y' : rate <= 60 ? 'g' : 'r');
    if (item.classList) item.classList.add('tc-i' + s);
    window.__tcStat.n++;
    window.__tcStat.ms += Date.now() - t;
  }

  if (window.Lampa && Lampa.Listener) Lampa.Listener.follow('torrent', paint);

  /* Назви субтитрів у плеєрі. Lampa бере з даних торента (ffprobe) лише назви
     звукових доріжок, а субтитри на ТВ лишаються «Невідомо». Додаємо список
     субтитрів з тих самих даних у тому ж порядку, що й у файлі — плеєр сам
     підставить їх (translate.subs[номер доріжки]). Раз на запуск відео. */
  function subsFromFfprobe(streams) {
    return streams.filter(function (s) { return s && s.codec_type == 'subtitle'; }).map(function (s) {
      var t = s.tags || {};
      var title = String(t.title || t.TITLE || '').trim();
      if (s.disposition && s.disposition.forced && !/forced|форс/i.test(title)) title = (title ? title + ' ' : '') + '(forced)';
      return { language: t.language || t.LANGUAGE || '', label: title };
    });
  }

  if (window.Lampa && Lampa.Player && Lampa.Player.listener) {
    Lampa.Player.listener.follow('create', function (e) {
      var d = e && e.data;
      if (!d || !Array.isArray(d.ffprobe) || Array.isArray(d.translate)) return;
      var subs = subsFromFfprobe(d.ffprobe);
      if (!subs.length) return;
      if (!d.translate || typeof d.translate !== 'object') d.translate = {};
      if (!d.translate.subs) d.translate.subs = subs;
    });
  }
})();
