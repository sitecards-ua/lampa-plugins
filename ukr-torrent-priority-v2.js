/* Українські аудіодоріжки першими в результатах торентів Lampa. */
(function () {
  'use strict';

  function isUkr(value) {
    return /^(?:uk|ukr|uk[-_]ua|ukrainian|українська)$/i.test(String(value || '').trim());
  }

  function hasUkrAudio(item) {
    if (!item) return false;
    // Спершу самі доріжки: у languages бувають і мови субтитрів.
    var streams = Array.isArray(item.ffprobe) ? item.ffprobe : item.ffprobe && item.ffprobe.streams;
    var audio = Array.isArray(streams) ? streams.filter(function (track) { return track && track.codec_type === 'audio'; }) : [];
    var named = audio.filter(function (track) { return track.tags && track.tags.language && track.tags.language !== 'und'; });
    if (named.some(function (track) { return isUkr(track.tags.language); })) return true;
    if (named.length && named.length === audio.length) return false;
    var languages = Array.isArray(item.languages) ? item.languages.filter(Boolean) : [];
    if (languages.length) return languages.some(isUkr);
    if (named.length) return false;
    var title = String(item.Title || '');
    var release = title.search(/\b(?:web[ -]?(?:dl|rip)|blu[ -]?ray|bdrip|hdtv|[247]?[0-9]{3}p|4k|h[ .]?26[45]|hevc)\b/i);
    if (release < 0) return false;
    var audioTags = title.slice(release).split(/(?:\b(?:sub(?:title)?s?|srt)\b|субтитр\w*)/i)[0];
    return /(?:^|[\s[(|/+,.\-])(?:ukr|українська\s+озвучка|укр\.?\s+дубляж)(?=$|[\s\])|/+,.\-])/i.test(audioTags);
  }

  // 23.12.2026: із 10 роздач, що є тільки на NNM-Club, за 15–20 с почали грати 2 (Kinozal: 5 із 6).
  function onlyNnm(item) {
    var trackers = String(item && item.Tracker || '').toLowerCase().split(/\s*,\s*/).filter(Boolean);
    return trackers.length > 0 && trackers.every(function (name) { return /^nnm-?club/.test(name); });
  }

  function ukrFirst(list) {
    // Українські, решта; у кожній групі роздачі лише з NNM-Club останні.
    var groups = [[], [], [], []];
    list.forEach(function (item) { groups[(hasUkrAudio(item) ? 0 : 2) + (onlyNnm(item) ? 1 : 0)].push(item); });
    [].concat.apply([], groups).forEach(function (item, index) { list[index] = item; });
    return list;
  }

  function prioritize(data) {
    if (!data || !Array.isArray(data.Results)) return data;
    var list = data.Results.slice();
    var ordered = Object.assign({}, data);
    // Lampa може відсортувати масив на місці або замінити його після групування переглянутих.
    Object.defineProperty(ordered, 'Results', {
      enumerable: true,
      get: function () { return ukrFirst(list); },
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
    if (!Array.isArray(list)) return '';
    var latin = list.filter(function (item) {
      return item && typeof item.title === 'string' && item.title.trim().length >= 3 && latinOnly.test(item.title);
    });
    var pick = function (test) { for (var i = 0; i < latin.length; i++) if (test(latin[i])) return latin[i].title.trim(); };
    return pick(function (item) { return /romaji/i.test(item.type || ''); }) ||
      pick(function (item) { return (card.origin_country || []).indexOf(item.iso_3166_1) >= 0 || item.iso_3166_1 === 'JP' || item.iso_3166_1 === 'KR'; }) ||
      pick(function (item) { return item.iso_3166_1 === 'US' && !/literal/i.test(item.type || ''); }) ||
      pick(function () { return true; }) || '';
  }

  function alternateNames(params, selected) {
    if (!params) return [];
    if (Array.isArray(params.claudeSearchAliases)) return params.claudeSearchAliases;
    if (params.component !== 'torrents' || params.clarification || params.from_search) return [];
    var card = params.movie || {};
    var names = eastAsianScript.test(selected) ? [card.title, card.name, params.search_two] :
      [params.search_two, card.title, card.name];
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
          eastAsianScript.test(String(params.search || ''))) {
        var latin = latinTitle(params.movie);
        if (latin) params = Object.assign({}, params, { search: latin, claudeOriginalSearch: params.search });
      }
      var selected = String(params && params.search || '').trim().toLowerCase();
      var second = alternateNames(params, selected).find(function (value) {
        return typeof value === 'string' && value.trim().length >= 3 && value.length <= 180 && value.trim().toLowerCase() !== selected;
      });
      if (!second) return get.call(context, params, function (data) { done(prioritize(data)); }, fail);

      var firstError;
      function searchSecond(first, attempt) {
        attempt = attempt || 0;
        var fallback = Object.assign({}, params, { search: second.trim(), clarification: true, from_search: true });
        return get.call(context, fallback, function (response) {
          var firstList = first && Array.isArray(first.Results) ? first.Results : [];
          var nextList = response && Array.isArray(response.Results) ? response.Results : [];
          done(prioritize(Object.assign({}, response, first, { Results: union(firstList, nextList) })));
        }, function (error) {
          if (first && attempt < delays.length) {
            return setTimeout(function () { searchSecond(first, attempt + 1); }, delays[attempt]);
          }
          if (first) done(prioritize(first));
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
