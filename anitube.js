// Lampa plugin "Кіно UA" (formerly "Аніме UA") for the TV (file name anitube.js kept: Lampa already has its address). Lampa loads
// it from GitHub Pages (lampa-plugins repository) or from our helper (browser-helper/helper.js,
// http://127.0.0.1:8765); the helper on the TV does the requests a page cannot (those that need a site's
// Referer, MOON's stream). Source: Claude Space PC/LG-TV.
// Built like Lampa's online plugins (online_mod by nb557, the BwaRC "Онлайн" plugin): a card button opens a
// screen with the poster, "Джерело" (the site: AniTube, AnimeON, Mikai, AniLibria, AnimeLib, YummyAnime, YummyAni, UAFlix, Eneyida, UASerials, Serialno, BambooUA, Unimay), a Filter
// (title/season found there, voice-over), a search for one's own query and the list of episodes; an
// episode plays in Lampa's own player with the voice-over's episodes as its playlist. The choice is
// remembered per title. A site's result is taken only when its name and year match the card (names
// include TMDB's English and alternative titles); the viewer's own search lists results to pick from.
// Players: MOON (AniTube, AnimeON) — our helper reads each episode's signed HLS stream out of MOON's page;
// AniLibria — its own files up to 1080p, from its open API; Kodik (AnimeLib, YummyAnime, YummyAni; 720p at most, so the last resort everywhere) — its HLS links are read as online_mod does; ZetVideo (UAFlix), HDVB (Eneyida, UASerials), BambooUA, Unimay — plain HLS; Tortuga (Serialno, Mikai) — its own script reads the playlist. ASHDI (AnimeUA, AniTube's fallback) — over plain http, its https certificate being unknown to this TV's 2018
// certificates and FENIX does not start here. A new site is one more entry in SOURCES. ES5 for Chromium 53.
(function () {
  'use strict';
  if (window.claudespaceAnitube) {
    // The TV may load the CUB copy before its local copy. Upgrade the shared
    // source object without registering another button or another component.
    var existing = window.claudespaceAnitubeApi;
    if (existing && existing.sources) {
      existing.sources.forEach(function (source) { if (source.name === 'animelib') source.native = true; });
      try { var upgradeLog = new XMLHttpRequest(); upgradeLog.open('POST', 'http://127.0.0.1:8765/log'); upgradeLog.send('[anitube] local native-animelib-v1 applied'); } catch (ignore) {}
    }
    return;
  }
  window.claudespaceAnitube = true;

  var HELPER = 'http://127.0.0.1:8765';
  // AniTube links MOON's pages on moonanime.net since October 2026; the same page is on moonanime.art, the
  // address our helper takes.
  var MOON = /^https:\/\/moonanime\.(?:art|net)\/iframe\/([A-Za-z0-9_-]+)/;
  var CHOICE_KEY = 'cs_anitube_choice';
  // "Усі джерела": the season and the voice-over are chosen among all sites at once. Every card opens so; one site
  // picked in "Джерело" is kept (`one`) for that title only.
  // A plain box, not an SVG: Lampa's styles stretch an SVG over the whole menu row.
  var UA_FLAG = '<span style="display:inline-block;width:1.2em;height:.8em;margin-left:.5em;vertical-align:middle;border-radius:.1em;' +
    'background:linear-gradient(#0057b7 50%,#ffd700 50%)"></span>';

  // Messages go to the helper's log on the TV: Lampa itself cannot be inspected from the PC.
  function log(text) {
    if (window.csAsk) return;
    try { var x = new XMLHttpRequest(); x.open('POST', HELPER + '/log'); x.send('[anitube] ' + text); } catch (e) {}
  }


  // The phone app (phone-app/android/assets/voices.js) looks for voice-overs with these same sources and reads the
  // sites in its own way. What only the helper of the TV can read is left to the TV.
  var TV_ONLY = 'читає лише телевізор';
  function request(url, done, post, language) {
    if (window.csAsk) return window.csAsk(url, done, post, language);
    var x = new XMLHttpRequest();
    x.open(post ? 'POST' : 'GET', url);
    if (post) x.setRequestHeader('Content-Type', 'application/x-www-form-urlencoded');
    if (language) x.setRequestHeader('Accept-Language', language);
    x.timeout = 20000;
    x.onload = function () {
      var wait = x.status === 429 && /"wait":(\d+)/.exec(x.responseText);
      done(x.status === 200 ? null : x.status === 429 ? 'забагато запитів, зачекайте' + (wait ? ' ' + wait[1] + ' с' : '') : 'HTTP ' + x.status, x.responseText);
    };
    x.onerror = function () { done('мережа недоступна (чи запущено «Наш браузер»?)'); };
    x.ontimeout = function () { done('сайт не відповідає'); };
    x.send(post || null);
  }
  function getJson(url, done, language) {
    request(url, function (error, text) {
      if (error) return done(error);
      var data;
      try { data = JSON.parse(text); } catch (e) { return done('незрозуміла відповідь сайту'); }
      done(null, data);
    }, null, language);
  }
  function html(text) { return new DOMParser().parseFromString(text, 'text/html'); }
  // A season mark at the end of any of a title's names (sites with a title per season): "Сезон 3", "Hyakushou
  // Kizoku S3", "Shiguang Dailiren III", "Агенти Часу 3", "Провожающая в последний путь Фрирен 2". The highest.
  function seasonMark(names) {
    var roman = {II: 2, III: 3, IV: 4, V: 5, VI: 6}, best = 1;
    names.forEach(function (name) {
      var m, s = 1;
      name = String(name || '').trim();
      if (/сезон/i.test(name)) s = seasonOf(name);
      else if ((m = /\bS(\d{1,2})$/i.exec(name))) s = +m[1];
      else if ((m = /\s(II|III|IV|V|VI)$/.exec(name))) s = roman[m[1]];
      // "Кайдзю № 8" is a name, not its eighth season.
      else if (!/(?:№|\bno\.?)\s*\d$/i.test(name) && (m = /\s(\d)$/.exec(name))) s = +m[1];
      if (s > best) best = s;
    });
    return best;
  }
  function seasonOf(title) { var m = /(\d+)\s*сезон/i.exec(title || '') || /сезон\s*(\d+)/i.exec(title || ''); return m ? +m[1] : 1; }
  function moonPage(url) { var m = MOON.exec(url || ''); return m ? 'https://moonanime.art/iframe/' + m[1] : ''; }
  function moonStream(page) { return page ? HELPER + '/moon/hls.m3u8?url=' + encodeURIComponent(page) : ''; }
  // MOON's HLS master (served by our helper) → done(error, best variant, {"1080p": url, …}) for Lampa's
  // player: it starts at the best quality instead of hls.js's guess, and offers the others.
  function moonVariants(page, done) {
    if (!moonStream(page)) return done('серія без плеєра MOON');
    // The helper reads the signed address out of the page; the playlist is read here, since the certificate
    // of its server (s.moonanime.net) is one the helper's old Node does not accept.
    getJson(HELPER + '/moon/stream?url=' + encodeURIComponent(page), function (error, data) {
      if (error || !data || !data.url) return done(error || 'MOON не дав відео');
      hlsVariants(data.url, done);
    });
  }
  var moonState;
  function moonWorks(page, done) {
    if (moonState !== undefined) return done(moonState);
    moonVariants(moonPage(page), function (error, url) { moonState = !error && !!url; done(moonState); });
  }
  // PeerTube in UA: an open API; the playlist goes through the helper (see /peertube there).
  var PEERTUBE = /^https:\/\/peertube\.in\.ua\/videos\/embed\/([A-Za-z0-9-]{10,40})/;
  function peertubeStream(page, done) {
    getJson('https://peertube.in.ua/api/v1/videos/' + PEERTUBE.exec(page)[1], function (error, data) {
      var list = !error && data && data.streamingPlaylists && data.streamingPlaylists[0];
      var path = list && /^https:\/\/media\.peertube\.in\.ua(\/streaming-playlists\/.+-master\.m3u8)$/.exec(list.playlistUrl);
      if (!path) return done(error || 'PeerTube не дав відео');
      var qualities = {}, best = 0;
      (list.files || []).forEach(function (f) {
        var h = f.resolution && f.resolution.id;
        if (!h) return;
        qualities[qualityName(h)] = HELPER + '/peertube/' + h + '.m3u8?p=' + path[1];
        if (h > best) best = h;
      });
      // The TV's own player: with hls.js the webOS clears its memory every 5 s and the panel freezes for 0.5–0.8 s.
      done(best ? null : 'PeerTube не дав відео', best && qualities[qualityName(best)], qualities, true);
    });
  }
  function bySubs(a, b) { return a.subs - b.subs; }
  // What a title opens with when nothing is remembered: the earliest season (sites list voice-overs in any
  // order: "Доктор Хто" opened at season 9), there a voice-over with its first episode, not subtitles, not from Kodik.
  function firstVoice(list) {
    var best = 0, top = null;
    list.forEach(function (v, i) {
      var whole = !v.episodes || v.episodes.some(function (e) { return e.number === 1; });
      var rank = (v.season || (v.season === 0 ? 1000 : 1)) * 8 + (v.subs ? 4 : 0) + (whole ? 0 : 2) + (v.kodik ? 1 : 0);
      if (top === null || rank < top) { top = rank; best = i; }
    });
    return list.some(function (v) { return v.season > 1 || v.kodik; }) ? best : 0;
  }
  // The site a card opens on: the first in the order that has the title, once those before it answered. A site that
  // has only later seasons ("Доктор Стоун" on AniTube: the 4th alone) waits for one with the first (late: no more).
  // found[i]: undefined — not answered yet, null — no title, else {season: its earliest, russian, kodik}. Gives {at} or {wait}.
  // Russian voices with the first season do not take the card from Ukrainian ones. A site with nothing but Kodik waits too.
  // skip: one before it has been silent for too long, the card opens without it.
  function openingSite(found, count, late, skip) {
    var kept = -1;
    function flaw(f) { return (f.season > 1 ? f.season * 2 : 0) + (f.kodik ? 1 : 0); }
    for (var k = 0; k < count; k++) {
      if (found[k] === undefined) { if (kept < 0 && !skip) return {}; continue; }
      if (!found[k]) continue;
      if (kept >= 0 && found[k].russian && !found[kept].russian) continue;
      if (!flaw(found[k])) return {at: k};
      if (kept < 0 || flaw(found[k]) < flaw(found[kept])) kept = k;
    }
    if (kept < 0) return {};
    for (k = 0; k < count && !late; k++) if (found[k] === undefined) return {wait: true};
    return {at: kept};
  }
  function attr(el, name) { return el.getAttribute(name) || ''; }

  // Kodik (the player of AnimeLib and YummyAnime), the way online_mod reads it: the episode's page carries
  // urlParams and vInfo, the player script names the POST address (atob), the answer lists HLS links per
  // quality, each ROT18 + base64. Its CDN allows any origin, so Lampa plays the link itself.
  // Streams tried in the TV's own player: it starts them in 2.5–3 s (hls.js: 6–8 s), and the panel does not
  // freeze (with hls.js the webOS clears its memory every 5 s, 0.5–0.9 s each time). Others stay with hls.js.
  // AniLibria since 28.12.2026: it has pieces of 23–27 MB among those of 4, hls.js took 80–130 MB more for one of them
  // and the TV closed Lampa in the middle of an episode; with the TV's own player Lampa's memory does not change.
  var TV_PLAYER = /^https:\/\/(?:[\w-]+\.)*(?:tortuga\.tw|solodcdn\.com|hdvbua\.pro|zetvideo\.net|libria\.fun)\//;
  var KODIK = 'https://kodikplayer.com', kodikInfo = '';
  function kodikUrl(link) { return /^\/\//.test(link) ? 'https:' + link : link; }
  function kodikDecode(s) {
    if (/^(https?:)?\/\//.test(s)) return s;
    try { return atob(s.replace(/[a-zA-Z]/g, function (x) { return String.fromCharCode((x <= 'Z' ? 90 : 122) >= (x = x.charCodeAt(0) + 18) ? x : x - 26); })); } catch (e) { return ''; }
  }
  function kodikStream(link, done) {
    request(kodikUrl(link), function (error, page) {
      if (error) return done(error);
      page = page.replace(/\n/g, '');
      var params = /\burlParams = '([^']+)'/.exec(page), type = /\b(?:videoInfo|vInfo)\.type = '([^']+)'/.exec(page),
        hash = /\b(?:videoInfo|vInfo)\.hash = '([^']+)'/.exec(page), id = /\b(?:videoInfo|vInfo)\.id = '([^']+)'/.exec(page),
        script = /<script [^>]*\bsrc="(\/assets\/js\/app\.player_single[^"]+)"/.exec(page), p;
      try { p = JSON.parse(params[1]); } catch (e) { return done('Kodik: незнайома сторінка плеєра'); }
      if (!type || !hash || !id || !script) return done('Kodik: незнайома сторінка плеєра');
      var body = ['d=' + p.d, 'd_sign=' + p.d_sign, 'pd=' + p.pd, 'pd_sign=' + p.pd_sign, 'ref=' + p.ref, 'ref_sign=' + p.ref_sign,
        'bad_user=true', 'cdn_is_working=true', 'type=' + type[1], 'hash=' + hash[1], 'id=' + id[1], 'info=%7B%7D'].join('&');
      function links() {
        request(KODIK + kodikInfo, function (error, text) {
          var json, best = 0, qualities = {};
          try { json = JSON.parse(text); } catch (e) {}
          if (error || !json || !json.links) return done(error || 'Kodik не дав відео');
          Object.keys(json.links).forEach(function (q) {
            var src = json.links[q][0] && kodikDecode(json.links[q][0].src);
            if (!src) return;
            // Kodik sometimes advertises 720 and 480 for the same 480.mp4.
            var file = /\/(360|480|720|1080)\.mp4(?=[:/?#]|$)/i.exec(src.split('?')[0]);
            var height = file ? +file[1] : +q;
            qualities[qualityName(height)] = kodikUrl(src);
            if (height > best) best = height;
          });
          var url = best && qualities[qualityName(best)];
          done(url ? null : 'Kodik не дав відео', url, qualities, TV_PLAYER.test(url));
        }, body);
      }
      if (kodikInfo) return links();
      request(KODIK + script[1], function (error, js) {
        var m = !error && /\$\.ajax\({type: *"POST", *url: *atob\("([^"]+)"\)/.exec(js.replace(/\n/g, ''));
        try { kodikInfo = m ? atob(m[1]) : ''; } catch (e) { kodikInfo = ''; }
        if (!/^\//.test(kodikInfo)) { kodikInfo = ''; return done('Kodik: незнайомий плеєр'); }
        links();
      });
    });
  }
  // Kodik gives 720p at most: known without a request. What only Kodik has is marked and stays in every list, after all
  // the rest: x — a voice-over, a site's entry {voice} or a studio's row.
  function kodikVoice(v) { v.kodik = v.asked = true; v.quality = '720p'; return v; }
  function kodikLast(list) {
    function only(x) { return !!(x.voice || x).kodik; }
    return list.filter(function (x) { return !only(x); }).concat(list.filter(only));
  }
  // A Kodik serial or film page: its voice-overs (each its own serial/film page) and the episodes of
  // the one shown.
  function kodikPage(link, done) {
    request(kodikUrl(link), function (error, text) {
      if (error) return done(error);
      var doc = html(text), voices = [], episodes = [];
      [].forEach.call(doc.querySelectorAll('option[data-media-id]'), function (o) {
        var type = attr(o, 'data-media-type') || 'serial';
        voices.push({title: attr(o, 'data-title') + (attr(o, 'data-translation-type') === 'subtitles' ? ' (субтитри)' : ''),
          subs: attr(o, 'data-translation-type') === 'subtitles', link: KODIK + '/' + type + '/' + attr(o, 'data-media-id') + '/' + attr(o, 'data-media-hash') + '/720p'});
      });
      var seen = {};
      [].forEach.call(doc.querySelectorAll('option[data-id][data-hash]'), function (o) {
        // The page lists the episodes twice (two layouts).
        if (seen[attr(o, 'data-id')]) return;
        seen[attr(o, 'data-id')] = true;
        var n = +o.getAttribute('value') || episodes.length + 1;
        episodes.push({title: n + ' серія', number: n, kodik: true, link: KODIK + '/seria/' + attr(o, 'data-id') + '/' + attr(o, 'data-hash') + '/720p'});
      });
      done(null, voices, episodes);
    });
  }

  // Sites. Each one: search(query, done) → [{title, original, year, season, id}];
  // voices(item, done) → [{title, subs, episodes: [{title, number, poster}] or load(done) giving them}];
  // page(episode, done) → the episode's MOON player page.
  var anitubeAlt = {};
  // AniTube's own search at times finds nothing at all (22.12.2026: not even in a PC browser). Its site map
  // lists every title page by a transliterated Ukrainian name, so the title is looked up there. The names
  // drop some vowels ("titanv", "svt"), so only the consonants are compared. The map is read once a session.
  var anitubeMap = null, SKELETON = {'б': 'b', 'в': 'v', 'г': 'g', 'ґ': 'g', 'д': 'd', 'ж': 'zh', 'з': 'z', 'к': 'k', 'л': 'l', 'м': 'm', 'н': 'n',
    'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'ф': 'f', 'х': 'h', 'ц': 'c', 'ч': 'ch', 'ш': 'sh', 'щ': 'sch'};
  function skeleton(name) {
    return String(name || '').toLowerCase().replace(/[а-яіїєґё]/g, function (c) { return SKELETON[c] || ''; }).replace(/[ʼ’'`]/g, '')
      .split(/[^a-z0-9]+/).map(function (w) { return w.replace(/[aeiouy]/g, ''); })
      .filter(function (w) { return w.length > 1 && !/^(\d+|szn|chstn|flm|v)$/.test(w); });
  }
  // Without the map nothing is known of the title: "does not answer", not "has none". A refusal is not asked again for 10 minutes.
  var anitubeShut = 0;
  function anitubeByMap(query, done) {
    if (!/[а-яіїєґ]{3}/i.test(query)) return done([]);
    function pick() {
      var words = skeleton(query), found;
      if (!words.length) return done([]);
      found = anitubeMap.map(function (t) {
        var same = words.filter(function (w) { return t.words.indexOf(w) >= 0; }).length;
        return {href: t.href, score: 2 * same / (words.length + t.words.length)};
      }).filter(function (t) { return t.score > 0.6; }).sort(function (a, b) { return b.score - a.score; }).slice(0, 5);
      // "Фрірен: після кінця пригоди" is "Фрірен, що проводжає в останню путь" there: a word that few titles have
      // is enough to read their pages, and the names on them tell (matches).
      if (!found.length) words.filter(function (w) { return w.length > 3; }).some(function (w) {
        var rare = anitubeMap.filter(function (t) { return t.words.indexOf(w) >= 0; });
        if (rare.length > 5) return false;
        found = rare;
        return rare.length;
      });
      done(found.map(function (t) { return t.href; }));
    }
    if (anitubeMap) return pick();
    if (Date.now() < anitubeShut) return done(null, 'сайт не відповідає як слід');
    request(ANITUBE.site + '/sitemap.xml', function (error, text) {
      var links = !error && text.match(/https:\/\/anitube\.in\.ua\/\d+-[^<\/]+\.html/g);
      if (!links) { anitubeShut = Date.now() + 600000; return done(null, 'сайт не відповідає як слід'); }
      anitubeMap = links.map(function (href) {
        return {href: href, words: skeleton(href.replace(/^.*\/\d+-|\.html$/g, ''))};
      });
      pick();
    });
  }
  // The names on a title page: until December 2026 in its share links, now in the heading and in the site's own notes
  // beside it ("Альтернативні назви", "Японська назва").
  function anitubeNames(page) {
    var text = String(page || ''), out = [], m = /intent\/tweet\?text=([^"&]*)/.exec(text), own = text.slice(Math.max(0, text.indexOf('id="full_title"')));
    function plus(value, by) { String(value || '').replace(/&amp;/g, '&').replace(/&#0?39;|&quot;/g, "'").split(by).forEach(function (n) { n = n.replace(/(%20|\s)+https?:.*$/, '').trim(); if (n && out.indexOf(n) < 0) out.push(n); }); }
    plus((/<h1[^>]*>([^<]+)/.exec(own) || [])[1], ' / ');
    plus(m && m[1], ' / ');
    plus((/Альтернативні назви:<\/span>([^<]*)/.exec(own) || [])[1], /,\s+| \/ /);
    plus((/Японська назва:<\/span>([^<]*)/.exec(own) || [])[1], ' / ');
    return {names: out, year: +((/\/xfsearch\/year\/(\d{4})/.exec(own) || /Рік виходу[^0-9]{0,80}(\d{4})/.exec(own) || [0, 0])[1])};
  }
  // A title page → a search result; one page after another: the site answers 429 to a burst.
  function anitubePages(hrefs, done) {
    var out = [];
    (function next(i) {
      if (i >= hrefs.length) return done(null, out);
      request(hrefs[i], function (error, page) {
        var own = anitubeNames(error ? '' : page), parts = own.names;
        if (parts[0]) out.push({title: parts[0], alt: parts.slice(1), year: own.year, season: seasonOf(parts[0]), id: hrefs[i]});
        next(i + 1);
      });
    }(0));
  }
  var ANITUBE = {
    name: 'anitube', title: 'AniTube', site: 'https://anitube.in.ua',
    // Search by GET (since 12.2026 a POST search returns the empty form): results are .as-news blocks
    // (the older .story ones still read), the year from "Рік виходу аніме: 2023".
    search: function (query, done) {
      request(ANITUBE.site + '/index.php?do=search&subaction=search&story=' + encodeURIComponent(query), function (error, text) {
        if (error) return done(error);
        var out = [], seen = {};
        [].forEach.call(html(text).querySelectorAll('.as-news, .story'), function (story) {
          var a = story.querySelector('.title2 a[href], h2 a[href]'), year = story.querySelector('a[href*="/xfsearch/year/"]');
          var href = a && a.getAttribute('href');
          if (!href || seen[href] || !/^https?:\/\/anitube\.in\.ua\/\d+-[^\/]+\.html$/.test(href)) return;
          seen[href] = true;
          var title = (a.textContent || '').replace(/\s+/g, ' ').trim(), y = /Рік виходу[^0-9]{0,40}(\d{4})/.exec(story.textContent || '');
          out.push({title: title, year: year ? +year.textContent : y ? +y[1] : 0, season: seasonOf(title), id: href});
        });
        // The listing has only the Ukrainian name, often another translation than TMDB's ("…що проводжає в
        // останню путь" / "…після кінця пригоди"): the original one is in each page's share links ("… / Sousou no Frieren").
        // Each page once per session and three at most per search: the site answers 429 to a burst.
        out = out.slice(0, 3);
        var left = out.length;
        if (!left) return anitubeByMap(query, function (hrefs, error) { if (hrefs) anitubePages(hrefs, done); else done(error); });
        out.forEach(function (t) {
          function use(alt) { if (alt && alt.length) t.alt = alt; if (!--left) done(null, out); }
          if (anitubeAlt[t.id]) return use(anitubeAlt[t.id]);
          request(t.id, function (error, page) {
            var alt = error ? [] : anitubeNames(page).names;
            if (!error) anitubeAlt[t.id] = alt;
            use(alt);
          });
        });
      });
    },
    voices: function (item, done) {
      request(item.id, function (error, page) {
        if (error) return done(error);
        var hash = /dle_login_hash\s*=\s*'([0-9a-f]+)'/.exec(page), id = /\/(\d+)-/.exec(item.id);
        if (!id) return done('не знайдено номер сторінки');
        // Through our helper: the site answers this request only with its own Referer.
        getJson(HELPER + '/anitube/playlists?news_id=' + id[1] + '&user_hash=' + (hash ? hash[1] : ''), function (error, data) {
          if (error) return done(error);
          if (!data.success || !data.response) return done('на сторінці немає плеєра');
          var doc = html(data.response), names = {}, groups = {}, order = [];
          [].forEach.call(doc.querySelectorAll('li[data-id]'), function (li) {
            var key = li.getAttribute('data-id'), file = li.getAttribute('data-file'), text = (li.textContent || '').trim();
            if (!file) { names[key] = text; return; }
            if (!groups[key]) { groups[key] = []; order.push(key); }
            groups[key].push({title: text, number: +(/\d+/.exec(text) || [groups[key].length + 1])[0], page: file});
          });
          // Each voice-over has its episodes per player, not always the same ones. Per episode the best one
          // that plays here: ASHDI (1080p, over http), then Tortuga, PeerTube, then MOON (via the helper; down
          // since 12.2026: its pages are encrypted anew); FENIX does not play on this TV.
          var voices = {}, voiceOrder = [];
          order.forEach(function (key) {
            var first = groups[key][0].page, moon = !!moonPage(first), ashdi = /^https?:\/\/ashdi\.vip\//.test(first),
              tortuga = /^https?:\/\/tortuga\.tw\//.test(first), peertube = !!PEERTUBE.exec(first), rank = ashdi ? 4 : tortuga ? 3 : peertube ? 2 : 1;
            if (!moon && !ashdi && !tortuga && !peertube) return;
            var parts = [], path = key.split('_');
            for (var i = 2; i <= path.length; i++) { var name = names[path.slice(0, i).join('_')]; if (name) parts.push(name); }
            // The player name says nothing to the viewer.
            if (/^ПЛ[ЕЄ]+Р\s/i.test(parts[parts.length - 1])) parts.pop();
            var subs = /СУБТИТР/i.test(parts.join(' '));
            parts = parts.filter(function (p) { return !/^(ОЗВУЧ[А-ЯІЇЄҐ]*|СУБТИТРИ)$/i.test(p); });
            var title = parts.join(' · ') + (subs ? ' (субтитри)' : '');
            if (!voices[title]) { voices[title] = {title: title, subs: subs, byNumber: {}}; voiceOrder.push(title); }
            groups[key].forEach(function (e) {
              var had = voices[title].byNumber[e.number];
              if (!had || rank > had.rank) voices[title].byNumber[e.number] = {title: e.title, number: e.number, page: e.page, ashdi: ashdi, tortuga: tortuga, peertube: peertube, rank: rank};
            });
          });
          var list = voiceOrder.map(function (title) {
            var v = voices[title], byNumber = v.byNumber;
            return {title: v.title, subs: v.subs, episodes: inOrder(Object.keys(byNumber).map(function (n) { return byNumber[n]; }))};
          }).filter(function (v) { return v.episodes.length; }).sort(bySubs);
          function moonOnly(v) { return v.episodes.every(function (e) { return moonPage(e.page); }); }
          var only = list.filter(moonOnly);
          if (!only.length) return done(null, list);
          // A voice-over that only MOON has, while MOON does not play here: said in its name, and last.
          moonWorks(only[0].episodes[0].page, function (works) {
            if (works) return done(null, list);
            only.forEach(function (v) { v.title += ' (лише MOON — не грає)'; });
            done(null, list.filter(function (v) { return only.indexOf(v) < 0; }).concat(only));
          });
        });
      });
    },
    queries: function (n) { return [n.uk, n.original, n.romaji, n.en]; },
    stream: function (episode, done) {
      if (episode.ashdi) return ashdiStream(episode.page, done);
      if (episode.tortuga) return tortugaFile(episode.page, function (error, file) {
        var v = !error && tortugaVoices(file, 'AniTube')[0];
        if (!v) return done(error || 'Tortuga не дав відео');
        hlsVariants(v.episodes[0].file, done);
      });
      if (episode.peertube) return peertubeStream(episode.page, done);
      moonVariants(moonPage(episode.page), done);
    }
  };

  // animeon.club: a JSON API (the site's own), with the English name and the season of each title.
  var ANIMEON = {
    name: 'animeon', title: 'AnimeON', api: 'https://animeon.club/api',
    search: function (query, done) {
      getJson(ANIMEON.api + '/anime/search?text=' + encodeURIComponent(query), function (error, data) {
        if (error) return done(error);
        done(null, ((data && data.result) || []).map(function (a) {
          return {title: a.titleUa || a.titleEn, original: a.titleEn, year: parseInt(a.releaseDate, 10) || 0, season: a.season || seasonOf(a.titleUa), film: a.type === 'movie' || undefined, id: a.id};
        }));
      });
    },
    voices: function (item, done) {
      getJson(ANIMEON.api + '/player/' + item.id + '/translations', function (error, data) {
        if (error) return done(error);
        var ashdi = [], moon = [];
        ((data && data.translations) || []).forEach(function (t) {
          var tr = t.translation || {}, players = t.player || [];
          var p = players.filter(function (entry) { return /^ashdi$/i.test(entry.name); })[0] ||
                  players.filter(function (entry) { return /^moon$/i.test(entry.name); })[0];
          if (!p || !p.id || !tr.id || !tr.name) return;
          var useAshdi = /^ashdi$/i.test(p.name);
          var subs = !!tr.isSub || /субтитр/i.test(tr.name);
          var title = tr.name.trim();
          (useAshdi ? ashdi : moon).push({
            title: title + (subs && !/субтитр/i.test(title) ? ' (субтитри)' : ''), subs: subs,
            load: function (ready) {
              // Keep the selected studio and player for every episode.
              var url = ANIMEON.api + '/player/' + item.id + '/episodes?take=1000&skip=-1&playerId=' +
                p.id + '&translationId=' + tr.id + '&includeAlternative=' + (useAshdi ? 'false' : 'true');
              getJson(url, function (error, data) {
                if (error) return ready(error);
                var episodes = ((data && data.episodes) || []).filter(function (e) {
                  return e && e.id && isFinite(+e.episode) && e.episode != null;
                }).map(function (e) {
                  return {title: e.episode + ' серія', number: +e.episode, poster: e.poster, id: e.id, ashdi: useAshdi};
                });
                ready(null, inOrder(episodes));
              });
            }
          });
        });
        // A successful ASHDI probe must not make broken MOON-only voices appear playable.
        done(null, (ashdi.length ? ashdi : moon).sort(bySubs));
      });
    },
    queries: function (n) { return [n.uk, n.en, n.original]; },
    stream: function (episode, done) {
      getJson(ANIMEON.api + '/player/' + episode.id + '/episode', function (error, data) {
        if (error) return done(error);
        var page = data && data.videoUrl || '';
        if (!episode.ashdi) return moonVariants(moonPage(page), done);
        if (!/^https?:\/\/ashdi\.vip\/vod\/\d+\/?(?:\?|$)/i.test(page)) return done('AnimeON не дав посилання ASHDI');
        done = withDub(page, done);
        ashdiPlaylist(page, function (error, master) {
          if (error) return done(error);
          if (typeof master !== 'string' || !/^https?:\/\/ashdi\.vip\/[^\s]+\.m3u8(?:\?|$)/i.test(master))
            return done('AnimeON: немає плейлиста ASHDI');
          // AnimeON masters advertise the actual variants. Use only the listed heights.
          hlsVariants(ashdiHttp(master), function (error, url, qualities) {
            if (error || !qualities) return done(error || 'AnimeON: немає якостей ASHDI');
            done(null, url, qualities, true);
          });
        });
      });
    }
  };

  // Kodik voice-overs: episodes come from each voice-over's own Kodik page; a film is its page itself.
  function kodikVoices(voices, episodes) {
    return voices.map(function (v) {
      return kodikVoice({title: v.title, subs: v.subs, load: function (ready) {
        kodikPage(v.link, function (error, more, list) {
          if (error) return ready(error);
          ready(null, list.length ? list : [{title: '1 серія', number: 1, kodik: true, link: v.link}]);
        });
      }});
    }).sort(bySubs);
  }

  // yummyanime.tv (Russian titles): a DLE site; the title page's player slot "Kodik" comes from its
  // controller.php as a Kodik serial page with all voice-overs.
  var YUMMY = {
    name: 'yummy', title: 'YummyAnime', site: 'https://yummyanime.tv', russian: true, wide: true,
    search: function (query, done) {
      request(YUMMY.site + '/index.php?do=search', function (error, text) {
        if (error) return done(error);
        var out = [];
        [].forEach.call(html(text).querySelectorAll('.movie-item'), function (item) {
          var a = item.querySelector('a.movie-item__link[href]'), t = item.querySelector('.movie-item__title'), y = item.querySelector('.movie-item__meta');
          if (!a || !t) return;
          var title = (t.textContent || '').trim();
          out.push({title: title, year: +((/(\d{4})/.exec(y ? y.textContent : '') || [0, 0])[1]), season: seasonOf(title), id: YUMMY.site + a.getAttribute('href').replace(/^https?:\/\/[^\/]+/, '')});
        });
        done(null, out);
      }, 'do=search&subaction=search&story=' + encodeURIComponent(query));
    },
    voices: function (item, done) {
      request(item.id, function (error, page) {
        var id = !error && /data-player-anime-id="(\d+)"/.exec(page);
        if (error || !id) return done(error || 'на сторінці немає плеєра');
        (function slot(n) {
          if (n > 3) return done('на сторінці немає плеєра Kodik');
          // Through our helper: the site answers this request only with its own Referer.
          getJson(HELPER + '/yummy/player?id=' + id[1] + '&slot=' + n, function (error, out) {
            var src = out && out.data && out.data.src;
            if (error || !src || !/kodik/.test(src)) return slot(n + 1);
            kodikPage(src, function (error, voices, episodes) {
              if (error) return done(error);
              done(null, voices.length ? kodikVoices(voices, episodes) : [kodikVoice({title: 'Kodik', subs: false, episodes: episodes})]);
            });
          });
        }(0));
      });
    },
    queries: function (n) { return [n.ru, n.en, n.romaji]; },
    // It searches by aliases, but its results show only Russian names.
    aliases: function (page) { return said((/itemprop="alternativeHeadline"[^>]*>([^<]+)/.exec(page) || [])[1]); },
    stream: function (episode, done) { kodikStream(episode.link, done); }
  };

  // animesss.com (Russian titles): a DLE site, one page a season. The voice list of a page names the two players of
  // yummyanime.tv: Kodik by its voice-overs (they are here) and Parlorate by its number (PARLORATE takes it: some titles have it only here).
  var ANIMESSS = {
    name: 'animesss', title: 'AnimeSSS', site: 'https://animesss.com', russian: true, wide: true,
    search: function (query, done) {
      // It knows nothing but Russian names.
      if (!/[а-яё]/i.test(query)) return done(null, []);
      request(ANIMESSS.site + '/index.php?do=search&subaction=search&story=' + encodeURIComponent(query), function (error, text) {
        if (error) return done(error);
        var out = [];
        [].forEach.call(html(text).querySelectorAll('a.poster[href]'), function (a) {
          var t = a.querySelector('.poster__title'), y = a.querySelector('.poster__meta'), id = /\/\d+-[^\/]*\.html$/.test(a.getAttribute('href'));
          if (!t || !id) return;
          var title = (t.textContent || '').trim();
          out.push({title: title, year: +((/(\d{4})/.exec(y ? y.textContent : '') || [0, 0])[1]), season: seasonMark([title]), film: !!a.querySelector('.poster__label') && /фильм/i.test(a.querySelector('.poster__label').textContent) || /полнометр/i.test(y ? y.textContent : ''), drawn: true,
            id: ANIMESSS.site + a.getAttribute('href').replace(/^https?:\/\/[^\/]+/, '')});
        });
        // Some titles stand in the list without their name: their own page tells it.
        var bare = out.filter(function (t) { return !t.title; }).slice(0, 6), left = bare.length;
        function named() { done(null, out.filter(function (t) { return t.title; })); }
        if (!left) return named();
        bare.forEach(function (t) {
          request(t.id, function (error, page) {
            var m = !error && /property="og:title" content="([^"]+)"/.exec(page);
            if (m) { t.title = said(m[1].replace(/\s+—\s+смотреть.*$/i, '')).join(' / '); t.season = seasonMark([t.title]); t.alt = ANIMESSS.aliases(page); }
            if (!--left) named();
          });
        });
      });
    },
    // The voice list → done(error, {frame: Parlorate's number or 0, kodik: [{title, subs, link}]}).
    players: function (item, done) {
      request(ANIMESSS.site + '/index.php?controller=ajax&mod=animesss_playlist&action=load_player&news_id=' + (/\/(\d+)-[^\/]*$/.exec(item.id) || [0, 0])[1], function (error, text) {
        if (error) return done(error);
        var out = {frame: 0, kodik: []};
        [].forEach.call(html(text).querySelectorAll('.b-translator__item'), function (li) {
          var link = attr(li, 'data-this-link'), id = /(?:^|&)id=(\d+)/.exec(attr(li, 'data-player-query'));
          if (id) { out.frame = out.frame || +id[1]; return; }
          if (!/^(?:https:)?\/\/kodikplayer\.com\/(?:serial|season|seria|video|film)\//.test(link)) return;
          var title = (li.textContent || '').replace(/\s+/g, ' ').trim(), subs = /субтитр|subtitles/i.test(title);
          if (subs) title = (title.replace(/[\s|.]*(?:субтитры|subtitles)$/i, '') || 'Субтитры') + ' (субтитри)';
          out.kodik.push({title: title, subs: subs, link: kodikUrl(link)});
        });
        done(null, out);
      });
    },
    voices: function (item, done) {
      ANIMESSS.players(item, function (error, p) { done(error, error ? [] : kodikVoices(p.kodik, [])); });
    },
    queries: function (n) { return [n.ru]; },
    aliases: function (page) { return said((/class="pmovie__original-title"[^>]*>([^<]+)/.exec(page) || [])[1]); },
    stream: function (episode, done) { kodikStream(episode.link, done); }
  };

  // SameBand (sameband.studio): the Russian dubs of one studio, a hundred of new anime in a real 1080p. One page lists them all;
  // the player's playlist is a plain text of HLS addresses, a file for each quality.
  var SAMEBAND = {
    name: 'sameband', title: 'SameBand', site: 'https://sameband.studio', russian: true, wide: true, all: null,
    list: function (done) {
      if (SAMEBAND.all) return done(null, SAMEBAND.all);
      request(SAMEBAND.site + '/anime/', function (error, text) {
        if (error) return done(error);
        var out = [];
        [].forEach.call(html(text).querySelectorAll('article a.info[href]'), function (a) {
          var name = a.querySelector('.info-title'), mark = a.parentNode.querySelector('.info-rainting'), year = /(\d{4})\s*г/.exec(a.textContent || '');
          var title = name ? (name.textContent || '').trim() : '', id = String(a.getAttribute('href')).replace(/^https?:\/\/[^\/]+/, '');
          // "… 2 Часть 2": how many episodes came before is not told.
          if (!title || !/^\/anime\/\d+-[^\/]+\.html$/.test(id) || /\sчасть\s+\d+$/i.test(title)) return;
          // "Магическая Битва сезон 3 Смертельная миграция": the season with a name of its own.
          title = title.replace(/^(.{2,}?)\s+сезон\s+(\d+)\s+(?=\S)/i, '$1 $2 сезон: ');
          var film = !!mark && /фильм/i.test(mark.textContent || '');
          // A special ("Ван-Пис: Героини") is neither a film nor a season.
          out.push({title: title, year: year ? +year[1] : 0, season: film ? 1 : seasonMark([title]), film: film, drawn: true, id: SAMEBAND.site + id});
        });
        if (!out.length) return done('сайт не відповідає як слід');
        done(null, SAMEBAND.all = out);
      });
    },
    // Those that share half of the words with the asked name; its own search looks into the descriptions.
    search: function (query, done) {
      var words = /[а-яё]/i.test(query) ? plain(query).split(' ') : [];
      if (!words.length || !words[0]) return done(null, []);
      SAMEBAND.list(function (error, all) {
        if (error) return done(error);
        done(null, all.map(function (t) {
          var own = plain(t.title).split(' '), same = words.filter(function (w) { return own.indexOf(w) >= 0; }).length, copy = {};
          for (var k in t) copy[k] = t[k];
          return {t: copy, score: same / Math.min(words.length, own.length)};
        }).filter(function (x) { return x.score >= 0.5; }).sort(function (a, b) { return b.score - a.score; }).slice(0, 8).map(function (x) { return x.t; }));
      });
    },
    voices: function (item, done) {
      request(item.id, function (error, page) {
        var frame = !error && /<iframe[^>]+src="(\/v\/play\/[^"]+\.html)"/.exec(page);
        if (!frame) return done(error || 'на сторінці немає плеєра');
        request(SAMEBAND.site + encodeURI(frame[1].replace(/&amp;/g, '&')), function (error, text) {
          var list = !error && /file:\s*"(\/v\/list\/[^"]+\.txt)"/.exec(text);
          if (!list) return done(error || 'плеєр не дав відео');
          getJson(SAMEBAND.site + encodeURI(list[1]), function (error, rows) {
            if (error) return done(error);
            if (rows && !Array.isArray(rows)) return done('незрозуміла відповідь сайту');
            var top = 0, episodes = (rows || []).filter(Boolean).map(function (e, i) {
              var files = {}, best = 0, name = String(e.title || '').replace(/<[^>]*>/g, ' ');
              String(e.file || '').replace(/\[(\d+)p\](\/v\/[^,\[]+\.m3u8)/g, function (all, h, path) {
                files[qualityName(+h)] = SAMEBAND.site + encodeURI(path);
                best = Math.max(best, +h);
              });
              top = Math.max(top, best);
              var number = item.film ? 1 : +((/серия\s*(\d+)/i.exec(name) || [0, i + 1])[1]);
              return best && {title: number + ' серія', number: number, files: files};
            }).filter(Boolean);
            if (!episodes.length) return done('серій ще немає');
            done(null, [{title: 'SameBand', subs: false, quality: qualityName(top), asked: true, episodes: inOrder(episodes)}]);
          });
        });
      });
    },
    queries: function (n) { return [n.ru]; },
    aliases: function (page) { return said((/class="infocontent help">([^<]+)</.exec(page) || [])[1]); },
    stream: function (episode, done) { done(null, episode.files['1080p'] || episode.files['720p'] || episode.files['480p'], episode.files); }
  };

  // Use the provider's own framed player. Only Lampa 2 on webOS has the
  // document access needed for the remote and the TV-compatible bundle.
  function parlorateVoices(data, base, titleSeason) {
    var pl = data && data.playlist, serial = pl && pl.serial, groups = {}, list = [];
    if (!serial || !Array.isArray(serial.list)) return list;
    serial.list.forEach(function (rows, i) {
      if (!Array.isArray(rows)) return;
      var season = (+(pl.current || {}).startSeason || 1) + i;
      rows.forEach(function (row) {
        if (!(+row.num > 0) || !Array.isArray(row.voices)) return;
        row.voices.forEach(function (v) {
          var id = +v.voice_id, name = data.voices && data.voices[id], key = season + '/' + id;
          if (!(id > 0) || typeof name !== 'string') return;
          if (!groups[key]) {
            groups[key] = {title: name.replace(/[<>&"]/g, ''), subs: /субтитр/i.test(name),
              season: serial.list.length === 1 && season === 1 ? titleSeason || 1 : season, episodes: []};
            list.push(groups[key]);
          }
          var eps = groups[key].episodes;
          if (!eps.some(function (e) { return e.number === +row.num; }))
            eps.push({number: +row.num, title: 'Серія ' + (+row.num), voice: id, season: season,
              frame: base + '&season=' + season + '&episode=' + (+row.num) + '&voice=' + id});
        });
      });
    });
    list.forEach(function (g) { g.episodes.sort(function (a, b) { return a.number - b.number; }); });
    return list;
  }
  var PARLORATE = {
    name: 'parlorate', title: 'YummyAnime · Parlorate', russian: true, wide: true, queries: YUMMY.queries,
    // Two sites have its players; those of the first go first.
    search: function (query, done) {
      var got = [], left = 2, over = false, why = '';
      function end() { if (over) return; over = true; done(got[0] || got[1] ? null : why, (got[0] || []).concat(got[1] || [])); }
      [YUMMY, ANIMESSS].forEach(function (site, i) {
        site.search(query, function (error, list) {
          if (error) why = error; else got[i] = list;
          if (!--left) return end();
          // The second one only adds: it is not waited for long.
          if (!i) setTimeout(end, 5000);
        });
      });
    },
    aliases: function (page) { return YUMMY.aliases(page).concat(ANIMESSS.aliases(page)); },
    voices: function (item, done) {
      function here(id) { return String(id).indexOf(ANIMESSS.site) === 0; }
      function open(id) {
        var base = 'https://ceramet.net/bil/' + id + '?trbut=0&allowevents=1';
        request(base, function (error, text) {
          if (error) return done(error);
          var data, match = /window\.playerData\s*=\s*(\{.*?\})\s*;?\s*<\/script>/.exec(text);
          try { data = match && JSON.parse(match[1]); } catch (ignore) {}
          done(null, parlorateVoices(data, base, item.season));
        });
      }
      function second(page, error) {
        ANIMESSS.players(page, function (e, p) { if (e || !p.frame) return done(error || e, []); open(p.frame); });
      }
      // The first site has the title without this player: the same title of the second one.
      function other(error) {
        ANIMESSS.search(item.title, function (e, list) {
          var same = (list || []).filter(function (t) { return plain(t.title) === plain(item.title) && (t.season || 1) === (item.season || 1) && (!t.year || !item.year || Math.abs(t.year - item.year) <= 1); })[0];
          if (same) second(same, error); else done(error, []);
        });
      }
      if (here(item.id)) return second(item);
      request(item.id, function (error, page) {
        var id = !error && /data-player-anime-id="(\d+)"/.exec(page);
        if (!id) return other(error || 'Немає плеєра');
        getJson(HELPER + '/yummy/player?id=' + id[1] + '&slot=0', function (error, out) {
          var src = out && out.data && out.data.src, m = /^https:\/\/ceramet\.net\/bil\/(\d+)(?:\?|$)/.exec(src || '');
          if (!m) return other(error);
          open(m[1]);
        });
      });
    }
  };

  // Datavex (it was Collaps): the one player of kinogo, kinobar, baskino, hdkinoclub and gidonline, Russian and Ukrainian
  // voice-overs of films and series. Its page opens without those sites, by the number of IMDb, at three addresses; it hides
  // where its files lie, so its own framed player plays them (playParlorate). This TV gets 720p at most: 1080p is there in AV1
  // only (26.12.2026), so it stands with Kodik, after everything else.
  function pageJson(page, name) {
    var at = page.search(new RegExp('\\b' + name + ':\\s*[\\[{]')), i, c, deep = 0, text = false;
    if (at < 0) return null;
    at = page.slice(at).search(/[\[{]/) + at;
    for (i = at; i < page.length; i++) {
      c = page.charAt(i);
      if (text) { if (c === '\\') i++; else if (c === '"') text = false; }
      else if (c === '"') text = true;
      else if (c === '[' || c === '{') deep++;
      else if ((c === ']' || c === '}') && !--deep) { try { return JSON.parse(page.slice(at, i + 1)); } catch (e) { return null; } }
    }
    return null;
  }
  var DATAVEX = {
    name: 'datavex', title: 'Datavex', russian: true, shut: 0,
    sites: ['https://api.datavex.ws', 'https://api.nextembed.ws', 'https://api.synchroncode.com'],
    // The page of a title from the first address that answers → done(error, page, address).
    page: function (id, done) {
      if (Date.now() < DATAVEX.shut) return done('сайт зараз не віддає фільми');
      (function next(i, why) {
        // Refused by every address (HTTP 422 since 27.12.2026): left alone for ten minutes.
        if (i >= DATAVEX.sites.length) { if (/^HTTP 4/.test(why)) DATAVEX.shut = Date.now() + 600000; return done(why); }
        request(DATAVEX.sites[i] + '/embed/' + id, function (error, page) {
          // 404: the address is alive, the title is not there.
          if (error === 'HTTP 404') return done(null, '');
          if (error || !/makePlayer\(\{/.test(page)) return next(i + 1, error || 'незнайома сторінка плеєра');
          DATAVEX.sites.unshift(DATAVEX.sites.splice(i, 1)[0]);
          done(null, page, DATAVEX.sites[0]);
        });
      }(0));
    },
    search: function (query, done) {
      var m = /^tmdb:(tv|movie):(\d+)$/.exec(query);
      if (!m) return done(null, []);
      new Lampa.Reguest().silent(Lampa.TMDB.api(m[1] + '/' + m[2] + '/external_ids?api_key=' + Lampa.TMDB.key()), function (json) {
        var id = json && /^tt\d+$/.test(json.imdb_id || '') && 'imdb/' + json.imdb_id;
        if (!id) return done(null, []);
        DATAVEX.page(id, function (error, page, site) {
          if (error || !page) return done(error, []);
          done(null, [{title: (/<title>([^<]*)/.exec(page) || ['', ''])[1], year: 0, season: 1, id: id, tmdb: true, kept: DATAVEX.read(page, site + '/embed/' + id)}]);
        });
      }, function () { done('каталог не відповідає'); });
    },
    // The voice-overs a page names: a film has one list of them, a series one for every episode.
    read: function (page, frame) {
      var seasons = pageJson(page, 'seasons'), audio = pageJson(page, 'audio'), groups = {}, out = [];
      function add(name, season, episode) {
        var key = season + '/' + name, g = groups[key];
        if (typeof name !== 'string' || !name || /original|delete|^(?:eng|kaz)\./i.test(name)) return;
        if (!g) {
          g = groups[key] = kodikVoice({title: name.replace(/\s*&\s*/g, ' + ').replace(/[<>"]/g, ''), subs: false, episodes: []});
          if (season) g.season = season;
          out.push(g);
        }
        if (g.episodes.some(function (e) { return e.number === episode; })) return;
        g.episodes.push({title: episode + ' серія', number: episode, season: season || 1, kodik: true, audio: name, frame: frame + (season ? '?season=' + season + '&episode=' + episode : '')});
      }
      (Array.isArray(seasons) ? seasons : []).forEach(function (s) {
        // Two episodes in one file are "17-18": it opens by the first number.
        if (s && +s.season > 0 && !s.blocked) (s.episodes || []).forEach(function (e) {
          var n = parseInt(e.episode, 10);
          if (n > 0 && !e.blocked) ((e.audio || {}).names || []).forEach(function (a) { add(a, +s.season, n); });
        });
      });
      if (!seasons) ((audio || {}).names || []).forEach(function (n) { add(n, 0, 1); });
      // A studio that has changed its name in the middle of a season ("AniLiberty" 1–3, "Anilibria" 4–12) is one voice-over.
      out = out.filter(function (g, i) {
        var h = out.slice(0, i).filter(function (h) {
          return !h.gone && h.season === g.season && voiceKey(h.title) === voiceKey(g.title) && ruVoice({src: DATAVEX, voice: h}) === ruVoice({src: DATAVEX, voice: g}) &&
            !g.episodes.some(function (e) { return h.episodes.some(function (x) { return x.number === e.number; }); });
        })[0];
        if (h) { h.episodes = h.episodes.concat(g.episodes); g.gone = true; }
        return !h;
      });
      out.forEach(function (g) { g.episodes.sort(function (a, b) { return a.number - b.number; }); });
      return out;
    },
    voices: function (item, done) {
      if (item.kept) return done(null, item.kept);
      DATAVEX.page(item.id, function (error, page, site) { done(error, page ? item.kept = DATAVEX.read(page, site + '/embed/' + item.id) : []); });
    },
    queries: function (n) { return [n.tmdb ? 'tmdb:' + n.tmdb : '']; }
  };
  // Played in the frame of its site: nothing for Lampa's own player.
  function framed(src) { return src === PARLORATE || src === DATAVEX; }

  // The title metadata has no resolutions: what a player found is kept for the episode (this session)
  // and for its voice-over (kept across launches, so the voice menu shows it at once next time).
  function parVoiceKey(ep) { return 'cs_parq_' + String(ep.frame).replace(/&episode=\d+/, ''); }
  function parQuality(ep) {
    if (ep.maxHeight) return ep.maxHeight + 'p';
    // "1076p" was kept before 26.12.2026.
    try { return (sessionStorage.getItem('cs_max_' + ep.frame) || localStorage.getItem(parVoiceKey(ep)) || '').replace('1076p', '1080p'); } catch (ignore) { return ''; }
  }
  function parMax(h, ep, probe, wanted) {
    if (!h || !h.levels || !h.levels.length) return;
    var top = 0;
    h.levels.forEach(function (level, i) {
      var best = h.levels[top];
      if ((level.height || 0) > (best.height || 0) ||
          (level.height === best.height && (level.bitrate || 0) > (best.bitrate || 0))) top = i;
    });
    var choice = top;
    if (wanted) h.levels.forEach(function (level, i) {
      if (level.height === wanted && (h.levels[choice].height !== wanted || level.bitrate > h.levels[choice].bitrate)) choice = i;
    });
    if (!probe && (h.autoLevelEnabled || (h.manualLevel !== choice && h.nextLevel !== choice))) h.nextLevel = choice;
    var height = +h.levels[top].height;
    [2160, 1440, 1080, 720, 480, 360].forEach(function (n) { if (Math.abs(height - n) / n < 0.04) height = n; });   // 1076 lines are 1080p
    if (height > 0 && ep.maxHeight !== height) {
      ep.maxHeight = height;
      try { sessionStorage.setItem('cs_max_' + ep.frame, height + 'p'); localStorage.setItem(parVoiceKey(ep), height + 'p'); } catch (ignore) {}
    }
    return choice;
  }
  function parVoiceQuality(voice) {
    var best = 0;
    (voice && voice.episodes || []).forEach(function (ep) { if (ep.maxHeight) best = Math.max(best, ep.maxHeight); });
    if (!best && voice && voice.episodes && voice.episodes.length) best = parseInt(parQuality(voice.episodes[0]), 10) || 0;
    // Every voice-over is checked while the remote is idle (queueAllPar); until then "перевіряю".
    return best ? best + 'p' : voice && voice.episodes && voice.episodes[0] && voice.episodes[0].checked ? '' : 'перевіряю';
  }
  function shortSite(src) {
    return src === PARLORATE ? 'Parlorate' : src === YUMMY ? 'Yummy' : src.title;
  }
  // One studio, one row in the voice menu: the sites spell it differently ("Glass Moon" / "Glassmoon (UA)",
  // "Дубляжная" / "ТО Дубляжная", "AniDUB" / "AniDub Online", "Творческая студия МИР" / "мир",
  // "AniLiberty (AniLibria)" / "AniLibria" / "AniLibria.TV", "Tsukihana" / "Цукіхана"). Subtitles stay apart from the
  // voice-over, and so does a dub that is marked as one: One Piece has both "SaloVpalo" and "SaloVpalo DUB" on one site.
  // Two versions are two rows: "Колодій (кольорова версія)" of "Spider-Noir" was hidden under "Колодій (чорно-біла версія)", and "ТЕТ (описова)"
  // of "Game of Thrones", told for those who do not see, was in one row with "ТЕТ" (28.12.2026).
  function voiceKey(title) {
    var t = String(title || '').toLowerCase().replace(/[ʼ’'`]/g, ''), subs = /[cс]убтитр|subtitles|(?:^|[\s|._-])subs?\s*$/.test(t);
    var look = '';
    LOOKS.forEach(function (l) { t = t.replace(l[0], function () { look += l[1]; return ' '; }); });
    t = t.replace(/\((?:дубл\.|дублирован[^)]*)\)/, '(dub)').replace(/^\s*амс\s*$/, 'amc').replace(/([а-яіїєґ])\+(?=\s|$)/, '$1plus');
    // The channel, not the mark "укр".
    t = t.replace(/^(\s*)(?:трк\s+)?україна(?=\s*(?:$|[|(]))/, '$1trkukraina');
    var DUB = /(^|[\s|#(\[])(?:дуб(?:\.|ляж|льован[^\s)\]]*)?|dub)(?=$|[\s|#)\]])/g, dub, bare, kind;
    // "Субтитри" may begin with a Latin "c".
    t = t.replace(/[|.]?\s*(?:[cс]убтитр[^\s|)]*|subtitles)/g, ' ').replace(/(?:^|[\s|._-])subs?\s*$/, ' ').replace(/укр[а-яіїєґ.]*/g, ' ');
    dub = t !== (t = t.replace(DUB, '$1 '));
    t = t.replace(/\([^)]*\)/g, ' ').replace(/\b(?:ukr|ua)\b/g, ' ');
    // No studio is named, only the kind: "Двохгол. зак." / "Двоголосий закадровий", "Укр. Дуб." / "Дубляж" / "професійний
    // дубльований". These keys are the only ones in Cyrillic: the studio "Dubляж" is not a dub.
    bare = t.replace(/[^a-zа-яіїєґё0-9]+/g, ' ').trim();
    kind = /^(проф\S* |аматор\S* |люб\S* )?(одно|дво|багато)х?гол\S*(?: зак\S*)?$/.exec(bare);
    if (!subs && kind) return look + (kind[1] || '').replace(/^люб/, 'амат').slice(0, 4) + kind[2] + 'голосий' + (dub ? ':dub' : '');
    if (!subs && dub && /^(?:проф\S*)?$/.test(bare)) return look + 'дубляж';
    t = t.replace(/^[\s#«"]*(?:то|тс|творческая студия|творча студія|студия|студія|студії)\s+/, ' ')
      .replace(/[\s.]+(?:online|tv)\s*$/, ' ')
      // "Цукіхана" is "Tsukihana", "Постмодерн" is "Postmodern".
      .replace(/([иіїы])[йї]/g, '$1').replace(/([иії])я/g, '$1а').replace(/[а-яіїєґё]/g, function (c) { return LATIN[c]; })
      .replace(/[^a-z0-9]+/g, '').replace(/prodaksh[ei]?n$/, 'production')
      // "HDrezka Studio" is "HDrezka"; what is short without the word keeps it ("NewStudio", "ICTV").
      .replace(/^(.{4,})(?:studios?|studia|project)$/, '$1').replace(/^(.{5,})tv$/, '$1');
    t = SAME_STUDIO[t] || t;
    // These two make nothing but dubs.
    if (dub && t !== 'postmodern' && t !== 'ledoyen') t += ':dub';
    return (subs ? 'sub:' : '') + look + t;
  }
  var LOOKS = [[/(?:(?:чорно|черно)[\s–-]*(?:біл|бел)[а-яіїє]*|black\s*(?:&|and)\s*white)(?:\s*верс[а-яіїє]*|\s*version)?/, 'bw:'],
    [/(?:(?:кольоров|цветн)[а-яіїє]*|colou?r(?:ed|ized)?(?=\s*(?:version|\))))(?:\s*верс[а-яіїє]*|\s*version)?/, 'color:'],
    [/(?:описов|аудіоопис|аудиоопис|тифлоком)[а-яіїє]*(?:\s*(?:верс|озвуч)[а-яіїє]*)?/, 'told:'],
    [/(?:режисерськ|режиссерск)[а-яіїє]*(?:\s*верс[а-яіїє]*)?/, 'director:'], [/(?:розширен|расширенн)[а-яіїє]*(?:\s*верс[а-яіїє]*)?/, 'long:'], [/без\s*ценз[а-яіїє]*/, 'uncut:']];
  var LATIN = {'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'ґ': 'g', 'д': 'd', 'е': 'e', 'є': 'e', 'ё': 'e', 'ж': 'zh', 'з': 'z', 'и': 'i', 'і': 'i', 'ї': 'i', 'й': 'i', 'к': 'k', 'л': 'l', 'м': 'm',
    'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u', 'ф': 'f', 'х': 'h', 'ц': 'ts', 'ч': 'ch', 'ш': 'sh', 'щ': 'sch', 'ъ': '', 'ы': 'i', 'ь': '', 'э': 'e', 'ю': 'iu', 'я': 'ia'};
  // What no rule of spelling tells. "Inari"/"InariDuB", "FanVoxUA"/"FanWoxUA", "НЗП"/"НеЗупиняйПродакшн", "AMC"/"АМС" and Bamboo stand under the same titles
  // with as many episodes, one name on some sites and the other on the rest, never both on one (looked at 26.12.2026).
  var SAME_STUDIO = {aniliberty: 'anilibria', inaridub: 'inari', fanwoxua: 'fanvoxua', fanvox: 'fanvoxua', fanwox: 'fanvoxua', rabotagolosom: 'robotagolosom', klankaizoku: 'clankaizoku', bambooanime: 'bambooua', novi: 'novikanal', nlotv: 'nlo', max: 'hbomax', baibakoo: 'baibako', tsctrugachka: 'strugachka', slankaizoku: 'clankaizoku', hurtom: 'gurtom', koloditreileriv: 'kolodi', dontstopprod: 'nezupiniaiproduction', nzp: 'nezupiniaiproduction', sko: 'spravzhniakozatskaozvuchka', tiutazasho: 'tutazasho',
    leduaen: 'ledoyen', leduaien: 'ledoyen', ledoien: 'ledoyen', postmodernproduction: 'postmodern', postmodernpostproduction: 'postmodern'};
  // A Ukrainian studio on a Russian site: marked so, with a letter Russian has not ("Колодій Трейлерів", also a Latin one:
  // "СiмпсониUA"), or one of the channels known to be.
  function ruVoice(e) {
    var t = e.voice.title;
    return !!e.src.russian && !/\(UA\)|\bUKR\b|укр|^UA|[іїєґ]|[а-я]i[а-я]|^1\+1|^СТБ$|новий|так треба/i.test(t) && !/[A-Za-zА-я]UA$/.test(t);
  }

  function parLegacy(d) {
    var path = /primary\/default\/legacy\/bundle\.[a-f0-9]+\.js/.exec(d.documentElement.innerHTML);
    var script = d.createElement('script');
    script.src = 'https://ceramet.net/' + (path ? path[0] : 'primary/default/legacy/bundle.161028c35eb09866be12.js');
    d.body.appendChild(script);
  }

  // A page whose video has had a MediaSource is never freed by the TV's Chromium 53: 7 MB for each voice-over
  // checked, 270 MB after one title, until the TV closes Lampa. Reading the qualities needs only the manifest,
  // so a probe gets a MediaSource that does nothing (measured 22.12.2026: nothing left behind).
  function parNoMedia(w) {
    function None() { this.readyState = 'closed'; this.sourceBuffers = []; this.duration = NaN; }
    None.isTypeSupported = function () { return true; };
    None.prototype = {addEventListener: function () {}, removeEventListener: function () {}, addSourceBuffer: function () { return {}; }, endOfStream: function () {}};
    var create = w.URL.createObjectURL;
    w.MediaSource = w.WebKitMediaSource = None;
    w.URL.createObjectURL = function (o) { return o instanceof None ? '' : create.call(w.URL, o); };
  }

  // Use the embedded player's manifest loader, without starting segment loads or playback.
  function releaseParFrame(f) {
    if (!f) return;
    try {
      var el = f.contentDocument.querySelector('.video-js'), app = f.contentWindow.app;
      if (el && el.player && el.player.dispose) el.player.dispose();
      else if (app && app.destroy) app.destroy();
    } catch (ignore) {}
    if (f.parentNode) f.parentNode.removeChild(f);
  }
  // A hidden player loads a whole JS bundle and blocks the TV's page for seconds (menu stalls of 2–3 s,
  // dropped remote presses, 19.12.2026): quality probes wait for the remote to be idle and stop on a press.
  var parLastKey = 0, parKeyHook = null, PAR_IDLE = 3000;
  if (window.addEventListener) window.addEventListener('keydown', function () { parLastKey = Date.now(); if (parKeyHook) parKeyHook(); }, true);
  function readParLevels(ep, done) {
    var f = document.createElement('iframe'), legacy = false, requested = false, end = Date.now() + 14000;
    f.style.cssText = 'position:fixed;left:-900px;width:600px;height:330px;pointer-events:none';
    f.tabIndex = -1;
    f.setAttribute('aria-hidden', 'true');
    f.src = ep.frame;
    document.body.appendChild(f);
    function stop() {
      clearInterval(timer);
      releaseParFrame(f);
    }
    function finish() { stop(); done(); }
    var timer = setInterval(function () {
      if (Date.now() > end) return finish();
      try {
        var w = f.contentWindow, d = w.document;
        if (w.location.origin !== 'https://ceramet.net' || !w.playerData) return;
        var cur = w.playerData.playlist.serial.current;
        if (+cur.episode !== ep.number || +cur.season !== ep.season || +cur.voiceId !== ep.voice) return finish();
        var el = d.querySelector('.video-js'), p = el && el.player;
        if (!p) {
          if (!legacy && !w.BUILD_VERSION && d.readyState === 'complete') { legacy = true; if (w.URL) parNoMedia(w); parLegacy(d); }
          return;
        }
        var h = p.tech({IWillNotUseThisInPlugins:true}).hlsjs;
        if (!h) return;
        if (h.levels && h.levels.length) {
          parMax(h, ep, true);
          return finish();
        }
        if (!requested && p.currentSrc()) {
          requested = true;
          h.config.autoStartLoad = false;
          h.loadSource(p.currentSrc());
        }
      } catch (ignore) {}
    }, 250);
    return stop;
  }

  // Keep the same Timeline key as Lampa's native player and the episode rows.
  function parProgress(timeline, resume) {
    var target = resume && timeline && timeline.percent < 100 ? +timeline.time || 0 : 0;
    var ready = false, seeking = false, lastTime = -1, lastWrite = 0;
    function save(v, force, ended) {
      if (!timeline || !ready || !v || !isFinite(v.duration) || v.duration <= 0 || (!ended && !force && v.seeking)) return;
      var t = ended ? v.duration : v.currentTime;
      if (!(t >= 0) || t > v.duration + 1 || (!ended && t === lastTime)) return;
      if (!force && !ended && Date.now() - lastWrite < 10000) return;
      try {
        timeline.handler(ended ? 100 : Math.min(99, Math.floor(100 * t / v.duration)), t, v.duration);
        lastTime = t;
        lastWrite = Date.now();
      } catch (ignore) {}
    }
    function tick(v) {
      if (!timeline || !v || !isFinite(v.duration) || v.duration <= 0) return;
      if (!ready) {
        if (v.readyState < 2 || !v.currentTime || v.seeking) return;
        if (target > 0 && target < v.duration - 1 && Math.abs(v.currentTime - target) > 2) {
          if (!seeking) { v.currentTime = target; seeking = true; return; }
          if (v.currentTime < target - 2) return;
        }
        ready = true;
        lastWrite = Date.now();
      }
      if (!v.seeking) save(v, v.paused, false);
    }
    return {tick: tick, manual: function () { target = 0; ready = true; }, flush: function (v, over) { save(v, true, over || v && v.ended); if (over) timeline = null; },
      // Where hls.js should start loading, so it does not fetch the episode's beginning first.
      from: function () { return !ready && target > 0 ? target : 0; }};
  }

  // Is a start stuck? "mark" keeps its last sign of life: nothing new for 8 s, or 30 s in all, is stuck. "quiet" is the longest pause, for the log.
  function parStuck(mark, sign, now) {
    if (mark.sign !== sign) { mark.quiet = Math.max(mark.quiet || 0, now - (mark.at || now)); mark.sign = sign; mark.at = now; }
    return now - mark.at > 8000 || now - mark.began > 30000;
  }
  function playParlorate(episodes, index, timelineFor, voiceTitle, onClose, about) {
    var box = document.createElement('div'), hint, frame, timer, hide, started, clicked, legacy, closed;
    box.id = 'cs-parlorate';
    box.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;background:black;z-index:2147483647';
    var life = {}, progress, menu = false, selected = 2, lastOK = 0, shown = false, popup, hls, wanted = 0, retry = 0, venom = episodes[index].audio !== undefined, single = false;
    // Start-up trace for /tmp/claudespace-lampa.log: a few lines per opened episode, none per frame.
    var evBase = 0, evCount = 0, evSeen = {}, evVideo, evHls;
    function ev(name, detail) {
      if (evCount >= 40) return;
      evCount++;
      log('parlorate +' + (Date.now() - evBase) + 'ms ' + name + (detail ? ' ' + detail : ''));
    }
    function once(name, detail) { if (!evSeen[name]) { evSeen[name] = true; ev(name, detail); } }
    function state(v) {
      if (!v) return 'no-video';
      var b = [];
      try { for (var j = 0; j < v.buffered.length; j++) b.push(v.buffered.start(j).toFixed(1) + '-' + v.buffered.end(j).toFixed(1)); } catch (ignore) {}
      return 'rs=' + v.readyState + ' ns=' + v.networkState + ' t=' + (+v.currentTime || 0).toFixed(1) +
        (v.paused ? ' paused' : '') + (v.seeking ? ' seeking' : '') + ' buf=[' + b.join(',') + ']' +
        (v.videoHeight ? ' h=' + v.videoHeight : '') + (v.error ? ' err=' + v.error.code : '') +
        (hls ? ' lvl=' + hls.currentLevel + '/' + hls.loadLevel + '/' + hls.manualLevel : '');
    }
    function watch(v, engine) {
      if (v && v !== evVideo) {
        evVideo = v;
        ['loadedmetadata', 'canplay', 'playing', 'waiting', 'stalled', 'seeking', 'seeked', 'error'].forEach(function (name) {
          v.addEventListener(name, function () { if (started || name === 'error') ev(name, state(v)); });
        });
        ['play', 'pause', 'playing', 'waiting', 'seeking'].forEach(function (name) { v.addEventListener(name, function () { if (v === video()) tell(name); }); });
      }
      if (engine && engine !== evHls && engine.on) {
        evHls = engine;
        engine.on('hlsError', function (_, d) {
          if (started || d && d.fatal) ev('hls-error', (d && d.type) + '/' + (d && d.details) + (d && d.fatal ? ' fatal' : ''));
        });
      }
    }
    var previous = Lampa.Controller.enabled().name;
    var panel = Lampa.Template.get('player_panel');
    hint = panel[0];
    panel.find('.selector').removeClass('selector');
    panel.css({zIndex: 2, color: 'white', background: 'linear-gradient(transparent,rgba(0,0,0,.91) 50%)', paddingTop: '4em'});
    var body = panel.find('.player-panel__body'), track = panel.find('.player-panel__timeline')[0];
    panel.find('.player-panel__mobile-visible').remove();
    var left = panel.find('.player-panel__left').empty(), right = panel.find('.player-panel__right').empty();
    var center = panel.find('.player-panel__center').empty();
    var title = panel.find('.player-panel__apex-left-side'), status = panel.find('.player-panel__apex-right-side');
    title.css({fontSize:'1.35em',whiteSpace:'nowrap',overflow:'hidden',display:'block',textOverflow:'ellipsis'});
    status.css({opacity:0.85});
    var now = panel.find('.player-panel__timenow'), total = panel.find('.player-panel__timeend');
    var line = panel.find('.player-panel__position'), buffer = panel.find('.player-panel__peding');
    var labels = ['Серії','Попередня','Пауза','Наступна','Спочатку','Якість','Закрити'];
    var codes = [1001,34,13,33,36,1002,461], controls = [];
    function icon(id) {
      return '<svg><use xmlns:xlink="http://www.w3.org/1999/xlink" xlink:href="#sprite-player-' + id + '"></use></svg>';
    }
    function path(d) {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>';
    }
    var icons = [icon('playlist'),icon('prev'),icon('pause'),icon('next'),path('M3 4v6h6 M3 10a9 9 0 1 1 2 8'),'',path('M5 5l14 14M5 19L19 5')];
    var group = $('<div class="player-panel__box-buttons"></div>').appendTo(left);
    var endGroup = $('<div class="player-panel__box-buttons"></div>').appendTo(right);
    var tip = $('<div></div>').css({textAlign:'center',height:'1.4em',marginTop:'.35em',opacity:0.9}).appendTo(body);
    function disabled(i) { return i === 1 && !index || i === 3 && !episodes[index + 1]; }
    function focus(i) {
      selected = i;
      controls.forEach(function (el, n) {
        el.toggleClass('focus', menu && i === n).css('opacity',disabled(n) ? 0.28 : 1);
        if (n === 2) el.css('background',menu && i === 2 ? '' : 'rgba(255,255,255,.13)');
      });
      $(track).toggleClass('focus', !menu);
    }
    labels.forEach(function (_, i) {
      var el = $('<div class="button"></div>').html(icons[i]).css('cursor','pointer');
      if (i === 2) el.css({fontSize:'1.4em',margin:'0 .35em'});
      if (i === 5) el.addClass('player-panel__quality').css('text-transform','none');
      el.appendTo(i === 0 ? group : i <= 3 ? center : endGroup);
      el.on('mousemove',function () { if (!popup && !disabled(i) && (!menu || selected !== i)) { menu = true; focus(i); show(); } });
      el.on('click', function (e) {
        e.stopPropagation();
        if (!popup && !disabled(i) && Date.now() - lastOK > 300) command(codes[i]);
      });
      controls.push(el);
    });
    box.appendChild(hint);
    document.body.appendChild(box);
    var lastPaused, lastDraw = 0;
    function text(el, value) { if (el[0].textContent !== value) el[0].textContent = value; }
    function paint(v) {
      if (!shown) return;
      var ep = episodes[index], duration = v && isFinite(v.duration) && v.duration || 0;
      var paused = !!(v && v.paused && duration);
      var quality = v && v.videoHeight ? sizeName(v.videoWidth || 0, v.videoHeight) : parQuality(ep);
      text(title, ep.title + '  ·  ' + voiceTitle);
      text(status, started ? (retry ? 'Повторне завантаження…' : 'Завантаження…') : paused ? 'Пауза' : '');
      text(controls[5], quality || '…');
      text(now, time(duration ? v.currentTime : 0));
      text(total, duration ? time(duration) : '–:––');
      line[0].style.width = (duration ? Math.min(100, v.currentTime / duration * 100) : 0) + '%';
      var end = 0;
      if (duration) for (var j = 0; j < v.buffered.length; j++) {
        if (v.buffered.start(j) <= v.currentTime + 0.5) end = v.buffered.end(j);
      }
      buffer[0].style.width = (duration ? Math.min(100, end / duration * 100) : 0) + '%';
      if (paused !== lastPaused) {
        lastPaused = paused;
        labels[2] = paused ? 'Продовжити' : 'Пауза';
        controls[2].html(icon(paused ? 'play' : 'pause'));
      }
      text(tip, menu ? labels[selected] : '←  10 с  →     ·     OK  ' + labels[2] + '     ·     ↓  Меню');
    }
    function show() {
      clearTimeout(hide);
      // Defer extra segment parsing while browsing buttons, but keep a safety buffer.
      if (hls && hls.config && menu) {
        hls.config.maxBufferLength = 10;
        hls.config.maxMaxBufferLength = 12;
      }
      shown = true;
      panel.addClass('panel--visible');
      paint(video());
      hide = setTimeout(function () {
        var v = video();
        if (hls && hls.config) {
          hls.config.maxBufferLength = 20;
          hls.config.maxMaxBufferLength = 32;
        }
        if (popup || started || v && v.paused) return;
        shown = menu = false; focus(2);
        panel.removeClass('panel--visible');
      }, 4200);
    }
    function dismiss() {
      if (popup) popup.el.remove();
      popup = null;
      show();
    }
    function choose(list, current, apply, series) {
      if (!list.length) return;
      var el = $('<div></div>').css({position:'absolute',right:series ? 'auto' : '1.5em',left:series ? '1.5em' : 'auto',bottom:'15em',width:'14em',padding:'.45em',
        background:'rgba(22,24,28,.98)',borderRadius:'.6em',zIndex:4}).appendTo(box);
      var count, rows = [], first = 0;
      if (series) {
        var header = $('<div></div>').css({display:'flex',alignItems:'center',justifyContent:'space-between',
          padding:'.4em .8em .65em',marginBottom:'.3em',borderBottom:'1px solid rgba(255,255,255,.2)'}).appendTo(el);
        $('<span></span>').text('Серії').css('font-weight','600').appendTo(header);
        count = $('<span></span>').css({opacity:.8,fontVariantNumeric:'tabular-nums'}).appendTo(header);
      }
      // Reuse the five visible rows and their click handlers on webOS.
      list.slice(0, 5).forEach(function (_, n) {
        rows.push($('<div></div>').css({padding:'.5em .8em',cursor:'pointer',borderRadius:'.32em'})
          .on('click',function (e) { e.stopPropagation(); dismiss(); apply(first + n); }).appendTo(el));
      });
      function draw() {
        first = Math.max(0, Math.min(popup.pos - 2, list.length - rows.length));
        if (count) text(count, (popup.pos + 1) + '/' + list.length);
        rows.forEach(function (row, n) {
          var i = first + n, active = i === popup.pos;
          text(row, (i === current ? '✓  ' : '') + list[i]);
          row.css({background:active ? 'white' : '',color:active ? 'black' : 'white'});
        });
      }
      popup = {el:el, pos:Math.max(0,current), key:function (k) {
        if (k === 13) { var i = popup.pos; dismiss(); apply(i); }
        else if (k === 38 || k === 40) { popup.pos = (popup.pos + (k === 38 ? -1 : 1) + list.length) % list.length; draw(); }
        else dismiss();
      }};
      draw(); show();
    }
    // Datavex: its own menus, hidden here, are the only way to its qualities and voice-overs.
    function items(list, name) {
      try {
        var box = [].filter.call(frame.contentWindow.document.querySelectorAll('[class*="' + list + '"]'), function (e) { return !name || (e.textContent || '').indexOf(name) === 0; });
        return [].concat.apply([], box.map(function (e) { return [].slice.call(e.querySelectorAll('[class*="item_"]')); }));
      } catch (ignore) { return []; }
    }
    function chosen(el) { return /(^|\s)active_/.test(el.className); }
    function heights() {
      var h = [];
      if (venom) items('submenu_', 'Качество').forEach(function (e) { var n = parseInt(e.textContent, 10); if (n && h.indexOf(n) < 0) h.push(n); });
      (hls && hls.levels || []).forEach(function (l) { if (l.height && h.indexOf(l.height) < 0) h.push(l.height); });
      return h.sort(function (a,b) { return b-a; });
    }
    function pickHeight(h) {
      wanted = h;
      if (!venom) return parMax(hls, episodes[index], false, wanted);
      items('submenu_', 'Качество').forEach(function (e) { if (parseInt(e.textContent, 10) === h && !chosen(e)) e.click(); });
    }
    function qualities() {
      var h = heights();
      choose(h.map(function (x) { return x + 'p'; }), h.indexOf(wanted || h[0]), function (i) { pickHeight(h[i]); });
    }
    track.onclick = function (e) {
      e.stopPropagation();
      if (popup) return dismiss();
      var v = video(), rect = track.getBoundingClientRect();
      if (v && isFinite(v.duration) && v.duration > 0) {
        progress.manual();
        v.currentTime = v.duration * Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        flush();
      }
      show();
    };
    box.onmousemove = function () {
      if (Date.now() - lastDraw > 180) { lastDraw = Date.now(); show(); }
    };
    box.onclick = function (e) {
      e.stopPropagation();
      if (popup) return dismiss();
      if (e.target === box && Date.now() - lastOK > 350) { menu = false; focus(2); command(13); }
    };

    function flush() { if (progress) progress.flush(video()); }
    // For the phone (lampa2/phone.js): Lampa's own player knows nothing of this one, so what it is told and may ask is here.
    function tell(what) { try { document.dispatchEvent(new CustomEvent('cs-parlorate', {detail: what})); } catch (ignore) {} }
    window.csParlorate = {
      video: function () { return clicked && video() || null; },
      about: function () { return about ? about(episodes[index]) : {}; },
      press: function (what) { var v = video(); if (!v || !clicked) return; if (started) what = 'play'; v[what](); if (what === 'pause') flush(); show(); },
      seek: function (t) { var v = video(); if (!v || !clicked) return; progress.manual(); v.currentTime = t; if (v.paused) flush(); show(); },
      list: function () { return {items: episodes.map(function (ep, i) { return {title: ep.title, selected: i === index, n: i}; }), onSelect: function (a) { if (a.n !== index) open(a.n); }}; },
      quality: function () { var h = heights(); return {items: h.map(function (x) { return {title: x + 'p', selected: x === (wanted || h[0]), h: x}; }), onSelect: function (a) { pickHeight(a.h); }}; }
    };

    function close(error) {
      if (closed) return;
      flush();
      closed = true;
      window.removeEventListener('pagehide', flush);
      clearInterval(timer);
      clearTimeout(hide);
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('keyup', releaseArrow, true);
      document.removeEventListener('visibilitychange', visibility);
      document.removeEventListener('cs-leave', away);
      releaseParFrame(frame); frame = hls = null;
      if (box.parentNode) box.parentNode.removeChild(box);
      Lampa.Controller.add('cs_parlorate', {});
      if (Lampa.Controller.enabled().name === 'cs_parlorate') Lampa.Controller.toggle(previous);
      window.csParlorate = null;
      onClose();
      tell('stop');
      if (error) Lampa.Noty.show(error);
    }
    function open(n, again) {
      if (!episodes[n]) return close();
      flush();
      index = n;
      if (popup) dismiss();
      menu = false; focus(2); hls = null;
      if (!again) { retry = 0; wanted = 0; }
      var timeline;
      try { timeline = timelineFor(episodes[n].number); } catch (ignore) {}
      progress = parProgress(timeline, true);
      evBase = Date.now(); evCount = 0; evSeen = {};
      ev('open', 'ep=' + episodes[n].number + ' voice=' + episodes[n].voice + (again ? ' retry' : '') +
        ' saved=' + Math.round(timeline && timeline.time || 0));
      releaseParFrame(frame);
      frame = document.createElement('iframe');
      frame.tabIndex = -1;
      frame.style.cssText = 'width:100%;height:100%;border:0;pointer-events:none';
      frame.src = episodes[n].frame + (venom && progress.from() > 0 ? (episodes[n].frame.indexOf('?') < 0 ? '?t=' : '&t=') + Math.floor(progress.from()) : '');
      if (venom) prepare(frame, episodes[n]);
      started = Date.now();
      life = {began: started, at: started};
      clicked = legacy = false;
      box.appendChild(frame);
      show();
      if (!again) tell('start');
    }
    function video() {
      try {
        var w = frame.contentWindow;
        if (venom) return DATAVEX.sites.indexOf(w.location.origin) >= 0 && w.document.querySelector('#player video') || undefined;
        if (w.location.origin === 'https://ceramet.net') return w.document.querySelector('.video-js video');
      } catch (ignore) {}
    }
    // Everything that moves while an episode starts: the page, its files, the video and what is loaded of it.
    function sign() {
      var page = '';
      try { var w = frame.contentWindow; page = w.document.readyState + w.performance.getEntriesByType('resource').length; } catch (ignore) {}
      return page + (clicked ? '+' : '-') + state(video());
    }
    function visibility() { if (document.hidden) close(); }
    // The phone puts something else on (lampa2/phone.js).
    function away() { close(); }
    function time(t) {
      var h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60;
      return (h ? h + ':' + ('0' + m).slice(-2) : m) + ':' + ('0' + Math.floor(t % 60)).slice(-2);
    }
    // webOS may drop a keydown while the main thread is busy but still send keyup.
    // Recover only navigation in the button row. Never synthesize OK, Back or seeks.
    var arrows = {};
    function releaseArrow(e) {
      var code = e.keyCode;
      if (code !== 37 && code !== 39) return;
      var handled = arrows[code];
      arrows[code] = false;
      if (!handled && menu && !popup && !closed) key(e);
    }
    function key(e) {
      var k = e.keyCode;
      if (e.type === 'keydown' && (k === 37 || k === 39)) arrows[k] = true;
      if ([13,32,37,38,39,40,415,19,413,412,417,461,8,27,33,34].indexOf(k) < 0) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (popup && k !== 413) { popup.key(k); return; }
      if (k === 461 || k === 8 || k === 27 || k === 413) return close();
      if (e.repeat && k !== 37 && k !== 39) return;
      if (k === 38 || k === 40) {
        menu = k === 40;
        focus(2);
        show(); return;
      }
      if (menu && (k === 37 || k === 39)) {
        do { selected = (selected + (k === 37 ? -1 : 1) + codes.length) % codes.length; } while (disabled(selected));
        focus(selected);
        show(); return;
      }
      if (k === 13) {
        lastOK = Date.now();
        if (menu) k = codes[selected];
      }
      command(k);
    }
    function command(k) {
      if (closed) return;
      if (k === 461) return close();
      if (k === 1001) return choose(episodes.map(function (ep) { return ep.title; }), index, function (i) { if (i !== index) open(i); }, true);
      if (k === 1002) return qualities();
      if (k === 33 || k === 34) {
        var n = index + (k === 33 ? 1 : -1);
        if (episodes[n]) open(n);
        return;
      }
      var v = video();
      if (!v || !clicked) return;
      var doc = v.ownerDocument, skip = doc.querySelector('.v-player__skip-after');
      if (skip && skip.offsetWidth && k === 13) { skip.click(); return; }
      var ad = doc.querySelector('.v-player__video.active');
      if (ad && ad.offsetWidth && !ad.ended && !ad.paused) {
        show();
        return;
      }
      if (k === 36) { progress.manual(); v.currentTime = 0; flush(); v.play(); menu = false; focus(2); }
      else if (k === 37 || k === 39 || k === 412 || k === 417) {
        if (isFinite(v.duration) && v.duration > 0) {
          progress.manual();
          v.currentTime = Math.max(0, Math.min(v.duration, v.currentTime + (k === 37 || k === 412 ? -10 : 10)));
          if (v.paused) flush();
        }
      } else if (k !== 38 && k !== 40) {
        // While it is still loading a stray OK would leave it paused, and the start would count as failed.
        if (!started && (k === 19 || (k !== 415 && !v.paused))) { v.pause(); flush(); } else v.play();
      }
      show();
    }
    // Filter the ad request only in this player document, before legacy starts.
    function filterAds(w) {
      if (w.csParlorateFilter || !w.fetch) return;
      var fetch = w.fetch;
      w.fetch = function (input) {
        var url = String(input && input.url || input);
        if (/^(?:https:\/\/ceramet\.net)?\/v1\/get_adv(?:\?|$)/.test(url))
          return w.Promise.reject(new w.TypeError('Ad filtered'));
        return fetch.apply(w, arguments);
      };
      w.csParlorateFilter = true;
    }
    function tick() {
      if (closed) return;
      // A cold webOS decoder can stall before the first frame. Retry once with the saved timeline.
      if (started && parStuck(life, sign(), Date.now()) && !retry) {
        var loading = video();
        if (!loading || !loading.paused || !clicked) {
          ev('stuck', state(loading) + (clicked ? '' : ' not-clicked') + (legacy ? ' legacy' : ''));
          retry = 1; return open(index, true);
        }
      }
      if (started && Date.now() - started > 40000) {
        ev('give-up', state(video()));
        return close((venom ? 'Плеєр' : 'Parlorate') + ' не запустив відео. Спробуйте іншу озвучку.');
      }
      try {
        var w = frame.contentWindow, d = w.document, ep = episodes[index];
        if (venom) return tickDatavex(w, d, ep);
        if (w.location.origin !== 'https://ceramet.net' || !w.playerData) return;
        once('page', d.readyState);
        if (!d.getElementById('cs-parlorate-ui')) {
          var css = d.createElement('style');
          css.id = 'cs-parlorate-ui';
          css.textContent = '#app .video-js .playlistControlWrapper,#app .video-js .navigationArrow_wrapper,' +
            '#app .video-js .vjs-big-play-button,#app .video-js .tapSeek-wrapper,#app .video-js .screenLock-wrapper,' +
            '#app .video-js .complain-wrapper,#app .video-js .trailers-wrapper,.video-js .vjs-control-bar,.video-js .vjs-big-play-button,.video-js .vjs-poster,' +
            '#app .video-js .skip-wrap,.video-js .skip-screen,.video-js .vjs-loading-spinner,.video-js .vjs-title-bar,.video-js .vjs-mouse-display{display:none!important}';
          d.head.appendChild(css);
          w.addEventListener('keydown', key, true);
          w.addEventListener('keyup', releaseArrow, true);
        }
        filterAds(w);
        var skip = d.querySelector('.v-player__skip-after');
        if (skip && skip.offsetWidth) skip.click();
        var ad = d.querySelector('video.v-player__video-vast.active');
        if (ad) ad.muted = true;
        var current = w.playerData.playlist.serial.current;
        if (+current.episode !== ep.number || +current.voiceId !== ep.voice || +current.season !== ep.season) {
          ev('wrong-episode', current.season + '/' + current.episode + '/' + current.voiceId);
          return close('Parlorate відкрив іншу серію або озвучку');
        }
        var v = video(), p = d.querySelector('.video-js');
        if (!v && !legacy && !w.BUILD_VERSION && d.readyState === 'complete') {
          legacy = true; parLegacy(d); ev('legacy');
        }
        if (!v || !p || !p.player) return;
        once('video', state(v));
        watch(v);
        if (!clicked) {
          var button = d.querySelector('.vjs-big-play-button');
          if (!button) return;
          clicked = true;
          ev('click', v.paused ? 'paused' : 'already-playing');
          if (v.paused) button.click();
        }
        progress.tick(v);
        if (v.ended) return open(index + 1);
        if (still(v, ad && ad.offsetWidth && !ad.paused)) return;
        paint(v);
        var engine = p.player.tech({IWillNotUseThisInPlugins:true}).hlsjs;
        if (engine && engine !== hls && engine.config) {
          // Keep segment allocations small on webOS 4. Leave stream resolution unchanged.
          engine.config.maxBufferLength = 20;
          engine.config.maxMaxBufferLength = 32;
          engine.config.maxBufferSize = 8000000;
          engine.config.backBufferLength = 12;
        }
        if (engine && engine !== hls) {
          once('hls', (engine.levels || []).length + ' levels');
          // Before the manifest is parsed hls.js has not started loading: begin at the saved time
          // and at the chosen quality instead of loading 0:00 in a low level and seeking later.
          if (engine.config && !(engine.levels && engine.levels.length)) {
            var from = progress.from();
            if (from > 0) { engine.config.startPosition = from; ev('start-at', Math.round(from) + ''); }
            if (engine.on) engine.on('hlsManifestParsed', function () {
              try { var level = parMax(engine, ep, true, wanted); if (level >= 0) { engine.startLevel = level; ev('start-level', engine.levels[level].height + 'p'); } } catch (ignore) {}
            });
          }
        }
        hls = engine;
        watch(v, engine);
        if (v.currentTime > 0 && !v.seeking && v.readyState >= 2) parMax(hls, ep, false, wanted);
        if (started && v.videoHeight && v.currentTime > 0 && !v.seeking && v.readyState >= 2) {
          ev('started', state(v) + ' quiet=' + life.quiet);
          started = 0;
          show();
        }
      } catch (ignore) {}
    }
    // Before the page's own scripts run: the voice-over and the quality it starts with are what it has kept, and no sharing
    // of what it loads with other viewers, this TV has neither the memory nor the upload for that (26.12.2026: it stood still).
    // The player is told of one voice-over only, the chosen one (its option oneSound): with seventeen in its menu it drew
    // them again and again, the TV stood still for ten seconds and the first of them was heard.
    function oneVoice(lib, ep) {
      // Its own fields cannot be written over: a child of it is given instead.
      return Object.create(lib, {make: {value: function (o) {
        try {
          var audio = (o.source || {}).audio, one, at;
          if (o.playlist) (o.playlist.seasons || []).forEach(function (s) {
            if (+s.season === ep.season) (s.episodes || []).forEach(function (e) { if (parseInt(e.episode, 10) === ep.number) one = {season: s, episode: e}; });
          });
          // It is given this episode alone: the next one is opened here, with the same voice-over, and where one has stopped is kept here.
          o.doNotSaveProgress = true;
          if (one) {
            audio = one.episode.audio;
            o.playlist.seasons = [Object.assign({}, one.season, {episodes: [one.episode]})];
            o.playlist.current = {season: one.season.season, episode: one.episode.episode};
          }
          at = audio.names.indexOf(ep.audio);
          if (at >= 0) { audio.names = audio.names.slice(); audio.names[at] = o.oneSound = 'cs-voice'; single = true; }
        } catch (ignore) {}
        return lib.make(o);
      }}});
    }
    function prepare(f, ep) {
      var ends = Date.now() + 15000;
      single = false;
      (function look() {
        var w;
        if (closed || f !== frame || Date.now() > ends) return;
        try {
          w = f.contentWindow;
          if (DATAVEX.sites.indexOf(w.location.origin) >= 0) {
            w.RTCPeerConnection = w.webkitRTCPeerConnection = undefined;
            // It would go on with the episode it was at the last time, whichever is asked for.
            Object.keys(w.localStorage).forEach(function (k) { if (/^vp/.test(k)) w.localStorage.removeItem(k); });
            w.localStorage.setItem('player.track', ep.audio);
            w.localStorage.setItem('player.quality', wanted || 720);
            if (w.VenomPlayer) w.VenomPlayer = oneVoice(w.VenomPlayer, ep);
            else {
              var lib;
              w.Object.defineProperty(w, 'VenomPlayer', {configurable: true, enumerable: true, get: function () { return lib; }, set: function (x) { lib = x && x.make ? oneVoice(x, ep) : x; }});
            }
            return once('prepared', w.app ? 'late' : w.document.readyState);
          }
        } catch (ignore) {}
        setTimeout(look, 15);
      }());
    }
    // It stood still in the middle for 20 s and loaded nothing: once more from the same place, then say so. After two good minutes it may be tried again.
    function still(v, busy) {
      var now = Date.now(), at = v.currentTime + '/' + (v.buffered.length ? v.buffered.end(v.buffered.length - 1) : 0);
      if (started || busy || v.paused || at !== life.last) {
        if (!started && retry && now - life.began > 120000) retry = 0;
        life.last = at; life.moved = now;
        return false;
      }
      if (now - life.moved <= 20000) return false;
      ev('stalled', state(v));
      if (retry) close('Відео зупинилось. Спробуйте іншу озвучку.'); else { retry = 1; open(index, true); }
      return true;
    }
    function tickDatavex(w, d, ep) {
      if (DATAVEX.sites.indexOf(w.location.origin) < 0) return;
      if (!d.getElementById('cs-parlorate-ui') && d.head) {
        var css = d.createElement('style');
        css.id = 'cs-parlorate-ui';
        css.textContent = '#player *{visibility:hidden!important}#player video{visibility:visible!important}';
        d.head.appendChild(css);
        w.addEventListener('keydown', key, true);
        w.addEventListener('keyup', releaseArrow, true);
      }
      var v = video(), app = w.app;
      if (!v || !app || !app.play) return;
      once('video', state(v));
      watch(v);
      if (!clicked) {
        var voice = items('menu_').filter(function (e) { return (e.textContent || '').trim() === ep.audio; });
        if (!single && !voice.length && Date.now() - started < 12000) return;
        // One change at a time and all before the start: changed while it plays, the TV may stand still for good.
        // The quality first: a change of it brings the first voice-over back.
        var h = heights(), top = wanted || h[0];
        // Less than parStuck waits, or the whole page would be opened anew for want of a menu.
        if (!h.length && Date.now() - started < 7000) return;
        if (h.length && !items('submenu_', 'Качество').some(function (e) { return chosen(e) && parseInt(e.textContent, 10) === top; })) { ev('pick', top); return pickHeight(top); }
        if (!single && voice.length && !voice.some(chosen)) { ev('pick', ep.audio); voice[0].click(); return; }
        clicked = true;
        ev('click', ep.audio + ' ' + (top || ''));
        app.play();
        return;
      }
      progress.tick(v);
      if (!started && (v.ended || v.duration > 60 && v.currentTime > v.duration - 0.7)) { progress.flush(v, true); return open(index + 1); }
      if (still(v)) return;
      paint(v);
      if (started && v.videoHeight && v.currentTime > 0 && !v.seeking && v.readyState >= 2) {
        ev('started', state(v) + ' quiet=' + life.quiet);
        started = 0;
        if (!wanted || wanted === heights()[0]) ep.real = sizeName(v.videoWidth, v.videoHeight);
        show();
      }
    }
    // Isolate the card underneath from Lampa's own Enter and navigation listeners.
    Lampa.Controller.add('cs_parlorate', {
      invisible: true, toggle: function () { Lampa.Controller.clear(); },
      enter: function () {}, back: function () { if (popup) dismiss(); else close(); }
    });
    Lampa.Controller.toggle('cs_parlorate', true);
    window.addEventListener('pagehide', flush);
    window.addEventListener('keydown', key, true);
    window.addEventListener('keyup', releaseArrow, true);
    document.addEventListener('visibilitychange', visibility);
    document.addEventListener('cs-leave', away);
    open(index);
    timer = setInterval(tick, 500);
    return close;
  }


  // LG 55UK6500, webOS 4. Inspect AVC metadata before letting the hardware decoder
  // see a UHD stream. A failed start can freeze this TV before an error is delivered.
  function animeSpsOK(bytes, hd) {
    if (bytes.length < 8 || (bytes[0] & 31) !== 7 || (hd ? bytes[3]>51 : bytes[3] !== 51)) return false;
    var rbsp = [], bit = 0;
    for (var n = 4; n < bytes.length; n++) {
      if (bytes[n] === 3 && !bytes[n-1] && !bytes[n-2]) continue;
      rbsp.push(bytes[n]);
    }
    function read() {
      if (bit >= rbsp.length * 8) throw Error('short SPS');
      return (rbsp[bit >> 3] >> (7 - (bit++ & 7))) & 1;
    }
    function ue() {
      var zeros = 0, value = 1;
      while (!read()) if (++zeros > 16) throw Error('invalid SPS');
      while (zeros--) value = value * 2 + read();
      return value - 1;
    }
    try {
      ue(); // seq_parameter_set_id
      if (bytes[1] === 100) {
        if (ue() !== 1 || ue() || ue() || read() || read()) return false; // 8-bit 4:2:0
      } else if (bytes[1] !== 77) return false;
      if (ue() > 12) return false;
      // Order type 2 is a file without B-frames (One Piece, Muffin): plays as 1080p, not tried in 4K.
      var order = ue();
      if (order === 0 ? ue() > 12 : order !== 2 || !hd) return false;
      var refs = ue(); if(hd)return refs>0 && refs<=6 || refs===12 && 'lower';
      // At 3840x2160 level 5.1 permits floor(184320 / 32400) = 5.
      // Only four have played successfully here. Keep the untested case on HD.
      return refs > 0 && refs <= 4 && !read() && ue() === 239 && ue() === 134 && read() === 1;
    } catch (e) { return false; }
  }

  // Inspect one small range, or two when the MP4 index follows the media data.
  var fastOffsets = {};
  // 4K files with more than four reference frames: the TV's decoder refuses them (error 4). Told that there are
  // fewer, it plays them with broken squares (checked 22.12.2026), so the menu says why there is no 4K.
  var animeHeavy = {};
  // 1080p files that say 12 reference frames and use 7: our helper gives the TV 8 (fast-mp4.js).
  var animeLower = {};
  function animeUhdProbe(url, done, hd) {
    var finished = false, active, deadline = Date.now() + 3500;
    function finish(ok) { if (!finished) { finished = true; done(ok); } }
    function range(start) {
      if (Date.now() >= deadline) return finish(false);
      var x = new XMLHttpRequest();
      active = x;
      x.open('GET', url);
      x.responseType = 'arraybuffer';
      x.timeout = Math.max(1, deadline - Date.now());
      x.setRequestHeader('Range','bytes=' + start + '-' + (start + 8191));
      x.onerror = x.ontimeout = x.onabort = function () { finish(false); };
      x.onreadystatechange = function () {
        if (x.readyState === 2 && x.status !== 206) {
          x.abort(); finish(false);
        }
      };
      x.onprogress = function (event) { if (event.loaded > 8192) { x.abort(); finish(false); } };
      x.onload = function () {
        if (finished || x.status !== 206 || !x.response || x.response.byteLength > 8192) return finish(false);
        var a = new Uint8Array(x.response), d = new DataView(x.response);
        var s = String.fromCharCode.apply(null, a), i = 0;
        while (i + 8 <= a.length) {
          var size = d.getUint32(i), tag = s.substr(i + 4, 4);
          if (size < 8) break;
          if (tag === 'mdat' && start === 0) {
            if (i===40 && s.substr(36,4)==='free' && x.getResponseHeader &&
                x.getResponseHeader('X-Fast-MP4')==='1') fastOffsets[url]=i+size;
            return range(i + size);
          }
          if (tag === 'moov') {
            var j = s.indexOf('stsd', i + 8), k = s.indexOf('avcC', j + 48);
            if (j < 0 || s.substr(j + 16,4) !== 'avc1' || k < j + 48 || k + 12 > a.length ||
                (hd ? d.getUint16(j+44)>1920 || d.getUint16(j+46)>1080 : d.getUint16(j+44) !== 3840 || d.getUint16(j+46) !== 2160) || (a[k+9] & 31) !== 1) break;
            var end = k + 12 + d.getUint16(k+10);
            if (end > a.length || end > i + size || end > k - 4 + d.getUint32(k-4)) break;
            var fits = animeSpsOK(a.subarray(k+12, end),hd);
            if (!fits && !hd) animeHeavy[url] = true;
            if (fits === 'lower') fits = animeLower[url] = canLower && !!fastOffsets[url];
            return finish(fits);
          }
          i += size;
        }
        finish(false);
      };
      try { x.send(); } catch (e) { finish(false); }
    }
    range(0);
    return function () {
      if (finished) return;
      finished = true;
      if (active) active.abort();
    };
  }

  var hdCache={},labelCache={};
  function animeHD(url,done){
    if(hdCache[url]&&Date.now()-hdCache[url].time<(hdCache[url].ok?600000:30000))return done(hdCache[url].ok);
    animeUhdProbe(url,function(ok){
      if(Object.keys(hdCache).length>180)hdCache={};
      hdCache[url]={ok:ok,time:Date.now()};done(ok);
    },true);
  }
  function resolveLabel(ep,done){
    var k=ep.id+'|'+ep.team,old=labelCache[k];
    if(old&&Date.now()-old.time<300000)return done(old.label);
    ANIMELIB.stream(ep,function(err,url,q){
      var label=err?'—':Object.keys(q||{}).sort(function(a,b){return qualityRank(b)-qualityRank(a)})[0]||'—';
      if(Object.keys(labelCache).length>250)labelCache={};
      if(labelCache[k] && labelCache[k].actual && Date.now()-labelCache[k].time<300000)return done(labelCache[k].label);
      if(!err)labelCache[k]={label:label,time:Date.now()};
      done(label);
    },true);
  }
  var animeRejected = Object.create(null);
  var animePassed = Object.create(null);
  // This particular encode repeatedly failed even with the original HD-only player on LG.
  function animeBadHD(v) {
    return v && system && system.identifier === 'com.claudespace.lampa2' && /\/38883_1080\.mp4$/.test(v.href);
  }
  function animeCandidate(v) {
    return system && system.identifier === 'com.claudespace.lampa2' && v && v.href &&
      +v.quality === 2160 && +v.bitrate > 0 && +v.bitrate <= 7500 ?
      HELPER + '/animelib/video?p=' + encodeURIComponent(v.href) : '';
  }
  function animeCheck(url, done) {
    if (animeRejected[url]) return done(false);
    if (animePassed[url]) return done(true);
    return animeUhdProbe(url, function (ok) {
      if (ok && !animeRejected[url]) animePassed[url] = true;
      done(ok && !animeRejected[url]);
    });
  }
  function animeLabel(voice, pending) {
    if (!voice) return '';
    var first=voice.episodes&&voice.episodes[0];
    var cached=first&&labelCache[first.id+'|'+first.team];
    if(cached&&cached.actual&&Date.now()-cached.time<300000)return cached.label;
    var url = voice.uhd;
    if (!url || animeRejected[url]) return voice.quality;
    if (animePassed[url]) return '4K';
    return pending && !voice.uhdChecked ? '…' : voice.quality;
  }
  function animeWhy(voice) { return voice && voice.uhd && animeHeavy[voice.uhd] ? ' · 4K цей ТВ не тягне' : ''; }
  var cancelStart;
  // The helper inside Lampa 2 since 1.1.32 can do it; an older one would answer 404.
  var canLower = false;
  request(HELPER + '/animelib/lower', function (error, text) { canLower = !error && /^8/.test(text); });
  // Should the TV refuse such a file after all: the same voice-over's 720p, from the same moment.
  function animeLowerGuard(file, url, kodik, qualities) {
    var timer = setTimeout(clear, 65000);
    function clear() {
      clearTimeout(timer);
      document.removeEventListener('error', check, true);
      document.removeEventListener('playing', check, true);
    }
    function check(event) {
      var v = event.target, item = Lampa.Player.playdata();
      if (!v || v.tagName !== 'VIDEO' || (v.currentSrc || v.src) !== url) return;
      clear();
      if (event.type !== 'error' || !item || item.url !== url) return;
      event.stopImmediatePropagation();
      hdCache[file] = {ok: false, time: Date.now()};
      log('1080p with fewer reference frames refused: ' + file.slice(-40));
      kodikStream(kodik.src, function (error, next, q) {
        if (Lampa.Player.playdata() !== item) return;
        if (!error && next) { delete qualities['1080p']; for (var k in q) qualities[k] = q[k]; item.url = next; item.quality = qualities; v.src = next; }
        else { v.src = url; }
        v.play();
      });
    }
    document.addEventListener('error', check, true);
    document.addEventListener('playing', check, true);
  }
  function animeStartGuard(uhd, hd, qualities) {
    if(cancelStart)cancelStart();
    var raw=uhd.split('&fast=')[0], timer = setTimeout(clear, 65000);
    cancelStart=clear;
    function clear() {
      clearTimeout(timer);
      document.removeEventListener('error', check, true);
      document.removeEventListener('playing', check, true);
      if(cancelStart===clear)cancelStart=null;
    }
    function check(event) {
      var v = event.target;
      if (!v || v.tagName !== 'VIDEO' || (v.currentSrc || v.src) !== uhd) return;
      clear();
      if (event.type !== 'error') return;
      var item = Lampa.Player.playdata();
      if (!item || item.url !== uhd) return;
      if(!hd && raw===uhd)return;
      event.stopImmediatePropagation();
      if(raw!==uhd){
        delete fastOffsets[raw];
        qualities['4K']=raw;
        item.url=raw;
        animeStartGuard(raw,hd,qualities);
        v.src=raw;v.play();
        return;
      }
      animeRejected[raw] = true;
      setTimeout(function(){delete animeRejected[raw];},60000);
      delete qualities['4K'];
      item.url = hd;
      item.quality = qualities;
      v.src = hd;
      v.play();
    }
    document.addEventListener('error', check, true);
    document.addEventListener('playing', check, true);
  }

  // animelib.org (Russian site): its JSON API through our helper (it wants the site's Referer); every
  // episode lists a Kodik player per voice-over team.
  var ANIMELIB = {
    name: 'animelib', title: 'AnimeLib', api: HELPER + '/animelib/api', russian: true, native: true, wide: true,
    search: function (query, done) {
      animelibAsk('/anime?q=' + encodeURIComponent(query), function (error, data) {
        if (error) return done(error);
        done(null, ((data && data.data) || []).map(function (a) {
          return {title: a.rus_name || a.name, original: a.name, alt: [a.eng_name], year: +((/(\d{4})/.exec(a.releaseDateString || '') || [0, 0])[1]),
            season: seasonMark([a.rus_name, a.name, a.eng_name]), id: a.slug_url};
        }));
      });
    },
    voices: function (item, done) {
      animelibAsk('/episodes?anime_id=' + item.id, function (error, data) {
        var list = (data && data.data) || [];
        if (error || !list.length) return done(error || 'серій ще немає');
        var episodes = list.map(function (e) { return {title: (e.number || '') + ' серія', number: +e.number || 0, name: e.name, id: e.id}; });
        // The studios of the episode that is wanted, when it is known: a season that is still coming out has fewer in its last ones.
        var asked = item.at && list.filter(function (e) { return +e.number === item.at; })[0] || list[0];
        animelibAsk('/episodes/' + asked.id, function (error, first) {
          if (error) return done(error);
          var seen = {}, voices = [];
          // Signed in (our helper), a team may also have AnimeLib's own player (MP4 up to 4K): those first.
          var players = ((first && first.data) || {}).players || [];
          players.sort(function (a, b) { return (b.player === 'Animelib' ? 1 : 0) - (a.player === 'Animelib' ? 1 : 0); });
          players.forEach(function (p) {
            var team = p.team && p.team.name;
            if ((p.player !== 'Kodik' && p.player !== 'Animelib') || !team || seen[team]) return;
            seen[team] = true;
            var subs = /субтитр/i.test(p.translation_type && p.translation_type.label);
            // Show the safe default until the selected episode's AVC header is checked.
            var top = 0, uhd = '', most = 0, own = p.player === 'Animelib' && p.video && p.video.quality;
            if (own) own.forEach(function (v) {
              if (!v || !v.href || animeBadHD(v)) return;
              most = Math.max(most, +v.quality || 0);
              uhd = animeCandidate(v) || uhd;
              if (+v.quality <= 1080 && +v.quality > top) top = +v.quality;
            });
            // "Crunchyroll.Subtitles", "Kazoku Project|Субтитры": the site's own subtitle mark goes, ours stays.
            var shown = subs ? team.replace(/\s*[|.]?\s*(?:subtitles|субтитры|субтитри)\s*$/i, '') || team : team;
            var canCheck = top === 1080 || (top === 720 && own.some(animeBadHD));
            // Only the first episode is known here: of the others stream() learns whether they are Kodik's.
            var kodik = !top && !uhd;
            voices.push({title: shown + (subs ? ' (субтитри)' : ''), team: team, subs: subs, uhd: canCheck ? uhd : '', most: most, quality: top ? qualityName(top) : '720p', kodik: kodik,
              episodes: episodes.map(function (e) { return {title: e.title, number: e.number, id: e.id, team: team, own: top >= 1000, kodik: kodik}; })});
          });
          done(null, kodikLast(voices.sort(bySubs)));
        });
      });
    },
    queries: function (n) { return [n.en, n.romaji, n.ru]; },
    stream: function (episode, done, preview) {
      var id = episode.id, team = episode.team;
      animelibAsk('/episodes/' + id, function (err, data) {
        if (err) return done(err);
        var rows = (((data || {}).data || {}).players || []).filter(function (p) { return p.team && p.team.name === team; });
        var own = rows.filter(function (p) { return p.player === 'Animelib' && p.video && Array.isArray(p.video.quality); })[0];
        var kodik = rows.filter(function (p) { return p.player === 'Kodik' && p.src; })[0];
        var menu = {}, uhd = '', list = [];
        function fallback() {
          if (!kodik) return done('Немає сумісного відео цієї озвучки');
          episode.kodik = true;
          kodikStream(kodik.src, function (error, url, q, native) { done(error, url, q, native); });
        }
        if (!own) return fallback();
        own.video.quality.forEach(function (v) {
          if (!v || !v.href) return;
          uhd = animeCandidate(v) || uhd;
          if (+v.quality <= 1080 && +v.quality >= 360 && !animeBadHD(v)) {
            list.push({h:+v.quality,url:HELPER + '/animelib/video?p=' + encodeURIComponent(v.href)});
          }
        });
        list.sort(function(a,b){return b.h-a.h;});
        function finish(high, hd) {
          if(high && !preview && typeof fastOffsets!=='undefined' && fastOffsets[high])
            high+='&fast='+fastOffsets[high];
          if (!high && !hd) return fallback();
          if(high && !hd && !preview && kodik){
            var sent=false;
            function deliver(q){
              if(sent)return;
              sent=true;clearTimeout(timer);
              var first='';
              ['720p','480p','360p'].forEach(function(k){
                if(!q||!q[k])return;
                if(!first)first=q[k];
                menu[(k==='720p'?'HD ':'SD ')+k]=q[k];
              });
              animeStartGuard(high,first,menu);
              done(null,high,menu,true);
            }
            menu['4K']=high;
            var timer=setTimeout(deliver,2400);
            return kodikStream(kodik.src,function(e,u,q){deliver(q)});
          }
          if (high) {
            menu['4K'] = high;
            if (hd) {
              menu[(hd.h===1080?'Full HD ':hd.h===720?'HD ':'SD ')+qualityName(hd.h)] = hd.url;
              if (!preview) animeStartGuard(high, hd.url, menu);
            }
          } else menu[qualityName(hd.h)] = hd.url;
          if(high&&!hd&&!preview)animeStartGuard(high,'',menu);
          done(null, high || hd.url, menu, true);
        }
        function lower(high) {
          if (preview && high) return finish(high);
          function next() {
            var v = list.shift();
            if (!v) return finish(high);
            animeHD(v.url,function(ok) {
              if (ok && animeLower[v.url] && fastOffsets[v.url]) {
                var file = v.url;
                v = {h: v.h, url: file + '&refs=8&fast=' + fastOffsets[file]};
                if (!preview && !high && kodik) animeLowerGuard(file, v.url, kodik, menu);
              }
              if (ok) return finish(high,v);
              if (kodik || high) return finish(high);
              next();
            });
          }
          next();
        }
        if (uhd && !animeRejected[uhd]) animeCheck(uhd,function(ok){lower(ok?uhd:'');});
        else lower('');
      });
    }
  };


  // AniLibria (now AniLiberty): the studio's own site with an open API and its own files up to 1080p, so its voice-over needs
  // no Kodik. The addresses are given to the player as the API gives them. Its releases do not say which season they are:
  // "… 2", "2nd Season", "… IV" say it as on the other sites; an arc's own name ("Квартал Красных Фонарей") is placed by
  // when TMDB's seasons began, and "Часть 2" continues the numbers of its season's first part.
  var libriaCards = {};   // the card a search is for, by its first query: only then the releases are placed
  function libriaTitle(r) {
    var n = r.name || {}, part = 1, mark = 1;
    function text(s) { return String(s || '').replace(/&#0?39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/[<>]/g, '').trim(); }
    var names = [text(n.main), text(n.english)], other = text(n.alternative);
    if (other && other.indexOf(',') < 0) names.push(other);
    var bare = names.map(function (s) {
      var m = /[\s.,:(-]+(?:часть|part|cour)\s*(\d+)\)?$/i.exec(s) || /[\s.,:(-]+(\d+)(?:st|nd|rd|th)\s+cour\)?$/i.exec(s);
      if (m) { part = Math.max(part, +m[1]); s = s.slice(0, m.index); }
      m = /(\d+)(?:st|nd|rd|th)\s+season/i.exec(s) || /(?:тв|tv)-(\d)(?=\D*$)/i.exec(s);
      // "Sousou no Frieren 2nd Season" is compared as "Sousou no Frieren 2".
      if (m) { mark = Math.max(mark, +m[1]); s = s.replace(m[0], m[1]); }
      return s;
    });
    return {title: names[0] || names[1], original: names[1], alt: names.slice(2), bare: bare, part: part, season: Math.max(mark, seasonMark(bare.slice(0, 2))),
      year: +r.year || 0, quarter: ['winter', 'spring', 'summer', 'autumn'].indexOf(r.season && r.season.value), total: +r.episodes_total || 0,
      type: r.type && r.type.value || '', film: !!r.type && r.type.value === 'MOVIE', id: String(r.id)};
  }
  // Which of TMDB's seasons a release is; 0 — not of this card.
  function libriaSeason(t, n, taken) {
    var own = [n.en, n.original, n.ru, n.romaji, n.uk].filter(Boolean), seasons = n.seasons || [];
    function named(list) { return t.bare.some(function (r) { return list.some(function (x) { return r && plain(r) === plain(x); }); }); }
    var exact = named(own), any = exact || named(n.all || []);
    var near = any || t.bare.some(function (r) { return own.concat(n.all || []).some(function (x) { return sameName(r, x); }); });
    // "Kimetsu no Yaiba: Yuukaku-hen" — but "Naruto: Shippuuden" too, so its date must agree with a season's.
    var arc = !near && t.bare.some(function (r) { return own.some(function (x) { return r.toLowerCase().indexOf(x.toLowerCase() + ':') === 0; }); });
    if (!near && !arc || !exact && (/^(OVA|OAD|SPECIAL)$/.test(t.type) || /нулевая серия|спецвыпуск|\bspecials?\b|\bova\b/i.test(t.title + ' ' + t.original))) return 0;
    if (t.season > 1 && !exact) return near ? t.season : 0;
    if (seasons.length < 2) {
      var late = seasons[0] && t.year ? t.year - Math.floor(seasons[0].at) : 0;
      return near && Math.abs(late) <= 1 ? 1 : 0;
    }
    // The whole show under its own name ("Наруто Ураганные хроники", 450 episodes) is counted from the first one.
    if (exact && (!t.year || t.year === Math.floor(seasons[0].at))) return 1;
    if (!t.year) return 0;
    var from = t.year + Math.max(0, t.quarter) / 4, to = from + (t.quarter < 0 ? 1 : 0.25);
    var begun = seasons.filter(function (s) { return s.at < to + 0.05; }), last = begun[begun.length - 1];
    var fresh = begun.filter(function (s) { return s.at > from - 0.1 && !taken[s.number]; });
    var s = fresh.filter(function (x) { return x.count === t.total; })[0] || !t.total && fresh[0] || last;
    if (!s || to - s.at > 1.8 || taken[s.number] && !exact) return 0;
    return arc && fresh.indexOf(s) < 0 && s.count !== t.total ? 0 : s.number;
  }
  function libriaTitles(list, n) {
    if (!n.serial) return list.filter(function (t) { return t.type !== 'TV'; });
    var taken = {}, out = [];
    function weight(t) { return t.part * 4 + (t.total ? 0 : 2); }
    list.filter(function (t) { return !t.film; }).map(function (t, i) { return {t: t, i: i}; })
      .sort(function (a, b) { return weight(a.t) - weight(b.t) || a.i - b.i; }).forEach(function (x) {
        var t = x.t, s;
        if (t.part > 1) {
          // The same name without "Часть 2".
          var first = out.filter(function (o) { return o.bare.slice(0, 2).some(function (r, i) { return r && plain(r) === plain(t.bare[i]); }); })[0];
          if (first) first.parts.push(t.id);
          return;
        }
        s = libriaSeason(t, n, taken);
        if (!s) return;
        t.season = s;
        taken[s] = true;
        t.parts = [];
        t.tmdb = !!(n.seasons && n.seasons.length);
        out.push(t);
      });
    return out;
  }
  var ANILIBRIA = {
    name: 'anilibria', title: 'AniLibria', api: 'https://anilibria.top/api/v1', russian: true,
    search: function (query, done) {
      var card = libriaCards[query], queries = card ? card.queries : [query], list = [], seen = {}, failed = null;
      delete libriaCards[query];
      (function next(i) {
        if (failed || i >= queries.length) return done(failed, card ? libriaTitles(list, card.names) : list);
        getJson(ANILIBRIA.api + '/app/search/releases?include=id,type.value,year,season.value,name,episodes_total&query=' + encodeURIComponent(queries[i]), function (error, data) {
          failed = error;
          (Array.isArray(data) ? data : []).forEach(function (r) { if (r && r.id && !seen[r.id]) { seen[r.id] = true; list.push(libriaTitle(r)); } });
          next(i + 1);
        });
      }(0));
    },
    voices: function (item, done) {
      var ids = [item.id].concat(item.parts || []), episodes = [], shift = 0;
      function finish() {
        episodes = inOrder(episodes);
        if (!episodes.length) return done('серій ще немає');
        done(null, [{title: 'AniLibria', subs: false, quality: episodes[0].rowQuality, asked: true, episodes: episodes}]);
      }
      (function next(i) {
        if (i >= ids.length) return finish();
        getJson(ANILIBRIA.api + '/anime/releases/' + ids[i] + '?include=id,episodes.ordinal,episodes.hls_1080,episodes.hls_720,episodes.hls_480', function (error, data) {
          if (error) return i ? finish() : done(error);
          var top = 0;
          ((data && data.episodes) || []).forEach(function (e) {
            var number = +e.ordinal, files = {}, best = 0;
            if (!(number >= 0)) return;
            if (number > top) top = number;
            [1080, 720, 480].forEach(function (h) {
              if (!/^https:\/\//.test(e['hls_' + h] || '')) return;
              files[qualityName(h)] = e['hls_' + h];
              best = best || h;
            });
            if (best) episodes.push({title: (number + shift) + ' серія', number: number + shift, files: files, rowQuality: qualityName(best)});
          });
          shift += Math.floor(top);
          next(i + 1);
        });
      }(0));
    },
    // All the names go with the first query: the seasons are told apart only when all the releases are there.
    queries: function (n) {
      var queries = [n.romaji, n.en, n.ru || n.uk].filter(function (q, i, all) { return q && all.indexOf(q) === i; });
      if (queries.length) libriaCards[queries[0]] = {names: n, queries: queries};
      return queries.slice(0, 1);
    },
    stream: function (episode, done) {
      var qualities = {};
      Object.keys(episode.files).forEach(function (q) { qualities[q] = episode.files[q]; });
      done(null, qualities[episode.rowQuality], qualities, TV_PLAYER.test(qualities[episode.rowQuality]));
    }
  };

  // YummyAni (yummyani.me, Russian): the site's public API api.yani.tv lists every episode of every
  // voice-over with its player; Kodik and Aksor ones are taken.
  var YANI = {
    name: 'yani', title: 'YummyAni', api: 'https://api.yani.tv', russian: true, wide: true,
    // The API names titles in the asking browser's language; the TV asks for Ukrainian, which gives the
    // site's own Ukrainian names, unlike TMDB's — Russian ones match TMDB's Russian alternative title.
    search: function (query, done) {
      getJson(YANI.api + '/search?q=' + encodeURIComponent(query) + '&limit=20', function (error, data) {
        if (error) return done(error);
        done(null, ((data && data.response) || []).map(function (a) {
          return {title: a.title, year: a.year || 0, season: seasonMark([a.title]), film: {movie: true, tv: false}[a.type && a.type.alias], drawn: true, id: a.anime_id};
        }));
      }, 'ru');
    },
    // Its search shows one name of a title; the others are on its page.
    names: function (item, done) { getJson(YANI.api + '/anime/' + item.id, function (error, data) { done(!error && data && data.response && data.response.other_titles || []); }, 'ru'); },
    voices: function (item, done) {
      getJson(YANI.api + '/anime/' + item.id + '/videos', function (error, data) {
        if (error) return done(error);
        // Kodik (720p) and Aksor (1080p, through our helper) per voice-over: an episode keeps both, and
        // plays Aksor when it has it.
        var groups = {}, order = [];
        ((data && data.response) || []).forEach(function (v) {
          var player = (v.data && v.data.player) || '', aksor = /aksor/i.test(player) && /\/video\/([0-9a-f]{32})/.exec(v.iframe_url || '');
          if (!v.iframe_url || !(aksor || /kodik/i.test(player))) return;
          var dub = v.data.dubbing || 'Kodik', subs = /^Субтитр/i.test(dub), number = +v.number || 0;
          var title = dub.replace(/^(Озвучка|Субтитры)(\s+|$)/i, '') || 'Субтитри';
          if (subs && title !== 'Субтитри') title += ' (субтитри)';
          if (!groups[title]) { groups[title] = {title: title, subs: subs, episodes: [], seen: {}}; order.push(title); }
          var g = groups[title], e = g.seen[number];
          if (!e) { e = g.seen[number] = {title: number + ' серія', number: number}; g.episodes.push(e); }
          if (aksor) { if (!e.aksor) e.aksor = aksor[1]; } else if (!e.link) e.link = v.iframe_url;
        });
        done(null, kodikLast(order.map(function (t) {
          var g = groups[t], v = {title: g.title, subs: g.subs, episodes: g.episodes}, other = false;
          g.episodes.sort(function (a, b) { return a.number - b.number; });
          g.episodes.forEach(function (e) { if (e.aksor) other = true; else e.kodik = true; });
          return other ? v : kodikVoice(v);
        }).sort(bySubs)));
      });
    },
    queries: function (n) { return [n.ru, n.en, n.romaji]; },
    stream: function (episode, done) {
      if (!episode.aksor) return kodikStream(episode.link, done);
      getJson(HELPER + '/aksor/api/' + episode.aksor, function (error, data) {
        var q = (data && data.qualities) || {}, qualities = {}, url = '', top = 0;
        ['q360', 'q480', 'q720', 'q1080'].forEach(function (k) {
          if (!q[k]) return;
          // '.mpd' escaped: Lampa's player takes an address that mentions .mpd for DASH and then plays nothing.
          var n = +k.slice(1), link = HELPER + '/aksor/master.m3u8?u=' + encodeURIComponent(q[k]).replace(/\./g, '%2E');
          qualities[qualityName(n)] = link;
          if (n > top) { top = n; url = link; }
        });
        if (url) return done(null, url, qualities);
        if (episode.link) return kodikStream(episode.link, done);
        done(error || 'Aksor не дав відео');
      });
    }
  };
  // UAFlix (uafix.net, Ukrainian films and series): a DLE site; a title holds all its seasons, each
  // An episode can embed its own VOD, ASHDI or a shared ZetVideo playlist for several voice-overs.
  // ZetVideo's page names the stream only with UAFlix's Referer, so our helper fetches it.
  var UAFLIX = {
    name: 'uaflix', title: 'UAFlix', site: 'https://uafix.net',
    search: function (query, done) {
      request(UAFLIX.site + '/index.php?do=search', function (error, text) {
        if (error) return done(error);
        var out = [];
        [].forEach.call(html(text).querySelectorAll('a.sres-wrap[href]'), function (a) {
          var h = a.querySelector('h2'), href = a.getAttribute('href');
          if (!h || !/^https:\/\/uafix\.net\/(films|serials|anime|cartoons|dorama)\//.test(href)) return;
          // "Українська / Original / English"; the search page shows no year.
          var names = (h.textContent || '').split(' / ').map(function (s) { return s.trim(); });
          // "Наруто Фільм 1", "Наруто 8 / … the Movie: …" stood in the series' list as its first episode. The rest tells only its page (dated).
          out.push({title: names[0], original: names[1], alt: names.slice(2), year: 0, season: 1, film: /\/films\//.test(href) || /(^|[^а-яіїєґ])фільм|\bmovie\b/i.test(h.textContent) || undefined, id: href});
        });
        done(null, out);
      }, 'do=search&subaction=search&story=' + encodeURIComponent(query));
    },
    // "Дюна (фільм 1984)", "Шрек 4: Назавжди (мультфільм 2010)", "Серіал Дюна. Пророцтво (2024)"; an anime film is "повнометражний".
    dated: function (t, done) {
      request(t.id, function (error, page) {
        var title = !error && (/property="og:title" content="([^"]*)/.exec(page) || [])[1] || '', about = !error && (/property="og:description" content="([^"]*)/.exec(page) || [])[1] || '';
        var year = /\((?:[^()]*\s)?((?:19|20)\d\d)\)/.exec(title);
        if (year) t.year = +year[1];
        if (/\((?:мульт)?фільм\s/i.test(title) || /повнометражн/i.test(about)) t.film = true;
        else if (/серіал/i.test(title)) t.film = false;
        if (!error) t.kept = page;   // the voice-overs are read from it
        done();
      });
    },
    // Episode pages list the whole season (the season page shows only the latest 20).
    // Prefer named voice-overs from the shared playlist, keep uncovered seasons lazy.
    voices: function (item, done) {
      var kept = item.kept;
      item.kept = '';
      if (kept) read(null, kept); else request(item.id, read);
      function read(error, page) {
        if (error) return done(error);
        if (otherShow(item, page)) return done(OTHER_SHOW);
        var doc = html(page), seasons = [];
        [].forEach.call(doc.querySelectorAll('.all-sez a[href*="/sezon-"]'), function (a) {
          var n = +(/sezon-(\d+)/.exec(a.getAttribute('href')) || [0, 0])[1];
          if (n) seasons.push({title: 'UAFlix', season: n, subs: false, load: function (ready) { UAFLIX.season(item.id, n, ready); }});
        });
        if (seasons.length) {
          // Reuse the season lookup normally performed by probe. Leave other seasons lazy.
          var first = seasons[0];
          return first.load(function (err, eps, sample, url) {
            if (err || !eps || !eps.length) return done(null, seasons);
            first.episodes = eps;
            function inspect(error, text) {
              if (error) return done(null, seasons);
              // Reuse the initial VOD/ASHDI iframe once, without retaining the entire page.
              var player = /<iframe\b[^>]*\ssrc="https:\/\/(?:zetvideo\.net\/vod\/\d+|ashdi\.vip\/[^"]+)"[^>]*>/.exec(text.replace(/src="\/\//g, 'src="https://'));
              if (player) eps[0].initialPlayer = player[0];
              UAFLIX.playlist(text, function (list) {
                var selected = list.filter(function (v) { return v.season === first.season; });
                if (!selected.length) return done(null, seasons);
                var out = [];
                seasons.forEach(function (s) {
                  var matches = list.filter(function (v) { return v.season === s.season; });
                  out = out.concat(matches.length ? matches : [s]);
                  if (s === first && matches.length) {
                    var covered = {};
                    matches.forEach(function (v) { v.episodes.forEach(function (e) { covered[e.number] = true; }); });
                    if (eps.some(function (e) { return !covered[e.number]; })) out.push(first);
                  }
                });
                done(null, out);
              });
            }
            if (sample && url === eps[0].page) return inspect(null, sample);
            request(eps[0].page, inspect);
          });
        }
        var film = [{title: 'UAFlix', subs: false, episodes: [{title: '1 серія', number: 1, page: item.id}]}];
        if (/zetvideo\.net\/vod\//.test(page)) return done(null, film);
        // A series with no page per episode: one ASHDI player holds them all («Людина-бензопила»).
        var whole = /<iframe\b[^>]*\ssrc=["'](?:https?:)?(\/\/ashdi\.vip\/serial\/\d+)/i.exec(page);
        if (whole) return ashdiPlaylist('https:' + whole[1], function (error, list) {
          var voices = error ? [] : playerjsVoices(list, 'UAFlix');
          done(voices.length ? null : error || 'на сторінці немає серій', voices);
        });
        // The player of a whole series ("Сімпсони") whose list did not come is no film: it stood as one episode.
        UAFLIX.playlist(page, function (list) {
          if (!list.length && !/\/films\//.test(item.id) && item.film !== true && /zetvideo\.net\/serial\//.test(page)) return done('список серій недоступний');
          done(null, list.length ? list : film);
        });
      }
    },
    playlist: function (page, done) {
      var frame = /<iframe\b[^>]*\ssrc\s*=\s*["']https:\/\/zetvideo\.net\/serial\/(\d+)\/?["']/i.exec(page);
      if (!frame) return done([]);
      if (window.csAsk) { UAFLIX.tvOnly = true; return done([]); }
      request(HELPER + '/zetvideo/serial/' + frame[1], function (error, text) {
        var match = !error && /\bfile\s*:\s*'(\[[\s\S]*?\])'/.exec(text), list = [];
        if (match) {
          try { list = playerjsVoices(match[1], 'UAFlix'); } catch (e) { list = []; }
        }
        done(list.filter(function (v) {
          v.episodes = v.episodes.filter(function (ep) {
            return /^https:\/\/zetvideo\.net\/[^\s"'<>]+\.m3u8(?:\?[^\s"'<>]*)?$/.test(ep.file);
          });
          return v.episodes.length;
        }));
      });
    },
    season: function (title, n, ready) {
      var path = title.replace(/^https:\/\/[^\/]+/, '').replace(/\/$/, ''), mark = '/season-' + (n < 10 ? '0' : '') + n + '-episode-';
      function episodes(text) {
        var seen = {}, list = [];
        [].forEach.call(html(text).querySelectorAll('a[href*="' + path + mark + '"]'), function (a) {
          var number = +(/-episode-(\d+)/.exec(a.getAttribute('href')) || [0, 0])[1];
          if (!number || seen[number]) return;
          seen[number] = true;
          list.push({title: number + ' серія', number: number, page: UAFLIX.site + path + mark + (number < 10 ? '0' : '') + number + '/'});
        });
        return list.sort(function (a, b) { return a.number - b.number; });
      }
      request(UAFLIX.site + path + '/sezon-' + n + '/', function (error, text) {
        if (error) return ready(error);
        var some = episodes(text);
        if (!some.length) return ready(null, []);
        request(some[0].page, function (error, text) {
          var all = error ? [] : episodes(text);
          ready(null, all.length > some.length ? all : some, !error && text, some[0].page);
        });
      });
    },
    queries: function (n) { return [n.uk, n.en, n.original]; },
    stream: function (episode, done) {
      if (episode.file) return (/^https?:\/\/ashdi\.vip\//.test(episode.file) ? ashdiHls : hlsVariants)(episode.file, done);
      function resolvePage(error, page) {
        if (error) return done(error);
        // Some episodes name the player without "https:" (Рік та Морті, seasons 1–8).
        page = page.replace(/src="\/\//g, 'src="https://');
        var zet = /<iframe[^>]+src="https:\/\/zetvideo\.net\/vod\/(\d+)/.exec(page);
        if (!zet) {
          var ashdi = /<iframe[^>]+src="(https:\/\/ashdi\.vip\/[^"]+)"/.exec(page);
          if (!ashdi) {
            if (!/zetvideo\.net\/serial\//.test(page)) return done('на сторінці немає плеєра');
            var season = +(/\/season-(\d+)-episode-/.exec(episode.page) || [0, 1])[1];
            return UAFLIX.playlist(page, function (voices) {
              for (var i = 0; i < voices.length; i++) {
                if (voices[i].season && voices[i].season !== season) continue;
                var eps = voices[i].episodes;
                for (var j = 0; j < eps.length; j++) {
                  if (eps[j].number === episode.number) return hlsVariants(eps[j].file, done);
                }
              }
              done(voices.length ? 'ZetVideo не має цієї серії' : 'список ZetVideo недоступний');
            });
          }
          return ashdiStream(ashdi[1].replace(/&amp;/g, '&'), done);
        }
        request(HELPER + '/zetvideo/vod/' + zet[1], function (error, text) {
          var file = !error && /file:"(https:\/\/zetvideo\.net\/[^"]+\.m3u8)"/.exec(text);
          if (!file) return done(error || 'ZetVideo не дав відео');
          hlsVariants(file[1], done);
        });
      }
      var initial = episode.initialPlayer;
      if (!initial) return request(episode.page, resolvePage);
      delete episode.initialPlayer;
      resolvePage(null, initial);
    }
  };

  // Asks the server of the Free Bandera plugin to read an ASHDI player (this TV's page requests cannot):
  // ref is {play: address}; done(error, its answer).
  function makhnoContent(ref, done) {
    var x = new XMLHttpRequest();
    x.open('POST', 'https://bbe.lme.isroot.in/api/v2/content');
    x.setRequestHeader('Content-Type', 'application/json');
    x.timeout = 20000;
    x.onload = function () {
      var data;
      try { data = JSON.parse(x.responseText); } catch (e) { return done('незрозуміла відповідь сервера'); }
      done(null, data);
    };
    x.onerror = function () { done('мережа недоступна'); };
    x.ontimeout = function () { done('сервер не відповідає'); };
    x.send(JSON.stringify({source: 'makhno', ref: ref, full: true}));
  }
  // The stream of an ASHDI player address, for the TV's own player (done's 4th argument): a series'
  // address names its season and episode, which are looked up by number; else a film's first stream.
  // ASHDI's https certificate (SSL.com 2022) is unknown to this 2018 TV, but ASHDI serves its player
  // pages, playlists and segments over plain http too (19.12.2026): everything goes there by http.
  function ashdiHttp(address) { return String(address).replace(/^https:\/\//, 'http://'); }
  // 10GU's 4K picture with another studio's sound, joined by the helper on the TV. Only pairs whose timing
  // was measured over the whole episode are listed there; an older helper has no list, and nothing changes.
  var DUB_TMDB = 95479, dubs = {};
  // The helper may still be starting with Lampa: ask again a few times.
  (function list(left) {
    request(HELPER + '/dub/list', function (error, text) {
      if (error) { if (left) setTimeout(function () { list(left - 1); }, 4000); return; }
      try { JSON.parse(text).forEach(function (id) { dubs[id] = true; }); } catch (e) {}
    });
  }(4));
  // The same for any title, found by the helper itself (auto4k.js): AnimeLib's 4K picture with the voice of an ASHDI
  // episode. mixes: ASHDI's number → {e: AnimeLib's episode, p: its 4K file, ms: how long AnimeLib took to answer}.
  var canMix = false, mixes = {};
  try { mixes = JSON.parse(localStorage.getItem('cs_mix')) || {}; } catch (e) {}
  (function ping(left) {
    request(HELPER + '/mix/ping', function (error, text) {
      if (!error) canMix = text === 'ok'; else if (left) setTimeout(function () { ping(left - 1); }, 4000);
    });
  }(4));
  function rememberMix(vod, value) {
    var keys = Object.keys(mixes);
    if (keys.length > 300) delete mixes[keys[0]];
    if (value) mixes[vod] = value; else delete mixes[vod];
    try { localStorage.setItem('cs_mix', JSON.stringify(mixes)); } catch (e) {}
  }
  // The joined 4K did not start in 20 s, stood still for 12 s later on, or was refused: the same voice-over's usual
  // quality from the same moment, and next time 4K of this episode only in the menu, until AnimeLib is quick again.
  function mixSlow(url) {
    var id = (/\/mix\/(\d+)\/index/.exec(url) || [])[1];
    if (id && mixes[id]) rememberMix(id, {e: mixes[id].e, p: mixes[id].p, ms: 9999});
  }
  // Which entry of the menu of qualities is on: the one chosen or started by its address, else the one of the picture's size.
  function qualityOn(work, video) {
    var q = work && work.quality, was = work && work.quality_switched, found = '', near = 0;
    if (!q || typeof q !== 'object' || Array.isArray(q)) return '';
    function at(name) { return q[name] && typeof q[name] === 'object' ? q[name].url : q[name]; }
    if (was && at(was) && at(was) === work.url) return was;
    Object.keys(q).forEach(function (name) { if (!found && at(name) && at(name) === work.url) found = name; });
    if (found || was && at(was)) return found || was;
    var w = video && video.videoWidth || 0, h = video && video.videoHeight || 0, size = Math.max(Math.min(w, h), Math.round(Math.max(w, h) * 9 / 16));
    if (size) Object.keys(q).forEach(function (name) {
      var n = /4k/i.test(name) ? 2160 : +(/(\d{3,4})/.exec(name) || [])[1] || 0, off = Math.abs(n - size) / size;
      if (n && off < 0.2 && (!found || off < near)) { found = name; near = off; }
    });
    return found;
  }
  // The size of a decoded picture as the sites and the phone name it: a wide film (1920x874) is 1080p by its width, not "874p".
  function sizeName(w, h) {
    var size = Math.max(Math.min(w, h), Math.round(Math.max(w, h) * 9 / 16)), name = '';
    [2160, 1440, 1080, 900, 720, 576, 480, 360, 240].forEach(function (n) { if (Math.abs(size - n) / n < 0.04) name = n === 2160 ? '4K' : n + 'p'; });
    return name || (size ? size + 'p' : '');
  }
  // Lampa ticks the quality whose name is on the button, and the button has the real size of the picture (see meter): nothing was ticked.
  // For the moment the menu is made the button says the name.
  function tickQuality() {
    var b = Lampa.PlayerPanel && Lampa.PlayerPanel.render && Lampa.PlayerPanel.render(), l, real = null;
    b = b && b.find && b.find('.player-panel__quality');
    l = b && b[0] && $._data && ($._data(b[0], 'events') || {})['hover:enter'];
    if (!l || !l.length) return;
    b.on('hover:enter', function () {
      var name = Lampa.Player.opened() && qualityOn(Lampa.Player.playdata(), Lampa.PlayerVideo.video());
      real = null;
      if (!name) return;
      real = b.text();
      b.text(Lampa.Utils.qualityToText ? Lampa.Utils.qualityToText(name) : name);
    });
    l.unshift(l.pop());
    b.on('hover:enter', function () { if (real !== null) b.text(real); real = null; });
  }
  var mixGuardTimer;
  function mixGuard(url) {
    if (mixGuardTimer) clearInterval(mixGuardTimer);
    if (!/\/mix\/\d+\/index/.test(url)) return;
    var stood = 0, before = -1, going = false;
    mixGuardTimer = setInterval(function () {
      var item = Lampa.Player.opened() && Lampa.Player.playdata(), video = item && Lampa.PlayerVideo.video(), q = item && item.quality;
      if (!item) { if (going || ++stood > 30) clearInterval(mixGuardTimer); return; }
      if (item.url !== url) { clearInterval(mixGuardTimer); return; }
      if (!video || video.src !== url) return;
      var at = video.currentTime || 0, moved = at !== before && !video.seeking && video.readyState > 2;
      before = at;
      if (moved || going && video.paused) { if (at) going = true; stood = 0; return; }
      if (++stood < (going && !video.seeking ? 6 : 10)) return;
      var lower = q && (q['Full HD 1080p'] || q['HD 720p'] || q['SD 480p']);
      clearInterval(mixGuardTimer);
      if (!lower) return;
      log('4K stood still at ' + Math.round(at) + ', lower quality');
      mixSlow(url);
      delete q['4K'];
      item.url = lower;
      if (at) video.addEventListener('loadedmetadata', function back() { video.removeEventListener('loadedmetadata', back); video.currentTime = at; });
      video.src = lower;
      video.play();
    }, 2000);
  }
  function withDub(address, done) {
    var id = (/^https?:\/\/ashdi\.vip\/vod\/(\d+)/.exec(address) || [])[1], mix = canMix && mixes[id];
    if (!id || !dubs[id] && !canMix) return done;
    return function (error, url, qualities, native) {
      if (error || !qualities) return done(error, url, qualities, native);
      Object.defineProperty(qualities, 'csVod', {value: id});
      if (qualities['4K'] || !dubs[id] && !mix) return done(error, url, qualities, native);
      qualities['4K'] = HELPER + (dubs[id] ? '/dub/' + id + '/index.m3u8' : '/mix/' + id + '/index.m3u8?e=' + mix.e + '&p=' + encodeURIComponent(mix.p));
      if (!dubs[id]) Object.defineProperty(qualities, 'csMix', {value: true});
      // AnimeLib is slow with this file now: 4K stays in the menu of qualities, the episode starts as before.
      if (!dubs[id] && mix.ms > 5000) return done(null, url, qualities, true);
      done(null, qualities['4K'], qualities, true);
    };
  }
  // The Playerjs playlist of an ASHDI player page: a JSON list (series) or one address (film).
  function ashdiPlaylist(address, done) {
    request(ashdiHttp(address).split('?')[0], function (error, page) {
      if (error) return done(error);
      var file = /\bfile:\s*'(\[[\s\S]*?\])'/.exec(page) || /\bfile:\s*"([^"]+)"/.exec(page) || /\bfile:\s*'([^']+)'/.exec(page);
      if (!file) return done('ASHDI не дав відео');
      if (!/^\s*\[/.test(file[1])) return done(null, file[1]);
      try { done(null, JSON.parse(file[1])); } catch (e) { done('ASHDI: незрозумілий плейлист'); }
    });
  }
  // The page of a site may outlive its video: the address of the playlist answers 200 with "Файл не знайдено" ("Втеча з Шоушенка" on
  // Kinotron and KinoUkr, 30.12.2026), and the player of the TV said "Відео не знайдено або пошкоджено".
  var REMOVED = 'відео прибрали з сайту';
  function isList(text) { return /#EXTM3U/.test(String(text).slice(0, 2000)); }
  // An ASHDI master over http lists its variants all as 480; each quality is its own folder after /hls/.
  function ashdiHls(master, done) {
    // Only the listed ones exist: 1080 of a 720p file answers 200 with an empty playlist, and nothing plays.
    var m = ashdiHttp(master);
    request(m, function (error, text) {
      if (error) return done(error);
      if (!isList(text)) return done(REMOVED);
      var q = {}, best = 0;
      (String(text).match(/https?:\/\/[^\s"]+\/hls\/\d+\/[^\s"]+\.m3u8/g) || []).forEach(function (link) {
        var h = +/\/hls\/(\d+)\//.exec(link)[1];
        q[qualityName(h)] = ashdiHttp(link);
        if (h > best) best = h;
      });
      done(null, best ? q[qualityName(best)] : m, best ? q : null, true);
    });
  }
  function ashdiStream(address, done) {
    done = withDub(address, done);
    var s = /[?&]season=(\d+)/.exec(address), e = /[?&]episode=(\d+)/.exec(address);
    ashdiPlaylist(address, function (error, list) {
      if (error) return done(error);
      var file = '';
      if (typeof list === 'string') file = list;
      else if (s && e) {
        playerjsVoices(list, 'ASHDI').forEach(function (v) {
          if (file || (v.season || 1) !== +s[1]) return;
          v.episodes.forEach(function (ep) { if (!file && +ep.number === +e[1]) file = ep.file; });
        });
      } else (list || []).forEach(function (x) { if (!file && x.file) file = x.file; });
      if (!file) return done('ASHDI не дав цю серію');
      ashdiHls(file, done);
    });
  }

  // A plain HLS address (any origin may read it) → done(error, best variant, {"1080p": url, …}); a stream
  // without variants is played as it is.
  function hlsVariants(master, done) {
    request(master, function (error, text) {
      if (error) return done(error);
      if (!isList(text)) return done(REMOVED);
      var lines = String(text).split(/\r?\n/), qualities = {}, best = 0, url = '';
      lines.forEach(function (line, i) {
        // Wide films (1920x960) count by their width; variant addresses may be relative (Tortuga).
        var m = /^#EXT-X-STREAM-INF:.*RESOLUTION=(\d+)x(\d+)/.exec(line), next = lines[i + 1];
        if (!m || !next || /^#/.test(next)) return;
        var height = Math.max(+m[2], Math.round(+m[1] * 9 / 16)), link = absolute(next, master);
        link = inParts(link);
        qualities[qualityName(height)] = link;
        if (height > best) { best = height; url = link; }
      });
      url = url || inParts(master);
      done(null, url, best ? qualities : null, TV_PLAYER.test(url) || url.indexOf(HELPER + '/hdvb/') === 0);
    });
  }
  // HDVB's server s30 crawls on the TV after the first megabyte; the helper inside Lampa 2 (since 1.1.33) takes its
  // files in small pieces.
  var hasParts = false;
  request(HELPER + '/hdvb/s30', function (error, text) { hasParts = !error && text === 'ok'; });
  function inParts(link) {
    var m = hasParts && /^https:\/\/s30\.hdvbua\.pro(\/media\d*\/[A-Za-z0-9%._~\/-]+\.m3u8)$/.exec(link);
    return m ? HELPER + '/hdvb/s30' + m[1] : link;
  }
  function absolute(link, base) {
    if (/^https?:\/\//.test(link)) return link;
    if (/^\//.test(link)) return /^https?:\/\/[^\/]+/.exec(base)[0] + link;
    var parts = base.split('?')[0].split('/');
    parts.pop();
    link.split('/').forEach(function (p) { if (p === '..') parts.pop(); else if (p !== '.') parts.push(p); });
    return parts.join('/');
  }

  // Tortuga (tortuga.tw, the player of serialno.tv and of Mikai's episodes) hides its playlist in an
  // obfuscated player script. Its own script reads it, on our helper page tortuga.html next to this plugin
  // (its own origin and storage) in a hidden sandboxed frame that can neither touch nor navigate Lampa;
  // the Playerjs it calls there hands the playlist back.
  var TORTUGA_PAGE = 'https://sitecards-ua.github.io/lampa-plugins/tortuga.html';
  var tortugaCache = {}, tortugaNext = 0;
  function tortugaFile(page, done) {
    var hit = tortugaCache[page];
    if (hit && Date.now() - hit.at < 600000) return done(null, hit.file);
    if (window.csAsk) return done(TV_ONLY);
    request(page, function (error, text) {
      var call = !error && /new TortugaCore\((\{[\s\S]*?\})\);\s*\};/.exec(text), core = !error && /loadScript\('(\/player\/js\/[^']+es5[^']*)'/.exec(text);
      var id = call && /\bid:\s*"([^"]+)"/.exec(call[1]);
      if (error || !call || !core || !id) return done(error || 'Tortuga: незнайома сторінка плеєра');
      var key = 'cs_tortuga_' + (++tortugaNext), frame = document.createElement('iframe'), finished = false;
      function finish(error, file) {
        if (finished) return;
        finished = true;
        window.removeEventListener('message', listen);
        clearTimeout(timer);
        if (frame.parentNode) frame.parentNode.removeChild(frame);
        if (file) tortugaCache[page] = {file: file, at: Date.now()};
        done(error, file);
      }
      function listen(e) { if (e.data && e.data.key === key) finish(e.data.file ? null : 'Tortuga не дав відео' + (e.data.error ? ': ' + e.data.error : ''), e.data.file); }
      var timer = setTimeout(function () { finish('Tortuga не відповідає'); }, 20000);
      window.addEventListener('message', listen);
      frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
      frame.style.cssText = 'position:absolute;left:-10000px;top:0;width:320px;height:180px;border:0;visibility:hidden';
      frame.onload = function () { frame.contentWindow.postMessage({csTortuga: true, key: key, id: id[1], core: core[1], call: call[1]}, '*'); };
      frame.src = TORTUGA_PAGE;
      document.body.appendChild(frame);
    });
  }
  // The number in "5 серія", "Серія 05", "Episode 5" (a row may also name its season: "2 сезон 5 серія"); else
  // the first number, else the row's place. Episodes go in order of their numbers, each number once, so the
  // player's "next" is the next episode.
  function episodeNumber(title, n) {
    var t = title || '';
    var m = /(\d+)\s*-?\s*(?:а|я|тя)?\s*(?:серія|серiя|епізод|episode)/i.exec(t) || /(?:серія|серiя|епізод|episode|ep|e)\s*0*(\d+)/i.exec(t) || /(\d+)/.exec(t);
    return m ? +m[1] : n;
  }
  function inOrder(list) {
    var seen = {};
    return list.filter(function (e) { if (seen[e.number]) return false; seen[e.number] = true; return true; })
      .sort(function (a, b) { return a.number - b.number; });
  }
  // Tortuga's playlist: one address ("{Студія}url(subtitle:…)", a film or one episode) or seasons with
  // episodes, each with one or more voice-overs ("{A}url;{B}url"). Gives voice-overs like playerjsVoices.
  function tortugaVoices(file, name) {
    function streams(value) {
      var out = [];
      String(value || '').split(/[;,](?=\{)/).forEach(function (part) {
        var m = /^\{([^}]*)\}(.*)$/.exec(part.trim()), url = (m ? m[2] : part).replace(/\(subtitle:[^)]*\)\s*$/, '').trim();
        if (/^https?:\/\//.test(url)) out.push({voice: m && m[1] || name, url: url});
      });
      return out;
    }
    var list;
    if (!/^\s*\[/.test(file)) return streams(file).map(function (s) { return {title: s.voice, subs: /субтитр/i.test(s.voice), episodes: [{title: '1 серія', number: 1, file: s.url}]}; });
    try { list = JSON.parse(file); } catch (e) { return []; }
    var groups = {}, order = [];
    (list || []).forEach(function (s, i) {
      var season = +s.season || +(/(\d+)/.exec(s.title || '') || [0, i + 1])[1];
      (s.folder || [s]).forEach(function (e, k) {
        var number = +e.number || episodeNumber(e.title, k + 1);
        streams(e.file).forEach(function (st) {
          var key = season + '|' + st.voice;
          if (!groups[key]) { groups[key] = {title: st.voice, subs: /субтитр/i.test(st.voice), season: s.folder ? season : undefined, episodes: []}; order.push(key); }
          groups[key].episodes.push({title: number + ' серія', number: number, file: st.url});
        });
      });
    });
    return order.map(function (k) { groups[k].episodes = inOrder(groups[k].episodes); return groups[k]; }).sort(bySubs);
  }
  // A Playerjs playlist (the "file" of HDVB's and BambooUA's players): a film's address, voice-overs
  // with their file, voice-overs with episodes, or seasons → voice-overs → episodes. Gives voice-overs,
  // each with its season when the playlist has seasons (as UAFlix's are).
  function playerjsVoices(file, name) {
    function number(title, n) { return +(/(\d+)/.exec(title || '') || [0, n])[1]; }
    function episodes(list) {
      return inOrder((list || []).filter(function (e) { return e.file; }).map(function (e, i) { var k = episodeNumber(e.title, i + 1); return {title: k + ' серія', number: k, file: e.file}; }));
    }
    function voice(title, eps, season) {
      var subs = /субтитр/i.test(title);
      return {title: title + (subs && !/субтитр/i.test(title) ? ' (субтитри)' : ''), subs: subs, season: season, episodes: eps};
    }
    if (typeof file === 'string' && !/^\s*\[/.test(file)) return [voice(name, [{title: '1 серія', number: 1, file: file}])];
    var list;
    try { list = typeof file === 'string' ? JSON.parse(file) : file; } catch (e) { return []; }
    if (!list || !list.length) return [];
    var out = [];
    if (list[0].folder && list[0].folder[0] && list[0].folder[0].folder && /сезон|season/i.test(list[0].folder[0].title)) {
      // Voice-overs → seasons → episodes (ASHDI).
      list.forEach(function (v) {
        (v.folder || []).forEach(function (s, i) { out.push(voice((v.title || name).trim(), episodes(s.folder), number(s.title, i + 1))); });
      });
    } else if (list[0].folder && list[0].folder[0] && list[0].folder[0].folder) {
      list.forEach(function (s, i) {
        var season = number(s.title, i + 1);
        (s.folder || []).forEach(function (v) { out.push(voice(v.title, episodes(v.folder), season)); });
      });
    } else if (list[0].folder && (/сезон|season/i.test(list[0].title) || list.length > 1 && list.every(function (s, i) { return s.folder && +(/^\s*книга\s*(\d+)/i.exec(s.title || '') || [])[1] === i + 1; }))) {
      // Seasons → episodes, one voice-over (Moviestape).
      list.forEach(function (s, i) { out.push(voice(name, episodes(s.folder), number(s.title, i + 1))); });
    } else if (list[0].folder && list.every(function (v) { return /^\s*\d+\s*[-–]\s*\d+(?:\s*сер\S*)?\s*$/i.test(v.title || ''); })) {
      // "1-25 серія", "26-50 серія": one long season cut in parts (Moviestape).
      out.push(voice(name, episodes([].concat.apply([], list.map(function (v) { return v.folder || []; })))));
    } else if (list[0].folder) {
      list.forEach(function (v) { out.push(voice(v.title || name, episodes(v.folder))); });
    } else if (list.filter(function (v) { return /^\s*(?:\d+\s*[.\-]?\s*(?:сер|сери|епізод|эпизод|ep)|(?:серія|серия|епізод|эпизод|episode)\s*\d)/i.test(v.title || ''); }).length > 1) {
      // Episodes at once: one season, one voice-over (Moviestape); the specials ("OVA 1") are a row of their own.
      var special = /\bova\b|\bona\b|спеш|спец|special/i;
      out.push(voice(name, episodes(list.filter(function (v) { return !special.test(v.title || ''); }))));
      out.push(voice(name + ' · OVA', episodes(list.filter(function (v) { return special.test(v.title || ''); }))));
    } else if (list.length > 1 && list.every(function (v, i) { return v.file && +(/^\s*(\d+)\s*\.\s/.exec(v.title || '') || [])[1] === i + 1; })) {
      // "01. 1:23:45", "02. Будь ласка, зберігайте спокій": episodes by their names (Moviestape).
      out.push(voice(name, list.map(function (v, i) { return {title: (i + 1) + ' серія', number: i + 1, file: v.file}; })));
    } else {
      list.forEach(function (v) { if (v.file) out.push(voice(v.title || name, [{title: '1 серія', number: 1, file: v.file}])); });
    }
    return out.filter(function (v) { return v.episodes.length; }).sort(bySubs);
  }

  // A short common word ("Воно", "Вона") is in a hundred descriptions, the newest first: it is looked for in the titles only.
  function brief(query) { return /^[а-яіїєґ]{1,5}$/i.test(query) ? '&full_search=1&titleonly=3&result_from=1' : ''; }

  // Names written in one line: "Squid Game / Ojingeo geim", "Токкебі / Самотній та чудовий - Токебі".
  function said(text) {
    return String(text || '').replace(/&#0?39;|&rsquo;/g, "'").replace(/&amp;/g, '&').split(/\s+\/\s+/).map(function (s) { return s.trim(); }).filter(Boolean);
  }
  function firstOriginal(page) { return said((/class="foriginal"[^>]*>([^<]+)</.exec(page) || [])[1]); }

  // Eneyida (eneyida.tv, Ukrainian films and series): a DLE site whose player is HDVB (hdvbua.pro) — its
  // page holds the whole Playerjs playlist, and the streams are plain HLS that any origin may read.
  var ENEYIDA = {
    name: 'eneyida', title: 'Eneyida', site: 'https://eneyida.tv',
    search: function (query, done) {
      request(ENEYIDA.site + '/index.php?do=search', function (error, text) {
        if (error) return done(error);
        var out = [];
        [].forEach.call(html(text).querySelectorAll('article.short'), function (item) {
          var a = item.querySelector('a.short_title[href]'), sub = item.querySelector('.short_subtitle');
          if (!a || !/^https:\/\/eneyida\.tv\/\d+-[^\/]+\.html$/.test(a.getAttribute('href'))) return;
          // "2022 • From"
          var parts = (sub ? sub.textContent : '').split('•'), title = (a.textContent || '').trim();
          out.push({title: title, original: (parts[1] || '').trim(), year: +((/(\d{4})/.exec(parts[0] || '') || [0, 0])[1]), season: 1, whole: true, id: a.getAttribute('href')});
        });
        done(null, out);
      }, 'do=search&subaction=search' + brief(query) + '&story=' + encodeURIComponent(query));
    },
    voices: function (item, done) { hdvbVoices(item, 'Eneyida', done); },
    queries: function (n) { return [n.uk, n.en, n.original]; },
    stream: function (episode, done) { hlsVariants(episode.file, done); }
  };
  // One name, two shows: the anime One Piece (1999) and Netflix's (2023), Doctor Who (2005) and (2023). These
  // sites keep all seasons on one page with the year the show began; UASerials' "…-sezon-2" pages have their own.
  var OTHER_SHOW = 'інший серіал із такою самою назвою';
  function otherShow(item, text) {
    var year = +((/(?:\/year\/|class="year">\s*)(\d{4})/.exec(text) || [0, 0])[1]);
    if (!item.showYear || year < 1900) return false;
    // A later season has a year of its own, but not one before the show began ("Аватар (Сезон 3)" of 2005 for the show of 2024).
    return item.season > 1 || /-sezon-(?!1\b)\d/.test(item.id) ? year < item.showYear - 1 : Math.abs(year - item.showYear) > 1;
  }
  // A title page with an HDVB player (Eneyida, UASerials): the player's Playerjs playlist. Series have
  // /embed/ or /embd/, films /vid/; the page's trailer is HDVB too (/trailer/, or /vid/…?tr=1) and is not taken.
  function hdvbVoices(item, name, done) {
    var kept = item.kept;
    item.kept = '';
    if (kept) got(null, kept); else request(item.id, got);
    function got(error, text) {
      if (!error && otherShow(item, text)) return done(OTHER_SHOW);
      var embed = !error && /<iframe[^>]+?(?:data-)?src="(https:\/\/hdvbua\.pro\/(?:embed|embd|vid)\/(?![^"]*[?&;]tr=1)[^"]+)"/.exec(text);
      if (error || !embed) return done(error || 'на сторінці немає плеєра HDVB');
      request(embed[1].replace(/&amp;/g, '&'), function (error, player) {
        if (error) return done(error === 'HTTP 404' ? 'відео прибрали з сайту' : error);
        var file = /\bfile:\s*'(\[[\s\S]*?\])'/.exec(player) || /\bfile:\s*"([^"]+)"/.exec(player);
        if (!file) return done('HDVB не дав відео');
        // "Переклад: багатоголосий закадровий | 2+2" on UASerials' page: with one voice-over it is the very one.
        var dub = /<span>Переклад:<\/span>\s*<span[^>]*>([^<]{3,90})</.exec(text), list = playerjsVoices(file[1], name);
        if (list.length === 1) heard(list, name, text);
        if (dub && list.length === 1 && list[0].title === name) list[0].dub = dub[1].replace('дубряж', 'дубляж').replace(/\s*\|\s*/g, ', ').trim();
        done(null, list);
      });
    }
  }
  // UASerials (uaserials.my, Ukrainian series and films): a DLE site with the HDVB player, like Eneyida.
  // Its search shows the Ukrainian and the original name, neither the year nor the kind: "Дюна" of 1984 stood for that of 2021,
  // and «Ідеальний світ», a film of 1993, for the Chinese series. Both are on the page ("dated" is called by readAliases).
  var UASERIALS = {
    name: 'uaserials', title: 'UASerials', site: 'https://uaserials.my',
    search: function (query, done) {
      request(UASERIALS.site + '/index.php?do=search&subaction=search&search_start=0' + (brief(query) || '&full_search=0') + '&story=' + encodeURIComponent(query), function (error, text) {
        if (error) return done(error);
        var out = [];
        [].forEach.call(html(text).querySelectorAll('.short-cols'), function (item) {
          var a = item.querySelector('a.short-img[href]'), t = item.querySelector('.th-title'), o = item.querySelector('.th-title-oname');
          if (!a || !t || !/^https:\/\/uaserials\.my\/\d+-[^\/]+\.html$/.test(a.getAttribute('href'))) return;
          // The page without "(Сезон N)" holds all seasons; the others one each, and may stand first in the search.
          var title = (t.textContent || '').trim();
          out.push({title: title, original: o ? (o.textContent || '').trim() : '', year: 0, season: seasonOf(title), id: a.getAttribute('href')});
        });
        done(null, out);
      });
    },
    dated: function (t, done) {
      request(t.id, function (error, page) {
        if (!error) {
          var kinds = (/>Жанр:<\/span>([\s\S]*?)<\/li>/.exec(page) || [])[1] || '', film = />(?:Фільм|Мультфільм)</.test(kinds), series = /серіал/i.test(kinds), season = /(?:^|[^\d–-])(\d+) сезон/.exec((/property="og:title" content="([^"]*)/.exec(page) || [])[1] || '');
          t.year = +((/\/year\/(\d{4})/.exec(page) || [0, 0])[1]);
          // "Аніме" is said of both.
          if (film !== series) t.film = film;
          // "Гра в кальмара (3 сезон, 2025)" is only "Гра в кальмара" in the search; "1-13 сезон" is the whole show.
          if (season && +season[1] > 1) t.season = +season[1]; else t.whole = true;
          // The voice-overs are read from the same page: it is not asked for twice.
          t.kept = page;
        }
        done();
      });
    },
    voices: function (item, done) { hdvbVoices(item, 'UASerials', done); },
    queries: function (n) { return [n.uk, n.en, n.original]; },
    stream: function (episode, done) { hlsVariants(episode.file, done); }
  };

  // BambooUA (bambooua.com: anime, dorama, Asian films, mostly subtitled): a DLE site; the title page
  // holds its Playerjs playlist (voice-over or subtitles → episodes) with plain HLS streams.
  var BAMBOO = {
    name: 'bamboo', title: 'BambooUA', site: 'https://bambooua.com',
    search: function (query, done) {
      request(BAMBOO.site + '/index.php?do=search&subaction=search&story=' + encodeURIComponent(query), function (error, text) {
        if (error) return done(error);
        var out = [], seen = {};
        [].forEach.call(html(text).querySelectorAll('.cat-item'), function (item) {
          var a = item.querySelector('a.link-title[href]'), h = item.querySelector('.title h2'), href = a && a.getAttribute('href');
          var slug = /^https:\/\/bambooua\.com\/(?!blog\/)([a-z-]+)\/\d+-([^\/?#]+)\.html$/.exec(href || ''), name;
          if (!slug || !h || seen[href]) return;
          try { name = decodeURIComponent(slug[2]); } catch (e) { name = slug[2]; }
          seen[href] = true;
          // The address carries the English name ("the-summer-hikaru-died"); the search page shows no year.
          out.push({title: (h.textContent || '').trim(), alt: [name.replace(/[-_]/g, ' ')], year: 0, season: 1, id: href,
            drawn: slug[1] === 'anime' ? true : slug[1] === 'dorama' || slug[1] === 'lakorn' ? false : undefined});
        });
        done(null, out);
      });
    },
    // "Оригінальна назва: Guardian: The Lonely and Great God / 쓸쓸하고 찬란하神 - 도깨비"
    aliases: function (page) { return said((/Оригінальна назва:\s*<\/span>\s*<span[^>]*>([^<]+)</.exec(page) || [])[1]); },
    // Its own player, or ASHDI's: a quarter of the dramas have only that one.
    voices: function (item, done) {
      request(item.id, function (error, page) {
        var list = !error && /\bplaylist\s*=\s*(\[.*\]);/.exec(page);
        if (error) return done(error);
        if (list) return done(null, playerjsVoices(list[1], 'BambooUA'));
        ashdiVoices(page, 'BambooUA', done);
      });
    },
    queries: function (n) { return [n.uk, n.en, n.romaji]; },
    stream: function (episode, done) { (/^https?:\/\/ashdi\.vip\//.test(episode.file) ? ashdiHls : hlsVariants)(episode.file, done); }
  };
  // A player that names no studio: its voice-over is called as the page says ("Le Doyen | Дубляж", "LeDoyen # DUB", "професійний
  // дубльований"), not by the site. One studio is then one row, however many sites have it.
  function heard(list, name, page) {
    var said = /(?:Озвучення|Звук|Переклад):\s*(?:<\/?[^>]+>\s*){1,3}([^<]{3,900})</.exec(page), kind = '', studio = '', mark = '', KIND = '(?:проф|псевдо|дубл|багатогол|двогол|одногол|закадр|субтитр|оригінал|mvo\\b|dvo\\b|avo\\b|dub\\b)', text;
    if (!said || list.some(function (v) { return v.title !== name; })) return list;
    text = said[1].replace(/&amp;/g, '&').replace(/&#0?39;|&rsquo;/g, "'").replace(/\s+/g, ' ').trim();
    // "1+1 (s1-2), К1 (s1-3-4)": every season has its own.
    if (/\(s\d/i.test(text)) return list;
    // The first of the voice-overs named: "дубльований | Postmodern, багатоголосий | DniproFilm", "Le Doyen | Дубляж, BaibaKo | Багатоголосий",
    // "Postmodern # DUB, HDrezka Studio # MVO". "1+1" and "Cine+" are names.
    text = text.replace(/^vo\s*,\s*/i, '').split(/\s\+\s/)[0].replace(new RegExp('^([^|#]*дубльован[^|#,]*),\\s*' + KIND + '.*$', 'i'), '$1').replace(new RegExp('^([^|#]*[|#].*?),\\s*' + KIND + '.*$', 'i'), '$1')
      .replace(new RegExp('^([^|#]*[|#]\\s*' + KIND + '[^,|#]*)[,|].*$', 'i'), '$1').replace(/\s*[—–-]\s*\d+(?:\s*[–-]\s*\d+)?\s*сезон.*$/i, '');
    text.split(/\s*[|#]\s*/).forEach(function (t) {
      t = t.trim();
      var k = /дубл|дубляж|^dub$/i.test(t) ? 'Дубляж' : /багатогол|^mvo$/i.test(t) ? 'Багатоголосий' : /двогол|^dvo$/i.test(t) ? 'Двоголосий' : /одногол|^avo$/i.test(t) ? 'Одноголосий' : /субтитр/i.test(t) ? 'Субтитри' : /закадр|голосий|голосе|оригінал/i.test(t) ? ' ' : '';
      if (k) kind = kind || k.trim(); else studio = studio || t.replace(/^(?:студія|студия)\s+/i, '').split(/\s*,\s*/)[0];
    });
    // How it was got, not whose it is: a sound from the cinema hall, a licensed release.
    if (/^(?:ts|cam(?:rip)?|line(?: in)?|dvd|ліцензія)(?: *\(.*)?$/i.test(studio)) { mark = studio; studio = ''; }
    if (kind === 'Субтитри') list.forEach(function (v) { v.title = 'Субтитри' + (studio ? ' | ' + studio : ''); v.subs = true; });
    else if (studio || kind) list.forEach(function (v) { v.title = studio || kind; if (studio && kind || mark) v.dub = [studio && kind.toLowerCase(), mark].filter(Boolean).join(', '); });
    return list;
  }
  // Kinotron (kinotron.tv: Ukrainian dramas, series, films): a DLE site whose title page holds an ASHDI player with all
  // the seasons, as AnimeUA's. The search shows the Ukrainian name, the year it began and the kind; the original name is on the page.
  var KINOTRON = {
    name: 'kinotron', title: 'Kinotron', site: 'https://kinotron.tv',
    search: function (query, done) {
      request(KINOTRON.site + '/index.php?do=search', function (error, text) {
        if (error) return done(error);
        var out = [];
        [].forEach.call(html(text).querySelectorAll('.th-item'), function (item) {
          var a = item.querySelector('a.th-in[href]'), t = item.querySelector('.th-title'), s = item.querySelector('.th-subtitle'), names, kind;
          if (!a || !t || !/^https:\/\/kinotron\.tv\/\d+-[^\/]+\.html$/.test(a.getAttribute('href'))) return;
          names = said(t.textContent); kind = s ? s.textContent : '';
          out.push({title: (t.textContent || '').trim(), alt: names, year: +((/(\d{4})/.exec(kind) || [0, 0])[1]), season: seasonOf(t.textContent), whole: !/сезон/i.test(t.textContent), id: a.getAttribute('href'),
            drawn: /аніме|мульт/i.test(kind) ? true : /дорам/i.test(kind) ? false : undefined});
        });
        done(null, out);
      }, 'do=search&subaction=search' + brief(query) + '&story=' + encodeURIComponent(query));
    },
    aliases: firstOriginal,
    voices: function (item, done) { request(item.id, function (error, page) { if (error) return done(error); ashdiVoices(page, 'Kinotron', function (error, list) { done(error, list && heard(list, 'Kinotron', page)); }); }); },
    queries: function (n) { return [n.uk, n.en, n.romaji]; },
    stream: function (episode, done) { ashdiHls(episode.file, done); }
  };
  // Lavakino (lavakino.cc: Ukrainian films, series, cartoons, anime): a DLE site; a title page has several players, of which
  // ASHDI's and HDVB's are read here. The search shows only the Ukrainian name; the original one and the year are on the page.
  var LAVAKINO = {
    name: 'lavakino', title: 'Lavakino', site: 'https://lavakino.cc', pages: {},
    search: function (query, done) {
      request(LAVAKINO.site + '/index.php?do=search', function (error, text) {
        if (error) return done(error);
        var found = [], left, words = skeleton(query);
        function close(title) { var own = skeleton(title); return 2 * words.filter(function (w) { return own.indexOf(w) >= 0; }).length / (words.length + own.length || 1); }
        [].forEach.call(html(text).querySelectorAll('a.short-title[href]'), function (a) {
          var id = a.getAttribute('href'), title = (a.textContent || '').trim();
          if (!/^https:\/\/lavakino\.cc\/\d+-[^\/]+\.html$/.test(id)) return;
          found.push({title: title, alt: said(title), year: 0, season: seasonOf(title), whole: !/сезон/i.test(title), id: id, near: close(title)});
        });
        // By the Ukrainian name the nearest come first ("Дюна" before "Дюна: Частина третя"); by the original one a title of any name may be it.
        found = found.map(function (t, i) { return {t: t, at: i - t.near * 1000}; }).sort(function (a, b) { return a.at - b.at; }).slice(0, 6).map(function (x) { return x.t; });
        left = found.length;
        if (!left) return done(null, []);
        found.forEach(function (t) {
          LAVAKINO.page(t.id, function (error, page) {
            if (!error) {
              t.year = +((/itemprop="copyrightYear">\s*(\d{4})/.exec(page) || /<h1[^>]*>[^<]*\((\d{4})\)/.exec(page) || [0, 0])[1]);
              t.alt = t.alt.concat(said((/itemprop="alternateName">([^<]+)</.exec(page) || [])[1]));
              // "Ґодзілла (1-2 сезон)" is a series, a film has its year there.
              if (/<h1[^>]*>[^<]*\([^()<]*сезон/i.test(page)) t.film = false;
              t.short = /короткометраж/i.test(page.slice(0, page.indexOf('Рік виходу') + 1 || 5000));
            }
            if (!--left) done(null, found);
          });
        });
      }, 'do=search&subaction=search' + brief(query) + '&story=' + encodeURIComponent(query));
    },
    page: function (id, done) {
      if (LAVAKINO.pages[id]) return done(null, LAVAKINO.pages[id]);
      request(id, function (error, page) {
        // Only what is needed of it is kept: the head with the names and the players.
        if (!error) page = LAVAKINO.pages[id] = page.slice(Math.max(0, page.indexOf('<h1')), page.indexOf('<h1') + 9000) + (page.match(/<iframe[^>]+>/g) || []).join('');
        done(error, page);
      });
    },
    voices: function (item, done) {
      LAVAKINO.page(item.id, function (error, page) {
        if (error) return done(error);
        if (otherShow(item, page)) return done(OTHER_SHOW);
        ashdiVoices(page, 'Lavakino', function (error, list) {
          if (!error && list.length) return done(null, heard(list, 'Lavakino', page));
          hdvbVoices(item, 'Lavakino', function (error, list) { done(error, list && heard(list, 'Lavakino', page)); });
        });
      });
    },
    queries: function (n) { return [n.uk, n.en]; },
    stream: function (episode, done) { (/^https?:\/\/ashdi\.vip\//.test(episode.file) ? ashdiHls : hlsVariants)(episode.file, done); }
  };
  // KinoUkr (kinoukr.tv: Ukrainian films, series, cartoons): a DLE site whose pages have ASHDI's player and Tortuga's. Its
  // search is for people only, so titles are found by its own list of pages (sitemap), as on AniTube.
  var SLUG = {'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'ґ': 'g', 'д': 'd', 'е': 'e', 'є': 'ye', 'ж': 'zh', 'з': 'z', 'и': 'y', 'і': 'i', 'ї': 'yi', 'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm', 'н': 'n',
    'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u', 'ф': 'f', 'х': 'h', 'ц': 'c', 'ч': 'ch', 'ш': 'sh', 'щ': 'sch', 'ю': 'yu', 'я': 'ya'};
  var KINOUKR = {
    name: 'kinoukr', title: 'KinoUkr', site: 'https://kinoukr.tv', map: null, shut: 0,
    // [address, "|sntmntln|cnnst|"]: read in parts, nine thousand of them would stop the picture.
    list: function (done) {
      if (KINOUKR.map) return done(null);
      if (Date.now() < KINOUKR.shut) return done('сайт не відповідає як слід');
      request(KINOUKR.site + '/news_pages.xml', function (error, text) {
        var links = !error && text.match(/\/\d+-[a-z0-9-]+\.html/g), out = [];
        if (!links) { KINOUKR.shut = Date.now() + 600000; return done(error || 'сайт не відповідає як слід'); }
        (function part(i) {
          for (var end = Math.min(i + 700, links.length); i < end; i++) out.push([links[i], '|' + skeleton(links[i].replace(/^\/\d+-|\.html$/g, '')).join('|') + '|']);
          if (i < links.length) return setTimeout(function () { part(i); }, 0);
          KINOUKR.map = out;
          done(null);
        }(0));
      });
    },
    search: function (query, done) {
      var words = skeleton(query);
      // The address as the site writes it: the skeletons of "Воно" and "Ваяна" are one, "Ми" and "1917" have none.
      var slug = String(query || '').toLowerCase().replace(/[ʼ’'`]/g, '').replace(/[а-яіїєґ]/g, function (c) { return SLUG[c] || ''; }).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      if (!words.length && !slug) return done(null, []);
      KINOUKR.list(function (error) {
        if (error) return done(error);
        var found = KINOUKR.map.map(function (t) {
          var same = words.filter(function (w) { return t[1].indexOf('|' + w + '|') >= 0; }).length;
          var name = t[0].replace(/^\/\d+-|(?:-(?:19|20)\d\d)?\.html$/g, '').replace(/shch/g, 'sch');
          return {href: t[0], score: slug && name === slug ? 2 : same && 2 * same / (words.length + t[1].split('|').length - 2)};
        }).filter(function (t) { return t.score > 0.6; }).sort(function (a, b) { return b.score - a.score; }).slice(0, 4), left = found.length, out = [];
        if (!left) return done(null, []);
        found.forEach(function (t, i) {
          var id = KINOUKR.site + t.href;
          request(id, function (error, page) {
            var head = !error && /<h1[^>]*>([^<]+)</.exec(page);
            if (head) out[i] = {title: head[1].replace(/&#0?39;|&rsquo;/g, "'").trim(), alt: firstOriginal(page), year: +((/Рік:<\/span>\s*<a[^>]+\/year(?:-new)?\/(\d{4})/.exec(page) || /\/xfsearch\/year\/(\d{4})/.exec(page) || [0, 0])[1]), season: seasonOf(head[1]), whole: !/сезон/i.test(head[1]), id: id};
            if (!--left) done(null, out.filter(Boolean));
          });
        });
      });
    },
    voices: function (item, done) {
      request(item.id, function (error, page) {
        if (error) return done(error);
        if (otherShow(item, page)) return done(OTHER_SHOW);
        ashdiVoices(page, 'KinoUkr', function (error, list) {
          if (!error && list.length) return done(null, heard(list, 'KinoUkr', page));
          // The last Tortuga is the trailer.
          var tortuga = page.match(/https:\/\/tortuga\.tw\/(?:embed|vod)\/\d+/g) || [];
          if (tortuga.length < 2) return done(error || 'на сторінці немає плеєра');
          tortugaFile(tortuga[0], function (error, file) { done(error, error ? null : heard(tortugaVoices(file, 'KinoUkr'), 'KinoUkr', page)); });
        });
      });
    },
    queries: function (n) { return [n.uk, n.en]; },
    stream: function (episode, done) { (/^https?:\/\/ashdi\.vip\//.test(episode.file) ? ashdiHls : hlsVariants)(episode.file, done); }
  };
  // doramma-klub.ru (dramas in Russian): of its players only Kodik's can be read here, 720p at most, so it is the last resort
  // for the dramas nobody has in Ukrainian. The address ends with the year.
  var DORAMMA = {
    name: 'doramma', title: 'Doramma', site: 'https://doramma-klub.ru', russian: true,
    search: function (query, done) {
      request(DORAMMA.site + '/?s=' + encodeURIComponent(query), function (error, text) {
        if (error) return done(error);
        var out = [];
        [].forEach.call(html(text).querySelectorAll('.articles-list .item'), function (item) {
          var a = item.querySelector('a.h7[href]'), o = item.querySelector('.item-original'), at = /^https:\/\/doramma-klub\.ru\/[a-z0-9-]+?(?:-(\d{4}))?\/$/.exec(a && a.getAttribute('href') || '');
          if (!at) return;
          out.push({title: (a.textContent || '').trim(), alt: said(a.textContent).concat(said(o && o.textContent)), year: +at[1] || 0, season: seasonOf(a.textContent), drawn: false, id: at[0]});
        });
        // Another one of the same name may stand there without its year.
        done(null, out.filter(function (t) { return t.year || !out.some(function (x) { return x.year; }); }));
      });
    },
    voices: function (item, done) {
      request(item.id, function (error, page) {
        var link = !error && /data-iframe="(https:\/\/kodikplayer\.com\/(?:serial|seria|video)\/[^"]+)"/.exec(page);
        if (error || !link) return done(error || 'на сторінці немає плеєра Kodik');
        kodikPage(link[1].replace(/&amp;|&#0?38;/g, '&'), function (error, voices, episodes) {
          if (error) return done(error);
          done(null, voices.length ? kodikVoices(voices, episodes) : [kodikVoice({title: 'Kodik', subs: false, episodes: episodes.length ? episodes : [{title: '1 серія', number: 1, kodik: true, link: kodikUrl(link[1])}]})]);
        });
      });
    },
    // Only Asian films and series with living actors are there.
    queries: function (n) { return n.drama ? [n.ru].concat((n.alts || []).filter(function (t) { return /[а-я]/i.test(t) && !/[іїєґ]/i.test(t); })).slice(0, 4) : []; },
    stream: function (episode, done) { kodikStream(episode.link, done); }
  };
  // The ASHDI player of a site's page: its voice-overs, all the seasons (without "?transl=…", which leaves one of them).
  function ashdiVoices(page, name, done) {
    var player = /<iframe[^>]+\b(?:data-)?src=["'](https?:\/\/ashdi\.vip\/[^"']+)["']/.exec(page);
    if (!player) return done('на сторінці немає плеєра ASHDI');
    ashdiPlaylist(player[1], function (error, list) { if (error) done(error); else done(null, playerjsVoices(list, name)); });
  }
  // AnimeUA (animeua.club: Ukrainian anime, many studios): a DLE site whose title page holds an ASHDI
  // player (voice-overs → seasons → episodes), played over http (see ashdiHttp). Its search shows only the
  // Ukrainian name: a later season is a separate title whose name ends with its number.
  var ANIMEUA = {
    name: 'animeua', title: 'AnimeUA', site: 'https://animeua.club',
    search: function (query, done) {
      request(ANIMEUA.site + '/index.php?do=search&subaction=search&story=' + encodeURIComponent(query), function (error, text) {
        if (error) return done(error);
        var out = [], seen = {};
        [].forEach.call(html(text).querySelectorAll('a.poster[href],div.poster a.info[href]'), function (a) {
          var href = a.getAttribute('href'), h = a.querySelector('.poster__title') || a;
          var category=a.querySelector('.info-original');
          if(category && /^(Рецензії|Новини|Статті|Огляди)$/i.test(category.textContent.trim()))return;
          if (/^\/\d+-/.test(href)) href=ANIMEUA.site+href;
          var slug = /^https:\/\/animeua\.club\/\d+-([a-z0-9-]+)\.html$/.exec(href || '');
          if (!slug || !h || seen[href]) return;
          seen[href] = true;
          var title = ((a.parentNode && a.parentNode.classList && a.parentNode.classList.contains('poster') && a.parentNode.getAttribute('title')) || h.textContent || '').trim(), n = /\s(\d{1,2})$/.exec(title);
          out.push({title: title, alt: [slug[1].replace(/-/g, ' ')], year: 0, season: n ? +n[1] : 1, id: href});
        });
        done(null, out);
      });
    },
    voices: function (item, done) {
      request(item.id, function (error, page) {
        var player = !error && /<iframe[^>]+\b(?:data-)?src=["'](https?:\/\/ashdi\.vip\/[^"']+)["']/.exec(page);
        if (error || !player) return done(error || 'на сторінці немає плеєра ASHDI');
        ashdiPlaylist(player[1], function (error, list) {
          if (error) return done(error);
          done(null, playerjsVoices(typeof list === 'string' ? list : list, 'AnimeUA'));
        });
      });
    },
    queries: function (n) { return [n.uk, n.en, n.romaji]; },
    stream: function (episode, done) { ashdiHls(episode.file, done); }
  };
  // Unimay (unimay.media, a Ukrainian anime dubbing studio): its open JSON API lists each release's
  // episodes with HLS streams per quality (any origin may read them); premium-only episodes have none.
  var UNIMAY = {
    name: 'unimay', title: 'Unimay', api: 'https://api.unimay.media/v1',
    search: function (query, done) {
      getJson(UNIMAY.api + '/release/search?title=' + encodeURIComponent(query) + '&page=0&size=20', function (error, data) {
        if (error) return done(error);
        done(null, ((data && data.content) || []).map(function (r) {
          var n = r.names || {};
          return {title: n.ukr || n.eng, original: n.romaji, alt: [n.eng], year: r.year || 0, season: seasonOf(n.ukr), film: r.type === 'Фільм', id: r.code};
        }));
      });
    },
    voices: function (item, done) {
      getJson(UNIMAY.api + '/release?code=' + encodeURIComponent(item.id), function (error, data) {
        if (error) return done(error);
        var episodes = ((data && data.playlist) || []).filter(function (e) { return e.hls && e.hls.qualities; }).map(function (e) {
          return {title: e.number + ' серія', number: e.number, qualities: e.hls.qualities};
        });
        done(null, episodes.length ? [{title: 'Unimay', subs: false, episodes: episodes}] : []);
      });
    },
    queries: function (n) { return [n.uk, n.en, n.romaji]; },
    stream: function (episode, done) {
      var names = {qhd: '1440p', fhd: '1080p', hd: '720p', sd: '480p'}, qualities = {}, url = '';
      // These exact encodes disagree with their manifests. Replacements get a new path.
      var qhd = episode.qualities.qhd || '';
      if (/\/01a11d4b-adb6-7ccc-ae01-b431eac5d2de\/avc-2560x1440-4202\//.test(qhd)) names.qhd = '2560×1068';
      ['sd', 'hd', 'fhd', 'qhd'].forEach(function (k) {
        // HEVC marked AVC: webOS 4 plays audio only.
        if (k === 'qhd' && /\/01a11d4b-b4d1-7abd-b96c-9512f5489f90\/avc-2560x1440-4192\//.test(qhd)) return;
        if (episode.qualities[k]) { qualities[names[k]] = episode.qualities[k]; url = episode.qualities[k]; }
      });
      // Through the helper: the API's own redirect loses the segments (see /unimay/ there).
      function local(u) { var x = /^https:\/\/api\.unimay\.media(\/v2\/hls\/[0-9a-f-]{36}\/[A-Za-z0-9_-]+\/index\.m3u8)$/.exec(u); return x ? HELPER + '/unimay' + x[1] : u; }
      Object.keys(qualities).forEach(function (q) { qualities[q] = local(qualities[q]); });
      // hls.js took up to 220 MB for 1440p and the TV closed Lampa (23.12.2026); its own player needs 90 and seeks in 2 s (28.12.2026).
      url = local(url);
      done(url ? null : 'Unimay не дав відео', url, qualities, url.indexOf(HELPER + '/unimay/') === 0);
    }
  };
  // Mikai (mikai.me, Ukrainian anime): its JSON API (any origin) lists each title's voice-over teams with
  // their players' episodes. Its MOON pages refuse to load here, so each episode's Tortuga page is taken.
  // Mikai has the parts of one season as titles of their own, each from episode 1: "Атака титанів: Фінальний сезон" (no number at all),
  // "… (сезон 4, частина 2)", "… (сезон 4, частина 3-4)". They are put into the first one ("rest"), what came before is added to their numbers.
  // The remembered title goes before the others; without its page (the phone knows only the season) the first one of that season.
  function wantedFirst(sorted, want) {
    var at = -1, j;
    for (j = 0; at < 0 && j < sorted.length; j++) if (String(sorted[j].id) === want.title) at = j;
    for (j = 0; at < 0 && want.season > 1 && j < sorted.length; j++) if (sorted[j].season === want.season) at = j;
    if (at > 0) sorted.unshift(sorted.splice(at, 1)[0]);
  }
  function seasonParts(list) {
    list.forEach(function (t) {
      var m = /частина\s*(\d)|(\d)\s*частина/i.exec(t.title || '');
      t.part = m ? +(m[1] || m[2]) : 1;
      // "Шпигун та сім’я" and "Сім'я шпигуна / … (сезон 1, частина 2)" are one by the other names: "SPY x FAMILY" and "SPY x FAMILY Cour 2".
      t.stems = String(t.title || '').split(' / ').concat(t.original, t.alt).map(function (n) {
        return plain(String(n || '').replace(/\([^)]*\)/g, ' ').replace(/[-–:]?\s*\d+\s*сезон.*|[-–:.]?\s*\d*\s*частина.*|\b(?:season|part|cour) \d.*|\d(?:nd|rd|th) season.*/i, ''));
      }).filter(Boolean);
    });
    // A film or an OVA is no part of a season.
    function kin(a, b) { return !/movie|ova/.test(a.format + b.format) && a.stems.some(function (n) { return b.stems.indexOf(n) >= 0; }); }
    list.forEach(function (t) {
      if (t.season === 1 && t.part === 1 && /фінальний сезон\s*$/i.test(t.title || '')) list.forEach(function (o) { if (o.part > 1 && /фінальний сезон/i.test(o.title || '') && kin(o, t)) t.season = o.season; });
    });
    return list.filter(function (t) {
      var sum = 0, p, had, first;
      for (p = 1; p < t.part; p++) {
        had = list.filter(function (o) { return o.season === t.season && o.part === p && o.length && kin(o, t); })[0];
        if (!had) return true;   // how many came before is not known: left as the site has it
        first = first || had;
        sum += had.length;
      }
      if (!first) return true;
      t.before = sum;
      (first.rest = first.rest || []).push(t);
      return false;
    });
  }
  var MIKAI = {
    name: 'mikai', title: 'Mikai', api: 'https://api.mikai.me/v1',
    search: function (query, done) {
      getJson(MIKAI.api + '/anime/search?name=' + encodeURIComponent(query), function (error, data) {
        if (error) return done(error);
        done(null, seasonParts(((data && data.result) || []).map(function (a) {
          var n = (a.details && a.details.names) || {}, en = n.nameEnglish || '', native = n.nameNative || '';
          // "Фрірен 2" is "… 2nd Season" / "… Season 2" in its other names.
          var s = /season (\d+)/i.exec(en) || /(\d+)(?:st|nd|rd|th) season/i.exec(native) || /season (\d+)/i.exec(native);
          return {title: n.name || en || native, original: native, alt: [en], year: a.year || 0, season: s ? +s[1] : seasonOf(n.name), film: a.format === 'movie' || undefined, id: a.id,
            format: a.format || '', length: ((a.details && a.details.episodesInformation) || {}).episodes || 0};
        })));
      });
    },
    voices: function (item, done) {
      var list = [], by = {}, parts = [item].concat(item.rest || []);
      (function next(i, again) {
        if (i >= parts.length) return done(null, list.filter(function (v) { v.episodes = inOrder(v.episodes); return v.episodes.length; }).sort(bySubs));
        getJson(MIKAI.api + '/anime/' + parts[i].id, function (error, data) {
          // The second half of a season went without a word when its request had failed.
          if (error && i && !again) return setTimeout(function () { next(i, true); }, 1000);
          if (error && !i) return done(error);
          var seen = {};
          (!error && data && data.result && data.result.players || []).forEach(function (p) {
            function provider(pattern) { return (p.providers || []).filter(function (v) { return pattern.test(v.name) && v.episodes && v.episodes.length; })[0]; }
            // Prefer Tortuga per episode, then fill gaps with ASHDI (the TV's own player).
            var tortuga = provider(/^tortuga/i), ashdi = provider(/^ashdi/i);
            var team = ((p.team && p.team.name) || 'Mikai') + (p.isSubs ? ' (субтитри)' : '');
            if ((!tortuga && !ashdi) || seen[team]) return;
            seen[team] = true;
            if (!by[team]) list.push(by[team] = {title: team, subs: !!p.isSubs, episodes: []});
            [tortuga, ashdi].forEach(function (player) {
              if (!player) return;
              player.episodes.forEach(function (e) {
                var number = +e.number + (parts[i].before || 0);
                // A part has a trailer or a recap after its last one: it is not the first of the next part.
                if (e.playLink && !(parts.length > 1 && i < parts.length - 1 && +e.number > parts[i].length)) by[team].episodes.push({title: number + ' серія', number: number, page: e.playLink, ashdi: player === ashdi});
              });
            });
          });
          next(i + 1);
        });
      }(0));
    },
    queries: function (n) { return [n.uk, n.en, n.romaji]; },
    stream: function (episode, done) {
      if (episode.ashdi) return ashdiStream(episode.page, done);
      tortugaFile(episode.page, function (error, file) {
        var v = !error && tortugaVoices(file, 'Mikai')[0];
        if (!v) return done(error || 'Tortuga не дав відео');
        hlsVariants(v.episodes[0].file, done);
      });
    }
  };

  // serialno.tv (Ukrainian series): a DLE site; the series page embeds Tortuga with the whole playlist
  // (seasons → episodes → voice-overs).
  var SERIALNO = {
    name: 'serialno', title: 'Serialno', site: 'https://serialno.tv',
    search: function (query, done) {
      request(SERIALNO.site + '/index.php?do=search', function (error, text) {
        if (error) return done(error);
        var out = [];
        [].forEach.call(html(text).querySelectorAll('.th-item'), function (item) {
          var a = item.querySelector('a.th-in[href]'), t = item.querySelector('.th-title'), y = item.querySelector('a[href*="/xfsearch/year/"]');
          if (!a || !t || !/^https:\/\/serialno\.tv\/\d+-[^\/]+\.html$/.test(a.getAttribute('href'))) return;
          out.push({title: (t.textContent || '').trim(), year: y ? +y.textContent : 0, season: 1, whole: true, id: a.getAttribute('href')});
        });
        done(null, out);
      }, 'do=search&subaction=search&story=' + encodeURIComponent(query));
    },
    aliases: firstOriginal,
    voices: function (item, done) {
      request(item.id, function (error, page) {
        var player = !error && (/src="(https:\/\/tortuga\.tw\/embed\/\d+)"/.exec(page) || /src="(https:\/\/tortuga\.tw\/vod\/\d+)"/.exec(page));
        if (error || !player) return done(error || 'на сторінці немає плеєра Tortuga');
        tortugaFile(player[1], function (error, file) {
          if (error) return done(error);
          done(null, tortugaVoices(file, 'Serialno'));
        });
      });
    },
    // Only series are there: those of 1998 and 2003 stood for the films "Ґодзілла" and "Ліло і Стіч".
    queries: function (n) { return n.serial ? [n.uk, n.en] : []; },
    stream: function (episode, done) { hlsVariants(episode.file, done); }
  };
  // Moviestape (moviestape.lat, Ukrainian films and series): a DLE site whose search shows only the
  // Ukrainian name, so each result's page is read for its year ("Дюна (2021)"). Its player (creavio/sniplyo)
  // plays MP4 files: a film's page names its file, a series' a JSON playlist of seasons → episodes.
  var MOVIESTAPE = {
    name: 'moviestape', title: 'Moviestape', site: 'https://moviestape.lat', pages: {},
    search: function (query, done) {
      request(MOVIESTAPE.site + '/index.php?do=search', function (error, text) {
        if (error) return done(error);
        var found = [];
        [].forEach.call(html(text).querySelectorAll('.search_top h3 a[href]'), function (a) {
          // Not persons, trailers or titles taken down ("abuse").
          if (found.length < 6 && /^https:\/\/moviestape\.lat\/(katalog_[a-z]+|newmovies|multfilmy|multserialy|anime|dokumental[a-z]+)[a-z_]*\/[^"]*\d+-[^\/]+\.html$/.test(a.getAttribute('href'))) {
            found.push({title: (a.textContent || '').trim(), year: 0, season: 1, film: /\/(?:katalog_serialiv|multserialy)\//.test(a.getAttribute('href')) ? false : undefined, id: a.getAttribute('href')});
          }
        });
        var left = found.length;
        if (!left) return done(null, []);
        found.forEach(function (t) {
          request(t.id, function (error, page) {
            if (!error) {
              MOVIESTAPE.pages[t.id] = page;
              t.year = +((/<h1[^>]*>[^<(]*\((\d{4})/.exec(page) || [0, 0])[1]);
              t.whole = true;
              t.original = said((/<h1[^>]*>[^<]*<\/h1>\s*<h3[^>]*>([^<]{2,120})<\/h3>/.exec(page) || [])[1])[0] || '';
            }
            if (!--left) done(null, found);
          });
        });
      }, 'do=search&subaction=search' + brief(query) + '&story=' + encodeURIComponent(query));
    },
    voices: function (item, done) {
      function read(error, page) {
        var player = !error && /<iframe[^>]+src="(https:\/\/(?:creavio|sniplyo)\.online\/stream\.php\?[^"]+)"/.exec(page);
        if (error || !player) return done(error || 'на сторінці немає плеєра');
        var url = player[1].replace(/&amp;/g, '&'), pl = /[?&]pl=([^&]+)/.exec(url);
        if (pl) {
          return request(url.replace(/stream\.php\?.*$/, 'pl_new.php?pl=' + pl[1]), function (error, text) {
            if (error) return done(error);
            done(null, playerjsVoices(text, 'Moviestape'));
          });
        }
        request(url, function (error, text) {
          var file = !error && /\bfile:\s*"(https:\/\/[^"]+\.mp4)"/.exec(text);
          if (!file) return done(error || 'плеєр не дав відео');
          done(null, playerjsVoices(file[1], 'Moviestape'));
        });
      }
      if (MOVIESTAPE.pages[item.id]) return read(null, MOVIESTAPE.pages[item.id]);
      request(item.id, read);
    },
    // "Angry Birds у кіно" there is "Angry Birds в кіно", and its search wants every word.
    queries: function (n) { return [n.uk, n.en, /(^| )[уУвВ] /.test(n.uk || '') ? n.uk.replace(/(^| )([уУвВ]) /g, function (t, a, c) { return a + {'у': 'в', 'в': 'у', 'У': 'В', 'В': 'У'}[c] + ' '; }) : '']; },
    // One MP4, no qualities to offer; a check reads its picture size from the file's first kilobyte.
    stream: function (episode, done, checking) {
      if (!checking || !episode.file) return done(episode.file ? null : 'немає відео', episode.file, null);
      mp4Quality(episode.file, function (label) {
        var q = {};
        if (label) q[label] = episode.file;
        done(null, episode.file, q);
      });
    }
  };
  // The picture size in the first track's header (tkhd): width and height are its last eight bytes.
  function mp4Size(bytes) {
    var s = String.fromCharCode.apply(null, bytes), i = s.indexOf('tkhd');
    while (i >= 4) {
      var end = i - 4 + (bytes[i - 2] << 8 | bytes[i - 1]);
      if (end > bytes.length) return null;
      var w = bytes[end - 8] << 8 | bytes[end - 7], h = bytes[end - 4] << 8 | bytes[end - 3];
      if (w && h) return {w: w, h: h};
      i = s.indexOf('tkhd', i + 4);
    }
    return null;
  }
  // By the width too: a wide film of 1920×800 is 1080p.
  function sizeLabel(z) {
    var h = z.w / z.h < 1.5 ? z.h : Math.max(z.h, Math.round(z.w * 9 / 16));
    return qualityName(h > 330 && h < 400 ? 360 : h);
  }
  function mp4Quality(url, done) {
    if (window.csAsk) return window.csAsk(url, function (error, text) {
      var z = !error && mp4Size([].map.call(text, function (c) { return c.charCodeAt(0) & 255; }));
      done(z ? sizeLabel(z) : '');
    }, null, null, true);
    var x = new XMLHttpRequest(), over = false;
    function finish(label) { if (!over) { over = true; done(label); } }
    x.open('GET', url);
    x.responseType = 'arraybuffer';
    x.timeout = 5000;
    x.setRequestHeader('Range', 'bytes=0-1023');
    // A server without ranges would send the whole film.
    x.onreadystatechange = function () { if (x.readyState === 2 && x.status !== 206) { finish(''); x.abort(); } };
    x.onload = function () { var z = x.status === 206 && x.response && mp4Size(new Uint8Array(x.response)); finish(z ? sizeLabel(z) : ''); };
    x.onerror = x.ontimeout = function () { finish(''); };
    x.send();
  }
  // UFDub (ufdub.com, a Ukrainian dubbing studio: Asian animation, anime, dorama): a DLE site; the title page's
  // player (video.ufdub.com) lists its episodes as [name, 'mp4', address] per tab, each address leading to an
  // MP4. A tab other than the main one ("Основа") is shown as its own voice-over.
  var UFDUB = {
    name: 'ufdub', title: 'UFDub', site: 'https://ufdub.com',
    search: function (query, done) {
      request(UFDUB.site + '/index.php?do=search', function (error, text) {
        if (error) return done(error);
        var out = [];
        [].forEach.call(html(text).querySelectorAll('.short'), function (item) {
          var a = item.querySelector('a.short-t[href]');
          if (!a || !/^https:\/\/ufdub\.com\//.test(a.getAttribute('href'))) return;
          // "Українська / Original", or the Ukrainian name as text and the original in a child element.
          var own = '', inner = [];
          [].forEach.call(a.childNodes, function (c) { if (c.nodeType === 3) own += c.textContent; else inner.push(c.textContent); });
          var names = own.split(' / ').concat(inner).map(function (s) { return s.trim(); }).filter(Boolean);
          var year = /\b(19\d\d|20\d\d)\b/.exec(item.textContent || '');
          out.push({title: names[0] || '', original: names[1] || '', alt: names.slice(2), year: year ? +year[1] : 0, season: seasonMark(names), id: a.getAttribute('href')});
        });
        // A result without a season mark may still be a later season under a short name ("Агенти Часу" is
        // season 3): its page's player names it in full ("Name=Агенти Часу 3/Shiguang Dailiren III").
        var unsure = out.filter(function (t) { return t.season === 1; }).slice(0, 8), left = unsure.length;
        if (!left) return done(null, out);
        unsure.forEach(function (t) {
          request(t.id, function (error, page) {
            var name = !error && /video\.ufdub\.com\/(?:V2|AT)\/VP\.php\?ID=\d+&(?:amp;)?Name=([^"&]+)/.exec(page);
            if (!error) UFDUB.pages[t.id] = page;
            if (name) {
              var full = name[1].split('/').map(function (s) { return s.trim(); }).filter(Boolean);
              t.alt = (t.alt || []).concat(full);
              if (!t.original) t.original = full[1] || '';
              t.season = seasonMark(full);
              if (t.season > 1 && full[0]) t.title = full[0];
            }
            if (!--left) done(null, out);
          });
        });
      }, 'do=search&subaction=search&story=' + encodeURIComponent(query));
    },
    pages: {},
    voices: function (item, done) {
      if (UFDUB.pages[item.id]) return UFDUB.player(UFDUB.pages[item.id], done);
      request(item.id, function (error, page) {
        if (error) return done(error);
        UFDUB.player(page, done);
      });
    },
    player: function (page, done) {
      var player = /<iframe[^>]+src="(https:\/\/video\.ufdub\.com\/(?:V2|AT)\/VP\.php\?ID=\d+)/.exec(page);
      if (!player) return done('на сторінці немає плеєра');
      request(player[1], function (error, text) {
        var list = !error && /\ba\s*=\s*\[([\s\S]*?)\];/.exec(text);
        if (!list) return done(error || 'плеєр не дав відео');
        var groups = {}, order = [], row = /\[\s*'([^']*)'\s*,\s*'([^']*)'\s*,\s*'([^']*)'/g, m;
        while ((m = row.exec(list[1]))) {
          if (!/^https?:\/\//.test(m[3])) continue;
          var tab = (/[?&]TAB=([^&]*)/.exec(m[3]) || [0, ''])[1], title = !tab || tab === 'Основа' ? 'UFDub' : tab;
          if (/трейлер/i.test(tab + m[1])) continue;
          if (!groups[title]) { groups[title] = {title: title, subs: /субтитр/i.test(title), episodes: []}; order.push(title); }
          var n = episodeNumber(m[1], groups[title].episodes.length + 1);
          groups[title].episodes.push({title: n + ' серія', number: n, file: encodeURI(m[3])});
        }
        done(null, order.map(function (t) { groups[t].episodes = inOrder(groups[t].episodes); return groups[t]; }).sort(bySubs));
      });
    },
    queries: function (n) { return [n.uk, n.en, n.romaji]; },
    // MP4 (the address redirects to the file): no qualities to offer.
    stream: function (episode, done) { done(null, episode.file, null); }
  };
  // Makhno: the catalogue of ASHDI as the server of the Free Bandera plugin lists it (any origin may read it).
  // A title is found by the card's TMDB number, so there is nothing to find for the viewer's own text search.
  // A series gives voice-overs → seasons → episodes, a film its streams; all are plain HLS on ashdi.vip.
  var MAKHNO = {
    name: 'makhno', title: 'Makhno', api: 'https://bbe.lme.isroot.in/api/v2',
    search: function (query, done) {
      var tmdb = /^tmdb:(tv|movie):(\d+)$/.exec(query);
      if (!tmdb) return done(null, []);
      getJson(MAKHNO.api + '/search?source=makhno&sources=makhno&tmdb_id=' + tmdb[2] + '&serial=' + (tmdb[1] === 'tv' ? 1 : 0), function (error, data) {
        if (error) return done(error);
        done(null, ((data && data.items) || []).map(function (a) {
          // Its own "title" is only the number asked for.
          return {title: 'Makhno', year: 0, season: 1, id: JSON.stringify(a.ref), ref: a.ref, tmdb: true};
        }));
      });
    },
    voices: function (item, done) {
      var x = new XMLHttpRequest();
      x.open('POST', MAKHNO.api + '/content');
      x.setRequestHeader('Content-Type', 'application/json');
      x.timeout = 20000;
      x.onload = function () {
        var data;
        try { data = JSON.parse(x.responseText); } catch (e) { return done('незрозуміла відповідь сервера'); }
        var list = [];
        (data.voices || []).forEach(function (v) {
          var title = v.display_name || v.name || 'Makhno', subs = /субтитр|\bsub\b/i.test(title);
          (v.seasons || []).forEach(function (s, i) {
            var episodes = inOrder((s.episodes || []).filter(function (e) { return e.file; }).map(function (e, k) {
              var n = +e.number || k + 1;
              return {title: n + ' серія', number: n, file: e.file};
            }));
            if (episodes.length) list.push({title: title, subs: subs, season: +s.title || i + 1, episodes: episodes});
          });
        });
        (data.streams || []).forEach(function (s) {
          if (!s.url) return;
          // "[FHD] багатоголосий закадровий | DniproFilm"; "не визначено" says nothing.
          var title = String(s.title || '').replace(/^\[[^\]]*\]\s*/, '').trim();
          list.push({title: !title || /не визначено/i.test(title) ? 'Makhno' : title, subs: false, episodes: [{title: '1 серія', number: 1, file: s.url}]});
        });
        done(null, list.sort(bySubs));
      };
      x.onerror = function () { done('мережа недоступна'); };
      x.ontimeout = function () { done('сервер не відповідає'); };
      x.send(JSON.stringify({source: 'makhno', ref: item.ref, full: true}));
    },
    queries: function (n) { return [n.tmdb ? 'tmdb:' + n.tmdb : '']; },
    // ASHDI's certificate fails for this page's own requests on the TV, not for its player: the address goes
    // to the player unread (no hls.js, no list of qualities).
    native: true,
    stream: function (episode, done) { done(null, episode.file, null); }
  };
  // The order a title's site is chosen in: Ukrainian ones in 1080p first, then the Russian ones, YummyAnime (nothing but Kodik) last.
  // Makhno (сервер Bandera, 404 з 09.12.2026) і UFDub (ufdub.com не відповідає) прибрано зі списку 09.12.2026;
  // їхній код лишився — повернути, дописавши назад у SOURCES, якщо оживуть.
  // UAFlix — після Eneyida/UASerials/Serialno: його не дивляться (переклад і озвучка найгірші), 18.12.2026.
  var SOURCES = [ANITUBE, ANIMEON, MIKAI, ANIMEUA, ENEYIDA, UASERIALS, SERIALNO, UAFLIX, KINOTRON, LAVAKINO, KINOUKR, MOVIESTAPE, BAMBOO, UNIMAY, UFDUB, ANILIBRIA, SAMEBAND, ANIMELIB, YANI, YUMMY, ANIMESSS, DORAMMA];
  // Nothing but anime (Bamboo also has Asian series) is there: a film or series with actors is not asked for. To "Death Note" (2017) and Netflix's
  // "One Piece" they gave the anime of the same name (28.12.2026, nine such titles). AniLibria has that very film and is asked.
  [ANIMEON, MIKAI, ANIMEUA, BAMBOO, UNIMAY, YANI, YUMMY, PARLORATE].forEach(function (s) {
    var asks = s.queries;
    s.drawnOnly = true;
    s.queries = function (n) { return n.live ? [] : asks.call(s, n); };
  });
  var system = window.webOSSystem || window.PalmSystem;
  if (system && system.identifier === 'com.claudespace.lampa2') SOURCES.splice(SOURCES.indexOf(YUMMY), 0, PARLORATE);
  // The phone lists it itself and the TV plays it.
  if (SOURCES.indexOf(PARLORATE) >= 0 || window.csAsk) SOURCES.push(DATAVEX);

  // Sites search descriptions too, so a result counts only when one of its names matches the card's and its
  // year fits: a film within a year, a series from its first year on (later seasons come later).
  function plain(name) {
    return String(name || '').toLowerCase().replace(/[ʼ’'`]/g, '').replace(/ё/g, 'е').replace(/ґ/g, 'г')
      // "Pokémon", "Ikkyū-san"; "HUNTER×HUNTER", "Охотник х Охотник" with a Cyrillic letter.
      .replace(/[ß-öø-ž]/g, function (c) { return c.normalize ? c.normalize('NFD').charAt(0) : c; }).replace(/×|(^|\s)[хx](?=\s|$)/g, ' x ')
      // "у кіно" and "в кіно", "Рік і Морті" and "Рік та Морті" are one name.
      .replace(/(^|\s)у(?=\s)/g, '$1в').replace(/(\s)(?:та|й)(?=\s)/g, '$1і')
      .replace(/\(?\s*\d+\s*сезон\s*\)?|(^|\s)сезон\s*\d+|\(\s*фільм\s*\)/g, ' ')
      // Kana, kanji and hangul stay: an original Japanese name is often the only one to match.
      .replace(/[^0-9a-zа-яіїєґё぀-ヿ㐀-鿿가-힯]+/g, ' ').trim();
  }
  // Equal names, or one continuing the other ("Магічна битва" — "Магічна битва 0"). A shorter name may
  // be continued only by a season, part or film mark: "From" is not "From Old Country Bumpkin…".
  var SEQUEL = /^(\d+|[ivx]+|сезон|season|частина|часть|part|фільм|фильм|film|movie|the movie|tv|ova|ona|special|спешл)( |$)/;
  function sameName(a, b, film) {
    a = plain(a); b = plain(b);
    if (!a || !b) return false;
    if (a === b || sameWords(a, b)) return true;
    var short = a.length < b.length ? a : b, long = short === a ? b : a;
    if (long.indexOf(short + ' ') !== 0) return false;
    long = long.slice(short.length + 1);
    // Another part of a film is another film: without a year in the search only a word may follow, no number.
    // "film": 1 is one of the card's very year, 2 any other ("Пила 2" of 2005 stood for "Пила" of 2004).
    // Nor is it the same series with a name after the number: "Боевой континент 2: Непревзойдённый клан Тан" is another one.
    return SEQUEL.test(long) && !/^\d+ (?!сезон|season|част|part|фин|final|tv|ova|ona)/.test(long) && !(film && /^(?:сезон|season)/.test(long)) && !(film > 1 && /\d|^[ivx]+( |$)|част|part/.test(long));
  }
  // "Kimetsu no Yaiba Movie 1: Mugenjou-hen", "Kimetsu no Yaiba: Mugenjou-hen Movie 1": the same words in another order.
  function sameWords(a, b) {
    a = a.split(' '); b = b.split(' ');
    return a.length > 2 && a.length === b.length && a.sort().join(' ') === b.sort().join(' ');
  }
  // A film is named with "Фильм" or without, and with the name of its series before it or alone ("Евангелион: Конец
  // Евангелиона"): the latter only for the very year.
  function sameFilm(a, b, year) {
    function bare(t) { return plain(t).replace(/(^| )(?:the movie|movie|film|фильм|фільм|кино|кіно|gekijouban|gekijoban)(?= |$)/g, '').trim(); }
    function tail(t) { return plain(/:\s/.test(t) ? String(t).split(/:\s+/).pop() : ''); }
    var x = bare(a), y = bare(b);
    if (x && (x === y || sameWords(x, y))) return true;
    return year && [[tail(a), plain(b)], [tail(b), plain(a)]].some(function (p) { return p[0] === p[1] && / /.test(p[0]) && p[0].length > 7; });
  }
  function matches(result, movie, names) {
    // Found by the card's own TMDB number.
    if (result.tmdb) return true;
    // A film is not a season of the series ("Магічна битва: 0 Фільм").
    if (result.film && movie.name || result.film === false && !movie.name) return false;
    // Nor is a season of a series, or "Godzilla: The Series", a film.
    if (!movie.name && [result.title, result.original].concat(result.alt || []).some(function (r) { return /\d\s*сезон|сезон\s*\d|\bthe (?:animated )?series$/i.test(r || ''); })) return false;
    // "Дораэмон (2005)" is another one than that of 1979; "… 2 (2024)" is a season.
    var other = (result.season || 1) === 1 && /\(((?:19|20)\d\d)\)/.exec(result.title || ''), began = parseInt(movie.release_date || movie.first_air_date, 10);
    if (other && began && Math.abs(other[1] - began) > 1) return false;
    // "Пила" of 2003 is the short film from which that of 2004 was made.
    if (result.short && began && result.year && result.year !== began) return false;
    // An anime and a drama of one name ("True Beauty").
    var kinds = movie.genre_ids || (movie.genres || []).map(function (g) { return g.id; });
    if (result.drawn !== undefined && kinds.length && result.drawn !== kinds.indexOf(16) >= 0) return false;
    names = names || [movie.name || movie.title, movie.original_title, movie.original_name];
    var year = !movie.name && !!result.year && result.year === +String(movie.release_date || '').slice(0, 4);
    // "Магическая битва 3 сезон: Смертельная миграция": a season with a name of its own.
    var part = movie.name && /^(.{2,}?)\s+\d+\s*сезон\s*[:.—–-]/i.exec(result.title || '');
    var same = [result.title, result.original, part && part[1]].concat(result.alt || []).some(function (r) { return r && names.some(function (n) { return sameName(r, n, movie.name ? 0 : year ? 1 : 2) || !movie.name && n && sameFilm(r, n, year); }); });
    return same && sameYear(result, movie);
  }
  function sameYear(result, movie) {
    var year = +String(movie.release_date || movie.first_air_date || '').slice(0, 4);
    if (!year || !result.year) return true;
    return movie.name ? result.year >= year - 1 && (!result.whole || result.year <= year + 1) : Math.abs(result.year - year) <= 1;
  }

  // A site may name a title its own way ("Незаплановане кохання" — Crash Landing on You): when none of its results is
  // the card's, the original name is read from the pages of the first ones.
  // A site that finds nothing by its usual names ("wide") is first asked for the card's other ones (names.more).
  function readAliases(src, all, movie, names, done) {
    var began = parseInt(movie.release_date || movie.first_air_date, 10) || 0;
    function far(t) { return began && t.year ? Math.abs(t.year - began) : 1; }
    // The search told no year: those that fit by the name are looked into before one of them is taken. A page of a later season has a year of its own.
    var undated = src.dated ? all.filter(function (t) { return !t.year && (t.season || 1) === 1 && matches(t, movie, names); }).slice(0, 5) : [], wait = undated.length;
    if (wait) return undated.forEach(function (t) { src.dated(t, function () { if (!matches(t, movie, names)) t.kept = ''; if (!--wait) done(); }); });
    // Only a later part ("Покемон: X и Y" for the first Pokémon) is not yet the title.
    function found() { return all.some(function (t) { return far(t) <= 1 && matches(t, movie, names); }); }
    if (found()) return done();
    var more = src.wide ? names.more || [] : names.head && [ENEYIDA, UASERIALS, KINOTRON, LAVAKINO, KINOUKR, MOVIESTAPE].indexOf(src) >= 0 ? [names.head] : [];
    (function next(i) {
      if (i >= more.length || i && found()) {
        // What came by the other name has no year yet either.
        var fresh = src.dated && i ? all.filter(function (t) { return !t.year && !t.kept && matches(t, movie, names); }).slice(0, 5) : [], left = fresh.length;
        if (!left) return pages();
        return fresh.forEach(function (t) { src.dated(t, function () { if (!matches(t, movie, names)) t.kept = ''; if (!--left) pages(); }); });
      }
      src.search(more[i], function (error, list) {
        (list || []).forEach(function (t) { if (!all.some(function (x) { return x.id === t.id; })) all.push(t); });
        next(i + 1);
      });
    }(0));
    function pages() {
      var asked = !(src.aliases || src.names) || found() ? [] : all.filter(function (t) { return sameYear(t, movie); })
        .map(function (t, i) { return {t: t, at: far(t) * 100 + i}; }).sort(function (a, b) { return a.at - b.at; }).slice(0, 4).map(function (x) { return x.t; }), left = asked.length;
      if (!left) return done();
      asked.forEach(function (t) {
        function got(list) { t.alt = (t.alt || []).concat(list || []); if (!--left) done(); }
        if (src.names) return src.names(t, got);
        request(t.id, function (error, page) { got(error ? [] : src.aliases(page)); });
      });
    }
  }

  // The best quality a voice-over has, read from its first episode's stream (the qualities a source gives).
  function qualityName(height) {
    return height >= 2000 ? '4K' : height === 1440 ? '1440p' : height >= 1000 ? '1080p' : height === 900 ? '900p' : height >= 700 ? '720p' : height >= 470 ? '480p' : height ? height + 'p' : '';
  }
  // Lampa matches parseInt(menu key) against the global 1080 default before play.
  // Keep numeric labels for probes, and scope the override to these specific streams.
  function highMenu(src, voice, url, q) {
    var top = src === UNIMAY ? (q && q['2560×1068'] ? '2560×1068' : '1440p') : (src === ANIMEON || src === MIKAI) && voice.title === '10GU' || q && /\/(dub|mix)\/\d+\/index\.m3u8/.test(q['4K']) ? '4K' : '';
    if (!top || !url || !q || q[top] !== url) return q;
    var menu = {};
    menu[top] = url;
    Object.keys(q).sort(function (a, b) { return qualityRank(b) - qualityRank(a); }).forEach(function (k) {
      var prefix = k === '1080p' ? 'Full HD ' : k === '720p' ? 'HD ' : 'SD ';
      if (k !== top) menu[/^\d+p$/.test(k) ? prefix + k : k] = q[k];
    });
    return menu;
  }
  function qualityRank(label) { return label === '4K' ? 2160 : label === '2560×1068' ? 1439 : parseInt(label, 10) || 0; }
  function qualityOf(src, episode, done) {
    if (src === PARLORATE) return done(parQuality(episode) || '…');
    if (src === DATAVEX) return done(episode.real || '720p');
    src.stream(episode, function (error, url, qualities) {
      var best = '';
      // 4K joined by the helper belongs to this episode, not to the voice-over.
      Object.keys(qualities || {}).forEach(function (q) { if (qualityRank(q) > qualityRank(best) && !(q === '4K' && qualities.csMix)) best = q; });
      done(error ? '' : best, error);
    }, true);
  }

  // For the list on the phone: the voice-overs only this TV can read (AnimeLib's own player wants the sign-in kept by the helper,
  // the players of AniTube and Parlorate its headers). Nothing changes on the screen. tell(rows, done) is called again as more
  // is learnt; "number" is the episode wanted. Returns a function that stops it.
  function studiosFor(movie, S, number, tell) {
    // The Russian players and AniTube are for what is drawn; UAFlix gives its video to the helper only, the phone does not see how sharp it is.
    var drawn = (movie.genre_ids || (movie.genres || []).map(function (g) { return g.id; })).indexOf(16) >= 0;
    var over = false, order = drawn ? [ANIMELIB, PARLORATE, ANITUBE, UAFLIX] : [UAFLIX], left = order.length, out = {}, serial = !!movie.name;
    function say() { if (!over) tell(order.reduce(function (all, s) { return all.concat(out[s.name] || []); }, []), !left); }
    function one(src, names) {
      var all = [], asked = src.queries(names).filter(function (q, i, a) { return q && a.indexOf(q) === i; });
      function end() { left--; say(); }
      // Named so itself, then by another name only; of the very year first.
      function exact(t) {
        function own(l) { return l.some(function (a) { return a && names.all.some(function (b) { return plain(a) === plain(b); }); }); }
        var named = own([t.title]) ? 4 : own([t.original].concat(t.alt || [])) ? 2 : 0;
        return named && named + (t.year && t.year === parseInt(movie.release_date || movie.first_air_date, 10) ? 1 : 0);
      }
      (function next(i) {
        if (over) return;
        if (i >= asked.length) return readAliases(src, all, movie, names.all, found);
        src.search(asked[i], function (error, list) {
          (list || []).forEach(function (t) { if (!all.some(function (x) { return x.id === t.id; })) all.push(t); });
          next(i + 1);
        });
      }(0));
      function found() {
        all.forEach(function (t) { t.showYear = serial ? parseInt(movie.first_air_date, 10) || 0 : 0; });
        var fit = all.filter(function (t) { return matches(t, movie, names.all); });
        fit = fit.map(function (t, i) { return {t: t, at: i - exact(t) * 1000}; }).sort(function (a, b) { return a.at - b.at; }).map(function (x) { return x.t; });
        var t = serial ? fit.filter(function (x) { return (x.season || 1) === S; })[0] || fit[0] : fit[0];
        if (!t || over) return end();
        t.at = number || 0;
        src.voices(t, function (error, list) {
          var wait = 1, rows = [];
          list = (list || []).filter(function (v) { return !serial || (v.season === undefined || v.season === '' ? t.season || 1 : v.season) === S; });
          function ready() {
            if (--wait || over) return;
            out[src.name] = rows = rows.filter(Boolean);
            say();
            sharp(rows, end);
          }
          list.forEach(function (v, i) {
            function put(error, eps) {
              if (!error && eps && eps.length) rows[i] = {voice: v, title: v.title, source: src.name, page: String(t.id), season: serial ? S : 0,
                russian: !!ruVoice({src: src, voice: v}), subs: !!v.subs, kodik: !!v.kodik, quality: src === PARLORATE ? parQuality(eps[0]) || 'до 1080p' : v.quality || '',
                checked: src === PARLORATE || !!v.kodik, most: v.most || 0, episodes: eps.map(function (e) { return +e.number || 0; }), eps: eps};
              ready();
            }
            wait++;
            if (v.episodes) put(null, v.episodes); else if (v.load) v.load(put); else put('');
          });
          ready();
        });
      }
      // What really plays here, two at a time: the file is looked into, the name of a quality promises nothing.
      function sharp(rows, done) {
        var wait = rows.filter(function (r) { return !r.checked; }), busy = 0;
        function go() {
          if (over) return;
          if (!wait.length && !busy) return done();
          while (busy < 2 && wait.length) read(wait.shift());
        }
        function read(r) {
          var once = false, timer = setTimeout(got, 12000), ep = r.eps.filter(function (e) { return +e.number === number; })[0] || r.eps[0];
          function got(label) {
            if (once) return;
            once = true; busy--; clearTimeout(timer);
            r.checked = true;
            if (label && label !== '—') r.quality = label;
            say(); go();
          }
          busy++;
          try { qualityOf(src, ep, got); } catch (e) { got(''); }
        }
        go();
      }
    }
    function begin() { cardNames(movie, function (names) { if (!over) order.forEach(function (s) { one(s, names); }); }); }
    ping(function (up) { if (up) begin(); else wakeInside(begin); });
    return function () { over = true; };
  }

  // The card's names for searching and matching: its Ukrainian and original ones, plus from TMDB the
  // English one and the alternative titles (Russian ones for the Russian sites, romaji for AnimeLib).
  var namesCache = {};
  function cardNames(movie, done) {
    var key = JSON.stringify([movie.source || 'tmdb', movie.name ? 'tv' : 'movie', movie.id, movie.name || movie.title, movie.original_name || movie.original_title]);
    if (namesCache[key]) return done(namesCache[key]);
    var n = {uk: movie.name || movie.title, original: movie.original_title || movie.original_name, en: '', ru: '', romaji: '', all: [], serial: !!movie.name, seasons: [],
      tmdb: movie.id && (!movie.source || movie.source === 'tmdb') ? (movie.name ? 'tv:' : 'movie:') + movie.id : ''};
    function finish() {
      n.all = [n.uk, n.original, n.en, n.ru, n.romaji].concat(latin || [], n.alts || []).filter(function (t, i, a) { return t && a.indexOf(t) === i; });
      // What else a Russian site may be asked for: another Russian name, another in Latin letters.
      var other = n.all.filter(function (t) { return [n.uk, n.en, n.ru, n.romaji].every(function (x) { return plain(x) !== plain(t); }); });
      // "Легенда про Аанґа: Останній захисник" is "…: Останній володар стихій" on the sites.
      n.all.head = (/^(.{4,}?):\s/.exec(n.uk || '') || [])[1];
      n.all.more = [other.filter(function (t) { return /[а-я]/i.test(t) && !/[іїєґ]/i.test(t); })[0], other.filter(function (t) { return /[a-z]{3}/i.test(t) && LATIN.test(t); })[0]].filter(Boolean);
      // Without the catalogue the Russian and English names are not known: the next search asks it again.
      if (!n.poor) namesCache[key] = n;
      done(n);
    }
    // "THE GOD OF HIGH SCHOOL ゴッド・オブ・ハイスクール" is two names.
    var LATIN = /^[\x20-\x7e\u00c0-\u017e×]+$/, latin = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(n.original || '') && (/^[\x20-\x7e×]*[a-z]{3}[\x20-\x7e×]*/i.exec(n.original) || [''])[0].trim();
    if (!latin || !/ /.test(latin)) latin = '';
    // A card from another catalogue (a community list) may carry TMDB's number too: it counts only if
    // TMDB's original name for that number is the card's.
    var own = !movie.source || movie.source === 'tmdb';
    if (!movie.id || !own && !/^\d+$/.test(String(movie.id))) return finish();
    var url = Lampa.TMDB.api((movie.name ? 'tv/' : 'movie/') + movie.id + '?api_key=' + Lampa.TMDB.key() + '&language=en-US&append_to_response=alternative_titles,translations');
    var asked = 0;
    // A silent catalogue is asked twice.
    function lost() { if (asked++) { n.poor = true; finish(); } else setTimeout(ask, 1000); }
    function ask() { new Lampa.Reguest().silent(url, function (json) { if (json) read(json); else lost(); }, lost); }
    ask();
    function read(json) {
      if (!own) {
        if (!plain(n.original) || !json || plain(json.original_name || json.original_title) !== plain(n.original)) return finish();
        n.tmdb = (movie.name ? 'tv:' : 'movie:') + movie.id;
      }
      // When each season began, in years: 2024.5 is July 2024.
      n.seasons = (json && json.seasons || []).filter(function (s) { return s.season_number > 0 && /^\d{4}-\d\d/.test(s.air_date || ''); })
        .map(function (s) { return {number: s.season_number, at: +s.air_date.slice(0, 4) + (s.air_date.slice(5, 7) - 1) / 12, count: s.episode_count || 0}; });
      var alts = json && json.alternative_titles ? json.alternative_titles.results || json.alternative_titles.titles || [] : [];
      n.en = json && (json.name || json.title) || '';
      var drawn = json && (json.genres || []).some(function (g) { return g.id === 16; });
      n.live = !!json && (json.genres || []).length > 0 && !drawn && !/^(ko|ja|zh|cn|th)$/.test(json.original_language || 'ja');
      n.drama = !!json && /^(ko|ja|zh|cn|th)$/.test(json.original_language) && !drawn;
      alts.forEach(function (a) {
        if (a.iso_3166_1 === 'RU' && !n.ru) n.ru = a.title;
        if (a.iso_3166_1 === 'JP' && /^[\x00-\x7f]+$/.test(a.title) && !n.romaji) n.romaji = a.title;
      });
      // TMDB's own Russian name is a translation, not an alternative title: AnimeLib, YummyAnime and others use it.
      ((json && json.translations && json.translations.translations) || []).forEach(function (t) {
        var ru = t.iso_639_1 === 'ru' && t.data && (t.data.name || t.data.title);
        if (ru) { if (n.ru && n.ru !== ru) alts.unshift({iso_3166_1: 'RU', title: n.ru}); n.ru = ru; }
        // Without an English name TMDB gives the hieroglyphs: "クレヨンしんちゃん" is "Crayon Shin-chan" in other languages.
        var t2 = t.data && (t.data.name || t.data.title);
        if (n.en && !LATIN.test(n.en) && t2 && LATIN.test(t2)) n.en = t2;
      });
      // Those the sites know first: there may be a hundred.
      function rank(a) { var i = ['RU', 'UA', 'JP', 'US', 'GB'].indexOf(a.iso_3166_1); return i < 0 ? 9 : i; }
      n.alts = alts.map(function (a, i) { return {title: a.title, at: rank(a) * 1000 + i}; }).sort(function (a, b) { return a.at - b.at; }).map(function (a) { return a.title; }).slice(0, 30);
      finish();
    }
  }

  // Our helper runs only once "Наш браузер" has been opened since the TV was switched on. Lampa may not
  // call the helper's service, but it can open our browser, which starts the helper and at once hands
  // the screen back to Lampa (browser/app.js, returnTo).
  function ping(done) {
    var x = new XMLHttpRequest();
    x.open('GET', HELPER + '/ping');
    x.timeout = 1500;
    x.onload = function () { done(x.status === 204); };
    x.onerror = x.ontimeout = function () { done(false); };
    x.send();
  }
  // Which Lampa we are in (lampa.tv or our Lampa 2): our browser hands the screen back to it.
  function lampaAppId() {
    var id = '';
    try { id = window.PalmSystem && (PalmSystem.identifier || '').split(' ')[0]; } catch (e) {}
    return id === 'com.claudespace.lampa2' ? id : 'lampa.tv';
  }
  function openOurBrowser() {
    try {
      var bridge = new PalmServiceBridge();
      window.claudespaceLaunchBridge = bridge;
      bridge.onservicecallback = function (reply) { log('open our browser: ' + String(reply).slice(0, 160)); };
      bridge.call('luna://com.webos.applicationManager/launch', JSON.stringify({id: 'com.claudespace.tvbrowser', params: {returnTo: lampaAppId()}}));
    } catch (error) { log('open our browser failed: ' + error); }
  }
  // Lampa 2 (1.1.24+) carries the helper inside itself: it is started in the background, nothing on the
  // screen changes. done(false) — an older Lampa 2 or lampa.tv, where only our browser can start it.
  function wakeInside(done) {
    if (lampaAppId() !== 'com.claudespace.lampa2') return done(false);
    var finished = false, until = Date.now() + 12000;
    function end(ok) { if (!finished) { finished = true; done(ok); } }
    try {
      var bridge = window.claudespaceInsideBridge = new PalmServiceBridge();
      bridge.onservicecallback = function (reply) {
        var r = {};
        try { r = JSON.parse(reply); } catch (e) {}
        if (r.returnValue === false) { log('helper inside: ' + String(reply).slice(0, 160)); end(false); }
      };
      bridge.call('luna://com.claudespace.lampa2.helper/start', '{}');
    } catch (error) { return end(false); }
    (function wait() {
      ping(function (ok) {
        if (finished) return;
        if (ok) return end(true);
        if (Date.now() > until) return end(false);
        setTimeout(wait, 250);
      });
    }());
  }
  // AnimeLib's own player needs a signed-in account: the sign-in is held by our helper; a copy is kept
  // here (the helper's file may not outlive a reboot) and handed back when the helper has none.
  var animelibSigned = null, ANIMELIB_AUTH = 'cs_animelib_auth';
  function animelibCheck(done) {
    function end() { var f = done; done = null; if (f) f(); }
    getJson(HELPER + '/animelib/auth', function (error, data) {
      if (error || !data) return end();
      animelibSigned = !!data.signed;
      try {
        if (data.signed && data.auth) localStorage.setItem(ANIMELIB_AUTH, JSON.stringify(data.auth));
        else if (!data.signed && localStorage.getItem(ANIMELIB_AUTH)) {
          var x = new XMLHttpRequest();
          x.open('POST', HELPER + '/animelib/auth');
          x.timeout = 3000;
          // Only what the helper has taken is a sign-in: a refusal went unnoticed once, and 4K was gone for days.
          x.onload = function () { animelibSigned = x.status === 204; if (!animelibSigned) log('animelib sign-in not taken: HTTP ' + x.status); end(); };
          x.onerror = x.ontimeout = end;
          x.send(localStorage.getItem(ANIMELIB_AUTH));
          return;
        }
      } catch (e) {}
      end();
    });
  }
  // Without the sign-in AnimeLib names only Kodik's players: the helper gets it back before anything is asked.
  function animelibAsk(path, done) {
    if (animelibSigned) return getJson(ANIMELIB.api + path, done);
    animelibCheck(function () { getJson(ANIMELIB.api + path, done); });
  }
  // Lampa's settings show whether we are signed in; signing out asks first ("Так, вийти" / "Ні").
  function animelibLogout(done) {
    var x = new XMLHttpRequest();
    x.open('POST', HELPER + '/animelib/logout');
    x.timeout = 3000;
    x.onload = function () {
      try { localStorage.removeItem(ANIMELIB_AUTH); } catch (e) {}
      animelibSigned = false;
      done(x.status === 204);
    };
    x.onerror = x.ontimeout = function () { done(false); };
    x.send('');
  }
  function animelibSettingsPaint(login, logout) {
    var signed = animelibSigned;
    login.find('.settings-param__name').text(signed ? 'AnimeLib: увійдено ✓' : signed === false ? 'Увійти в AnimeLib' : 'AnimeLib: перевіряю вхід…');
    login.find('.settings-param__descr').text(signed ? 'AnimeLib грає в 1080p. Натисніть, щоб увійти іншим акаунтом.' :
      'Логін і пароль — один раз. Тоді в AnimeLib 1080p замість 720p.');
    if (logout) logout.find('.settings-param__descr').text(signed ? 'Тоді в AnimeLib знову 720p.' : 'Ви не увійшли в AnimeLib.');
  }
  function animelibLoginStart() {
    try {
      var bridge = new PalmServiceBridge();
      window.claudespaceLoginBridge = bridge;
      bridge.onservicecallback = function (reply) { log('animelib login: ' + String(reply).slice(0, 160)); };
      bridge.call('luna://com.webos.applicationManager/launch', JSON.stringify({id: 'com.claudespace.tvbrowser', params: {url: HELPER + '/animelib/login'}}));
    } catch (error) { Lampa.Noty.show('Не вдалося відкрити «Наш браузер»: ' + error); }
  }

  // The TV unloads Lampa while our browser is in front, so coming back starts Lampa anew on its home
  // screen: the card is kept here and reopened by init() (with this screen) when that happens.
  var RESUME_KEY = 'cs_anitube_resume';
  function wakeHelper(movie, done, gone) {
    ping(function (up) {
      if (up) return done(true);
      wakeInside(function (inside) {
        if (inside) { animelibCheck(); return done(true); }
        // It took 12 s: the viewer may be in a film by now, our browser would cover it and the TV would close Lampa.
        if (gone && gone()) return done(false);
        wakeBrowser(movie, done);
      });
    });
  }
  function wakeBrowser(movie, done) {
      Lampa.Storage.set(RESUME_KEY, {movie: movie, at: Date.now()});
      openOurBrowser();
      var tries = 0;
      (function wait() {
        setTimeout(function () {
          ping(function (ok) {
            if (ok) { Lampa.Storage.set(RESUME_KEY, {}); return done(true); }
            if (++tries < 25) wait(); else done(false);
          });
        }, 1000);
      }());
  }
  // Where an episode goes on from, by Lampa's own rules; 0 — from the start.
  function resumeAt(work) {
    var line = work && work.timeline, time = line && +line.time || 0;
    if (!line || time <= 10 || line.percent >= 90 || Lampa.Storage.field('player_timecode') !== 'continue') return 0;
    return line.duration > 30 ? Math.min(time, line.duration - 15) : time;
  }
  // hls.js loaded the beginning first and Lampa then jumped to the saved second: 10.7 s on the TV. Now hls.js starts there.
  function startInPlace() {
    if (!Lampa.Player.playdata) return;
    var normal = Hls.DefaultConfig.startPosition;
    Object.defineProperty(Hls.DefaultConfig, 'startPosition', {enumerable: true, configurable: true, set: function (v) { normal = v; }, get: function () {
      var work = Lampa.Player.playdata();
      if (!work || !work.csKino || work.hls_type !== 'hlsjs') return normal;
      return (work.csFrom = resumeAt(work)) || normal;
    }});
    // Lampa's own jump is then not needed; should hls.js have begun elsewhere, Lampa jumps as before.
    ['loadedmetadata', 'loadeddata'].forEach(function (name) {
      document.addEventListener(name, function (e) {
        var work = Lampa.Player.playdata(), video = e.target;
        if (!work || !work.csFrom || !work.timeline || !video || video.tagName !== 'VIDEO') return;
        if (name === 'loadedmetadata') { work.timeline.continued = true; return; }
        if (Math.abs(video.currentTime - work.csFrom) > 5) work.timeline.continued = false;
        work.csFrom = 0;
      }, true);
    });
  }
  // The TV's own player begins a jump in a stream at the start of the piece it falls into (they last some 10 s), and tells that a moment
  // later. A short jump forward could so end where it began, or before it: then it goes on into the next piece.
  function jumpOn() {
    var place = 0, from = 0, want = 0, asked = 0, again = false;
    function own(v) { return v && v.tagName === 'VIDEO' && /^https?:[^#]*\.m3u8/.test(v.currentSrc || v.src) && isFinite(v.duration); }
    document.addEventListener('seeking', function (e) {
      if (!own(e.target)) return;
      if (!asked) from = place;
      if (again && Math.abs(e.target.currentTime - want) < 1) { asked = Date.now(); return; }   // the jump made here
      want = e.target.currentTime; asked = Date.now(); again = false;
    }, true);
    document.addEventListener('timeupdate', function (e) {
      var v = e.target, now = v.currentTime;
      if (!own(v) || v.seeking) return;
      if (asked && now >= want && Date.now() - asked < 2500) return;   // it still tells the place that was asked for
      if (asked && now < want && want > from + 2 && now <= from + 1 && !again && want + 10 < v.duration - 5) {
        again = true; want += 10; asked = Date.now();
        log('a jump forward from ' + Math.round(from) + ' s fell back to ' + Math.round(now));
        v.currentTime = want;
        return;
      }
      asked = 0; again = false; place = now;
    }, true);
    document.addEventListener('loadstart', function () { place = from = want = asked = 0; again = false; }, true);
  }
  // Black box for a Lampa that vanishes in the middle of a video, also while the PC is off: the TV notes every
  // 10 s what is playing and wipes the note on any normal end. A note found at the start is a break-off; the
  // PC's black box collects the list (blackbox-player.js) when it is on.
  function crashNote() {
    var NOTE = 'cs_playing_now', LIST = 'cs_broke_off', store = window.localStorage, noted = false, memory = [];
    // Free MB, the last minute; a helper without /memory simply leaves the list empty.
    function measure() {
      var x = new XMLHttpRequest();
      x.open('GET', HELPER + '/memory');
      x.timeout = 5000;
      x.onload = function () { if (x.status === 200 && +x.responseText) memory = memory.concat(+x.responseText).slice(-6); };
      x.send();
    }
    function wipe() { if (noted) { noted = false; try { store.removeItem(NOTE); } catch (e) {} } }
    try {
      var old = JSON.parse(store.getItem(NOTE) || 'null');
      if (old && old.at) {
        var list = JSON.parse(store.getItem(LIST) || '[]');
        old.found = Date.now();
        store.setItem(LIST, JSON.stringify(list.concat(old).slice(-20)));
        log('broke off: ' + JSON.stringify(old));
      }
      store.removeItem(NOTE);
    } catch (e) {}
    setInterval(function () {
      var video = document.querySelector('.player video'), work = Lampa.Player.opened && Lampa.Player.opened() && Lampa.Player.playdata();
      var par = document.querySelector('#cs-parlorate iframe');
      if (par) {
        try { video = par.contentWindow.document.querySelector('.video-js video'); } catch (e) { video = null; }
        work = {title: 'Parlorate', hls_type: 'hlsjs'};
      }
      if (!video || !work || video.paused || video.ended || document.hidden || !(video.currentTime > 0)) { memory = []; return wipe(); }
      noted = true;
      measure();
      try {
        store.setItem(NOTE, JSON.stringify({at: Date.now(), title: String(work.title || '').slice(0, 120), position: Math.round(video.currentTime),
          height: video.videoHeight || 0, engine: work.hls_type === 'hlsjs' ? 'hlsjs' : 'native', memory: memory, test: !!window.__csTest}));
      } catch (e) {}
    }, 10000);
    window.addEventListener('pagehide', wipe);
    document.addEventListener('visibilitychange', function () { if (document.hidden) wipe(); });
    if (Lampa.Player && Lampa.Player.listener) Lampa.Player.listener.follow('destroy', wipe);
  }
  function resume() {
    var saved = Lampa.Storage.get(RESUME_KEY, '{}') || {};
    if (!saved.movie || !(Date.now() - saved.at < 120000)) return;
    Lampa.Storage.set(RESUME_KEY, {});
    var movie = saved.movie;
    if(movie.source==='animelib'){
      Lampa.Activity.push({url:'',title:'Кіно UA',component:'cs_anitube',movie:movie,csPick:movie.csUhdPick,page:1});return;
    }
    log('resume ' + (movie.name || movie.title));
    Lampa.Activity.push({url: '', component: 'full', id: movie.id, method: movie.name ? 'tv' : 'movie', card: movie, source: movie.source || 'tmdb'});
    setTimeout(function () { Lampa.Activity.push({url: '', title: 'Кіно UA', component: 'cs_anitube', movie: movie, page: 1}); }, 1500);
  }

  // While a card's sites are being searched: a calm landscape instead of an empty screen with a spinner.
  // Morning, day, evening or night by the TV's clock. Only transform and opacity move (the TV's own
  // compositor does that), nothing takes the remote: Back works as usual.
  var SKIES = {
    morning: {sky: '#6f8fc4,#e9b7a6 58%,#ffe3b8', sun: '#fff3cf', glow: '255,226,170', hills: ['#a99bb8', '#75799f', '#474f78', '#262d4c'], mist: '255,240,225'},
    day: {sky: '#3f86c9,#9ccbea 60%,#e4f3f7', sun: '#fffbe6', glow: '255,250,215', hills: ['#8fb4cf', '#5b8fa3', '#356a6c', '#1b4343'], mist: '255,255,255'},
    evening: {sky: '#22254f,#8a4a78 48%,#ee8b5e 72%,#ffd08a', sun: '#ffe2a6', glow: '255,186,110', hills: ['#8d5a7f', '#5c4171', '#35305a', '#171a38'], mist: '255,205,170'},
    night: {sky: '#070d22,#13244a 60%,#2c4a73', sun: '#eef3ff', glow: '180,205,255', hills: ['#27416a', '#1a2f53', '#10203d', '#081226'], mist: '170,200,240'}
  };
  function sceneryName(hour) { return hour >= 5 && hour < 10 ? 'morning' : hour >= 10 && hour < 17 ? 'day' : hour >= 17 && hour < 22 ? 'evening' : 'night'; }
  function scenery(title, when) {
    var name = when || sceneryName(new Date().getHours()), c = SKIES[name], i, stars = '', trees = '';
    function hill(cls, d, fill) {
      return '<svg class="cs-sc__hill ' + cls + '" viewBox="0 0 1920 520" preserveAspectRatio="none"><path d="' + d + '" fill="' + fill + '"/></svg>';
    }
    if (name === 'night') for (i = 0; i < 46; i++) stars += '<i' + (i % 3 ? '' : ' class="cs-sc__tw"') + ' style="left:' + (i * 61.8 % 100).toFixed(1) + '%;top:' + (i * 37.3 % 52).toFixed(1) + '%;width:' + (i % 5 ? 2 : 4) + 'px;height:' + (i % 5 ? 2 : 4) + 'px;animation-delay:-' + (i % 7) + 's"></i>';
    // Firs along both edges: the middle stays open for the title.
    for (i = 0; i < 26; i++) {
      var right = i % 2, k = (i >> 1) / 13, x = right ? 1920 - k * 620 : k * 620, h = 235 * (1 - k * 0.72) * (0.72 + (i * 0.37 % 0.5)), w = h * 0.36, base = 330 - (1 - k) * 60 + 190;
      // Four tiers, down the left side and back up the right one.
      var top = base - 90 - h, left = '', p = 'M' + x.toFixed(0) + ' ' + top.toFixed(0), t, y;
      for (t = 1; t <= 4; t++) {
        y = top + h * t / 4;
        p += 'L' + (x + w * (t + 1) / 10).toFixed(0) + ' ' + y.toFixed(0) + 'L' + (x + w * (t + 1) / 22).toFixed(0) + ' ' + y.toFixed(0);
        left = 'L' + (x - w * (t + 1) / 22).toFixed(0) + ' ' + y.toFixed(0) + 'L' + (x - w * (t + 1) / 10).toFixed(0) + ' ' + y.toFixed(0) + left;
      }
      p += 'V520H' + (x - w * 5 / 22).toFixed(0) + left;
      trees += p + 'z';
    }
    var node = $('<div class="cs-sc" style="background:linear-gradient(' + c.sky + ')">' + stars +
      '<div class="cs-sc__sun" style="background:radial-gradient(circle,rgba(' + c.glow + ',.75) 0,rgba(' + c.glow + ',.22) 32%,rgba(' + c.glow + ',0) 68%)"><b style="background:' + c.sun + '"></b></div>' +
      hill('cs-sc__h1', 'M0 235L55 190 95 205 165 140 205 172 250 158 330 214 385 150 415 162 478 72 520 118 548 108 610 176 655 158 720 206 800 262 880 300 960 306 1040 292 1120 240 1175 196 1215 208 1290 122 1322 140 1378 52 1430 116 1462 104 1530 178 1575 160 1640 212 1705 150 1745 168 1810 112 1860 158 1920 140V520H0z', c.hills[0]) +
      hill('cs-sc__h2', 'M0 230C140 190 250 200 380 262S640 372 860 366 1160 372 1330 300 1560 214 1700 218 1860 232 1920 214V520H0z', c.hills[1]) +
      '<div class="cs-sc__mist cs-sc__m1" style="background:radial-gradient(ellipse at 50% 50%,rgba(' + c.mist + ',.5),rgba(' + c.mist + ',.2) 38%,rgba(' + c.mist + ',0) 70%)"></div>' +
      hill('cs-sc__h3', 'M0 330C240 250 420 330 640 345S1040 270 1290 335 1690 360 1920 280V520H0z', c.hills[2]) +
      '<div class="cs-sc__mist cs-sc__m2" style="background:radial-gradient(ellipse at 50% 50%,rgba(' + c.mist + ',.34),rgba(' + c.mist + ',.13) 40%,rgba(' + c.mist + ',0) 70%)"></div>' +
      hill('cs-sc__h4', 'M0 400C300 350 520 450 960 455S1650 350 1920 395V520H0z' + trees, c.hills[3]) +
      '<div class="cs-sc__text"><div class="cs-sc__name"></div><div class="cs-sc__line">Шукаю озвучки</div><div class="cs-sc__bar"><b></b></div></div></div>');
    node.find('.cs-sc__name').text(title || '');
    return node;
  }

  // The older feed only checked what the site advertised. Never import it as verified.
  var DISC_KEY='cs_uhd_files_3';
  function verifiedTrack(players,id,idle,done){
    var tracks=[],seen={};
    (players||[]).forEach(function(p){
      if(p.player!=='Animelib'||!p.team||!p.team.name||!p.video||!Array.isArray(p.video.quality)||seen[p.team.name])return;
      seen[p.team.name]=true;
      var url='';
      p.video.quality.forEach(function(q){url=animeCandidate(q)||url});
      if(!url)return;
      var subs=/субтитр/i.test(p.translation_type&&p.translation_type.label);
      tracks.push({url:url,team:p.team.name,rank:subs?2:p.team.name==='Studio Band'?0:1});
    });
    tracks.sort(function(a,b){return a.rank-b.rank});
    function next(){
      var t=tracks.shift();
      if(!t)return done(null);
      idle(function(){
        animeCheck(t.url,function(ok){
          idle(function(){
            if(!ok)return setTimeout(next,450);
            done({team:t.team,episode:id});
          });
        });
      });
    }
    next();
  }
  function feed(){var a=Lampa.Storage.get(DISC_KEY,'[]');return Array.isArray(a)?a:[]}
  function exploreUHD(alive,notify,page,query,waitForIdle){
    var queue=[],seen={},stored=feed(),added=0,failures=0,dirty=false;
    var api='http://127.0.0.1:8765/animelib/api/';
    function flush(){if(dirty){Lampa.Storage.set(DISC_KEY,stored.slice(-600));dirty=false}}
    function idle(fn){
      if(!alive())return;
      var ms=waitForIdle?waitForIdle():0;
      if(document.hidden||Lampa.Player.opened()||Lampa.Controller.enabled().name!=='content')ms=Math.max(ms,1000);
      if(ms>0)return setTimeout(function(){idle(fn)},ms);
      fn();
    }
    function get(url,cb){
      idle(function(){
        function failed(x){if(x&&x.status===429)failures=4;idle(function(){failures++;cb(null)})}
        $.ajax({url:api+url,dataType:'text',timeout:8000}).done(function(text){
          idle(function(){
            var j;
            try{j=JSON.parse(text)}catch(e){return failed()}
            cb(j&&j.data);
          });
        }).fail(failed);
      });
    }
    function enqueue(list){
      (list||[]).forEach(function(a){
        if(!a||!/^\d+--[a-z0-9-]+$/.test(a.slug_url)||seen[a.id])return;
        seen[a.id]=true;
        if(!stored.some(function(x){return x.slug===a.slug_url}))queue.push(a);
      });
    }
    function step(){
      if(!alive())return;
      if(!queue.length||failures>=4){flush();return notify(null,added,failures)}
      var a=queue.shift();
      function later(){setTimeout(function(){idle(step)},2500)}
      get('episodes?anime_id='+a.slug_url,function(e){
        if(!e||!e.length)return later();
        get('episodes/'+e[0].id,function(ep){
          verifiedTrack(ep&&ep.players,e[0].id,idle,function(track){
            if(!track||!alive())return later();
            var year=(String(a.releaseDateString).match(/\d{4}/)||[''])[0],movie={id:'al-'+a.id,source:'animelib',poster:a.cover&&(a.cover.default||a.cover.thumbnail),popularity:+(a.rating&&a.rating.votes)||0};
            var film=/фильм/i.test(a.type&&a.type.label);
            movie[film?'title':'name']=a.rus_name||a.name;
            movie[film?'original_title':'original_name']=a.name;
            movie[film?'release_date':'first_air_date']=year?year+'-01-01':'';
            var row={movie:movie,voice:track.team,team:track.team,episode:track.episode,site:'animelib',label:'AnimeLib',slug:a.slug_url,ua:false};
            stored.push(row);added++;dirty=true;
            if(added%5===1)flush();
            notify(row,added,failures);
            later();
          });
        });
      });
    }
    var requests=query?['anime?q='+encodeURIComponent(query)]:['anime?page='+page];
    if(!query&&page===1&&!stored.length)requests.unshift('anime?q='+encodeURIComponent('Свадьба светлячков'),'anime?q='+encodeURIComponent('Чёрный клевер 2'));
    (function collect(){
      if(!requests.length)return step();
      get(requests.shift(),function(list){enqueue(list);collect()});
    })();
    return flush;
  }

  var UHD_KEY='cs_lg_uhd_catalog_2';
  function confirmPlayback(movie,voice,slug,url){
    var timeout=setTimeout(clear,45000);
    function clear(){
      clearTimeout(timeout);
      document.removeEventListener('timeupdate',check,true);
      document.removeEventListener('error',check,true);
    }
    function check(e){
      var v=e.target;
      if(!v||v.tagName!=='VIDEO'||(v.currentSrc||v.src)!==url)return;
      if(e.type==='error'){clear();return}
      if(!v.paused&&!v.seeking&&v.currentTime>0&&v.videoWidth===3840&&v.videoHeight===2160){
        clear();rememberUHD(movie,voice,ANIMELIB,slug,true);
      }
    }
    document.addEventListener('timeupdate',check,true);
    document.addEventListener('error',check,true);
  }
  function seeds(){
    return [
      [220542,'Монолог травниці','薬屋のひとりごと','2023-10-22','/k1pKBMvSS6g5PPWDHFyzk6jlzKv.jpg','Studio Band','22061--kusuriya-no-hitorigoto-anime'],
      [207468,'Кайджю номер 8','怪獣８号','2024-04-13','/9xsmWL9vBQK5jukv26VjQxkj5C9.jpg','Дубляжная','21171--kaijuu-8-gou-anime'],
      [209867,'Фрірен','葬送のフリーレン','2023-09-29','/nrKaJu5cRzkjc0IptTqjJFCJNAt.jpg','Studio Band','21371--sousou-no-frieren-anime']
    ].map(function(a){return {movie:{id:a[0],name:a[1],original_name:a[2],first_air_date:a[3],poster_path:a[4]},voice:a[5],slug:a[6],site:'animelib',label:'AnimeLib',ua:false,played:true};});
  }
  function catalog(){
    var data=Lampa.Storage.get(UHD_KEY,'[]');
    return (Array.isArray(data)?data:[]).concat(seeds()).filter(function(x,i,arr){
      return x&&x.movie&&arr.findIndex(function(y){return y.movie.id===x.movie.id&&y.site===x.site&&y.voice===x.voice})===i;
    });
  }
  function rememberUHD(m,voice,src,slug,played){
    if(!m.id||!src||!voice)return;
    var old=catalog(), match=old.filter(function(x){return x.movie.id===m.id&&x.voice===voice&&x.site===src.name})[0];
    if(match&&(!played||match.played))return;
    var movie={};['id','name','title','original_name','original_title','poster_path','poster','first_air_date','release_date','popularity','source'].forEach(function(k){if(m[k])movie[k]=m[k]});
    var row={movie:movie,voice:voice,site:src.name,label:src.title,ua:!src.russian,played:!!played,slug:src===ANIMELIB?slug:''};
    try{Lampa.Storage.set(UHD_KEY,[row].concat(old.filter(function(x){return x!==match})).slice(0,80))}catch(ignore){}
  }
  function addUHD(){
    if(!system || system.identifier!=='com.claudespace.lampa2' || !Lampa.InteractionCategory)return;
    if(!Lampa.Menu||!Lampa.Menu.addButton||$('.cs-lg-uhd').length)return;
    var categories=['Усе в 4K','Аніме','Фільми','Серіали','Новинки','Популярне','Українська озвучка','Відтворено на LG'];
    function listing(mode){
      var local=catalog();
      var all=local.concat(feed());
      var rows=all.filter(function(x){return x.played}).concat(all.filter(function(x){return !x.played}));
      if(mode===1)rows=rows.filter(function(x){return x.site==='animelib'});
      if(mode===2)rows=rows.filter(function(x){return !x.movie.name});
      if(mode===3)rows=rows.filter(function(x){return !!x.movie.name});
      if(mode===4)rows.sort(function(a,b){return String(b.movie.first_air_date||b.movie.release_date||'').localeCompare(a.movie.first_air_date||a.movie.release_date||'')});
      if(mode===5)rows.sort(function(a,b){return (b.movie.popularity||0)-(a.movie.popularity||0)});
      if(mode===6)rows=rows.filter(function(x){return x.ua});
      if(mode===7)rows=rows.filter(function(x){return x.played});
      var seen={};
      return rows.filter(function(x){
        var key=x.slug||((x.movie.name?'tv':'movie')+x.movie.id);
        if(seen[key])return false;
        seen[key]=true;
        return true;
      });
    }
    function open(mode){
      Lampa.Activity.push({url:'',title:'Ultra HD'+(mode?' · '+categories[mode]:''),component:'cs_uhd',source:'tmdb',page:1,uhdMode:mode});
    }
    function UHD(object){
      Lampa.InteractionCategory.call(this,object);
      var self=this,mode=object.uhdMode||0,disposed=false,busy=false,dispose=this.destroy;
      this.destroy=function(){disposed=true;self.stop();dispose.call(self)};
      this.create=function(){
        var rows=listing(mode),flush,running=false,visible=0;
        var run=0,oldStart=self.start,quietUntil=performance.now()+3000;
        function delayScan(){quietUntil=performance.now()+3000}
        function idleDelay(){return Math.max(0,Math.ceil(quietUntil-performance.now()))}
        function listen(){window.addEventListener('keydown',delayScan,true)}
        listen();
        self.start=function(){listen();oldStart.call(self);if(!mode&&!running&&visible>0&&rows.length<30)setTimeout(function(){discover()},800)};
        function deferredCard(data,params){
          delete data.cardClass;
          var card=new Lampa.Card(data,params),show=card.visible;
          // Card.create binds the visible handler. Gate it before binding on Chromium 53.
          card.visible=function(){};
          previews[data.uhdIndex]=function(){show.call(card)};
          return card;
        }
        function item(x,i){
          var m=$.extend({},x.movie,{uhdIndex:i});
          if(i>=10)m.cardClass=deferredCard;
          if(m.poster&&m.poster.indexOf('https://cover.cdnlibs.org/uploads/anime/')===0){
            m.poster=m.poster.replace('https://cover.cdnlibs.org/uploads/anime/',HELPER+'/animelib/uploads/anime/');
            m.uhdOriginal=m.poster;
            if(!/_thumb\.jpg$/i.test(m.poster))m.poster=m.poster.replace(/\.jpg$/i,'_thumb.jpg');
          }
          return m;
        }
        function batch(n){
          var result=rows.slice(visible,visible+n).map(function(x,i){return item(x,visible+i)});
          visible+=result.length;
          return result;
        }
        var page=+Lampa.Storage.get('cs_uhd_next_3',1)||1;
        function alive(){return !disposed&&Lampa.Activity.active().activity===self.activity}
        function discover(query){
          if(running||!alive())return;
          running=true;
          var id=++run;
          function current(){return id===run&&alive()}
          ping(function(up){
            if(!current())return;
            if(!up){running=false;return}
            flush=exploreUHD(current,function(x,n,errors){
              if(!x){
                running=false;
                if(!query&&!errors)Lampa.Storage.set('cs_uhd_next_3',++page);
                if(!n&&query)Lampa.Noty.show('Нових карток 4K не знайдено');
                return;
              }
              if(rows.some(function(y){return y.slug===x.slug})||!alive())return;
              rows.push(x);
              if(visible===rows.length-1){self.append({results:batch(1)},true);self.limit()}
            },page,query,idleDelay);
          });
        }
        // Keep the next rows available without building twenty cards in a key handler.
        var fillTimer=null,fillFrame=null,fillTo=0;
        function afterPaint(){
          fillFrame=requestAnimationFrame(function(){
            fillFrame=null;
            fillTimer=setTimeout(fill,8);
          });
        }
        function fill(){
          fillTimer=null;
          if(!alive())return;
          if(document.hidden||Lampa.Player.opened()||Lampa.Controller.enabled().name!=='content'){
            fillTimer=setTimeout(fill,350);
            return;
          }
          if(visible<fillTo){
            self.append({results:batch(Math.min(2,fillTo-visible))},true);
            fillTimer=setTimeout(afterPaint,visible<fillTo?30:120);
          }else{
            // Native scroll also refreshes the visible range as focus moves.
            self.limit();
          }
        }
        var previews=[],previewTimer=null,position=0;
        function preview(){
          previewTimer=null;
          if(!alive()||document.hidden)return;
          for(var j=0;j<=14;j++){
            var i=position+(j%2?-(j+1)/2:j/2);
            if(showPreview(i))return;
          }
          for(var d=8;d<=14;d++)if(showPreview(position+d)||showPreview(position-d))return;
        }
        function showPreview(i){
          if(!previews[i])return false;
          var load=previews[i];previews[i]=null;load();
          previewTimer=setTimeout(preview,40);
          return true;
        }
        function schedulePreview(){
          if(previewTimer===null)previewTimer=setTimeout(preview,50);
        }
        this.stop=function(){
          clearTimeout(previewTimer);previewTimer=null;
          clearTimeout(fillTimer);fillTimer=null;
          if(fillFrame!==null)cancelAnimationFrame(fillFrame);
          fillFrame=null;
          window.removeEventListener('keydown',delayScan,true);
          run++;if(flush)flush();running=false;
        };
        this.pause=this.stop;
        this.next=function(){
          if(!alive()||fillTimer!==null)return;
          if(visible<rows.length){
            fillTo=Math.min(visible+20,rows.length);
            fillTimer=setTimeout(afterPaint,85);
          }
          else if(!mode&&!running)discover();
        };
        this.cardRender=function(o,element,card){
          var x=rows[element.uhdIndex],node=$(card.render(true));
          var index=element.uhdIndex,focus=card.onFocus;
          if(element.uhdOriginal&&element.uhdOriginal!==element.poster){
            var originalError=card.img.onerror;
            card.img.onerror=function(){this.onerror=originalError;this.src=element.uhdOriginal};
          }
          // webOS 4 can mark every appended card visible in one scroll event.
          if(index>=10&&index-position<=14)schedulePreview();
          card.onFocus=function(){
            position=index;
            focus.apply(card,arguments);
            schedulePreview();
          };
          var badge=$('<span style="position:absolute;top:.55em;right:.55em;color:#16191b;border-radius:.25em;font-size:.82em;font-weight:700;padding:.18em .45em"></span>');
          badge.text(x.played?'4K · LG':'4K · файл').css('background',x.played?'#79e8b9':'#f5d372');
          node.find('.card__view').append(badge);
          node.css('margin-bottom','1em');   // a name of two lines reached the posters below
          node.find('.card__age').text(x.voice).css({whiteSpace:'nowrap',overflow:'hidden',textOverflow:'ellipsis'});
          card.onEnter=function(){
            if(busy||disposed)return;
            var movie=$.extend({},x.movie,{title:x.movie.name||x.movie.title,csUhdPick:{source:x.site,voice:x.voice,team:x.team,title:x.slug}});
            busy=true;
            wakeHelper(movie,function(ok){
              busy=false;
              if(disposed||Lampa.Activity.active().activity!==self.activity)return;
              if(!ok)return Lampa.Noty.show('Помічник не відповідає');
              Lampa.Activity.push({url:'',title:'Кіно UA',component:'cs_anitube',movie:movie,csPick:movie.csUhdPick,page:1});
            });
          };
        };
        this.onRight=function(){
          Lampa.Select.show({title:'Фільтр 4K',items:[{title:'Пошук в AnimeLib',n:-1},{title:'Ще тайтли 4K',n:-2}].concat(categories.map(function(n,i){return {title:n,n:i,selected:i===mode}})),
            onBack:function(){self.start()},onSelect:function(c){
              if(c.n<0){self.start();if(mode||running)return Lampa.Noty.show(mode?'Відкрийте Усе в 4K':'Перевірка триває');if(c.n===-2)return discover();return Lampa.Input.edit({title:'AnimeLib',value:''},function(q){self.start();if(q)discover(q)})}
              if(!listing(c.n).length){Lampa.Noty.show('Ще немає перевірених тайтлів');return self.start()}
              if(c.n===mode)return self.start();
              open(c.n);
            }});
        };
        setTimeout(function(){
          if(!disposed)self.build({results:batch(30),total_pages:1});
          if(!mode&&rows.length<50)setTimeout(function(){discover()},1000);
        },0);
        return this.render();
      };
    }
    Lampa.Component.add('cs_uhd',UHD);
    var pending='cs_uhd_return';
    function resumeGrid(){
      var at=+Lampa.Storage.get(pending,0);
      if(!at||Date.now()-at>60000)return;
      if(!Lampa.Activity.active()||document.hidden)return setTimeout(resumeGrid,500);
      Lampa.Storage.set(pending,0);
      if(Lampa.Activity.active().component!=='cs_uhd')open(0);
    }
    if(+Lampa.Storage.get(pending,0))setTimeout(resumeGrid,1600);
    var order=Lampa.Storage.get('menu_sort','[]');
    if(Array.isArray(order)&&order.indexOf('4K / Ultra HD')>=0){
      var replacement=order.indexOf('Ultra HD')<0;
      Lampa.Storage.set('menu_sort',order.filter(function(n){return replacement||n!=='4K / Ultra HD'}).map(function(n){return n==='4K / Ultra HD'?'Ultra HD':n}));
    }
    var button=Lampa.Menu.addButton('<svg viewBox="0 0 36 36" width="100%" height="100%"><rect x="1" y="6" width="34" height="24" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><text x="18" y="24" text-anchor="middle" fill="currentColor" font-size="17" font-weight="bold">4K</text></svg>','Ultra HD',function(){
      Lampa.Menu.close();
      ping(function(up){
        if(up)return open(0);
        wakeInside(function(inside){
          if(inside){animelibCheck();return open(0)}
          Lampa.Storage.set(pending,Date.now());
          openOurBrowser();
          var n=0;
          (function retry(){setTimeout(function(){ping(function(ok){if(ok||++n>=8)resumeGrid();else retry()})},750)})();
        });
      });
    });
    button.addClass('cs-lg-uhd');
    var ref=button.parent().children('.menu__item').eq(2);if(ref.length&&ref[0]!==button[0])button.insertAfter(ref);
  }

  // A card from "Ultra HD" has only AnimeLib's name and poster; for the rest Lampa would make up a film ("США, 8.0,
  // Комедия", a grey poster). TMDB, if it knows the title, gives the description, the genres and the stills.
  function blankCard(m) {
    // Its covers open only through our helper.
    var blank = {img: String(m.poster || "").replace("https://cover.cdnlibs.org/uploads/anime/", HELPER + "/animelib/uploads/anime/"), genres: [], overview: '', vote_average: 0, production_countries: []};
    for (var k in blank) if (m[k] === undefined) m[k] = blank[k];
  }
  function ownCardInfo(m, done) {
    var name = m.name || m.title, api = window.csCatalog;
    if (!api || !api.find) return done(null);
    api.find({key: 'al' + m.id, type: 'anime', film: !m.name, title: name, original: m.original_name || m.original_title,
      year: parseInt(m.first_air_date || m.release_date, 10) || 0}, function (found) {
      if (!found) return done(null);
      new Lampa.Reguest().silent(Lampa.TMDB.api((found.name ? 'tv/' : 'movie/') + found.id + '?api_key=' + Lampa.TMDB.key() + '&language=uk'),
        function (json) { done(json && json.id ? json : null); }, function () { done(null); });
    });
  }

  function component(object) {
    var _this = this;
    var scroll = new Lampa.Scroll({mask: true, over: true});
    var ownCard = (object.movie || {}).source === 'animelib';
    if (ownCard) blankCard(object.movie);
    var files = new Lampa.Explorer(object);
    var filter = new Lampa.Filter(object);
    // The list's height is the screen less the filter row (as online_mod does): without it the list grows
    // past the screen and does not scroll to the focused episode.
    scroll.minus(files.render().find('.explorer__files-head'));
    // TMDB joins the words of a description so that they cannot be parted ("Сімпсони"): the line ran out of its column.
    try { files.render().find('.explorer-card__descr').text(function (i, t) { return t.replace(/\u00a0/g, ' '); }); } catch (e) {}
    var movie = object.movie || {};
    // Lampa itself gives a series without a title "Фильм не найден".
    var name = movie.name || movie.title || '';
    // The same title in TMDB, for an AnimeLib card: {id, backdrop_path, season}; undefined until it is found.
    var ownInfo, ownReady = [];
    if (ownCard) ownCardInfo(movie, function (t) {
      ownInfo = t || null;
      ownReady.splice(0).forEach(function (f) { f(); });
      if (destroyed) return;
      var card = files.render(), later = seasonMark([movie.name, movie.original_name]) > 1 || /част|part|фильм/i.test(name + ' ' + (movie.original_name || ''));
      card.find('.explorer-card__descr').text((t && t.overview || 'Опису немає.').replace(/\u00a0/g, ' '));
      if (!t) return;
      ownInfo.exact = !later;
      card.find('.explorer-card__genres').text((t.genres || []).slice(0, 3).map(function (g) { return g.name; }).join(', '));
      if (t.vote_average) card.find('.explorer-card__head-rate').removeClass('hide').find('span').text(t.vote_average.toFixed(1));
    });
    // The episodes do not wait for a slow TMDB.
    if (ownCard) setTimeout(function () { if (ownInfo === undefined) { ownInfo = null; ownReady.splice(0).forEach(function (f) { f(); }); } }, 4000);
    var source = ANITUBE, titles = [], voices = [], titleIndex = 0, voiceIndex = 0, last = null, tmdb = {}, catalogue = movie.number_of_seasons || 0;
    var saved = object.csPick || movie.csUhdPick || (Lampa.Storage.get(CHOICE_KEY, '{}') || {})[movie.id] || {};
    var begun = 0;
    // Watched in a torrent since then: its season is opened, the voice-over stays the chosen one.
    if (movie.name && !object.csPick && !movie.csUhdPick) try {
      var torrent = window.csAgain && window.csAgain.row(movie);
      if (torrent && torrent.release && torrent.season && torrent.season !== (saved.season || 1)) {
        saved = Lampa.Arrays && Lampa.Arrays.clone ? Lampa.Arrays.clone(saved) : JSON.parse(JSON.stringify(saved));
        delete saved.title; saved.season = begun = torrent.season;
      }
    } catch (e) {}
    var avail = {}, destroyed = false, manualSearch = false, allMode = !saved.one;
    // Chosen on the phone (lampa2/phone.js): only that site is read, the others when the viewer goes to the filters.
    var alone = !!object.csAlone && !!saved.source;
    // A site on Kodik chosen by hand in "Сайт" stays, although the same voice-over is elsewhere in better quality.
    var byHand = !!saved.kodik, shownAt = 0, leaving = 0;

    var scanOthers, scanTimer, refreshTimer, rowTimer, rowGeneration=0, rowBusy=false, rowScroll, rowVoice;
    function stopRows(){
      rowGeneration++;
      clearTimeout(rowTimer);
      if(rowScroll)rowScroll.off('scroll.csrows');
      rowScroll=rowVoice=null;
    }
    function scheduleRows(){
      clearTimeout(rowTimer);
      if(rowVoice && !destroyed)rowTimer=setTimeout(checkRows,1050);
    }
    function checkRows(){
      if(!rowVoice||destroyed||source!==ANIMELIB||voices[voiceIndex]!==rowVoice)return;
      if(rowBusy||document.hidden||activeEp||cancelAnime||Date.now()-parLastKey<950||!_this.inActivity()||
        Lampa.Activity.active().activity!==_this.activity||Lampa.Player.opened())return scheduleRows();
      var nodes=rowScroll.find('.cs-anitube'),focus=nodes.index(nodes.filter('.focus').first());
      var gen=rowGeneration, target=-1;
      function candidate(i){
        if(i<0||!nodes[i]||!rowVoice.episodes[i]||rowVoice.episodes[i].checkedLG)return;
        var r=nodes[i].getBoundingClientRect();
        if(r.bottom>0&&r.top<window.innerHeight&&r.height)target=i;
      }
      if(focus<0)focus=0;
      for(var j=0;j<=6&&target<0;j++){candidate(focus+j);if(target<0&&j)candidate(focus-j);}
      if(target<0)return;
      var ep=rowVoice.episodes[target],node=nodes.eq(target);
      rowBusy=true;
      resolveLabel(ep,function(label){
        rowBusy=false;
        if(destroyed||gen!==rowGeneration||!rowVoice)return;
        ep.checkedLG=label!=='—'||!!ep.retriedLG;
        if(!ep.checkedLG)ep.retriedLG=true;
        ep.lgQuality=label;
        node.find('.cs-anitube__quality').text(label);
        if(target===0){
          rowVoice.quality=label;
          rowVoice.uhdChecked=true;
          if(avail.animelib)avail.animelib.quality=label;
          if(label==='4K')rememberUHD(movie,rowVoice.title,source,titles[titleIndex]&&titles[titleIndex].id);
          _this.buildFilter();
        }
        scheduleRows();
      });
    }
    function startRows(v){
      rowVoice=v;
      rowScroll=scroll.render();
      rowScroll.on('scroll.csrows',scheduleRows);
      scheduleRows();
    }

    // 4K for the episode in focus and for the one after that which plays: AnimeLib's file of the same episode is found
    // and the helper is asked whether the voice-over fits it. Its answer is kept, a wrong pair is refused there.
    var mixTimer, mixPictures = {};
    function mixSoon(voice, episode, delay, tries) {
      clearTimeout(mixTimer);
      if (!canMix || !episode || episode.mixAsked || !movie.name && !movie.title || source.russian || source === PARLORATE || source === UNIMAY || voice.subs) return;
      var src = source;
      mixTimer = setTimeout(function () {
        var a = avail.animelib;
        if (destroyed || source !== src || voices[voiceIndex] !== voice) return;
        if (!a || a.state === 'wait') { if ((tries || 0) < 20) mixSoon(voice, episode, 3000, (tries || 0) + 1); return; }
        if (a.state !== 'yes') return;
        episode.mixAsked = true;
        src.stream(episode, function (error, url, q) {
          var vod = q && q.csVod;
          if (destroyed || !vod || q['4K'] && !q.csMix) return;
          mixPicture(a, season(), movie.name ? episode.number : 0, function (e, p) {
            if (p) mixAsk(vod, e, p, episode, 100);
          });
        }, true);
      }, delay);
    }
    // AnimeLib's episode (its number) and a 4K file of it this TV can play; whose voice is in it does not matter.
    function mixPicture(a, s, number, done) {
      var same = a.titles.filter(function (t) { return !movie.name || (t.season || 1) === s; })[0];
      if (!same) return done();
      function teams(list) {
        var good = (list || []).filter(function (v) { return v.uhd; }).slice(0, 4);
        (function next() {
          var v = good.shift(), ep = v && (number ? v.episodes.filter(function (e) { return +e.number === +number; })[0] : v.episodes[0]);
          if (!v || destroyed) return done();
          if (!ep) return next();
          getJson(ANIMELIB.api + '/episodes/' + ep.id, function (error, data) {
            var file = '';
            (((data || {}).data || {}).players || []).forEach(function (p) {
              if (p.player === 'Animelib' && p.team && p.team.name === v.team && p.video) (p.video.quality || []).forEach(function (q) { if (animeCandidate(q)) file = q.href; });
            });
            if (!file) return next();
            animeCheck(HELPER + '/animelib/video?p=' + encodeURIComponent(file), function (ok) { if (ok) done(ep.id, file); else next(); });
          });
        }());
      }
      var known = mixPictures[same.id] || (a.first && a.first.id === same.id && a.list);
      if (known) return teams(known);
      ANIMELIB.voices(same, function (error, list) { if (!error) mixPictures[same.id] = list; teams(list); });
    }
    function mixAsk(vod, e, p, episode, left) {
      getJson(HELPER + '/mix/check?vod=' + vod + '&e=' + e + '&p=' + encodeURIComponent(p), function (error, r) {
        if (error || !r) return;
        if (r.state === 'wait') { if (left && !destroyed) setTimeout(function () { mixAsk(vod, e, p, episode, left - 1); }, 2500); return; }
        log('4K ' + vod + ' ' + r.state + ' ' + (r.why || '') + ' ' + (r.ms || ''));
        if (r.state !== 'yes') { if (mixes[vod]) rememberMix(vod); return; }
        rememberMix(vod, {e: e, p: p, ms: r.ms || 0});
        if (r.ms > 5000) return;   // slow now: in the menu only
        episode.mix = true;
        mixPaint(episode);
      });
    }
    function mixPaint(episode) {
      var v = voices[voiceIndex], i = v && v.episodes ? v.episodes.indexOf(episode) : -1;
      if (!destroyed && i >= 0) scroll.render().find('.cs-anitube__quality').eq(i).text('4K');
    }

    var cancelProbe, pendingPar = [], activeEp, updateVoices, probeDelay;
    // Each hidden player loads a separate JS bundle: only a voice-over's first episode is probed, and
    // only while the remote is idle (see parLastKey); a press cancels it and it is tried again later.
    function needsPar(ep) { return ep && ep.frame && ep.audio === undefined && !ep.checked && ep !== activeEp && !parQuality(ep) && pendingPar.indexOf(ep) < 0; }
    function queuePar(ep, last) {
      if (needsPar(ep)) { if (last) pendingPar.push(ep); else pendingPar.unshift(ep); }
      clearTimeout(probeDelay);
      if (!pendingPar.length || activeEp) return;
      (function wait() {
        probeDelay = setTimeout(function () {
          if (destroyed || closeFrame) return;
          if (Date.now() - parLastKey < PAR_IDLE) return wait();
          runPar();
        }, Math.max(800, PAR_IDLE - (Date.now() - parLastKey)));
      }());
    }
    function queueAllPar(list) {
      (list || []).forEach(function (v) { if (v && v.episodes) queuePar(v.episodes[0], true); });
    }
    var keyHook = parKeyHook = function () {
      if (cancelAnime) cancelAnime(true);
      if (destroyed || !cancelProbe || !activeEp) return;
      var ep = activeEp;
      cancelProbe(); cancelProbe = activeEp = null;
      queuePar(ep);
    };
    function runPar() {
      // Under another page nothing is read (each hidden player stops the TV's page for seconds): start() goes on with it.
      if (destroyed || Lampa.Activity.active().activity !== _this.activity) return; if (cancelAnime || rowBusy || Lampa.Player.opened()) return queuePar();
      while (pendingPar.length && parQuality(pendingPar[0])) pendingPar.shift();
      if (destroyed || closeFrame || activeEp || !pendingPar.length) return;
      var ep = activeEp = pendingPar.shift();
      cancelProbe = readParLevels(ep, function () {
        activeEp = cancelProbe = null;
        ep.checked = true;
        queuePar();
        if (destroyed) return;
        var state = avail.parlorate;
        if (state && state.list) {
          var best = 0;
          state.list.forEach(function (v) { best = Math.max(best, qualityRank(parVoiceQuality(v))); });
          state.quality = best ? best + 'p' : '';
          refreshMenu(PARLORATE);
        }
        if (source === PARLORATE) {
          paintPar();
          _this.buildFilter();
        }
        if (updateVoices) updateVoices();
      });
    }
    function paintPar() {
      var voice = voices[voiceIndex];
      if (!voice || !voice.episodes) return;
      scroll.render().find('.cs-anitube__quality').each(function (i) {
        var ep = voice.episodes[i];
        if (ep) $(this).text(parQuality(ep) || (ep.checked ? '—' : ''));
      });
    }

    function remember() {
      var all = Lampa.Storage.get(CHOICE_KEY, '{}') || {};
      saved = all[movie.id] = {source: source.name, title: titles[titleIndex] && String(titles[titleIndex].id), voice: voices[voiceIndex] && voices[voiceIndex].title,
        season: voices[voiceIndex] && voices[voiceIndex].season || movie.name && titles[titleIndex] && titles[titleIndex].season || undefined};
      if (!allMode) saved.one = true;
      if (byHand) saved.kodik = true;
      Lampa.Storage.set(CHOICE_KEY, all);
    }

    // The landscape covers the screen until the list (or a message) is ready; a quick answer goes without it.
    var scene = null, sceneTimer = 0;
    function showScene() {
      sceneTimer = setTimeout(function () {
        if (destroyed || Lampa.Activity.active().activity !== _this.activity) return;
        scene = scenery(movie.name || movie.title || '');
        $('body').append(scene);
        setTimeout(function () { if (scene) scene.addClass('cs-sc--on'); }, 30);
      }, 150);
    }
    function hideScene() {
      clearTimeout(sceneTimer);
      if (!scene) return;
      var old = scene; scene = null;
      old.removeClass('cs-sc--on');
      setTimeout(function () { old.remove(); }, 500);
    }

    this.create = function () {
      this.activity.loader(true);
      showScene();
      filter.onBack = function () { _this.start(); };
      filter.onSearch = function (value) { _this.look(source, value); };
      filter.onSelect = function (type, a, b) {
        if (type === 'sort' && a.source === 'all') { allMode = true; remember(); _this.buildFilter(); }
        else if (type === 'sort') {
          // Another site: the season on the screen stays.
          begun = movie.name && titles.length && season() > 1 ? season() : 0; saved = begun ? {season: begun} : {};
          allMode = false; byHand = false; _this.look(SOURCES.filter(function (s) { return s.name === a.source; })[0] || source); }
        if (type === 'filter') {
          byHand = false;
          if (a.stype === 'title') { begun = 0; titleIndex = b.index; titles.auto = false; voiceIndex = 0; saved.voice = ''; _this.loadVoices(); }
          if (a.stype === 'voice') { voiceIndex = b.index; remember(); _this.draw(); }
          // Another season keeps the voice-over when that season has it.
          if (a.stype === 'season') {
            var keep = voices[voiceIndex] && voices[voiceIndex].title, pick = -1;
            voices.forEach(function (v, i) { if (v.season === b.season && (pick < 0 || v.title === keep && voices[pick].title !== keep)) pick = i; });
            if (pick >= 0) { voiceIndex = pick; remember(); _this.draw(); }
          }
        }
        setTimeout(function () { if ($('body').hasClass('selectbox--open')) Lampa.Select.close(); }, 10);
      };
      filter.render().find('.filter--sort span').text('Джерело');
      // The head row shows values: the chosen source, season and voice-over big, their names small above;
      // the rest of the filter (another title) is behind "⋯".
      filter.render().addClass('cs-head').find('.filter--filter span').text('⋯');
      filter.render().on('hover:focus.lgscan hover:enter.lgscan', '.selector', function () {
        if(scanOthers)scanOthers();
      });
      files.appendHead(filter.render());
      files.appendFiles(scroll.render());
      this.buildFilter();
      wakeHelper(movie, function (up) {
        if (up) _this.begin(); else _this.empty('Не вдалося запустити помічника. Відкрийте «Наш браузер», потім поверніться сюди.');
      }, function () { return destroyed || Lampa.Activity.active().activity !== _this.activity; });
      return this.render();
    };

    // The site chosen for this card before, or else the first site where the title surely is. Results
    // that do not match the card are offered only for the viewer's own search: on a card of a film that
    // is not anime they would be other titles altogether.
    // Every site is checked in turn, in the background too once one is shown: whether the title is there,
    // how many voice-overs and the best quality of the first one. "Джерело" lists it under each site.
    this.begin = function () {
      var chosen = SOURCES.filter(function (s) { return s.name === saved.source; })[0];
      var order = chosen ? [chosen].concat(SOURCES.filter(function (s) { return s !== chosen; })) : SOURCES;
      // Up to four sites at a time. The site shown is still the first in this order that has the title: it
      // waits for those before it. found[i]: undefined — not answered yet, null — no title, else its titles.
      var late = false, lateTimer;
      alone = alone && !!chosen;
      // AnimeLib is read beside the chosen site: its 4K picture goes with a Ukrainian voice (mixSoon).
      var genreIds = movie.genre_ids || (movie.genres || []).map(function (g) { return g.id; });
      var first = alone && canMix && !chosen.russian && genreIds.indexOf(16) >= 0 && /^(ja|zh|ko)$/.test(movie.original_language || '') ? 2 : 1;
      if (first > 1) order = [chosen, ANIMELIB].concat(order.filter(function (s) { return s !== chosen && s !== ANIMELIB; }));
      var expanded=false, shown = false, found = [], next = 0, left = order.length, WORKERS = movie.csUhdPick ? 1 : alone ? first : 3;
      function show() {
        if (shown || destroyed || manualSearch) return;
        var pick = openingSite(found, order.length, late || !!chosen, late);
        if (!lateTimer && (pick.wait || pick.at === undefined && found.some(Boolean))) lateTimer = setTimeout(function () { late = true; show(); }, chosen ? 15000 : 6000);
        if (pick.at === undefined) return;
        shown = true; shownAt = Date.now(); clearTimeout(lateTimer);
        source = order[pick.at];
        _this.useTitles(found[pick.at].titles, found[pick.at].index);
      }
      // The earliest season a site has: its voice-overs carry theirs, or the title does.
      function earliest(title) {
        var list = (title.probedVoices || []).map(function (v) { return v.season; }).filter(function (n) { return n > 0; });
        // The season watched in a torrent is as good as the first one.
        if (begun && (list.indexOf(begun) >= 0 || !list.length && title.season === begun)) return 1;
        return list.length ? Math.min.apply(Math, list) : title.season || 1;
      }
      function finished() {
        if (--left || destroyed) return;
        log('availability ' + SOURCES.map(function (s) { return s.name + ':' + availText(s); }).join(', '));
        if (shown || manualSearch) return;
        source = order[0];
        _this.buildFilter();
        _this.empty('Немає «' + name + '» ні на ' + SOURCES.map(function (s) { return s.title; }).join(', ') + '.');
      }
      function worker() {
        if (destroyed || next >= order.length) return;
        if(closeFrame || Lampa.Player.opened() || (shown && Date.now()-parLastKey<800) || document.hidden){
          setTimeout(worker,1000);return;
        }
        // A catalog entry already names its site. Wait until the viewer visits
        // the filters before querying other sites. A failed first site never blocks fallback.
        if ((movie.csUhdPick || alone) && chosen && shown && next===first && !expanded) {
          if (scanOthers) return;
          scanOthers=function(){ clearTimeout(scanTimer); expanded=true; scanOthers=null; if (alone) { alone=false; _this.buildFilter(); worker(); worker(); } worker(); };
          if (!alone) scanTimer=setTimeout(function(){ if(!destroyed && scanOthers)scanOthers(); },6000);
          return;
        }
        var i = next++, src = order[i];
        function settled(state) {
          if (!found[i]) found[i] = null;
          show();
          avail[src.name] = state;
          upgrade();
          if (i===0 && state.state!=='yes'){ expanded=true; if (alone && !destroyed) { alone=false; setTimeout(function () { worker(); worker(); }); } }
          if (src === PARLORATE && source === PARLORATE && state.list) queueAllPar(state.list);
          if (!destroyed) {
            if ($('body').hasClass('selectbox--open')) refreshMenu(src);
            if (!refreshTimer) refreshTimer=setTimeout(function paintFilter(){
              refreshTimer=null;
              if(destroyed)return;
              if(Date.now()-parLastKey<650 || Lampa.Player.opened()){
                refreshTimer=setTimeout(paintFilter,800);
                return;
              }
              _this.buildFilter();
            },350);
          }
          finished();
          worker();
        }
        avail[src.name] = {state: 'wait'};
        _this.collect(src, null, function (all, sure, failed) {
          if (!sure.length) return settled({state: failed ? 'error' : 'no', error: failed});
          var sorted = sortTitles(sure);
          if (src === chosen || begun) wantedFirst(sorted, saved);
          (function candidate(k) {
            probe(src, sorted[k], sure, function () {
              found[i] = {titles: sure, index: sure.indexOf(sorted[k]), season: movie.name ? earliest(sorted[k]) : 1, russian: !!src.russian,
                kodik: (sorted[k].probedVoices || []).length > 0 && sorted[k].probedVoices.every(function (v) { return v.kodik; })};
              show();
            }, function (state) {
              if (state.state === 'yes') return settled(state);
              if (!destroyed && k + 1 < sorted.length) return candidate(k + 1);
              settled(state);
            });
          }(0));
        });
      }
      for (var w = 0; w < WORKERS; w++) worker();
    };
    // The open "Джерело" menu is drawn once: the row of a site just checked gets its result in place.
    function refreshMenu(src) {
      if (!$('body').hasClass('selectbox--open')) return;
      $('.selectbox-item').each(function () {
        var row = $(this), title = row.find('.selectbox-item__title');
        if ($.trim(title.text()) !== src.title) return;
        if (!row.find('.selectbox-item__subtitle').length) return;
        row.find('.selectbox-item__subtitle').text(availText(src));
        if (!src.russian && avail[src.name].state === 'yes' && !title.find('span').length) title.append(UA_FLAG);
      });
    }
    function distinct(list) { var seen = {}, n = 0; list.forEach(function (v) { if (!seen[v.title]) { seen[v.title] = true; n++; } }); return n; }
    // The first title (season order, as useTitles), its voice-overs and the first one's best quality.
    function sortTitles(list) {
      return list.slice().sort(function (a, b) { return a.season - b.season || (b.exact || 0) - (a.exact || 0) || a.order - b.order; });
    }
    function probe(src, first, sure, ready, done) {
      src.voices(first, function (error, list) {
        if (list) list = list.filter(function (v) { return v.episodes ? v.episodes.length : !!v.load; });
        if (error || !list || !list.length) return done({state: error === OTHER_SHOW ? 'no' : error ? 'error' : 'none', error: error});
        // The seasons the site has: those its voice-overs carry (all seasons under one title) or those of
        // its titles (a title per season).
        var seasons = [];
        list.forEach(function (v) { if (v.season && seasons.indexOf(v.season) < 0) seasons.push(v.season); });
        // One season in the player: a page per season ("Сімпсони" on UASerials). Several: the whole show is there, and another page is another show's.
        var own = seasons.length;
        sure.forEach(function (t) { if (own > 1 || own && !(t.season > 1) || own && movie.number_of_seasons < t.season) return; if (seasons.indexOf(t.season || 1) < 0) seasons.push(t.season || 1); });
        function yes(quality) { return {state: 'yes', voices: distinct(list), quality: quality, seasons: movie.name ? seasons : [], titles: sure, first: first, list: list}; }
        // A voice-over whose episode will not play here (UAFlix's ASHDI-only season) says nothing of the
        // quality: up to three are tried.
        // When every voice-over tried fails to give a stream (MOON's page refused, no player on the page),
        // the site does not play now: it is shown as such and its voice-overs are not offered.
        var hasEpisodes = false, tried = 0, failed = 0, lastError = '';
        (function voice(k) {
          if (k >= list.length || hasEpisodes && k >= 3) {
            if (hasEpisodes && tried && failed === tried) return done({state: 'error', error: 'не грає (' + lastError + ')'});
            return done(hasEpisodes ? yes('') : {state: 'none'});
          }
          function episodes(ready) { if (list[k].episodes) return ready(null, list[k].episodes); list[k].load(ready); }
          episodes(function (error, eps) {
            if (error || !eps || !eps.length) { list.splice(k, 1); return voice(k); }
            list[k].episodes = eps;
            if (!hasEpisodes) {
              hasEpisodes = true;
              first.probedVoices = list.slice();
              ready();
            }
            // The source's best: a voice-over with a better player (YummyAni's Aksor, 1080p) is probed first.
            var better = list.filter(function (v) { return v.episodes && v.episodes[0] && (v.episodes[0].aksor || v.episodes[0].own); })[0];
            qualityOf(src, better ? better.episodes[0] : eps[0], function (label, error) {
              tried++;
              if (error) { failed++; lastError = String(error).slice(0, 40); }
              if (!label) return voice(k + 1);
              if(src===ANIMELIB)list[k].quality=label;
              else if(src!==PARLORATE&&!better){list[k].quality=label;list[k].asked=true;}
              if(label==='4K' && !better)rememberUHD(movie,list[k].title,src,first.id);
              done(yes(label));
            });
          });
        }(0));
      });
    }
    // "сезон 1", "сезони 1–5", "сезони 1–3, 5".
    function seasonsText(list) {
      var s = list.slice().sort(function (a, b) { return a - b; }), parts = [];
      for (var i = 0; i < s.length; i++) {
        var j = i;
        while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
        parts.push(j > i ? s[i] + '–' + s[j] : String(s[i]));
        i = j;
      }
      return (s.length === 1 ? 'сезон ' : 'сезони ') + parts.join(', ');
    }
    function availText(s) {
      var a = avail[s.name];
      if (!a || a.state === 'wait') return '… перевіряю';
      if (a.state === 'no') return '— немає';
      if (a.state === 'none') return '— є, але без плеєра для ТВ';
      if (a.state === 'error') return '⚠ ' + (a.error || 'помилка');
      return '✓ ' + [a.quality || 'якість невідома', a.seasons && a.seasons.length ? seasonsText(a.seasons) : '',
        a.voices + (a.voices === 1 ? ' озвучка' : a.voices < 5 ? ' озвучки' : ' озвучок')].filter(Boolean).join(' · ');
    }

    // A site's results for the card's names (local first: the sites name titles in Ukrainian), or for
    // the viewer's own query; done(all, sure), sure = those matching the card.
    this.collect = function (src, query, done) {
      var pick=movie.csUhdPick;
      if (!query && src===ANIMELIB && pick && pick.source===src.name && /^\d+--[a-z0-9-]+$/.test(pick.title)) {
        var direct={title:name,id:pick.title,season:1,order:0,exact:true};
        return done([direct],[direct]);
      }
      cardNames(movie, function (n) {
        // A film started by the phone brings no number of seasons: it is known with the names.
        catalogue = catalogue || (n.seasons || []).reduce(function (a, s) { return Math.max(a, s.number); }, 0);
        var queries = (query ? [query] : src.queries(n)).filter(function (q, i, all) { return q && all.indexOf(q) === i; });
        var seen = {}, all = [], failed = '', checkedOriginals = false;
        (function next(i) {
          if (i >= queries.length) {
            if (!query && !checkedOriginals) {
              checkedOriginals = true;
              return readAliases(src, all, movie, n.all, function () { next(i); });
            }
            log(src.name + ' "' + queries.join('" "') + '": ' + all.length + ' results' + (failed ? ', ' + failed : ''));
            all.forEach(function (t, i) {
              t.order = i;
              // The viewer's own search is not second-guessed.
              t.showYear = !query && movie.name ? parseInt(movie.first_air_date, 10) || 0 : 0;
              // Named so itself, then by another name only; of the very year first.
              function own(l) { return l.some(function (r) { return r && n.all.some(function (x) { return plain(r) === plain(x); }); }); }
              t.exact = own([t.title]) ? 4 : own([t.original].concat(t.alt || [])) ? 2 : 0;
              if (t.exact && t.year && t.year === parseInt(movie.release_date || movie.first_air_date, 10)) t.exact++;
            });
            return done(all, query ? [] : all.filter(function (t) { return matches(t, movie, n.all); }), failed);
          }
          src.search(queries[i], function (error, list) {
            if (error) failed = error;
            (list || []).forEach(function (t) { if (!seen[t.id]) { seen[t.id] = t; all.push(t); } else if (t.rest && !seen[t.id].rest) seen[t.id].rest = t.rest; });
            next(i + 1);
          });
        }(0));
      });
    };

    this.look = function (src, query) {
      manualSearch = true;
      source = src;
      this.reset();
      this.buildFilter();
      this.activity.loader(true);
      this.collect(src, query, function (all, sure, failed) {
        if (destroyed || source !== src) return;
        if (sure.length) return _this.useTitles(sure);
        if (query && all.length === 1) return _this.useTitles(all, 0);
        if (query && all.length) return _this.similars(all);
        _this.empty(failed ? src.title + ': ' + failed : 'На ' + src.title + ' немає «' + (query || name) + '». Спробуйте інше джерело.');
      });
    };

    this.useTitles = function (list, index) {
      // Seasons in order; within one, the title named exactly like the card before spin-offs.
      titles = sortTitles(list);
      // A picked result stays picked; otherwise the one chosen before for this card, or the first season.
      titleIndex = index === undefined ? 0 : titles.indexOf(list[index]);
      if (index === undefined) {
        // Only the season is known (the phone asks for it): the first title of that season.
        if (!saved.title && saved.season > 1) titles.some(function (t, n) { return (t.season || 1) === saved.season && ((titleIndex = n), true); });
        titles.forEach(function (t, n) { if (String(t.id) === saved.title) titleIndex = n; });
      }
      log(source.name + ' title ' + titles[titleIndex].title);
      titles.forEach(function (t) { t.dead = false; });
      titles.auto = index === undefined;
      this.loadVoices();
    };

    // No sure match: the site's results to pick from, like online_mod's "similars".
    this.similars = function (list) {
      this.reset();
      scroll.append($('<div class="cs-anitube-note">Знайдено на ' + source.title + ' — оберіть:</div>'));
      list.forEach(function (t, index) {
        var item = Lampa.Template.get('cs_anitube_folder', {title: t.title, year: t.year || '', info: t.original && t.original !== t.title ? t.original : ''});
        item.on('hover:enter', function () { _this.useTitles(list, index); });
        item.on('hover:focus', function (ev) { last = ev.target; scroll.update($(ev.target), true); if(source===ANIMELIB)scheduleRows(); });
        scroll.append(item);
      });
      this.loading(false);
    };

    this.loadVoices = function () {
      this.reset();
      this.activity.loader(true);
      var title = titles[titleIndex], requested = source;
      function loaded(error, list) {
        if (destroyed || requested !== source || title !== titles[titleIndex]) return;
        // The page picked by itself is dead (Eneyida: a film of "Клинок" came before the series): the next one
        // of the same season is opened, as the check of the sites does. A page the viewer chose stays.
        if (titles.auto && (error || !list || !list.length)) {
          title.dead = true;
          for (var k = 0; k < titles.length; k++) if (!titles[k].dead && titles[k].season === title.season) {
            titleIndex = k;
            log(source.name + ' next title ' + titles[k].title);
            return _this.loadVoices();
          }
        }
        voices = list || [];
        voiceIndex = 0;
        var found = false;
        voices.forEach(function (v, n) {
          if (found || (source===ANIMELIB && saved.team ? v.team!==saved.team : v.title!==saved.voice)) return;
          voiceIndex = n;
          found = !saved.season || !v.season || v.season === saved.season;
        });
        if (!saved.voice) {
          voiceIndex = firstVoice(voices);
          if (begun) { var those = voices.filter(function (v) { return v.season === begun; }); if (those.length) voiceIndex = voices.indexOf(those[firstVoice(those)]); }
        }
        // The chosen site did not answer and another opened: the season watched, with another voice-over.
        else if (!found && saved.season && voices[voiceIndex] && voices[voiceIndex].title !== saved.voice) voices.some(function (v, n) { if (v.season === saved.season) { voiceIndex = n; return true; } });
        _this.buildFilter();
        if (error) return _this.empty(source.title + ': ' + error);
        if (!voices.length) return _this.empty('Тут немає плеєра, який грає на цьому ТВ');
        // A site that is down for an evening does not change the viewer's choice; an episode started here does (play).
        if (!saved.voice || found || voices[voiceIndex].title === saved.voice) remember();
        _this.draw();
      }
      if (title.probedVoices) loaded(null, title.probedVoices);
      else source.voices(title, loaded);
    };

    function siteQuality() {
      var v = voices[voiceIndex], a = avail[source.name];
      return source !== ANIMELIB && v && v.quality || a && a.quality || '';
    }
    this.buildFilter = function () {
      // Sites that have the title first, then those still being checked, then the rest; otherwise in
      // SOURCES order.
      var rank = {yes: 0, wait: 1, none: 2, error: 3, no: 4};
      function rankOf(s) { var a = avail[s.name]; return a ? rank[a.state] : 1; }
      // Among those that have it, the better quality first; an unknown one (ASHDI, MP4: often 1080p) above 720p; Kodik alone last.
      function height(s) { var a = avail[s.name]; return !a || a.state !== 'yes' ? 0 : a.list.every(function (v) { return v.kodik; }) ? 1 : qualityRank(a.quality) || 900; }
      var listed = SOURCES.map(function (s, i) { return {s: s, i: i}; }).sort(function (a, b) { return rankOf(a.s) - rankOf(b.s) || height(b.s) - height(a.s) || a.i - b.i; });
      // A Ukrainian flag by the sites that have the title in Ukrainian (all but the Russian ones). Lampa puts
      // the title into its template as HTML; a drawn box, since colour emoji are not to be relied on here.
      filter.set('sort', [{title: 'Усі джерела', subtitle: 'сезон і озвучка — з усіх сайтів одразу', source: 'all', selected: allMode}].concat(listed.map(function (x) {
        var flag = !x.s.russian && rankOf(x.s) === 0 ? UA_FLAG : '';
        return {title: x.s.title + flag, subtitle: availText(x.s), source: x.s.name, selected: !allMode && x.s === source};
      })));
      // How many sites have answered, while they are being asked.
      var answered = SOURCES.filter(function (s) { return avail[s.name] && avail[s.name].state !== 'wait'; }).length;
      filter.render().find('.filter--sort span').text('Джерело' + (answered && answered < SOURCES.length && !alone ? ' · ' + answered + ' із ' + SOURCES.length : ''));
      // The chosen voice-over's own quality: one site may hold 720p and 4K ones (AnimeON, 10GU).
      var own = siteQuality();
      filter.chosen('sort', [allMode ? 'Усі' : source === PARLORATE ? $.trim(shortSite(source) + ' ' + parVoiceQuality(voices[voiceIndex])) : source.title + (own ? ' · ' + own : '')]);
      function group(title, stype, list, current) {
        return {title: title, subtitle: list[current] ? list[current].title : '', stype: stype,
          items: list.map(function (x, i) { return {title: x.title, selected: i === current, index: i}; })};
      }
      var select = [], seasons = voiceSeasons(), now = voices[voiceIndex];
      if (titles.length) select.push(group('Тайтл на ' + source.title, 'title', titles, titleIndex));
      // A site with all seasons under one title (UAFlix, Eneyida): the season first, then the voice-overs
      // of that season.
      if (seasons.length) {
        select.push({title: 'Сезон', subtitle: now ? 'Сезон ' + now.season : '', stype: 'season',
          items: seasons.map(function (s) { return {title: 'Сезон ' + s, selected: now && now.season === s, season: s}; })});
      }
      if (voices.length) {
        var mine = [];
        voices.forEach(function (v, i) { if (!seasons.length || !now || v.season === now.season) mine.push({title: v.title, selected: i === voiceIndex, index: i}); });
        select.push({title: 'Озвучка', subtitle: now ? now.title : '', stype: 'voice', items: mine});
      }
      filter.set('filter', select);
      var chosen = [];
      if (now && seasons.length) chosen.push('Сезон ' + now.season);
      if (now) chosen.push('Озвучка: ' + now.title);
      if (titles.length > 1) chosen.push(titles[titleIndex].title);
      filter.chosen('filter', chosen);
      this.headButtons(seasons, now);
    };

    // "Сезон" and "Озвучка" as their own buttons in the head row, next to "Джерело": what is chosen is
    // always in sight and one press away. Seasons are those the voice-overs carry (one title for all
    // seasons) or else the site's titles (a title per season: Mikai, AnimeON).
    function headButton(cls, label) {
      var b = filter.render().find('.' + cls);
      if (!b.length) {
        b = $('<div class="simple-button simple-button--filter selector ' + cls + '"><span>' + label + '</span><div></div></div>');
        filter.render().find('.filter--filter').before(b);
      }
      return b;
    }
    function titleLabel(t, i) {
      var same = titles.filter(function (x) { return (x.season || 1) === (t.season || 1); }).length;
      return same > 1 || !movie.name ? t.title : 'Сезон ' + (t.season || 1);
    }
    // The voice menu describes episode one. Never probe every episode on card open.
    var animeMenu = 0, animeTimer, cancelAnime;
    function stopAnimeMenu() {
      animeMenu++;
      if (cancelAnime) { cancelAnime(false); cancelAnime = null; }
      clearTimeout(animeTimer);
    }
    function checkAnimeRows(items) {
      var generation = animeMenu;
      var waiting = [];
      items.forEach(function (item, i) {
        var v = item.animeVoice;
        if (v && v.episodes && v.episodes[0] && !v.uhdChecked) waiting.push(i);
      });
      function next() {
        if (generation !== animeMenu || destroyed || !waiting.length) return;
        if (document.hidden || Lampa.Player.opened() || rowBusy || activeEp || Date.now() - parLastKey < 850) { animeTimer = setTimeout(next, 900); return; }
        var nodes = $('.selectbox-item'), pos = -1;
        if (!nodes.length) return;
        for (var n = 0; n < waiting.length; n++) {
          var node = nodes[waiting[n]];
          if (!node) continue;
          var rect = node.getBoundingClientRect();
          if (rect.bottom > 0 && rect.top < window.innerHeight) { pos = n; break; }
        }
        if(pos<0){animeTimer=setTimeout(next,1200);return;}
        var index = waiting.splice(pos, 1)[0], item = items[index], voice = item.animeVoice;
        var abort;
        cancelAnime = function (resume) {
          cancelAnime = null;
          if (abort) abort();
          if (resume) { waiting.unshift(index); animeTimer = setTimeout(next, 900); }
        };
        var stopped=false;
        abort=function(){stopped=true;};
        resolveLabel(voice.episodes[0],function(value){
          if(stopped)return;
          voice.quality=value;
          if(voice.episodes[0].kodik)voice.kodik=true;
          cancelAnime = null;
          voice.uhdChecked = true;
          if (destroyed || generation !== animeMenu) return;
          if (value==='4K' && avail.animelib) {
            avail.animelib.quality = '4K';
            if (source === ANIMELIB && voices[voiceIndex] === voice) {
              scroll.render().find('.cs-anitube__quality').first().text('4K');
              _this.buildFilter();
            }
          }
          if(value==='4K' && avail.animelib && avail.animelib.first && avail.animelib.first.probedVoices &&
            avail.animelib.first.probedVoices.indexOf(voice)>=0)rememberUHD(movie,voice.title,ANIMELIB,avail.animelib.first.id);
          item.subtitle = item.animeSubtitle();
          var el = nodes.eq(index);
          if ($.trim(el.find('.selectbox-item__title').text()) === plainTitle(item))
            el.find('.selectbox-item__subtitle').text(item.subtitle);
          if (waiting.length) animeTimer = setTimeout(next, 220);
        });
      }
      if (waiting.length) animeTimer = setTimeout(next, 900);
    }
    function pick(title, items, done) {
      stopAnimeMenu();
      var was = Lampa.Controller.enabled().name;
      Lampa.Select.show({title: title, items: items,
        onSelect: function (a) { stopAnimeMenu(); Lampa.Controller.toggle(was); done(a); },
        onBack: function () { stopAnimeMenu(); Lampa.Controller.toggle(was); }});
      checkAnimeRows(items);
    }
    // All sites' voice-overs of season S: [{src, title, voice}], best first (Ukrainian, then quality, then
    // the SOURCES order; subtitles last; what only Kodik has after all). Sites with a title per season load that title's
    // voice-overs once. limit: how long they are waited for; 0 — only what is known, at once.
    function allSeasons() {
      var out = [];
      SOURCES.forEach(function (s) { var a = avail[s.name]; if (a && a.state === 'yes') (a.seasons.length ? a.seasons : [1]).forEach(function (n) { if (out.indexOf(n) < 0) out.push(n); }); });
      return out.sort(function (a, b) { return a - b; });
    }
    // The sites may take up to 12 s: by then the viewer may be in a film, on another page, or have asked for something else.
    var asked = 0;
    function collect(S, done, quiet) {
      var mine = ++asked, play = currentPlay, here = _this.inActivity();
      gather(S, function (entries) {
        if (mine !== asked || play !== currentPlay || destroyed || Lampa.Player.opened()) return;
        if (!quiet && (Lampa.Activity.active().activity !== _this.activity || here && !_this.inActivity())) return;
        done(entries);
      });
    }
    function gather(S, done, limit) {
      var out = [], left = 1, over = false;
      function finish() {
        if (over || --left) return;
        over = true; clearTimeout(timer);
        out.sort(function (a, b) {
          return (ruVoice(a) ? 1 : 0) - (ruVoice(b) ? 1 : 0) || (a.voice.subs ? 1 : 0) - (b.voice.subs ? 1 : 0) ||
            (qualityRank(avail[b.src.name].quality) || 900) - (qualityRank(avail[a.src.name].quality) || 900) || SOURCES.indexOf(a.src) - SOURCES.indexOf(b.src);
        });
        done(kodikLast(out));
      }
      var timer = limit === 0 ? 0 : setTimeout(function () { left = 1; finish(); }, limit || 12000);
      function add(src, title, list) {
        var seen = {};
        (list || []).forEach(function (v) {
          if (!(v.episodes ? v.episodes.length : v.load) || seen[v.title]) return;
          if (v.season && (v.season || 1) !== S) return;
          seen[v.title] = true; out.push({src: src, title: title, voice: v});
        });
      }
      SOURCES.forEach(function (src) {
        var a = avail[src.name];
        if (!a || a.state !== 'yes' || !a.titles) return;
        var t = movie.name ? sortTitles(a.titles).filter(function (x) { return (x.season || 1) === S; })[0] : a.first;
        // The page of a season may name it in its player too ("Сімпсони (Сезон 3)" on UASerials): the other seasons are on theirs.
        if (a.list.some(function (v) { return v.season === S; }) || (!t || t === a.first) && a.list.some(function (v) { return v.season; })) return add(src, a.first, a.list);
        if (!t) return;
        if (t === a.first) return add(src, t, a.list);
        if (t.probedVoices) return add(src, t, t.probedVoices);
        if (limit === 0) return;
        left++;
        src.voices(t, function (error, list) { if (!error && list) { t.probedVoices = list; add(src, t, list); } finish(); });
      });
      finish();
    }
    // One row per studio: the same voice-over of several sites, those on Kodik last in it, and such studios last of all.
    function studios(entries) {
      var rows = [], byKey = {};
      entries.forEach(function (e) {
        var k = voiceKey(e.voice.title), row = byKey[k], at = -1;
        // "HDRezka Studio" and "HDRezka Studio (укр)" of Datavex are two voice-overs.
        if (row && (e.src === DATAVEX || row.entries.some(function (x) { return x.src === DATAVEX; })) && !ruVoice(e) !== !row.entries.every(ruVoice)) row = byKey[k += ruVoice(e) ? '|ru' : '|uk'];
        if (!row) rows.push(row = byKey[k] = {title: e.voice.title, key: k, entries: []});
        row.entries.forEach(function (x, i) { if (x.src === e.src) at = i; });
        if (at < 0) row.entries.push(e);
        else if (row.entries[at].voice.kodik && !e.voice.kodik) row.entries[at] = e;
      });
      rows.forEach(function (row) { row.entries = kodikLast(row.entries); row.kodik = !!row.entries[0].voice.kodik; });
      return kodikLast(rows);
    }
    // A voice-over's own quality once read. Until then its site's one, but not 4K: on AnimeON and the like
    // that is one studio's picture, and the menu must not promise it for the others.
    function entryQuality(e) {
      if (e.src === PARLORATE) return parVoiceQuality(e.voice);
      if (e.src === ANIMELIB && animeLabel(e.voice, true)) return animeLabel(e.voice, true);
      if (e.voice.checking) return '…';
      if (e.voice.quality || e.voice.asked) return e.voice.quality || '';
      var q = avail[e.src.name].quality;
      return q === '4K' ? '…' : q;
    }
    // Picking a voice starts the site with the best checked quality. Kodik only when nothing else has it, whatever it
    // promises; a site shown "—" (no LG-compatible file) or whose stream did not open is after Kodik too.
    // Equal quality keeps the list order. "Сайт" still switches by hand.
    function entryRank(e) {
      var q = entryQuality(e);
      if (q === '—' || !q && e.voice.asked) return -1;
      return e.voice.kodik ? 0 : 1 + (q === '…' && e.src !== ANIMELIB ? 900 : qualityRank(q));
    }
    function bestEntry(row) {
      var best = row.entries[0], top = -9;
      row.entries.forEach(function (e) { var r = entryRank(e); if (r > top) { top = r; best = e; } });
      return best;
    }
    // The same studio's voice-over on another site, not from Kodik, with this episode (number) or with all of them; null if none is known.
    function better(entries, voice, number) {
      var key = voiceKey(voice.title), ru = ruVoice({src: source, voice: voice});
      if (key.replace('sub:', '').length < 2) return null;
      var list = entries.filter(function (e) {
        var eps = e.voice.episodes;
        if ((source === DATAVEX || e.src === DATAVEX) && ruVoice(e) !== ru) return false;
        return voiceKey(e.voice.title) === key && entryRank(e) > 0 && (!eps || !movie.name || (number === undefined ? eps.length >= (voice.episodes || []).length :
          eps.some(function (ep) { return +ep.number === +number && !ep.kodik; })));
      });
      return list.length ? bestEntry({entries: list}) : null;
    }
    // A remembered voice-over opens on Kodik at once and moves to a better site by itself, while the remote is untouched.
    function upgrade() {
      var voice = voices[voiceIndex];
      if (destroyed || closeFrame || !allMode || alone || byHand || manualSearch || phoneStart || leaving && leaving === currentPlay || !voice || !voice.kodik || parLastKey > shownAt || Lampa.Player.opened() ||
        Lampa.Activity.active().activity !== _this.activity || !_this.inActivity()) return;
      gather(season(), function (entries) { var e = better(entries, voice); if (e) useEntry(e); }, 0);
    }
    // Before an episode starts from Kodik the same voice-over is looked for on the other sites; those still being asked get
    // 6 s at most. Another studio is never taken instead. Nothing found, or it does not open: Kodik after all.
    function leaveKodik(index) {
      var voice = voices[voiceIndex], own = {src: source, title: titles[titleIndex], voice: voice}, number = movie.name ? voice.episodes[index].number : 0;
      var S = season(), mine = leaving = ++currentPlay, here = _this.inActivity(), until = Date.now() + 6000, told = false, mode = allMode;
      function start(e, anyway) {
        allMode = !anyway || mode;
        function back() { start(own, true); }
        phoneStart = {voice: e.voice.title, source: e.src.name, season: S, episode: number, anyway: anyway, back: anyway ? null : back, done: function (why) { if (why && !anyway) back(); }};
        useEntry(e);
      }
      function look(done, limit) {
        gather(S, function (entries) {
          if (mine === currentPlay && !destroyed && Lampa.Activity.active().activity === _this.activity && (!here || _this.inActivity())) done(better(entries, voice, number));
        }, limit);
      }
      (function wait() {
        if (scanOthers) scanOthers();
        var asking = Date.now() < until && SOURCES.some(function (s) { return !avail[s.name] || avail[s.name].state === 'wait'; });
        look(function (e) {
          if (e && (!asking || entryRank(e) > 1000)) return start(e);
          if (!asking) return look(function (e) { if (e) start(e); else _this.play(index, true); }, 4000);
          if (!told) { told = true; Lampa.Noty.show('Шукаю цю озвучку в кращій якості…'); }
          setTimeout(wait, 300);
        }, 0);
      }());
    }
    function useEntry(e) {
      source = e.src;
      saved = {source: e.src.name, title: String(e.title.id), voice: e.voice.title, season: e.voice.season};
      _this.useTitles(avail[e.src.name].titles);
    }
    // A site may cut the last season of the catalogue in two: "Тільки я візьму новий рівень" is one of 25 episodes there, 12 and 13 on the sites.
    // The film may begin before the site is looked through: its titles and voice-overs already tell the seasons.
    function cutAfter(S) {
      function next(x) { return x.season === S + 1; }
      return !!movie.name && catalogue > 0 && catalogue <= S && (((avail[source.name] || {}).seasons || []).indexOf(S + 1) >= 0 || titles.some(next) || voices.some(next));
    }
    // The longest voice-over of the season here; 0 while one of them has not told its episodes.
    function longest(S) {
      var n = 0;
      return voices.every(function (v) {
        if ((v.season || S) !== S) return true;
        (v.episodes || []).forEach(function (ep) { n = Math.max(n, +ep.number || 0); });
        return !!v.episodes;
      }) ? n : 0;
    }
    // The 13th of such a season is the first of the next one, in the same voice-over. A studio that is only behind the others has no such
    // episode yet: nothing is taken instead.
    function onward(want, voice) {
      var src = source, S = season(), play = currentPlay, until = Date.now() + 8000;
      function gone() { return destroyed || play !== currentPlay || phoneStart || source !== src; }
      function none(why) { if (destroyed || !gone()) want.done(destroyed ? 'voice' : why || 'episode'); }
      function take(e, left) {
        if (gone()) return none();
        var numbers = (e.voice.episodes || []).map(function (ep) { return +ep.number; }), number = numbers[0] > 1 ? +want.episode : left;
        if (numbers.indexOf(number) < 0) return none();
        phoneStart = {episode: number, voice: e.voice.title, source: src.name, season: S + 1, kodik: want.kodik, anyway: want.anyway, back: want.back, done: want.done};
        useEntry(e);
      }
      (function wait() {
        if (gone()) return none();
        var a = avail[src.name], waiting = voices.filter(function (v) { return (v.season || S) === S && !v.episodes && v.load; }), left = waiting.length;
        if ((!a || a.state === 'wait') && Date.now() < until) return setTimeout(wait, 300);
        if (!cutAfter(S)) return none();
        function known() {
          var last = longest(S);
          if (gone() || !last || +want.episode <= last) return none();
          gather(S + 1, function (entries) {
            var e = entries.filter(function (x) { return x.src === src && voiceKey(x.voice.title) === voiceKey(voice.title) && !x.voice.subs === !voice.subs; })[0];
            if (!e) return none('voice');
            if (e.voice.episodes) return take(e, +want.episode - last);
            e.voice.load(function (error, eps) { if (error || !eps || !eps.length) return none('voice'); e.voice.episodes = eps; take(e, +want.episode - last); });
          });
        }
        if (!left) return known();
        waiting.forEach(function (v) { v.load(function (error, eps) { if (!error && eps && eps.length) v.episodes = eps; if (!--left) known(); }); });
      }());
    }
    // The phone app (lampa2/phone.js) asks this screen what it has found and starts a chosen voice-over.
    // Nothing here runs for a card opened with the remote.
    var phoneStart = null;
    function phonePlay() {
      var want = phoneStart, voice = voices[voiceIndex];
      if (!want || !voice || !voice.episodes || !voice.episodes.length) return;
      phoneStart = null;
      if (want.voice && voice.title !== want.voice && !(voices.length === 1 && want.voice === source.title) || want.source && source.name !== want.source || want.season && movie.name && season() !== want.season) return want.done('voice');
      var at = movie.name ? -1 : 0;
      voice.episodes.forEach(function (ep, i) { if (movie.name && +ep.number === +want.episode) at = i; });
      // A season only the site has may be counted on from the one before it: its first episode is the 13th.
      if (at < 0 && +want.episode === 1 && catalogue > 0 && catalogue < season() && voice.episodes[0].number > 1) at = 0;
      if (at < 0) return onward(want, voice);
      want.done('');
      _this.play(at, want.anyway, want.back);
    }
    // Once: Lampa makes this page anew from the same object (back from five pages deep, after 6 hours of sleep), and the episode started by itself.
    var phone = object.csPhone;
    object.csPhone = null;
    if (phone) setTimeout(function () {
      if (destroyed) return;
      phone({
        alive: function () { return !destroyed; },
        progress: function () {
          var asked = alone ? SOURCES.filter(function (s) { return s.name === saved.source; }) : SOURCES;
          return {done: asked.filter(function (s) { return avail[s.name] && avail[s.name].state !== 'wait'; }).length, all: asked.length};
        },
        seasons: allSeasons,
        list: function (S, done) {
          gather(S, function (entries) {
            done(entries.map(function (e) {
              var site = avail[e.src.name].quality;
              // Read by a hidden player only while the menu is on the TV.
              if (e.src === PARLORATE && !e.voice.quality) site = e.voice.episodes && e.voice.episodes[0] && parQuality(e.voice.episodes[0]) || 'до 1080p';
              // AnimeLib tells the best of the whole title: of this voice-over it is a promise until its own files are read.
              var ep = e.src === ANIMELIB && !e.voice.kodik && (e.voice.episodes || [])[0], real = ep && labelCache[ep.id + '|' + ep.team];
              return {entry: e, title: e.voice.title, site: e.src.title, source: e.src.name, russian: !!ruVoice(e), subs: !!e.voice.subs, kodik: !!e.voice.kodik,
                quality: ep ? real && real.label !== '—' ? real.label : e.voice.quality ? 'до ' + e.voice.quality : '' : e.voice.quality || (e.voice.asked || site === '4K' ? '' : site || ''), checked: !!(e.voice.quality || e.voice.asked),
                episodes: (e.voice.episodes || []).map(function (ep) { return ep.number; })};
            }));
          });
        },
        quality: function (e, done) {
          if (!e.voice.episodes || !e.voice.episodes[0]) return done('');
          qualityOf(e.src, e.voice.episodes[0], function (label) { e.voice.asked = true; if (label) e.voice.quality = label; done(label || ''); });
        },
        now: function () { return {source: source.name, voice: voices[voiceIndex] && voices[voiceIndex].title || '', season: season()}; },
        // entry: one from list(); without it the voice-over remembered for this card is started, and only that one.
        // want.kodik: a site on Kodik was chosen by hand there; otherwise the same voice-over from another site comes first.
        start: function (entry, want) { if (!want) currentPlay++; phoneStart = want; if (!entry) return phonePlay(); byHand = !!want.kodik; useEntry(entry); }
      });
    }, 0);
    this.allButtons = function (sb, vb, now) {
      var S = now && now.season || (titles[titleIndex] ? titles[titleIndex].season || 1 : 1), list = allSeasons();
      sb.toggleClass('hide', !movie.name).find('div').text(String(S)).removeClass('hide');
      var q = source === PARLORATE ? parVoiceQuality(now) : now && source === ANIMELIB && animeLabel(now) || siteQuality();
      vb.removeClass('hide').find('div').text(now ? now.title : '').toggleClass('hide', !now);
      // "Сайт": where the chosen voice-over plays from; another site of the same voice-over is one press away.
      var wb = headButton('filter--cs-site', 'Сайт');
      wb.removeClass('hide').find('div').text(shortSite(source) + (q ? ' ' + q : '')).removeClass('hide');
      var key = voiceKey;
      // Reads the first episode's quality of the voice-overs on screen, one at a time. Kodik's and AniLibria's are known
      // without it, AnimeLib and Parlorate have checks of their own.
      where.check = checkEntries;
      function checkEntries(rows, paint) {
        var generation = animeMenu;
        (function next() {
          if (destroyed || generation !== animeMenu) return;
          if (document.hidden || Lampa.Player.opened() || Date.now() - parLastKey < 600) return setTimeout(next, 700);
          var nodes = $('.selectbox-item'), found;
          rows.forEach(function (row, i) {
            if (found || !nodes[i]) return;
            var rect = nodes[i].getBoundingClientRect();
            if (rect.bottom <= 0 || rect.top >= window.innerHeight) return;
            found = row.entries.filter(function (e) {
              return e.src !== ANIMELIB && e.src !== PARLORATE && !e.voice.asked && !e.voice.quality && e.voice.episodes && e.voice.episodes[0];
            })[0];
          });
          if (!found) return setTimeout(next, 900);
          found.voice.checking = true;
          qualityOf(found.src, found.voice.episodes[0], function (label) {
            found.voice.checking = false; found.voice.asked = true;
            if (label) found.voice.quality = label;
            if (destroyed || generation !== animeMenu) return;
            paint();
            setTimeout(next, 150);
          });
        }());
      }
      function where(e) {
        var qq = entryQuality(e);
        return shortSite(e.src) + (qq ? ' ' + qq : '') + (e.src === ANIMELIB ? animeWhy(e.voice) : '');
      }
      sb.off('hover:enter').on('hover:enter', function () {
        pick('Сезон', list.map(function (n) { return {title: 'Сезон ' + n, selected: n === S, season: n}; }), function (a) {
          collect(a.season, function (entries) {
            if (!entries.length) return Lampa.Noty.show('Сезон ' + a.season + ': озвучок не знайдено');
            var same = entries.filter(function (e) { return now && key(e.voice.title) === key(now.title); });
            byHand = false;
            useEntry(same.length ? bestEntry({entries: same}) : entries[0]);
          }, true);
        });
      });
      vb.off('hover:enter').on('hover:enter', function () {
        collect(S, function (entries) {
          if (!entries.length) return Lampa.Noty.show('Озвучок не знайдено');
          var rows = studios(entries);
          entries.forEach(function (e) { if (e.src === PARLORATE && e.voice.episodes) queuePar(e.voice.episodes[0], true); });
          updateVoices = function () {
            $('.selectbox-item').each(function () {
              var el = $(this), name = $.trim(el.find('.selectbox-item__title').text());
              rows.forEach(function (row) {
                if (name === spoken(row.title) + (row.entries.every(ruVoice) ? ' (рос.)' : ''))
                  el.find('.selectbox-item__subtitle').text(row.entries.map(where).join(' · '));
              });
            });
          };
          pick('Озвучка' + (movie.name ? ' · сезон ' + S : ''), rows.map(function (row) {
            var anime = row.entries.filter(function (e) { return e.src === ANIMELIB; })[0];
            function subtitle() { return row.entries.map(where).join(' · '); }
            return {title: spoken(row.title) + (row.entries.every(ruVoice) ? ' (рос.)' : UA_FLAG), subtitle: subtitle(), animeVoice: anime && anime.voice, animeSubtitle: subtitle, selected: isNow(row, now, key), row: row};
          }), function (a) {
            byHand = false;
            useEntry(bestEntry(a.row));
          });
          checkEntries(rows, updateVoices);
        });
      });
      this.siteButton(S, now, collect, key, studios, where);
    };
    // The language is told after the name: "Рус. Дублированный" is "Дублированный (рос.)".
    function spoken(title) {
      var t = String(title).replace(/^(?:рус|укр)\.\s+(?=\S)/i, '');
      return t.charAt(0).toUpperCase() + t.slice(1);
    }
    // The row of the voice-over that is on: by the language too where a studio has two of them.
    function isNow(row, now, key) {
      return !!now && row.key.replace(/\|(?:ru|uk)$/, '') === key(now.title) && (row.key.slice(-3) === '|ru' ? ruVoice({src: source, voice: now}) :
        row.key.slice(-3) === '|uk' ? !ruVoice({src: source, voice: now}) : source !== DATAVEX || !ruVoice({src: source, voice: now}) === !row.entries.every(ruVoice));
    }
    this.siteButton = function (S, now, collect, key, studios, where) {
      filter.render().find('.filter--cs-site').off('hover:enter').on('hover:enter', function () {
        collect(S, function (entries) {
          var row = studios(entries).filter(function (r) { return isNow(r, now, key); })[0];
          if (!row) return Lampa.Noty.show('Цієї озвучки на інших сайтах немає');
          pick((now ? now.title : 'Озвучка') + ' — сайт', row.entries.map(function (e) {
            function subtitle() { return where(e).replace(shortSite(e.src), '').trim() || 'якість невідома'; }
            return {title: e.src.title, subtitle: subtitle(), animeVoice: e.src === ANIMELIB ? e.voice : null,
              animeSubtitle: subtitle, selected: e.src === source, entry: e};
          }), function (b) { byHand = !!b.entry.voice.kodik; useEntry(b.entry); });
          where.check(row.entries.map(function (e) { return {entries: [e]}; }), function () {
            $('.selectbox-item').each(function (i) {
              if (row.entries[i] && row.entries[i].src !== ANIMELIB) $(this).find('.selectbox-item__subtitle').text(where(row.entries[i]).replace(shortSite(row.entries[i].src), '').trim() || 'якість невідома');
            });
          });
        });
      });
    };
    this.headButtons = function (seasons, now) {
      var sb = headButton('filter--cs-season', 'Сезон'), vb = headButton('filter--cs-voice', 'Озвучка');
      if (allMode) return this.allButtons(sb, vb, now);
      filter.render().find('.filter--cs-site').addClass('hide');
      var seasonItems = seasons.length ? seasons.map(function (s) { return {title: 'Сезон ' + s, selected: now && now.season === s, season: s}; })
        : titles.map(function (t, i) { return {title: titleLabel(t, i), subtitle: titleLabel(t, i) !== t.title ? t.title : '', selected: i === titleIndex, index: i}; });
      var seasonNow = seasons.length ? (now ? 'Сезон ' + now.season : '') : titles[titleIndex] ? titleLabel(titles[titleIndex], titleIndex) : '';
      sb.toggleClass('hide', seasonItems.length < 2 && !movie.name).find('div').text(seasonNow.replace(/^Сезон /, '')).toggleClass('hide', !seasonNow);
      var voiceItems = [];
      voices.forEach(function (v, i) { if (!seasons.length || !now || v.season === now.season) voiceItems.push({title: v.title + (ruVoice({src: source, voice: v}) ? '' : UA_FLAG), selected: i === voiceIndex, index: i}); });
      vb.toggleClass('hide', !voices.length).find('div').text(now ? now.title : '').toggleClass('hide', !now);
      sb.off('hover:enter').on('hover:enter', function () {
        pick('Сезон', seasonItems, function (a) {
          filter.onSelect('filter', {stype: seasons.length ? 'season' : 'title'}, a);
        });
      });
      vb.off('hover:enter').on('hover:enter', function () {
        if (source === ANIMELIB) voiceItems.forEach(function (item) {
          var v = voices[item.index];
          item.animeVoice = v;
          item.animeSubtitle = function () { return animeLabel(v, true) + animeWhy(v); };
          item.subtitle = item.animeSubtitle();
        });
        else voiceItems.forEach(function (item) { item.subtitle = voiceQuality(voices[item.index]); });
        if (source === PARLORATE) updateVoices = function () { paintVoices(voiceItems); };
        pick('Озвучка', voiceItems, function (a) { filter.onSelect('filter', {stype: 'voice'}, a); });
        if (source !== ANIMELIB && source !== PARLORATE) { paintVoices(voiceItems); checkVoices(voiceItems); }
      });
    };

    // The quality of every voice-over in the menu of one site, before it is chosen: known ones at once, the
    // rest read one by one while the menu is open.
    function plainTitle(item) { return item.title.replace(UA_FLAG, ''); }
    function voiceQuality(v) {
      return source === PARLORATE ? parVoiceQuality(v) || 'якість невідома' : v.quality ? v.quality : v.asked ? 'якість невідома' : 'перевіряю';
    }
    function paintVoices(items) {
      var nodes = $('.selectbox-item');
      var known = items.filter(function (item) { var v = voices[item.index]; return v && (v.quality || v.asked); }).length;
      $('.selectbox__title').text('Озвучка' + (known < items.length ? ' · перевірено ' + known + ' із ' + items.length : ''));
      items.forEach(function (item, i) {
        var el = nodes.eq(i);
        if ($.trim(el.find('.selectbox-item__title').text()) === plainTitle(item)) el.find('.selectbox-item__subtitle').text(voiceQuality(voices[item.index]));
      });
    }
    function checkVoices(items) {
      var generation = animeMenu, from = source, list = voices, i = 0;
      (function next() {
        if (destroyed || generation !== animeMenu || source !== from || voices !== list) return;
        while (i < items.length && (list[items[i].index].quality || list[items[i].index].asked)) i++;
        if (i >= items.length) return;
        var v = list[items[i].index];
        // Kodik gives a voice-over's episodes only when asked.
        if (!v.episodes && v.load) return v.load(function (error, eps) {
          if (!error && !v.episodes) v.episodes = eps;
          if (error) v.asked = true;
          next();
        });
        if (!v.episodes || !v.episodes.length) { v.asked = true; return next(); }
        qualityOf(from, v.episodes[0], function (label) {
          v.quality = label || ''; v.asked = true;
          if (!destroyed && generation === animeMenu && voices === list) paintVoices(items);
          setTimeout(next, 150);
        });
      }());
    }

    // TMDB season of the chosen title, for episode stills and names like online plugins.
    // UAFlix and Eneyida keep all seasons under one title: the voice-over carries its season.
    // The seasons the voice-overs carry (UAFlix, Eneyida), in order; none for sites with a title per season.
    function voiceSeasons() {
      var out = [];
      voices.forEach(function (v) { if (v.season && out.indexOf(v.season) < 0) out.push(v.season); });
      return out.sort(function (a, b) { return a - b; });
    }
    function label(voice) { return (voice.season && voiceSeasons().length ? 'Сезон ' + voice.season + ' · ' : '') + voice.title; }
    function season() {
      if (voices[voiceIndex] && voices[voiceIndex].season) return voices[voiceIndex].season;
      return titles[titleIndex] ? titles[titleIndex].season || 1 : 1;
    }
    function episodesInfo(done) {
      var s = season();
      if (ownCard && ownInfo === undefined) return ownReady.push(function () { episodesInfo(done); });
      var id = ownCard ? ownInfo && ownInfo.exact && movie.name && ownInfo.id : movie.id;
      if (!movie.name||!id)return done([]);
      if (tmdb[s]) return done(tmdb[s]);
      var url = Lampa.TMDB.api('tv/' + id + '/season/' + s + '?api_key=' + Lampa.TMDB.key() + '&language=uk');
      new Lampa.Reguest().silent(url, function (json) { tmdb[s] = (json && json.episodes) || []; done(tmdb[s]); },
        function () { tmdb[s] = []; done([]); });
    }
    function hash(number) {
      var s = season();
      return Lampa.Utils.hash([s, s > 10 ? ':' : '', number, movie.original_title || movie.original_name || movie.id || name].join(''));
    }

    // A film has one place, the same as in Lampa itself and with torrents: the sites number it 0 or 1, and with another site it began anew.
    function place(number) {
      var old = Lampa.Timeline.view(hash(number)), v = voices[voiceIndex];
      if (movie.name || !movie.original_title || !v || v.episodes.length !== 1) return old;
      var own = Lampa.Timeline.view(Lampa.Utils.hash(movie.original_title));
      if (old.percent && !own.percent) { own.percent = old.percent; own.time = old.time; own.duration = old.duration; }
      return own;
    }

    // The row a series is opened at: the episode it stopped at (also in a torrent), or the next one when that is over. A far row is
    // not worth it: all the rows before it are drawn first.
    function stoppedAt(list) {
      var row, n = -1, i;
      if (!movie.name || !list || list.length < 2) return 0;
      try { row = window.csAgain && window.csAgain.row(movie); } catch (e) {}
      if (row && row.episode && row.season === season()) for (i = 0; i < list.length; i++) if (+list[i].number === +row.episode) n = i;
      try {
        for (i = Math.min(list.length, 100) - 1; i >= 0 && n < 0; i--) if (place(list[i].number).percent > 0) n = i;
        if (n >= 0 && place(list[n].number).percent >= 95 && list[n + 1]) n++;
      } catch (e) {}
      return n > 0 && n < 100 ? n : 0;
    }

    this.draw = function () {
      this.reset();
      this.buildFilter();
      var voice = voices[voiceIndex];
      if (!voice.episodes) {
        this.activity.loader(true);
        return voice.load(function (error, list) {
          if (error) return _this.empty(source.title + ': ' + error);
          voice.episodes = list;
          if (voices[voiceIndex] === voice) _this.draw();
        });
      }
      if (!voice.episodes.length) return this.empty('У цієї озвучки ще немає серій');
      // A film is one "episode" (AnimeON numbers it 0): call it by the card's name.
      if (!movie.name && voice.episodes.length === 1) voice.episodes[0].title = name;
      var token = ++drawToken;
      episodesInfo(function (info) {
        if (destroyed || voices[voiceIndex] !== voice) return;
        var back = movie.backdrop_path || ownInfo && ownInfo.backdrop_path;
        var still = back ? Lampa.TMDB.image('t/p/w300' + back) : ownCard ? movie.img : '';
        // Prime only nearby preview images on the LG, not the entire season.
        var thumbs=[];
        function loadNearby(index){
          for(var i=Math.max(0,index-4);i<=index+5;i++){
            var img=thumbs[i];
            if(img && img.csStill){img.src=img.csStill;img.csStill=null;}
          }
        }
        // One Piece has 1180 episodes: drawn at once they freeze the TV, so the next rows come as the focus nears the end.
        var drawn = 0, growing = false;
        function grow(count) {
          var from = drawn, nodes = [];
          drawn = Math.min(voice.episodes.length, drawn + count);
          for (var i = from; i < drawn; i++) nodes.push(row(voice.episodes[i], i)[0]);
          return nodes;
        }
        function growAhead(index) {
          if (growing || drawn >= voice.episodes.length || index < drawn - 20) return;
          growing = true;
          setTimeout(function () {
            growing = false;
            if (destroyed || voices[voiceIndex] !== voice || drawToken !== token) return;
            var nodes = grow(30);
            var now = Lampa.Controller.enabled();
            if (nodes.length && now && now.name === 'content' && _this.inActivity()) Lampa.Controller.collectionAppend(nodes);
          }, 0);
        }
        // YummyAni's Aksor: what the helper must know of an episode is asked while its row is in focus (0.5 s off the start).
        function warm(episode) {
          clearTimeout(warmTimer);
          if (episode.aksor) warmTimer = setTimeout(function () {
            if (!destroyed && !Lampa.Player.opened()) getJson(HELPER + '/aksor/api/' + episode.aksor, function () {});
          }, 500);
        }
        var separate10GU = (source === ANIMEON || source === MIKAI) && voice.title === '10GU' ||
          +movie.id === DUB_TMDB && source !== ANIMELIB && source !== UNIMAY && source !== PARLORATE;
        function row(episode, index) {
          var e = info[episode.number - 1] || {};
          // Unimay already returned each episode's variants. No network probes.
          if (source === UNIMAY) qualityOf(UNIMAY, episode, function (q) { episode.rowQuality = q; });
          var date = e.air_date ? e.air_date.split('-').reverse().join('.') : '';
          var item = Lampa.Template.get('cs_anitube_item', {
            title: episode.title, name: e.name && !/^(серія|епізод|episode)\s*\d+$/i.test(e.name) ? e.name : '',
            info: label(voice), time: [e.runtime ? e.runtime + ' хв' : '', date].filter(Boolean).join(' · '), quality: episode.mix ? '4K' : source === UNIMAY || source === ANILIBRIA ? episode.rowQuality : separate10GU && index ? episode.rowQuality || '' : source === PARLORATE ? parQuality(episode) : source === ANIMELIB ? (episode.lgQuality || '') : voice.quality || ''
          });
          var img = item.find('img')[0], src = e.still_path ? Lampa.TMDB.image('t/p/w300' + e.still_path) : episode.poster || still;
          if (src) {
            img.onload = function () { item.addClass('cs-anitube--loaded'); };
            img.onerror = function () { if (img.src !== still && still) img.src = still; };
            thumbs[index]=img;
            if(index<6)img.src=src;else img.csStill=src;
          }
          try { item.find('.cs-anitube__timeline').append(Lampa.Timeline.render(place(episode.number))); } catch (error) {}
          item.on('hover:enter', function () { if (saved.source !== source.name || saved.voice !== voice.title) remember(); _this.play(index); });
          if (separate10GU && index) item.on('hover:focus', function () {
            var from = source;
            setTimeout(function () {
              if (destroyed || last !== item[0] || source !== from || voices[voiceIndex] !== voice ||
                  episode.rowQuality || episode.checking || Lampa.Player.opened()) return;
              episode.checking = true;
              qualityOf(from, episode, function (quality) {
                episode.checking = false;
                episode.rowQuality = quality;
                if (!destroyed && source === from && voices[voiceIndex] === voice) item.find('.cs-anitube__quality').text(quality);
              });
            }, 800);
          });
          item.on('hover:focus', function (ev) { loadNearby(index); growAhead(index); warm(episode); mixSoon(voice, episode, 900); last = ev.target; scroll.update($(ev.target), true); if(source===ANIMELIB)scheduleRows(); });
          scroll.append(item);
          return item;
        }
        var at = stoppedAt(voice.episodes);
        grow(Math.max(40, at + 10));
        if (at) last = scroll.render().find('.cs-anitube')[at] || null;
        _this.loading(false);
        if (phoneStart) phonePlay();
        if(source===ANIMELIB)startRows(voice);
        if (source === PARLORATE) { queuePar(voice.episodes[0]); queueAllPar(voices); }
        // Kodik's 720p is a promise (it may be 480p): of the voice-over that is open it is read.
        if (source !== PARLORATE && (voice.quality === undefined || voice.kodik && source !== ANIMELIB && !voice.read)) {
          voice.read = true;
          voice.quality = voice.quality || '';
          qualityOf(source, voice.episodes[0], function (label) {
            voice.quality = label; voice.asked = true;
            if (!destroyed && voices[voiceIndex] === voice && label && label !== (avail[source.name] || {}).quality) _this.buildFilter();
            if (source !== UNIMAY && voices[voiceIndex] === voice) {
              var badges = scroll.render().find('.cs-anitube__quality');
              (separate10GU ? badges.first() : badges).text(label);
              voice.episodes.forEach(function (e) { if (e.mix) mixPaint(e); });
            }
          });
        }
      });
    };

    // Lampa's own player, the voice-over as its playlist; each episode's stream is looked up when it is
    // played (online_mod does the same with url as a function). hls_type 'hlsjs': Lampa loads the stream
    // with hls.js in its page, since MOON's CDN answers only a real browser (the TV's own player gets 403).
    var closeFrame, currentPlay=0, stopMeter, drawToken=0, warmTimer;
    // Only a decoded frame can confirm the size of the current stream. A site's
    // menu can point two different quality labels at the same rendition.
    function meter(playlist,voice,src,requestId){
      if(!document.addEventListener)return;
      if(stopMeter)stopMeter();
      var events=['loadstart','loadedmetadata','playing','resize'], timer, previous='', lastIndex=-1, confirmed={};
      function watch(e){
        var video=e.target;
        if(!video||video.tagName!=='VIDEO'||destroyed||currentPlay!==requestId)return;
        var work=Lampa.Player.playdata(),i=playlist.indexOf(work);
        if(!work)return;
        if(i<0)for(var j=0;j<playlist.length;j++){
          if(typeof playlist[j].url==='string'&&playlist[j].url===work.url){i=j;break;}
        }
        if(i<0)return;
        var h=video.videoHeight,w=video.videoWidth;
        var label=e.type==='loadstart'||!h?'…':w===2560&&h===1068?'2560×1068':sizeName(w,h);
        var panelLabel=label;
        function paint(){
          if(currentPlay!==requestId||destroyed||Lampa.Player.playdata()!==work)return;
          $('.player-panel__quality').not('#cs-parlorate *').each(function(){
            if(this.textContent!==panelLabel)this.textContent=panelLabel;
          });
        }
        paint();clearTimeout(timer);timer=setTimeout(paint,250);
        // Back from the player the focus is on the episode that was on, also when the phone or the player itself has chosen it.
        if(e.type==='playing'&&voices[voiceIndex]===voice&&source===src)last=scroll.render().find('.cs-anitube')[i]||last;
        if(e.type==='loadedmetadata'||label==='…'||(previous===label&&lastIndex===i))return;
        previous=label;lastIndex=i;
        var ep=voice.episodes[i];
        if(!ep||voices[voiceIndex]!==voice)return;
        if(src===ANIMELIB){
          if(confirmed[i]==='4K'&&work.quality&&work.quality['4K'])label='4K';
          confirmed[i]=label;
          ep.lgQuality=label;ep.checkedLG=true;
          labelCache[ep.id+'|'+ep.team]={actual:true,time:Date.now(),label:label};
          if(i===0){
            voice.quality=label;voice.uhdChecked=true;
            if(avail.animelib)avail.animelib.quality=label;
          }
        }
        scroll.render().find('.cs-anitube__quality').eq(i).text(label);
      }
      events.forEach(function(k){document.addEventListener(k,watch,true);});
      stopMeter=function(){
        clearTimeout(timer);
        events.forEach(function(k){document.removeEventListener(k,watch,true);});
        if(src===ANIMELIB&&cancelStart)cancelStart();
        stopMeter=null;
      };
    }
    // anyway: from Kodik too, nothing better is known; back: what to do when there is no stream.
    this.play = function (index, anyway, back) {
      var voice = voices[voiceIndex], src = source;
      if (voice.episodes[index].kodik && !anyway && !byHand && !manualSearch) return leaveKodik(index);
      var playRequest=++currentPlay; clearTimeout(rowTimer);
      // The menu or another page opened while the stream is looked for: the video must not jump out over it.
      var here=_this.inActivity();
      function left(){return Lampa.Activity.active().activity!==_this.activity||here&&!_this.inActivity()}
      if (framed(src)) {
        clearTimeout(probeDelay); pendingPar.length = 0;
        if (cancelProbe) { cancelProbe(); cancelProbe = activeEp = null; }
        var currentSeason = season();
        var timelineFor = function (number) {
          if (!movie.name) return place(number);
          var meta = Lampa.Timeline.link && Lampa.Timeline.link(movie, currentSeason, number);
          var id = Lampa.Utils.hash([currentSeason, currentSeason > 10 ? ':' : '', number, movie.original_title || movie.original_name || movie.id || name].join(''));
          return Lampa.Timeline.view(id, meta);
        };
        if (!closeFrame) closeFrame = playParlorate(voice.episodes, index, timelineFor, voice.title, function () {
          closeFrame = null; queuePar();
          if (!destroyed) {
            if (source === src && voices[voiceIndex] === voice) {
              if (src === PARLORATE) paintPar();
              // What was seen, not what was promised.
              else voice.episodes.forEach(function (e, i) { if (e.real) { voice.quality = e.real; scroll.render().find('.cs-anitube__quality').eq(i).text(e.real); } });
              scroll.render().find('.cs-anitube__timeline').each(function (i) {
                try { $(this).empty().append(Lampa.Timeline.render(timelineFor(voice.episodes[i].number))); } catch (ignore) {}
              });
              _this.buildFilter();
            }
            Lampa.Controller.toggle('content');
          }
        }, function (episode) {
          return {csKino: true, timeline: timelineFor(episode.number), csEpisode: {season: movie.name ? currentSeason : 0, number: movie.name ? episode.number : 0, most: longest(currentSeason), more: cutAfter(currentSeason),
            voice: voice.title, source: src.name, page: titles[titleIndex] ? String(titles[titleIndex].id) : ''}};
        });
        return;
      }
      // An episode that this site has only on Kodik (the first ones may be on Aksor, or AnimeLib tells it only now) is taken
      // from another site known to have the same voice-over.
      var S = season();
      function elsewhere(episode) {
        var e = null;
        if (!byHand && !manualSearch) gather(S, function (entries) {
          e = better(entries.filter(function (x) { return x.src !== src && !framed(x.src) && x.voice.episodes; }), voice, movie.name ? episode.number : 0);
        }, 0);
        return e && {src: e.src, voice: e.voice, title: e.title, episode: e.voice.episodes.filter(function (ep) { return !movie.name || +ep.number === +episode.number; })[0]};
      }
      // The best quality first; the others go to Lampa's quality menu.
      function stream(episode, call) {
        var knew = episode.kodik, own = {src: src, voice: voice, episode: episode};
        (function from(x) {
          x.src.stream(x.episode, function (error, url, qualities, native) {
            if (error || !url) log('no stream: ' + (error || 'no url'));
            if (x !== own && (error || !url)) return from(own);
            var other = x === own && !knew && episode.kodik && elsewhere(episode);
            knew = true;
            if (other) return from(other);
            call(url || '', error, highMenu(x.src, x.voice, url, qualities), native, x);
          });
        }(knew && elsewhere(episode) || own));
      }
      // What the player and the phone are told of an episode: its engine, and the site if it is another one.
      function placed(cell, x, native) {
        if (x.src === ANIMELIB || x.src !== src) cell.hls_type = native || x.src.native && x.src !== ANIMELIB ? 'native' : 'hlsjs';
        else if (native) cell.hls_type = 'native';
        if (x.src === src) return;
        cell.csEpisode.source = x.src.name; cell.csEpisode.voice = x.voice.title; cell.csEpisode.page = String(x.title.id); cell.csEpisode.most = 0; cell.csEpisode.more = false;
      }
      // Tells our helper which second of an Aksor episode comes first: it fetches that piece ahead.
      function ahead(url, qualities, cell) {
        var mark = '&t=' + Math.floor(resumeAt(cell));
        function add(u) { return /\/aksor\/master\.m3u8\?/.test(u) && u.indexOf('&t=') < 0 ? u + mark : u; }
        Object.keys(qualities || {}).forEach(function (k) { if (typeof qualities[k] === 'string') qualities[k] = add(qualities[k]); });
        return add(url);
      }
      // The phone and the card go on by these: the last episode of the season here, and whether the site has a season the catalogue has not.
      var most = longest(season()), more = cutAfter(season());
      var playlist = voice.episodes.map(function (episode) {
        var cell = {title: [name, episode.title === name ? '' : episode.title, label(voice)].filter(Boolean).join(' · ')};
        cell.hls_type = src.native ? 'native' : 'hlsjs';
        cell.csKino = true;
        cell.csEpisode = {season: movie.name ? season() : 0, number: movie.name ? episode.number : 0, most: most, more: more, voice: voice.title, source: src.name, page: titles[titleIndex] ? String(titles[titleIndex].id) : ''};
        // On webOS Lampa starts every video twice, to read a torrent's sound tracks from the first go. Here a
        // stream is one voice-over with one track: an empty list of tracks saves the second start (6.3 → 3.1 s).
        cell.voiceovers = [];
        // Should the TV's own player refuse a playlist, the same stream goes once through hls.js.
        cell.error = function (work, play) {
          var video = Lampa.PlayerVideo.video(), address = video && video.src || work.url;
          var q = work.quality, top = src === UNIMAY ? (q && q['2560×1068'] ? '2560×1068' : '1440p') : '4K';
          var lower = q && (q['Full HD 1080p'] || q['HD 720p'] || q['SD 480p'] || q['1080p'] || q['720p'] || q['480p']);
          if (q && q[top] && lower && (address === q[top] || (/^blob:/.test(address) && work.url === q[top]))) {
            mixSlow(q[top]);
            delete q[top];
            work.url = lower;
            play(work.url);
            return;
          }
          if (work.hls_type !== 'native' || !/^(?:https:|http:\/\/127\.0\.0\.1:8765\/unimay\/).*\.m3u8/.test(address)) return;
          work.hls_type = 'hlsjs';
          log('own player failed, hls.js: ' + address.split('?')[0]);
          play(address);
        };
        // Lampa keeps the watch progress under the same key online plugins use, and the rows show it.
        try { cell.timeline = place(episode.number); } catch (error) {}
        // An ASHDI episode (UAFlix) goes to the TV's own player: hls.js could not read it.
        cell.url = function (call) { var from = Lampa.Player.playdata && Lampa.Player.playdata(); stream(episode, function (url, error, qualities, native, at) { if (from && Lampa.Player.playdata() !== from) return log('left before the next episode'); if (!url) { Lampa.Noty.show('Не вдалося отримати відео цієї серії' + (error ? ': ' + error : '')); return Lampa.Player.close(); } url = ahead(url, qualities, cell); cell.url = url; if (qualities) cell.quality = qualities; placed(cell, at, native); log('next ' + at.src.name + ' ' + cell.title); mixSoon(voice, voice.episodes[voice.episodes.indexOf(episode) + 1], 25000); mixGuard(url); call(); }); };
        return cell;
      });
      stream(voice.episodes[index], function (url, error, qualities, native, at) {
        if(destroyed||voices[voiceIndex]!==voice||playRequest!==currentPlay)return;
        if(left())return log('left before the start');
        if (!url && back) return back();
        if (!url) return Lampa.Noty.show('Не вдалося отримати відео цієї серії' + (error ? ': ' + error : ''));
        url = ahead(url, qualities, playlist[index]);
        playlist[index].url = url;
        placed(playlist[index], at, native);
        if (qualities) playlist[index].quality = qualities;
        log('play ' + at.src.name + ' ' + playlist[index].title + ' ' + url);
        if(index===0&&src===ANIMELIB&&qualities&&qualities['4K']===url&&titles[titleIndex]){
          confirmPlayback(movie,voice.title,titles[titleIndex].id,url);
        }
        meter(playlist,voice,src,playRequest);
        mixSoon(voice, voice.episodes[index + 1], 25000);
        mixGuard(url);
        Lampa.Player.play(playlist[index]);
        Lampa.Player.playlist(playlist);
        Lampa.Player.callback(function () {
          if(stopMeter)stopMeter();
          Lampa.Controller.toggle('content'); scheduleRows();
        });
      });
    };

    this.reset = function () {
      currentPlay++; stopRows(); last = null;
      scroll.render().find('.empty').remove();
      scroll.clear();
      scroll.reset();
    };
    this.empty = function (message) {
      this.reset();
      // The phone is told at once, and its wish does not start a video later, when the viewer has chosen something else.
      if (phoneStart) { var want = phoneStart; phoneStart = null; want.done('voice'); }
      var empty = Lampa.Template.get('list_empty');
      if (message) empty.find('.empty__descr').text(message);
      scroll.append(empty);
      log(message);
      this.loading(false);
    };
    this.loading = function (status) {
      if (status) this.activity.loader(true);
      else {
        this.activity.loader(false);
        hideScene();
        if (Lampa.Activity.active().activity === this.activity && this.inActivity()) this.activity.toggle();      }
    };
    this.inActivity = function () {
      var body = $('body');
      return !(body.hasClass('settings--open') || body.hasClass('menu--open') || body.hasClass('keyboard-input--visible') ||
        body.hasClass('selectbox--open') || body.hasClass('search--open') || $('div.modal').length);
    };
    this.start = function () {
      if (Lampa.Activity.active().activity !== this.activity) return;
      parKeyHook = keyHook; queuePar();
      Lampa.Background.immediately(Lampa.Utils.cardImgBackground(movie));
      Lampa.Controller.add('content', {
        toggle: function () {
          Lampa.Controller.collectionSet(scroll.render(), files.render());
          Lampa.Controller.collectionFocus(last || false, scroll.render());
        },
        up: function () {
          // From the first episode "up" goes to the voice-over, which is changed most, not to the button right above.
          var top = scroll.render().find('.cs-anitube')[0], vb = filter.render().find('.filter--cs-voice')[0];
          if (top && vb && last === top && $(top).hasClass('focus') && vb.offsetParent) return Navigator.focus(vb);
          if (Navigator.canmove('up')) Navigator.move('up'); else { if(scanOthers)scanOthers(); Lampa.Controller.toggle('head'); }
        },
        down: function () { Navigator.move('down'); },
        right: function () { if (Navigator.canmove('right')) Navigator.move('right'); else filter.show('Фільтр', 'filter'); },
        left: function () { if (Navigator.canmove('left')) Navigator.move('left'); else Lampa.Controller.toggle('menu'); },
        back: this.back
      });
      if (this.inActivity()) Lampa.Controller.toggle('content');
    };
    this.back = function () { Lampa.Activity.backward(); };
    this.render = function () { return files.render(); };
    // Another page is opened over this one, from the phone too: Parlorate's own player lies above everything and would stay.
    this.pause = function () { if (closeFrame) closeFrame(); };
    this.stop = function () { hideScene(); };
    this.destroy = function () { destroyed = true; clearTimeout(mixTimer); hideScene(); if(stopMeter)stopMeter(); clearTimeout(scanTimer); clearTimeout(refreshTimer); stopRows(); stopAnimeMenu(); if (parKeyHook === keyHook) parKeyHook = null; clearTimeout(probeDelay); if (cancelProbe) cancelProbe(); if (closeFrame) closeFrame(); files.destroy(); scroll.destroy(); };
  }

  var BUTTON = '<div class="full-start__button selector view--cs-anitube">' +
    // A film strip in our colours with a play mark; fixed colours, so it reads the same with and without focus.
    '<svg viewBox="0 0 24 24" width="24" height="24"><rect x="1" y="3" width="22" height="18" rx="3" style="fill:#ffd700"/>' +
    '<rect x="6" y="3" width="12" height="18" style="fill:#0057b7"/>' +
    '<path d="M2.5 5.5h2v2.5h-2zM2.5 10.75h2v2.5h-2zM2.5 16h2v2.5h-2zM19.5 5.5h2v2.5h-2zM19.5 10.75h2v2.5h-2zM19.5 16h2v2.5h-2z" style="fill:#0d2d52"/>' +
    '<path d="M9.5 8l6 4-6 4z" style="fill:#fff"/></svg><span>Кіно UA</span></div>';
  // Lampa keeps "Торренти" inside the "Дивитись" menu. A button of its own stands next to "Кіно UA" and
  // presses Lampa's one (which stays in the menu: episodes of a card open torrents through it too).
  function torrentButton(render) {
    var own = render.find('.buttons--container > .view--torrent.selector').not('.hide').first();
    if (!own.length || render.find('.view--cs-torrent').length) return null;
    var button = $('<div class="full-start__button selector view--cs-torrent"><span></span></div>');
    button.prepend(own.find('svg').first().clone());
    button.find('span').text('Торенти');
    button.on('hover:enter', function () { own.trigger('hover:enter'); });
    return button;
  }
  function addButton(e) {
    if (e.type !== 'complite') return;
    try {
      var render = e.object.activity.render(), movie = e.data.movie;
      if (render.find('.view--cs-anitube').length) return;
      var button = $(BUTTON);
      button.on('hover:enter', function () {
        Lampa.Activity.push({url: '', title: 'Кіно UA', component: 'cs_anitube', movie: movie, page: 1});
      });
      // First in the row. Other plugins add their buttons later, and one rebuilds the row from copies: so
      // whichever copy is on the page now is moved, and nothing is inserted a second time.
      var row = render.find('.full-start-new__buttons, .full-start__buttons').first(), first = row.children('.selector').not('.view--cs-again').first();
      if (first.length) first.before(button); else row.append(button);
      var torrent = torrentButton(render);
      if (torrent) button.after(torrent);
      // Back from the torrents or the list returns to the button that was pressed, as with Lampa's own ones.
      [button, torrent].forEach(function (b) {
        if (b) b.on('hover:focus', function () { try { e.link.items[0].last = this; } catch (error) {} });
      });
      function toFront() {
        var now = render.find('.view--cs-anitube').first();
        // Only "Продовжити" of a watched title stands before it (lampa2/again.js).
        var again = render.find('.view--cs-again').first();
        if (now.length && now.prev().length && now.prev()[0] !== again[0]) { if (again.length) again.after(now); else now.parent().prepend(now); }
        if (again.length && again.prev().length) again.parent().prepend(again);
        var near = render.find('.view--cs-torrent').first();
        if (now.length && near.length && now.next()[0] !== near[0]) now.after(near);
        // It looks focused, but Lampa may still hold the element the copy replaced: OK would do nothing.
        [again, now, near].forEach(function (b) {
          if (b.hasClass('focus')) { try { Navigator.focus(b[0]); } catch (error) { log('focus ' + error); } }
        });
      }
      [300, 1000, 2500].forEach(function (ms) { setTimeout(toFront, ms); });
    } catch (error) { log('button ' + error); }
  }
  // For checks from the PC in our own browser (the same engine and network rules as Lampa).
  window.claudespaceAnitubeApi = {release:'2026.12.26',plain: plain, ruVoice: ruVoice, studios: studiosFor, qualityOf: qualityOf,qualityRank: qualityRank, tvOnly: TV_ONLY, removed: REMOVED, otherShow: OTHER_SHOW,scenery: scenery,localQuality:4,voiceKey: voiceKey, sources: SOURCES, matches: matches, readAliases: readAliases, cardNames: cardNames, tortugaFile: tortugaFile, tortugaVoices: tortugaVoices, hlsVariants: hlsVariants};
  function init() {
    try { animelibCheck(); setInterval(function () { animelibCheck(); }, 60000); } catch (e) {}
    // Lampa's settings: "Кіно UA" → sign in to AnimeLib (its login page has a bot check, ALTCHA, so it
    // is SocialLIB's own page, opened in our browser; Lampa comes back by itself once signed in).
    if (!window.claudespaceKinoSettings) try {
      window.claudespaceKinoSettings = true;
      Lampa.SettingsApi.addComponent({component: 'cs_kino_ua', name: 'Кіно UA',
        icon: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 4h16v12H4zM8 18h8v2H8z"/></svg>'});
      var loginItem, logoutItem;
      function hasCopy() { try { return !!localStorage.getItem(ANIMELIB_AUTH); } catch (e) { return false; } }
      function paint() { if (loginItem) animelibSettingsPaint(loginItem, logoutItem); }
      Lampa.SettingsApi.addParam({component: 'cs_kino_ua', param: {name: 'cs_animelib_login', type: 'button'},
        field: {name: 'Увійти в AnimeLib', description: 'Логін і пароль — один раз. Тоді в AnimeLib 1080p замість 720p.'},
        onRender: function (item) {
          loginItem = item; paint();
          // The helper may be asleep (it lives in our browser): then Lampa's copy of the sign-in tells,
          // and the helper gets it back when it wakes (animelibCheck).
          getJson(HELPER + '/animelib/auth', function (error, data) {
            if (!error && data) animelibSigned = !!data.signed || hasCopy();
            else animelibSigned = hasCopy();
            paint();
          });
        },
        onChange: animelibLoginStart});
      Lampa.SettingsApi.addParam({component: 'cs_kino_ua', param: {name: 'cs_animelib_logout', type: 'button'},
        field: {name: 'Вийти з AnimeLib', description: 'Тоді в AnimeLib знову 720p.'},
        onRender: function (item) { logoutItem = item; paint(); },
        onChange: function () {
          if (!animelibSigned) return Lampa.Noty.show('Ви не увійшли в AnimeLib');
          var controller = Lampa.Controller.enabled().name;
          Lampa.Select.show({title: 'Вийти з AnimeLib?', items: [{title: 'Ні', stay: true}, {title: 'Так, вийти'}],
            onSelect: function (a) {
              Lampa.Controller.toggle(controller);
              if (a.stay) return;
              animelibLogout(function (ok) { Lampa.Noty.show(ok ? 'Вийшли з AnimeLib' : 'Не вдалося вийти: помічник не відповідає'); paint(); });
            },
            onBack: function () { Lampa.Controller.toggle(controller); }});
        }});
    } catch (e) { log('settings: ' + e); }
    // The episode row of online plugins ("prestige" look: still, title, episode name, progress).
    Lampa.Template.add('cs_anitube_item', '<div class="cs-anitube selector">' +
      '<div class="cs-anitube__img"><img alt=""></div>' +
      '<div class="cs-anitube__body"><div class="cs-anitube__head"><div class="cs-anitube__title">{title}</div>' +
      '<div class="cs-anitube__time">{time}</div></div><div class="cs-anitube__name">{name}</div>' +
      '<div class="cs-anitube__timeline"></div><div class="cs-anitube__footer"><div class="cs-anitube__info">{info}</div>' +
      '<div class="cs-anitube__quality">{quality}</div></div></div></div>');
    Lampa.Template.add('cs_anitube_folder', '<div class="cs-anitube selector">' +
      '<div class="cs-anitube__body"><div class="cs-anitube__head"><div class="cs-anitube__title">{title}</div>' +
      '<div class="cs-anitube__time">{year}</div></div><div class="cs-anitube__name">{info}</div></div></div>');
    $('head').append('<style>' +
      '.cs-sc{position:fixed;left:0;top:0;right:0;bottom:0;z-index:40;overflow:hidden;pointer-events:none;opacity:0;transition:opacity .45s;color:#fff}.cs-sc--on{opacity:1}' +
      '.cs-sc>i{position:absolute;border-radius:50%;background:#fff;opacity:.75}.cs-sc>.cs-sc__tw{animation:csScTw 3.5s ease-in-out infinite alternate}' +
      '.cs-sc__sun{position:absolute;left:50%;top:9%;width:90vh;height:90vh;margin-left:-45vh;will-change:transform;animation:csScSun 26s ease-out both}' +
      '.cs-sc__sun b{position:absolute;left:42.5%;top:42.5%;width:15%;height:15%;border-radius:50%}' +
      '.cs-sc__hill{position:absolute;left:-4%;bottom:0;width:108%;will-change:transform;animation:csScPan 24s ease-in-out infinite alternate}' +
      '.cs-sc__h1{height:60%}.cs-sc__h2{height:50%;animation-duration:20s;animation-direction:alternate-reverse}.cs-sc__h3{height:42%;animation-duration:17s}.cs-sc__h4{height:46%;animation-duration:14s;animation-direction:alternate-reverse}' +
      '.cs-sc__mist{position:absolute;left:-30%;width:160%;will-change:transform;animation:csScMist 30s linear infinite alternate}' +
      '.cs-sc__m1{bottom:22%;height:26%}.cs-sc__m2{bottom:12%;height:22%;animation-duration:22s;animation-direction:alternate-reverse}' +
      '.cs-sc__text{position:absolute;left:12%;right:12%;bottom:9%;text-align:center;text-shadow:0 .1em .6em rgba(0,0,0,.45)}' +
      '.cs-sc__name{font-size:2.6em;font-weight:600;line-height:1.2}.cs-sc__line{font-size:1.35em;margin-top:.45em;opacity:.85}' +
      '.cs-sc__bar{position:relative;width:12em;height:.2em;margin:1.3em auto 0;border-radius:.2em;background:rgba(255,255,255,.25);overflow:hidden}' +
      '.cs-sc__bar b{position:absolute;left:0;top:0;width:35%;height:100%;border-radius:.2em;background:#fff;animation:csScBar 1.7s ease-in-out infinite alternate}' +
      '@keyframes csScTw{from{opacity:.25}to{opacity:1}}@keyframes csScSun{from{transform:translateY(9vh)}to{transform:none}}@keyframes csScPan{from{transform:translateX(-1.6%)}to{transform:translateX(1.6%)}}' +
      '@keyframes csScMist{from{transform:translateX(-12%)}to{transform:translateX(12%)}}@keyframes csScBar{from{transform:none}to{transform:translateX(186%)}}' +
      // webOS runs Lampa without the scroll mask: a long menu's half-scrolled top row sat glued to its title.
      // A gap and a line under the title, and the list clipped below it.
      '.selectbox__head{padding-bottom:.9em;border-bottom:1px solid rgba(255,255,255,.12)}.selectbox__body{overflow:hidden}' +
      '.cs-anitube{position:relative;display:flex;background:rgba(0,0,0,.3);border-radius:.3em;margin:0 1.5em 1.5em}' +
      '.cs-anitube.focus::after{content:"";position:absolute;top:-.5em;left:-.5em;right:-.5em;bottom:-.5em;border:.3em solid #fff;border-radius:.7em}' +
      '.cs-anitube__img{position:relative;width:13em;min-height:7.3em;flex-shrink:0;background:rgba(0,0,0,.3);border-radius:.3em;overflow:hidden}' +
      '.cs-anitube__img img{position:absolute;top:0;left:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .3s}' +
      '.cs-anitube--loaded .cs-anitube__img img{opacity:1}' +
      '.cs-anitube__body{flex-grow:1;padding:1.2em;display:flex;flex-direction:column;min-width:0}' +
      '.cs-anitube__head{display:flex;justify-content:space-between;align-items:center}' +
      // The space below: the tails of "р" and "у" were cut off.
      '.cs-anitube__title,.cs-anitube__name{padding-bottom:.25em;margin-bottom:-.25em}' +
      '.cs-anitube__title{font-size:1.7em;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}' +
      '.cs-anitube__time{padding-left:2em;opacity:.7;white-space:nowrap}' +
      '.cs-anitube__name{opacity:.7;margin-top:.3em;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}' +
      '.cs-anitube__timeline{margin:.8em 0}.cs-anitube__info{opacity:.7}' +
      '.cs-anitube__footer{display:flex;justify-content:space-between;align-items:center;margin-top:auto}' +
      '.cs-anitube__quality{padding:.1em .5em;border:.1em solid rgba(255,255,255,.6);border-radius:.3em;font-size:.9em}' +
      '.cs-anitube__quality:empty{display:none}' +
      '.cs-anitube-note{opacity:.7;margin:0 1.25em 1.2em;font-size:1.2em}' +
      '.cs-head .simple-button--filter{flex-direction:column;align-items:flex-start;justify-content:center;padding-top:.3em;padding-bottom:.3em}' +
      '.cs-head .simple-button--filter>span{font-size:.62em;opacity:.55;line-height:1.15;margin:0}' +
      '.cs-head .simple-button--filter>div{background:none!important;padding:0!important;margin:0!important;font-size:1.3em;line-height:1.2;max-width:15em;width:auto;flex-shrink:0;color:inherit}' +
      // The old "Фільтр" only repeats the Сезон/Озвучка buttons (other titles of a site are in "Сезон"): hidden.
      '.cs-head .filter--filter{display:none!important}' +
      // The search (one's own query) is not used: hidden, the row starts with Джерело.
      '.cs-head .filter--search{display:none!important}' +
      // The Logo Title plugin sets only a logo's width: a tall one pushes the card's buttons off the screen.
      '.full-start-new__title img{max-height:21vh;object-fit:contain;object-position:left center}' +
      // Lampa keeps the poster at the bottom of the block: beside a tall block it hangs low.
      '.full-start-new__left{-webkit-align-self:center;align-self:center}' +
      '</style>');
    Lampa.Component.add('cs_anitube', component);
    Lampa.Listener.follow('full', addButton);
    addUHD();
    if (window.addEventListener) { crashNote(); jumpOn(); }
    try { tickQuality(); } catch (e) { log('no tick in the qualities: ' + e.message); }
    log('loaded native-animelib-v1');
    // hls.js may keep up to ten minutes of video ahead; the TV has 860 MB for everything and closes Lampa when
    // they run out.
    // Lampa loads hls.js after its plugins, so it is waited for (until 22.12.2026 none of this took effect).
    (function hlsReady(tries) {
      if (!window.Hls || !Hls.DefaultConfig) { if (tries) setTimeout(function () { hlsReady(tries - 1); }, 300); return; }
      // 23.12.2026: with 30-60 s ahead and 30 s behind, Unimay 1440p grew to 216 MB after 20 minutes and Lampa was gone.
      Hls.DefaultConfig.maxBufferLength = 15; Hls.DefaultConfig.maxBufferSize = 20000000;
      Hls.DefaultConfig.maxMaxBufferLength = 40; Hls.DefaultConfig.backBufferLength = 10;
      // The TV may take over 2 s to show the first frame; hls.js then nudged the video by 0.1 s, and that seek cost 2 s more.
      Hls.DefaultConfig.highBufferWatchdogPeriod = 5;
      startInPlace();
    }(400));
    // hls.js reports each hitch it has got over by itself ("details [bufferStalledError] fatal [false]") and
    // Lampa keeps the line on the screen for good. Gone once the video plays on; a fatal error stays.
    if (Lampa.PlayerVideo && Lampa.PlayerVideo.listener) Lampa.PlayerVideo.listener.follow('timeupdate', function () {
      var line = document.querySelector('.player-info__error');
      if (line && !/\bhide\b/.test(line.className) && /fatal \[false\]/.test(line.textContent)) $(line).addClass('hide').text('');
    });
    resume();
  }
  if (window.csAsk) return;
  if (window.appready) init();
  else Lampa.Listener.follow('app', function (e) { if (e.type === 'ready') init(); });
}());
