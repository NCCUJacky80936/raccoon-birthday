"use strict";

const $ = (id) => document.getElementById(id);
const {
  hasMergeStamp, mergeStampTier, mergeCollectionSize, readMergeProgress, readMergeCollection,
  wallyCoreKeys, wallyBonusKeys, readWallyBest,
  requiredDateLevels, dateLevelCount, readDateClears, countRequiredDateClears,
} = BirthdayParkProgress;
const wallyRecords = Object.entries(wallyCoreKeys);
const stampMain = $("stamp-main");
const reveal = $("reveal-gift");
const giftDialog = $("gift-dialog");
const revealBonus = $("reveal-bonus");
const bonusDialog = $("bonus-dialog");

function updatePark() {
  const pendingMaps = wallyRecords.filter(([, key]) => readWallyBest(key) === null);
  const found = wallyRecords.length - pendingMaps.length;
  const mergeProgress = readMergeProgress();
  const dateClears = readDateClears();
  const dateCleared = countRequiredDateClears(dateClears);
  const lights = { merge: hasMergeStamp(mergeProgress), wally: !pendingMaps.length, date: dateCleared === requiredDateLevels };
  const mergeRemaining = mergeCollectionSize - readMergeCollection(mergeProgress).size;
  const dateRemaining = dateLevelCount - dateClears.size;
  const seoulEarned = readWallyBest(wallyBonusKeys.seoul) !== null;

  $("merge-goal").textContent = "目標 Lv." + (mergeStampTier + 1);
  $("wally-goal").textContent = found + " / " + wallyRecords.length;
  $("date-goal").textContent = dateCleared + " / " + requiredDateLevels;
  $("merge-bonus").textContent = mergeRemaining ? `還差 ${mergeRemaining} 個造型` : `${mergeCollectionSize} 個造型全解鎖`;
  $("date-bonus").textContent = dateRemaining ? `還差 ${dateRemaining} 關` : `${dateLevelCount} 關全破`;
  $("wally-card").href = found && pendingMaps.length
    ? "wally/?map=" + pendingMaps[0][0] + "&v=seoul"
    : "wally/?v=seoul";

  for (const [game, lit] of Object.entries(lights)) {
    $(game + "-card").classList.toggle("is-complete", lit);
    $("seal-" + game).classList.toggle("is-complete", lit);
    $("seal-" + game).setAttribute("aria-label", { merge: "合成機", wally: "尋找 Wally", date: "聖誕約會" }[game] + (lit ? "，已蓋章" : "，待蓋章"));
    const status = $(game + "-status").firstElementChild;
    status.classList.toggle("sr-only", !lit);
    status.textContent = lit ? (game === "wally" ? "已完成" : "已蓋章") : "未完成";
  }

  for (const [game, remaining] of Object.entries({ merge: mergeRemaining, date: dateRemaining })) {
    const earned = remaining === 0;
    $("star-" + game).classList.toggle("is-earned", earned);
    $("star-" + game + "-status").textContent = earned ? "已獲得星星" : "尚未獲得星星";
  }
  const seoulProgress = seoulEarned ? "1 / 1" : "0 / 1";
  $("star-seoul").classList.toggle("is-earned", seoulEarned);
  $("star-seoul").title = "景福宮韓服加碼地圖：" + seoulProgress;
  $("star-seoul").setAttribute("aria-label", "景福宮韓服加碼地圖，" + seoulProgress + "，" + (seoulEarned ? "已獲得星星" : "尚未獲得星星"));
  $("star-seoul-label").textContent = "景福宮加碼 " + seoulProgress;
  $("star-seoul-status").textContent = seoulEarned ? "已獲得星星" : "尚未獲得星星";

  const total = Object.values(lights).filter(Boolean).length;
  const stampTotal = Object.keys(lights).length;
  const unlocked = total === stampTotal;
  $("stamp-count").textContent = total + " / " + stampTotal;
  reveal.hidden = !unlocked;
  stampMain.classList.toggle("is-unlocked", unlocked);
  revealBonus.hidden = mergeRemaining !== 0 || dateRemaining !== 0 || !seoulEarned;
}

reveal.addEventListener("click", () => {
  updatePark();
  if (reveal.hidden) return;
  if (!giftDialog.firstElementChild) {
    giftDialog.append($("gift-ticket").content.cloneNode(true));
    $("gift-photo").src = "assets/steam-air-fryer.webp";
    $("open-telegram").addEventListener("click", () => {
      const message = "我通關了🥳🥳🥳";
      const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
        || (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
      // Telegram Desktop requires a nonempty first field and inserts it as draft text.
      const share = new URL(mobile ? "tg://msg" : "tg://msg_url");
      share.searchParams.set(mobile ? "text" : "url", message);
      window.location.assign(share.href);
    });
  }
  giftDialog.showModal();
});

stampMain.addEventListener("click", (event) => {
  if (reveal.hidden || reveal.contains(event.target)) return;
  reveal.focus({ preventScroll: true });
  reveal.click();
});

revealBonus.addEventListener("click", () => {
  updatePark();
  if (!revealBonus.hidden) bonusDialog.showModal();
});

window.addEventListener("pageshow", updatePark);
window.addEventListener("storage", updatePark);
updatePark();
