/* Українські аудіодоріжки першими в результатах торентів Lampa. */
(function () {
  'use strict';

  function isUkr(value) {
    return /^(?:uk|ukr|ua|uk[-_]ua|ukrainian|українська)$/i.test(String(value || '').trim());
  }

  // Назва фільму закінчується роком або першим словом про якість. Kinozal і RuTracker пишуть озвучку одразу після року.
  var YEAR = /[(\[\/|,]\s*(?:19|20)\d\d(?=\s*[-–—)\],\/|])/;
  var RELEASE = /(?:^|[^a-z0-9])(?:web(?:[ ._-]?(?:dl|rip))+|blu[ ._-]?ray|(?:bd|br|hd|dvd|hdtv|tv|sat)[ ._-]?(?:rip|remux)|remux|hdtv|dvd[59]?|uhd|4k|\d{3,4}[piр]|[xhх][ .]?26[45]|hevc|avc)(?![a-z0-9])/i;
  var WORD = '(?:\\d\\s?[xх]\\s?)?(?:ukr(?:ainian)?|укр(?:аїнськ[а-яіїєґ]*|аинск[а-я]*)?\\.?)(?![a-zа-яіїєґ])';
  var UKR = new RegExp('(?:^|[^a-zа-яіїєґ0-9])' + WORD, 'i');
  var UA = /(?:^|[\s[(|\/+,])UA(?=$|[\s\])|\/+,.&-])|\.UA(?=[.-])/;
  var SUBS = '(?:(?:hard|soft)?sub(?:title)?s?|srt|суб(?:титр[а-яіїєґ]*|и|ы)|саб[иы]?)(?![a-zа-яіїєґ])';
  // «Ukr sub», «Rus/Ukr Subs», «укр. субтитри»: мова стоїть перед словом «субтитри», а після нього мов нема.
  var SUBS_AFTER = new RegExp('(?:[a-zа-яіїєґ]{2,10}\\.?\\s*[\\/&]\\s*)*' + WORD + '(?:\\s*[\\/&]\\s*[a-zа-яіїєґ]{2,10}\\.?)*[\\s._-]*' + SUBS + '(?=\\s*(?:$|[|\\])(+;,\\/]))', 'ig');
  // «Sub (Rus, Ukr)» — самі дужки; «sub Ukr/Eng», «СТ» — усе до кінця.
  var SUBS_LIST = new RegExp(SUBS + '\\s*\\([^)]*\\)', 'ig');
  var SUBS_REST = new RegExp('(?:^|[^a-zа-яіїєґ])' + SUBS, 'i');
  var ST_REST = /(?:^|[\s,|\/([])СТ(?![А-Яа-яІіЇїЄєҐґ])/;

  // 1 — у назві є українська озвучка, -1 — українські лише субтитри, 0 — назва мовчить.
  function titleAudio(value) {
    var title = String(value || ''), year = title.search(YEAR), release = title.search(RELEASE);
    if (year < 0 && release < 0) return 0;
    var text = title.slice(year < 0 ? release : release < 0 ? year : Math.min(year, release));
    var audio = text.replace(SUBS_AFTER, ' ').replace(SUBS_LIST, ' ').split(SUBS_REST)[0].split(ST_REST)[0];
    if (UKR.test(audio) || UA.test(audio)) return 1;
    return UKR.test(text) || UA.test(text) ? -1 : 0;
  }

  // Де саме в назві сказано про українську озвучку: [[від, до], …], разом із дужками після неї («Ukr (Dub, LeDoyen)»). Субтитри не рахуються.
  function ukrMarks(value) {
    var title = String(value || ''), year = title.search(YEAR), release = title.search(RELEASE), out = [], m;
    if (year < 0 && release < 0) return out;
    var from = year < 0 ? release : release < 0 ? year : Math.min(year, release);
    function blank(all) { return all.replace(/[^]/g, ' '); }
    var text = title.slice(from).replace(SUBS_AFTER, blank).replace(SUBS_LIST, blank);
    [SUBS_REST, ST_REST].forEach(function (rest) { var end = text.search(rest); if (end >= 0) text = text.slice(0, end); });
    var find = new RegExp('(^|[^a-zа-яіїєґ0-9])(' + WORD + '(?:\\s+(?:дубляж|озвучка|озвучення|dub)(?![a-zа-яіїєґ]))?(?:\\s*\\([^)]*\\))?)', 'ig');
    while ((m = find.exec(text))) out.push([from + m.index + m[1].length, from + m.index + m[0].length]);
    var ua = /(?:^|[\s[(|\/+,])UA(?=$|[\s\])|\/+,.&-])|\.UA(?=[.-])/g;
    while ((m = ua.exec(text))) out.push([from + m.index + m[0].length - 2, from + m.index + m[0].length]);
    return out.sort(function (a, b) { return a[0] - b[0]; }).filter(function (x, i, l) { return !i || x[0] >= l[i - 1][1]; });
  }

  function streamsOf(item) {
    var list = Array.isArray(item.ffprobe) ? item.ffprobe : item.ffprobe && item.ffprobe.streams;
    return Array.isArray(list) ? list : [];
  }

  function hasUkrAudio(item) {
    if (!item) return false;
    // Спершу самі доріжки: у languages бувають і мови субтитрів.
    var audio = streamsOf(item).filter(function (track) { return track && track.codec_type === 'audio'; });
    var named = audio.filter(function (track) { return track.tags && track.tags.language && track.tags.language !== 'und'; });
    if (named.some(function (track) { return isUkr(track.tags.language); })) return true;
    if (named.length && named.length === audio.length) return false;
    var told = titleAudio(item.Title);
    if (told) return told > 0;
    return Array.isArray(item.languages) && item.languages.some(isUkr);
  }

  // ---- Російська озвучка: 'dub', 'multi', 'two', 'one' — яка саме; 'yes' — є, а яка, не сказано; '?' — назва мовчить; '' — нема. ----
  var L = '(?:^|[^A-Za-zА-Яа-яІіЇїЄєҐґ0-9])(?:\\d\\s?[xхXХ]\\s?)?', R = '(?![A-Za-zА-Яа-яІіЇїЄєҐґ0-9])';
  function word(codes, more) { return new RegExp(L + '(?:' + codes + ')' + R + (more ? '|' + more : '')); }
  // Скорочення Kinozal (ДБ, ПМ, ПД, ЛМ, АП) і RuTracker (Dub, MVO, DVO, AVO), далі студії: їм віримо, коли скорочення нема.
  var KINDS = [['dub', word('ДБ|D[Uu][Bb]', '[Дд]убл(?:яж|иров)|[Лл]ицензи')], ['multi', word('ПМ|ЛМ|MVO', '[Мм]ногоголос')], ['two', word('ПД|ЛД|DVO', '[Дд]вухголос')], ['one', word('ПО|ЛО|АП|AVO|SVO|VO', '[Оо]дноголос|[Аа]вторск')]];
  var STUDIOS = [['dub', /\|\s*iTunes|Red ?Head ?Sound|Movie ?Dubbing|Пифагор|Невафильм/i],
    ['multi', /Lost-?Film|HD ?Rezka|Jaskier|TV ?Shows|New-?Studio|Кубик в|Кураж|AlexFilm|ColdFilm|BaibaKo|Amedia|Soft ?Box|LE-Production|Flarrow|Ultradox|IdeaFilm|ViruseProject|Good People|GREEN ?TEA|DubLik|Студийная Банда/i]];
  // Rutor: «| D, P2, A | iTunes».
  var LETTERS = /\|\s*((?:(?:\d\s?[xх]\s?)?(?:D|P[12]?|L[12]?|A)\s*(?:,\s*|(?=[|(]|$)))+)/, LETTER = [['dub', /D/], ['multi', /[PL](?!\d)/], ['two', /[PL]2/], ['one', /[PL]1|A/]];
  var RUS = word('R[Uu][Ss]|Russian|R[Uu]|РУ|[Рр]ус(?:ск[а-я]*)?\\.?'), ANIME = /\[(?:[^\]]*[\s,+])?RUS(?=[\s(,+\]])/, OTHER = word('Original|Оригинал|БП|E[Nn][Gg]?|Kor|KOR|Chi|CHI|Jap|JAP|Jpn');
  // «Rus Sub», «EN, Ru Sub», «рус. субтитры»: мова субтитрів, а не озвучки.
  var LANG_SUBS = new RegExp('(?:^|[^a-zа-яіїєґ])(?:[a-zа-яіїєґ]{2,3}\\.?\\s*[\\/&,]\\s*)*(?:rus?|eng?|рус|англ)[а-я]*\\.?[\\s._-]*' + SUBS, 'ig');
  var CYRILLIC = /[а-яё]/i, OURS = /toloka|mazepa|utopia|hurtom/i, OUR_STUDIO = /postmodern|постмодерн|le ?doyen|hurtom|гуртом|цікава ідея|так треба|дніпрофільм|дубльован/i;
  function first(list, text) { for (var i = 0; i < list.length; i++) if (list[i][1].test(text)) return list[i][0]; return ''; }
  function kindOf(text) { return first(KINDS, text) || first(LETTER, (LETTERS.exec(text) || [])[1] || '') || first(STUDIOS, text); }
  function titleRus(item) {
    var title = String(item.Title || ''), year = title.search(YEAR), release = title.search(RELEASE), ours = OURS.test(item.Tracker || ''), kind;
    if (year < 0 && release < 0) return ours ? '' : '?';
    var text = title.slice(year < 0 ? release : release < 0 ? year : Math.min(year, release));
    var audio = text.replace(LANG_SUBS, ' ').replace(SUBS_AFTER, ' ').replace(SUBS_LIST, ' ').split(SUBS_REST)[0].split(ST_REST)[0];
    // Кожна доріжка окремо: «Ukr (Dub, LeDoyen)» не робить російським увесь список. Дужки лишаються зі своєю доріжкою.
    var parts = audio.replace(/\(([^)]*)\)/g, function (all, inside) { return '(' + inside.replace(/[+,|\/]/g, ' ') + ')'; }).split(/[+;\/\[\]]|,(?!\s*(?:[PL][12]?|D|A)\s*(?:[,|(]|$))|(?=\|)/)
      .filter(function (part) { return !UKR.test(part) && !UA.test(part) && !OUR_STUDIO.test(part); });
    if (!ours && (kind = kindOf(parts.join('\n')))) return kind;
    if (ANIME.test(title) || parts.some(function (part) { return RUS.test(part); })) return 'yes';
    // Фільм Росії чи СРСР: оригінал і є російською.
    if (!ours && /(?:19|20)\d\d,\s*(?:Росси|СССР)/.test(text)) return 'yes';
    return ours || audio !== text || OTHER.test(audio) || titleAudio(title) > 0 ? '' : '?';
  }
  function isRus(value) { return /^(?:ru|rus|ru-ru|russian|русский)$/i.test(String(value || '').trim()); }
  function rusAudio(item) {
    if (!item) return '';
    var audio = streamsOf(item).filter(function (track) { return track && track.codec_type === 'audio'; });
    function lang(track) { var l = track.tags && track.tags.language; return l === 'und' ? '' : l; }
    var rus = audio.filter(function (track) { return isRus(lang(track)); }), told = titleRus(item), langs;
    if (rus.length) return kindOf(rus.map(function (track) { return track.tags.title || ''; }).join('\n')) || (told === '?' ? '' : told) || 'yes';
    if (audio.length && audio.every(lang)) return '';
    if (told !== '?') return told;
    langs = Array.isArray(item.languages) ? item.languages.filter(Boolean) : [];
    if (langs.length) return langs.some(isRus) ? 'yes' : '';
    return CYRILLIC.test(item.Title) ? '?' : '';
  }

  // Якою мовою хочуть дивитись: 'ua', 'ru' або 'any' (будь-якою). Телефон каже сам (csWant), на ТВ це пам'ятає Lampa (cs_lang, пише phone.js).
  function wanted(card) {
    var w = typeof window === 'undefined' ? null : window, all;
    try {
      if (w && w.csWant) return w.csWant(card);
      all = w && w.Lampa && w.Lampa.Storage && w.Lampa.Storage.get('cs_lang', '{}');
      if (all && typeof all === 'object') return all.one && card && all.one[(card.name ? 'tv' : 'movie') + card.id] || (all.all === undefined ? 'ua' : all.all);
    } catch (e) {}
    return 'ua';
  }

  // Чого цей ТВ не відтворить (AV1, 8K, лише Dolby Vision) — так само, як позначає torrent-colors.js.
  function unplayable(item) {
    var video = streamsOf(item).filter(function (track) { return track && track.codec_type === 'video'; })[0] || {};
    var title = String(item.Title || ''), all = title + ' ' + (video.tags && (video.tags.title || video.tags.TITLE) || '');
    if (/^av1$/i.test(video.codec_name || '') || /\bAV1\b/i.test(title)) return true;
    if (video.width ? video.width > 4096 : /\b(?:4320p|8K)\b/i.test(title)) return true;
    return /dolby\s*vision|\bdovi\b|\bDV\b/i.test(all) && (/\b(?:p|profile\s*)5\b/i.test(all) && !/hdr10|hybrid|\bp[78]\b|profile\s*[78]/i.test(all) ||
      !/hdr(?!ip)|hybrid|\bp[78]\b|profile\s*[78]|remux|blu-?ray|\bbd-?rip/i.test(all));
  }

  // Ніхто не роздає: таке не почне грати. Коли кількість невідома, не судимо.
  function dead(item) {
    return item.Seeders !== undefined && item.Seeders !== null && item.Seeders !== '' && Number(item.Seeders) === 0;
  }

  // 23.12.2026: із 10 роздач, що є тільки на NNM-Club, за 15–20 с почали грати 2 (Kinozal: 5 із 6).
  function onlyNnm(item) {
    var trackers = String(item && item.Tracker || '').toLowerCase().split(/\s*,\s*/).filter(Boolean);
    return trackers.length > 0 && trackers.every(function (name) { return /^nnm-?club/.test(name); });
  }

  // Lampa питає список кілька разів поспіль, тож місце роздачі рахуємо один раз (поле невидиме для копій і JSON).
  function groupOf(item, want) {
    if (!item) return 6;
    if (item.csFacts === undefined) Object.defineProperty(item, 'csFacts', { value:
      { ukr: hasUkrAudio(item), rus: rusAudio(item), late: dead(item) || unplayable(item) ? 2 : onlyNnm(item) ? 1 : 0 } });
    var f = item.csFacts;
    // Російською: спершу дубляж і багатоголосі, далі одноголосі й ті, де назва мовчить, останні — без озвучки.
    return f.late + (want === 'ua' ? f.ukr ? 0 : 6 : want === 'ru' ? !f.rus ? 6 : f.rus === '?' || f.rus === 'one' ? 3 : 0 : 0);
  }

  function ukrFirst(list, want) {
    // Потрібною мовою, решта; у кожній групі роздачі лише з NNM-Club нижче, а ті, що не заграють (без роздавачів, AV1), останні.
    var groups = [[], [], [], [], [], [], [], [], []];
    list.forEach(function (item) { groups[groupOf(item, want)].push(item); });
    [].concat.apply([], groups).forEach(function (item, index) { list[index] = item; });
    return list;
  }

  function prioritize(data, card) {
    if (!data || !Array.isArray(data.Results)) return data;
    var list = data.Results.slice();
    var ordered = Object.assign({}, data);
    // Lampa може відсортувати масив на місці або замінити його після групування переглянутих.
    Object.defineProperty(ordered, 'Results', {
      enumerable: true,
      get: function () { return ukrFirst(list, wanted(card)); },
      set: function (next) { if (Array.isArray(next)) list = next; }
    });
    return ordered;
  }

  function resultKey(item) {
    var link = item.MagnetUri || item.Link || '';
    var hash = /(?:\?|&)xt=urn:btih:([a-z0-9]+)/i.exec(link);
    return hash ? hash[1].toLowerCase() : link || [item.Title, item.Size, item.Tracker].join('|');
  }

  function union(first, second) {
    var seen = Object.create(null);
    return first.concat(second).filter(function (item) {
      if (!item) return false;
      var key = resultKey(item);
      if (seen[key]) return false;
      seen[key] = true;
      return true;
    });
  }

  var eastAsianScript = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
  var latinOnly = /^[ -~\u00c0-\u024f]+$/;

  // Jac.red \u0437\u0430 \u044f\u043f\u043e\u043d\u0441\u044c\u043a\u043e\u044e \u0447\u0438 \u043a\u043e\u0440\u0435\u0439\u0441\u044c\u043a\u043e\u044e \u043d\u0430\u0437\u0432\u043e\u044e \u043c\u0430\u0439\u0436\u0435 \u043d\u0456\u0447\u043e\u0433\u043e \u043d\u0435 \u0437\u043d\u0430\u0445\u043e\u0434\u0438\u0442\u044c (\u00ab\u846c\u9001\u306e\u30d5\u30ea\u30fc\u30ec\u30f3\u00bb \u2014 0,
  // \u00abSousou no Frieren\u00bb \u2014 148). TMDB \u0443 \u043a\u0430\u0440\u0442\u0446\u0456 Lampa \u043c\u0430\u0454 alternative_titles: \u0431\u0435\u0440\u0435\u043c\u043e \u043b\u0430\u0442\u0438\u043d\u0441\u044c\u043a\u0443.
  function latinTitle(card) {
    var alt = card && card.alternative_titles;
    var list = alt && (alt.results || alt.titles);
    if (!Array.isArray(list)) return card && card.csEn || '';
    var latin = list.filter(function (item) {
      return item && typeof item.title === 'string' && item.title.trim().length >= 3 && latinOnly.test(item.title);
    });
    var pick = function (test) { for (var i = 0; i < latin.length; i++) if (test(latin[i])) return latin[i].title.trim(); };
    return pick(function (item) { return /romaji/i.test(item.type || ''); }) ||
      pick(function (item) { return (card.origin_country || []).indexOf(item.iso_3166_1) >= 0 || item.iso_3166_1 === 'JP' || item.iso_3166_1 === 'KR'; }) ||
      pick(function (item) { return item.iso_3166_1 === 'US' && !/literal/i.test(item.type || ''); }) ||
      pick(function () { return true; }) || card.csEn || '';
  }

  // Російська назва: csRu кладе телефон (torrents.js), на ТВ — з інших назв TMDB.
  function russianTitle(card) {
    var alt = card.alternative_titles, list = alt && (alt.results || alt.titles) || [];
    return card.csRu || (list.filter(function (item) { return item && item.iso_3166_1 === 'RU' && CYRILLIC.test(item.title || ''); })[0] || {}).title || '';
  }

  // Назва в ієрогліфах. Коли Jac.red знаходить картку за українською назвою, більше він ні за чим не шукає: «Чорна конюшина» давала лише
  // українські роздачі, а «Чёрный клевер / Black Clover» — ні. Тому картку питаємо ще й латинською назвою (card), а другий запит — просто
  // текст (text): він знаходить усі роздачі, де ця назва є.
  // «Burakku Kurōbā» — той самий Black Clover на слух: на трекерах тоді англійська назва, інакше в аніме ромадзі.
  function bones(name) {
    return String(name).toLowerCase().normalize('NFD').replace(/ph/g, 'f').replace(/th|c(?=[eiy])/g, 's').replace(/sh/g, 's').replace(/ch/g, 'j').replace(/ck|c|q/g, 'k').replace(/x/g, 'ks')
      .replace(/l/g, 'r').replace(/v/g, 'b').replace(/z/g, 's').replace(/[^bdfghjkmnprst]/g, '').replace(/(.)\1+/g, '$1');
  }
  function soundsLike(a, b) {
    a = bones(a); b = bones(b);
    var row = [], i, j, was, next;
    for (j = 0; j <= b.length; j++) row[j] = j;
    for (i = 1; i <= a.length; i++) for (was = row[0], row[0] = i, j = 1; j <= b.length; j++) { next = Math.min(row[j] + 1, row[j - 1] + 1, was + (a[i - 1] === b[j - 1] ? 0 : 1)); was = row[j]; row[j] = next; }
    return row[b.length] <= Math.max(1, Math.floor(Math.max(a.length, b.length) / 4));
  }
  function latinNames(card) {
    var alt = card && card.alternative_titles, us = (alt && (alt.results || alt.titles) || []).filter(function (t) { return t && t.iso_3166_1 === 'US' && !t.type && latinOnly.test(t.title || ''); })[0];
    var heard = latinTitle(card), en = card && card.csEn || us && us.title || '', kinds = card && (card.genres || []).map(function (g) { return g.id; }).concat(card.genre_ids || []) || [];
    if (!latinOnly.test(en)) en = '';
    if (!heard && !en) return null;
    var text = !en || heard && kinds.indexOf(16) >= 0 && !soundsLike(heard, en) || heard && !kinds.length && !soundsLike(heard, en) ? heard : en;
    return {text: text, card: [en, heard].filter(function (n) { return n && n !== text; })[0] || text};
  }
  // Англійська й російська назви (на телефоні їх кладе torrents.js).
  function learnNames(card, done) {
    var L = typeof window === 'undefined' ? null : window.Lampa, over = false, timer;
    if (!card || !card.id || card.csEn !== undefined || !L || !L.TMDB || !L.Reguest) return done();
    function end(json) {
      if (over) return;
      over = true; clearTimeout(timer);
      card.csEn = json && (json.name || json.title) || '';
      (json && json.translations && json.translations.translations || []).forEach(function (t) { if (t.iso_639_1 === 'ru' && t.data) card.csRu = t.data.name || t.data.title || ''; });
      if (json && !card.alternative_titles) card.alternative_titles = json.alternative_titles;
      done();
    }
    timer = setTimeout(end, 5000);
    try { new L.Reguest().silent(L.TMDB.api((card.name ? 'tv/' : 'movie/') + card.id + '?api_key=' + L.TMDB.key() + '&language=en-US&append_to_response=alternative_titles,translations'), end, function () { end(); }); } catch (e) { end(); }
  }
  // Одне слово («Monster») є й у чужих назвах: лишаємо роздачі, де якась із назв з нього починається.
  function ofName(list, name) {
    function flat(t) { return String(t || '').toLowerCase().replace(/[^0-9a-zа-яіїєґё]+/g, ' ').trim(); }
    var want = flat(name);
    if (want.indexOf(' ') > 0) return list;
    return list.filter(function (item) { return String(item.Title || '').split(/[\/|\[\]()]/).some(function (part) { part = flat(part); return part === want || part.indexOf(want + ' ') === 0; }); });
  }

  function alternateNames(params, selected) {
    if (!params) return [];
    if (Array.isArray(params.claudeSearchAliases)) return params.claudeSearchAliases;
    if (params.component !== 'torrents' || params.clarification || params.from_search) return [];
    var card = params.movie || {};
    var names = eastAsianScript.test(selected) ? [card.title, card.name, params.search_two] :
      [params.search_two, card.title, card.name];
    if (wanted(card) === 'ru') names.unshift(russianTitle(card));
    return names.filter(function (value) {
      return typeof value === 'string' && !eastAsianScript.test(value);
    });
  }

  // Jac.red на другий запит поспіль часто відповідає 429, а Lampa передає замість коду лише
  // «Парсер не відповідає». Тому запасний пошук після будь-якої помилки повторюємо з паузою.
  var RETRY_DELAYS = [3000, 8000];

  function install(parser, options) {
    if (!parser || typeof parser.get !== 'function' || parser.claudeUkrTorrentPriority) return;
    var delays = options && Array.isArray(options.retryDelays) ? options.retryDelays : RETRY_DELAYS;
    var get = parser.get;
    parser.claudeUkrTorrentPriority = true;
    parser.get = function (params, done, fail) {
      var context = this;
      if (params && params.component === 'torrents' && !params.clarification && !params.from_search &&
          eastAsianScript.test(String(params.search || '')) && !params.csNames) {
        return learnNames(params.movie, function () {
          var names = latinNames(params.movie), card = params.movie || {}, more = {}, title = card.title || card.name;
          if (!names) return parser.get.call(context, Object.assign({}, params, { csNames: {} }), done, fail);
          more.original_title = names.card;
          if (!title || eastAsianScript.test(title)) more.title = card.csRu || names.text;
          parser.get.call(context, Object.assign({}, params, { search: names.text, claudeOriginalSearch: params.search, csNames: names, movie: Object.assign({}, card, more) }), done, fail);
        });
      }
      var selected = String(params && params.search || '').trim().toLowerCase();
      var second = params && params.csNames && params.csNames.text || alternateNames(params, selected).find(function (value) {
        return typeof value === 'string' && value.trim().length >= 3 && value.length <= 180 && value.trim().toLowerCase() !== selected;
      });
      if (!second) return get.call(context, params, function (data) { done(prioritize(data, params && params.movie)); }, fail);

      var firstError;
      function searchSecond(first, attempt) {
        attempt = attempt || 0;
        var fallback = Object.assign({}, params, { search: second.trim(), clarification: true, from_search: true });
        return get.call(context, fallback, function (response) {
          var firstList = first && Array.isArray(first.Results) ? first.Results : [];
          var nextList = response && Array.isArray(response.Results) ? response.Results : [];
          if (params.csNames) nextList = ofName(nextList, second);
          done(prioritize(Object.assign({}, response, first, { Results: union(firstList, nextList) }), params && params.movie));
        }, function (error) {
          if (first && attempt < delays.length) {
            return setTimeout(function () { searchSecond(first, attempt + 1); }, delays[attempt]);
          }
          if (first) done(prioritize(first, params && params.movie));
          else fail(firstError || error);
        });
      }
      return get.call(context, params, searchSecond, function (error) {
        firstError = error;
        if (/429|too many requests/i.test(String(error))) fail(error);
        else searchSecond(null);
      });
    };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { install: install };
  if (typeof window === 'undefined') return;
  window.csRusAudio = rusAudio;
  window.csUkrMarks = ukrMarks;
  window.csUkrAudio = hasUkrAudio;   // тим самим правилом позначає роздачі phone.js
  if (window.Lampa && window.Lampa.Parser) install(window.Lampa.Parser);
  else {
    var timer = setInterval(function () {
      if (!window.Lampa || !window.Lampa.Parser) return;
      clearInterval(timer);
      install(window.Lampa.Parser);
    }, 250);
    setTimeout(function () { clearInterval(timer); }, 15000);
  }
})();
