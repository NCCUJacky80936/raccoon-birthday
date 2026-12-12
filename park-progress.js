"use strict";

const BirthdayParkProgress = (() => {
  const mergeKey = "raccoon-birthday.ugly-merge.v1";
  const mergeStampTier = 7;
  const mergeCollectionSize = 10;
  const wallyCoreKeys = Object.freeze({
    shifen: "raccoon-birthday.wally.v1",
    qingtiangang: "raccoon-birthday.wally.qingtiangang.v1",
    bangkok: "raccoon-birthday.wally.bangkok.v1",
    chishang: "raccoon-birthday.wally.chishang.v1",
    day6: "raccoon-birthday.wally.day6.v1",
  });
  const wallyBonusKeys = Object.freeze({
    seoul: "raccoon-birthday.wally.seoul.v1",
  });
  const wallyKeys = Object.freeze({ ...wallyCoreKeys, ...wallyBonusKeys });
  const dateKey = "birthday-park-christmas-date-cleared-v1";
  const requiredDateLevels = 18;
  const dateLevelCount = 30;

  function warnStorage() {
    let warning = document.getElementById('save-warning');
    if (!warning) {
      warning = document.createElement('button');
      warning.id = 'save-warning';
      warning.type = 'button';
      warning.setAttribute('role', 'alert');
      warning.textContent = '進度無法儲存，離開後可能消失。請確認瀏覽器允許儲存資料。點此關閉';
      warning.onclick = () => warning.remove();
    }
    (document.querySelector('dialog[open]') || document.body).append(warning);
  }

  document.addEventListener('toggle', event => {
    if (event.target.tagName === 'DIALOG' && document.getElementById('save-warning')) warnStorage();
  }, true);

  function stampCount() {
    return Number(hasMergeStamp()) + Number(Object.values(wallyCoreKeys).every(key => readWallyBest(key) !== null))
      + Number(countRequiredDateClears() === requiredDateLevels);
  }

  function readStored(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      warnStorage();
      return null;
    }
  }

  function readJson(key) {
    try {
      return JSON.parse(readStored(key));
    } catch {
      return null;
    }
  }

  function readMergeProgress() {
    return readJson(mergeKey) ?? {};
  }

  function readMergeCollection(saved = readMergeProgress(), tierCount = mergeCollectionSize) {
    const tiers = new Set([0]);
    if (Array.isArray(saved.discoveredTiers)) {
      for (const tier of saved.discoveredTiers) {
        if (Number.isInteger(tier) && tier > 0 && tier < tierCount) tiers.add(tier);
      }
    }
    return tiers;
  }

  function hasMergeStamp(saved = readMergeProgress()) {
    // Older saves recorded the highest tier reached before storing stamps separately.
    return Boolean(saved.stampEarned ?? (Number(saved.greatestTier) >= 5));
  }

  function readWallyBest(key) {
    const seconds = Number(readStored(key));
    return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
  }

  function readDateClears(levelCount = dateLevelCount) {
    const saved = readJson(dateKey);
    return new Set(Array.isArray(saved) ? saved.filter((index) => Number.isInteger(index) && index >= 0 && index < levelCount) : []);
  }

  function countRequiredDateClears(cleared = readDateClears()) {
    let count = 0;
    for (let index = 0; index < requiredDateLevels; index += 1) {
      if (cleared.has(index)) count += 1;
    }
    return count;
  }

  return Object.freeze({
    stampCount, warnStorage,
    mergeKey, mergeStampTier, mergeCollectionSize, readMergeProgress, readMergeCollection, hasMergeStamp,
    wallyCoreKeys, wallyBonusKeys, wallyKeys, readWallyBest,
    dateKey, requiredDateLevels, dateLevelCount, readDateClears, countRequiredDateClears,
  });
})();
