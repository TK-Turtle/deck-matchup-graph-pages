(function () {
  var NOTICE_ID = "dmg-deck-import-notice";
  var FALLBACK_TARGET = "https://tk-turtle.github.io/deck-matchup-graph-pages/";

  function resolveTargetUrl() {
    try {
      var cur = document.currentScript;
      if (cur && cur.src) {
        return new URL("../", cur.src).href;
      }
    } catch (e) {}
    return FALLBACK_TARGET;
  }

  function showNotice(message, isError, linkUrl) {
    var prev = document.getElementById(NOTICE_ID);
    if (prev) prev.remove();
    var bar = document.createElement("div");
    bar.id = NOTICE_ID;
    bar.style.cssText =
      "position:fixed;top:0;left:0;right:0;z-index:2147483647;" +
      "padding:12px 16px;font-family:sans-serif;font-size:14px;line-height:1.5;" +
      "display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;" +
      "box-shadow:0 4px 16px rgba(0,0,0,0.45);" +
      (isError
        ? "background:#7f1d1d;color:#fee2e2;border-bottom:2px solid #ef4444;"
        : "background:#09090b;color:#e4e4e7;border-bottom:2px solid #38bdf8;");

    var textSpan = document.createElement("span");
    textSpan.textContent = message;
    bar.appendChild(textSpan);

    var actions = document.createElement("div");
    actions.style.cssText = "display:flex;align-items:center;gap:8px;";

    if (linkUrl) {
      var openBtn = document.createElement("a");
      openBtn.href = linkUrl;
      openBtn.target = "_blank";
      openBtn.rel = "noopener";
      openBtn.textContent = "相性グラフで開く →";
      openBtn.style.cssText =
        "background:#0284c7;color:#fff;padding:6px 12px;border-radius:6px;" +
        "text-decoration:none;font-weight:700;font-size:13px;";
      actions.appendChild(openBtn);
    }

    var closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.textContent = "✕";
    closeBtn.style.cssText =
      "background:rgba(255,255,255,0.14);color:#fff;border:none;border-radius:6px;" +
      "padding:4px 10px;cursor:pointer;font-size:13px;";
    closeBtn.onclick = function () {
      bar.remove();
    };
    actions.appendChild(closeBtn);
    bar.appendChild(actions);
    document.body.appendChild(bar);
  }

  function encodeBase64Url(str) {
    var bytes = new TextEncoder().encode(str);
    var bin = "";
    for (var i = 0; i < bytes.length; i++) {
      bin += String.fromCharCode(bytes[i]);
    }
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function collectDeckCards(mainCards, cardDict) {
    var counts = new Map();
    var list = Array.isArray(mainCards) ? mainCards : [];
    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      if (!item) continue;
      var cid = item.mainCardId != null ? item.mainCardId : item.cardId;
      if (cid == null) continue;
      var key = String(cid);
      counts.set(key, (counts.get(key) || 0) + 1);
    }

    var cards = [];
    var unresolved = [];
    counts.forEach(function (qty, cid) {
      var meta = cardDict && (cardDict[cid] || cardDict[Number(cid)]);
      var name = meta && meta.name ? String(meta.name).replace(/\s+/g, " ").trim() : "";
      if (name) {
        cards.push([name, qty]);
      } else {
        unresolved.push(cid);
      }
    });
    return { cards: cards, unresolved: unresolved };
  }

  function pickExtraZone(obj, keys) {
    if (!obj) return [];
    for (var i = 0; i < keys.length; i++) {
      var val = obj[keys[i]];
      if (Array.isArray(val) && val.length > 0) return val;
    }
    return [];
  }

  function buildDeckPayload(deckObj, fallbackName, cardDict) {
    var mainRes = collectDeckCards(deckObj && deckObj.mainCards, cardDict);
    var hyperRaw = pickExtraZone(deckObj, [
      "hyperSpatialCards",
      "hyperspatialCards",
      "psychicCards",
      "extraCards",
      "superDimensionCards"
    ]);
    var grRaw = pickExtraZone(deckObj, [
      "grCards",
      "gacharangeCards",
      "gachaRangeCards",
      "grDeckCards"
    ]);
    var extRaw = pickExtraZone(deckObj, [
      "externalCards",
      "kindanCards",
      "forbiddenCards",
      "zeronCards",
      "dormageddonCards",
      "specialCards",
      "startCards"
    ]);
    var hyperRes = collectDeckCards(hyperRaw, cardDict);
    var grRes = collectDeckCards(grRaw, cardDict);
    var extRes = collectDeckCards(extRaw, cardDict);
    if (!mainRes.cards.length && !hyperRes.cards.length && !grRes.cards.length && !extRes.cards.length) {
      return null;
    }
    var payload = {
      name: (deckObj && deckObj.name && String(deckObj.name).trim()) || fallbackName,
      cards: mainRes.cards,
      source: "deck-maker",
    };
    if (hyperRes.cards.length) payload.hyperspatial = hyperRes.cards;
    if (grRes.cards.length) payload.gr = grRes.cards;
    if (extRes.cards.length) payload.external = extRes.cards;
    return payload;
  }

  function extractFromDeckMaker() {
    var path = window.location.pathname || "";
    var storeState = window.$nuxt && window.$nuxt.$store && window.$nuxt.$store.state;
    var cardDict = (storeState && storeState.dm && storeState.dm.cards) || {};

    var deckMatch = /^\/dm\/decks\/([0-9a-f-]{36})(?:\/edit)?\/?$/i.exec(path);
    if (deckMatch) {
      var deckId = deckMatch[1];
      var byIds = storeState && storeState.dmDeck && storeState.dmDeck.byIds;
      var deckObj = byIds && byIds[deckId];
      if (!deckObj) {
        return {
          ok: false,
          message: "デッキがまだ読み込まれていません。画面の表示完了後にもう一度押してください。",
        };
      }
      var payload = buildDeckPayload(deckObj, "DECK MAKER デッキ", cardDict);
      if (!payload) {
        return { ok: false, message: "デッキのカードが見つかりませんでした。" };
      }
      return { ok: true, payload: payload };
    }

    if (/^\/dm\/decks\/new\/?$/i.test(path)) {
      var raw = null;
      try {
        raw = window.localStorage.getItem("DMDeckEditState");
      } catch (e) {}
      if (!raw) {
        return {
          ok: false,
          message: "新規作成中のデッキが見つかりません。カードを追加してから押してください。",
        };
      }
      var draft = null;
      try {
        draft = JSON.parse(raw);
      } catch (e) {
        return { ok: false, message: "作成中デッキの読み込みに失敗しました。" };
      }
      var draftPayload = buildDeckPayload(draft, "DECK MAKER 新規デッキ", cardDict);
      if (!draftPayload) {
        return {
          ok: false,
          message: "デッキにカードが追加されていません。カードを追加してから押してください。",
        };
      }
      return { ok: true, payload: draftPayload };
    }

    return {
      ok: false,
      message: "DECK MAKER のデュエマデッキ画面（詳細・編集・新規作成）で実行してください。",
    };
  }

  var host = window.location.hostname || "";
  if (!/(^|\.)deck-maker\.com$/i.test(host)) {
    showNotice("このブックマークレットは DECK MAKER (deck-maker.com) のデュエマデッキ画面で実行してください。", true);
    return;
  }

  var extracted = extractFromDeckMaker();
  if (!extracted.ok) {
    showNotice("DMデッキ取込エラー: " + extracted.message, true);
    return;
  }

  function sumZone(arr) {
    var s = 0;
    if (!Array.isArray(arr)) return 0;
    for (var j = 0; j < arr.length; j++) s += arr[j][1] || 0;
    return s;
  }
  var total = sumZone(extracted.payload.cards) + sumZone(extracted.payload.hyperspatial) + sumZone(extracted.payload.gr) + sumZone(extracted.payload.external);
  var encoded = encodeBase64Url(JSON.stringify(extracted.payload));
  var targetUrl = resolveTargetUrl() + "#dm-import=" + encoded;

  var opened = window.open(targetUrl, "_blank", "noopener");
  if (opened) {
    showNotice("「" + extracted.payload.name + "」（" + total + "枚）を Deck Matchup Graph へ送信しました。", false, targetUrl);
  } else {
    showNotice("ポップアップがブロックされました。下のボタンから「" + extracted.payload.name + "」（" + total + "枚）を開いてください。", false, targetUrl);
  }
})();
