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
    '.torrent-item.tc-ig{border:2px solid rgba(119,205,178,.45);border-radius:.6em}' +
    // вибраний торент — біла рамка (outline не зсуває сусідів, на відміну від border)
    '.torrent-item.focus{outline:3px solid #fff;outline-offset:-1px}' +
    // українські трекери своїм кольором
    '.tc-t-toloka{color:#3498db;font-weight:700}.tc-t-utopia{color:#9b59b6;font-weight:700}.tc-t-mazepa{color:#c9a0dc;font-weight:700}' +
    // вікно «Файли»: відео й доріжки з даних торента
    '.tc-fi__h{color:rgba(255,255,255,.6);margin:1.1em 0 .5em;font-size:1.1em}' +
    '.tc-fi__r{display:flex;align-items:center;padding:.8em 1em;background:rgba(255,255,255,.05);border-radius:.4em;margin-bottom:.4em}' +
    '.tc-fi__r.focus{background:rgba(255,255,255,.18)}' +
    '.tc-fi__r>div{flex-shrink:0;padding-left:1em;text-align:right}' +
    '.tc-fi__r>.tc-fi__n{width:1.8em;padding-left:0;text-align:left}.tc-fi__r>.tc-fi__l{width:3.5em;text-align:left}' +
    '.tc-fi__r>.tc-fi__t{flex:1 1 auto;flex-shrink:1;text-align:left;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}' +
    '.tc-fi__s{display:inline-block;margin:0 .4em .4em 0;padding:.25em .5em;border-radius:.3em;background:rgba(255,255,255,.08)}' +
    // українська озвучка й субтитри — синьо-жовті
    '.torrent-item__ffprobe>.tc-ua{background:rgba(0,87,183,.55)!important;color:#ffd500!important;font-weight:700}' +
    // рядок приміток під значками: не потягне / може підвантажувати / вже дивився
    '.tc-notes{margin-top:.6em}.tc-n{display:inline-block;margin:0 .5em .3em 0;padding:.25em .6em;border-radius:.3em;font-weight:700}' +
    '.tc-n--bad{background:rgba(255,95,109,.2);color:#ff7b86}.tc-n--slow{background:rgba(255,195,113,.18);color:#ffc371}.tc-n--seen{background:rgba(255,255,255,.12);color:#fff}' +
    // кнопки швидкого фільтра
    '.tc-qbar{display:flex;margin:-.3em 0 .8em}.tc-qbar .tc-q{margin-right:.6em;padding:.35em .9em;font-size:.9em}.tc-qbar .tc-q.focus{outline:3px solid #fff;outline-offset:1px}.tc-qbar .tc-q.tc-on{background:rgba(255,255,255,.85)!important;color:#000!important}';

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
    var tr = q('.torrent-item__tracker');
    if (tr && /toloka|utopia|mazepa/i.test(tr.textContent)) {
      tr.innerHTML = tr.textContent.split(/\s*,\s*/).map(function (n) {
        var k = /toloka|utopia|mazepa/i.exec(n);
        return k ? '<span class="tc-t-' + k[0].toLowerCase() + '">' + esc(n) + '</span>' : esc(n);
      }).join(', ');
    }
    // 2. українське — синьо-жовтим
    var ff = q('.torrent-item__ffprobe');
    if (ff) for (var i = 0; i < ff.children.length; i++) {
      var c = ff.children[i];
      if (/^UKR\b/.test(c.textContent)) c.classList.add('tc-ua');
    }
    // 1, 6, 3 — примітки
    var notes = [];
    var bad = cantPlay(el);
    if (bad) notes.push(['bad', '⛔ ' + bad]);
    var sp2 = speedNow();
    if (sp2 && rate && rate > sp2 * 0.8) notes.push(['slow', '⏳ може підвантажувати: треба ' + Math.round(rate) + ', мережа ~' + Math.round(sp2) + ' Мбіт/с']);
    var all = watched(), w = all[btih(el)] || all[el.hash];
    if (w && w.t > 60) notes.push(['seen', '▶ переглянуто ' + hm(w.t) + (w.d ? ' з ' + hm(w.d) : '')]);
    if (notes.length) {
      var box = document.createElement('div');
      box.className = 'tc-notes';
      box.innerHTML = notes.map(function (n) { return '<span class="tc-n tc-n--' + n[0] + '">' + esc(n[1]) + '</span>'; }).join('');
      if (ff && ff.parentNode) ff.parentNode.insertBefore(box, ff.nextSibling); else item.appendChild(box);
    }
    if (!filterDone) addFilterButtons();
    window.__tcStat.n++;
    window.__tcStat.ms += Date.now() - t;
  }

  /* 1. Що цей ТВ (LG 55UK6500, 2018, webOS 4) не відтворить: AV1 (апаратно з 2020 р.),
     8K, і Dolby Vision без HDR10-основи (профіль 5: кольори зелено-фіолетові).
     DV профілю 7/8 має HDR10 — грає як HDR10, його не чіпаємо. На дисках UHD (Remux, BDRip) HDR10 є завжди.
     Так само судить ukr-torrent-priority.js (порядок списку). */
  function cantPlay(el) {
    var ff = Array.isArray(el.ffprobe) ? el.ffprobe : [];
    var v = ff.filter(function (x) { return x.codec_type == 'video'; })[0] || {};
    var vt = String((v.tags && (v.tags.title || v.tags.TITLE)) || '');
    var title = String(el.Title || '') + ' ' + vt;
    if (/^av1$/i.test(v.codec_name || '') || /\bAV1\b/i.test(el.Title || '')) return 'AV1 — цей ТВ не відтворює';
    if (v.width ? v.width > 4096 : /\b(?:4320p|8K)\b/i.test(el.Title || '')) return '8K — цей ТВ не відтворює';
    if (/dolby\s*vision|\bdovi\b|\bDV\b/i.test(title) && (/\b(?:p|profile\s*)5\b/i.test(title) && !/hdr10|hybrid|\bp[78]\b|profile\s*[78]/i.test(title) ||
      !/hdr(?!ip)|hybrid|\bp[78]\b|profile\s*[78]|remux|blu-?ray|\bbd-?rip/i.test(title)))
      return 'лише Dolby Vision — на цьому ТВ криві кольори';
    return '';
  }

  /* 6. Швидкість мережі: Lampa сама показує її в плеєрі під час торента
     (кожні 1–5 с). Раз на 15 с читаємо це число, після перегляду зберігаємо
     найбільше. Пам'ятаємо 3 останні перегляди й беремо середнє з них.
     Слабка роздача чи легкий фільм не кажуть, що повільна мережа: менше число лише потроху знижує оцінку. */
  var FAST = 300; // більше не потрібно жодному фільму; старі записи понад це — помилково прочитані «біт/с»
  function speeds() {
    var a = Lampa.Storage.get('tc_speed', '[]');
    return Array.isArray(a) ? a.filter(function (x) { return x > 0 && x <= FAST; }) : [];
  }
  function speedNow() {
    var a = speeds();
    if (!a.length) return 0;
    var sum = 0; a.forEach(function (x) { sum += x; });
    return sum / a.length;
  }
  function readSpeed() {
    var e = document.querySelector('.value--speed span');
    if (!e) return 0;
    var m = /([\d.,]+)\s*(\S+)/.exec(e.textContent || '');
    if (!m) return 0;
    var n = parseFloat(m[1].replace(',', '.')) || 0;
    if (/^[КK]/i.test(m[2])) n = n / 1000; else if (/^[ГG]/i.test(m[2])) n = n * 1000; else if (!/^[МM]/i.test(m[2])) n = 0; // «біт/с» — майже стоїть
    return Math.min(n, FAST);
  }

  /* 3. Що вже дивився: після перегляду торента зберігаємо, до якої хвилини дійшов.
     Ключ — хеш самої роздачі (btih), його ж дає плеєр; у старих записах і роздачах без magnet — хеш назви.
     Тримаємо 300 останніх. */
  function btih(el) { var m = /btih:([0-9a-f]{40})(?![0-9a-z])/i.exec(el && (el.MagnetUri || el.Link) || ''); return m ? m[1].toLowerCase() : ''; }
  function watched() { var o = Lampa.Storage.get('tc_watch', '{}'); return o && typeof o == 'object' ? o : {}; }
  function hm(sec) {
    sec = Math.round(sec); var h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60);
    return h ? h + ' г ' + m + ' хв' : m + ' хв';
  }
  var playing = null;
  if (window.Lampa && Lampa.Player && Lampa.Player.listener) {
    Lampa.Player.listener.follow('start', function (d) {
      if (playing) clearInterval(playing.timer);
      if (!d || !d.torrent_hash) { playing = null; return; }
      // З телефона чи з «Моїх торентів» роздачу вмикають без натиску в списку, тому вірити самому плеєру.
      playing = { key: lastTorrentForWatch && !btih(lastTorrentForWatch) ? lastTorrentForWatch.hash : String(d.torrent_hash).toLowerCase(), tl: d.timeline, max: 0, timer: 0 };
      var p = playing;
      p.timer = setInterval(function () { var v = readSpeed(); if (v > p.max) p.max = v; }, 15000);
    });
    Lampa.Player.listener.follow('destroy', function () {
      var p = playing; playing = null;
      if (!p) return;
      clearInterval(p.timer);
      if (p.max > 1) {
        var a = speeds();
        a.push(Math.round(Math.max(p.max, speedNow() * 0.9) * 10) / 10); while (a.length > 3) a.shift();
        Lampa.Storage.set('tc_speed', a);
      }
      var tl = p.tl || {};
      if (p.key && tl.time > 60) {
        var o = watched();
        o[p.key] = { t: Math.round(tl.time), d: Math.round(tl.duration || 0), at: Date.now() };
        var keys = Object.keys(o);
        if (keys.length > 300) {
          keys.sort(function (x, y) { return (o[x].at || 0) - (o[y].at || 0); });
          keys.slice(0, keys.length - 300).forEach(function (k) { delete o[k]; });
        }
        Lampa.Storage.set('tc_watch', o);
      }
    });
  }
  var lastTorrentForWatch = null;
  if (window.Lampa && Lampa.Listener) {
    Lampa.Listener.follow('torrent', function (e) { if (e && e.type == 'onenter') lastTorrentForWatch = e.element; });
    Lampa.Listener.follow('torrent_file', function (e) { if (e && e.type == 'list_close') lastTorrentForWatch = null; });
  }

  /* 9. Кнопки «UKR», «1080p», «4K» поруч із «Фільтр» — вмикають той самий фільтр
     Lampa одним натиском (мова Українська / якість). Додаються раз на список. */
  var filterDone = false;
  function addFilterButtons() {
    filterDone = true;
    setTimeout(function () { filterDone = false; }, 0); // наступний список — знову перевірити
    var act = Lampa.Activity.active();
    var comp = act && act.activity && act.activity.component;
    if (!comp || !comp.getFilterData || !comp.applyFilter || !comp.render) return;
    var root = comp.render(); root = root && (root[0] || root);
    var bar = root && root.querySelector ? root.querySelector('.torrent-filter') : null;
    if (!bar || (bar.nextElementSibling && bar.nextElementSibling.classList.contains('tc-qbar'))) return;
    var qbar = document.createElement('div');
    qbar.className = 'tc-qbar';
    bar.parentNode.insertBefore(qbar, bar.nextSibling); // окремий вузький рядок під панеллю — не стискає «Пошук» і «Сортувати»
    var uk = Lampa.Lang.translate('filter_lang_uk');
    var defs = [['UKR', 'lang', uk], ['RUS', 'lang', Lampa.Lang.translate('filter_lang_ru')], ['1080p', 'quality', '1080p'], ['4K', 'quality', '4k']];
    var btns = defs.map(function (d) {
      var b = document.createElement('div');
      b.className = 'simple-button simple-button--filter selector tc-q';
      b.textContent = d[0];
      qbar.appendChild(b);
      return b;
    });
    function sync() {
      var fd = comp.getFilterData() || {};
      defs.forEach(function (d, i) {
        var on = (Array.isArray(fd[d[1]]) ? fd[d[1]] : fd[d[1]] ? [fd[d[1]]] : []).indexOf(d[2]) >= 0;
        btns[i].classList.toggle('tc-on', on);
      });
    }
    defs.forEach(function (d, i) {
      window.jQuery(btns[i]).on('hover:enter', function () {
        var fd = comp.getFilterData() || {};
        var arr = Array.isArray(fd[d[1]]) ? fd[d[1]].slice() : fd[d[1]] ? [fd[d[1]]] : [];
        var at = arr.indexOf(d[2]);
        if (at >= 0) arr.splice(at, 1); else arr.push(d[2]);
        fd[d[1]] = arr;
        comp.setFilterData(fd);
        comp.applyFilter();
        comp.start(); // як після фільтра Lampa: заново підключити пульт до нового списку
        sync();
        try { Lampa.Controller.collectionFocus(btns[i], qbar); } catch (er) {}
      });
    });
    sync();
  }

  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  if (window.Lampa && Lampa.Listener) Lampa.Listener.follow('torrent', paint);

  /* Вікно «Файли»: під файлом — відео (роздільність, тривалість, кодек, бітрейт)
     і аудіодоріжки (мова, озвучка, кодек, канали, бітрейт), як у звичайній Lampa.
     Дані вже є в торенті (ffprobe від парсера) — нічого не завантажуємо.
     Малюємо один раз, під найбільшим файлом. */
  var VC = { hevc: 'H265', h264: 'H264', av1: 'AV1', vp9: 'VP9', mpeg4: 'MPEG4' };
  var CH = { 1: '1.0', 2: '2.0', 3: '2.1', 6: '5.1', 7: '6.1', 8: '7.1' };
  function rate(t, s) {
    var b = parseInt((t && (t.BPS || t['BPS-eng'])) || (s && s.bit_rate), 10) || 0;
    if (!b) return '';
    return b >= 1e6 ? Math.round(b / 1e6) + ' Мбіт/с' : Math.round(b / 1e3) + ' Кбіт/с';
  }
  function voice(t) {
    var x = String(t || '').trim();
    if (/\bkbps\b|^(e-?ac-?3|ac-?3|aac|dts|truehd|flac|opus|mp3)\b/i.test(x)) return ''; // це не озвучка, а опис кодека
    var p = x.split(/\s+[—-]\s+/);
    return p.length > 1 ? p[p.length - 1] : x;
  }
  function row(cells) {
    return '<div class="tc-fi__r selector">' + cells.map(function (c) { return '<div class="' + c[0] + '">' + esc(c[1]) + '</div>'; }).join('') + '</div>';
  }
  function fileInfo(ff) {
    var v = ff.filter(function (s) { return s.codec_type == 'video' && !(s.disposition && s.disposition.attached_pic); })[0];
    var au = ff.filter(function (s) { return s.codec_type == 'audio'; });
    var su = ff.filter(function (s) { return s.codec_type == 'subtitle'; });
    var h = '';
    if (v) {
      var t = v.tags || {};
      h += '<div class="tc-fi__h">Відео</div>' + row([
        ['tc-fi__t', v.width && v.height ? v.width + 'x' + v.height : ''],
        ['', String(t.DURATION || t['DURATION-eng'] || '').split('.')[0]],
        ['', VC[v.codec_name] || String(v.codec_name || '').toUpperCase()],
        ['', rate(t, v)]]);
    }
    if (au.length) {
      h += '<div class="tc-fi__h">Аудіодоріжки</div>';
      au.forEach(function (a, i) {
        var t = a.tags || {};
        h += row([['tc-fi__n', i + 1], ['tc-fi__l', String(t.language || t.LANGUAGE || '').toUpperCase()],
          ['tc-fi__t', voice(t.title || t.TITLE)], ['', String(a.codec_name || '').toUpperCase()],
          ['', CH[a.channels] || (a.channels ? a.channels + 'ch' : '')], ['', rate(t, a)]]);
      });
    }
    if (su.length) {
      h += '<div class="tc-fi__h">Субтитри</div><div class="tc-fi__r selector" style="display:block">' + su.map(function (s) {
        var t = s.tags || {};
        var n = String(t.language || t.LANGUAGE || '').toUpperCase();
        var ti = String(t.title || t.TITLE || '').trim();
        return '<span class="tc-fi__s">' + esc(n + (ti ? ' · ' + ti : '')) + '</span>';
      }).join('') + '</div>';
    }
    return h;
  }
  if (window.Lampa && Lampa.Listener) {
    Lampa.Listener.follow('torrent_file', function (e) {
      // ffprobe саме цієї роздачі Lampa кладе в кожен її файл (з телефона й «Моїх торентів» натиску в списку нема).
      if (!e || e.type != 'render' || !e.item || !e.items || !e.element || !Array.isArray(e.element.ffprobe)) return;
      var big = null;
      e.items.forEach(function (x) { if (!big || (x.length || 0) > (big.length || 0)) big = x; });
      if (big !== e.element) return;
      var h = fileInfo(e.element.ffprobe);
      if (h) (e.item.after ? e.item.after(h) : null);
    });
  }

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
