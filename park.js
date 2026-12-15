"use strict";

const $ = (id) => document.getElementById(id);
const {
  hasMergeStamp, mergeStampTier, mergeCollectionSize, readMergeProgress, readMergeCollection,
  wallyCoreKeys, wallyBonusKeys, readWallyBest,
  requiredDateLevels, dateLevelCount, readDateClears, countRequiredDateClears,
} = BirthdayParkProgress;
const wallyRecords = Object.entries(wallyCoreKeys);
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

  $("merge-goal").textContent = "合出 Lv." + (mergeStampTier + 1);
  $("wally-goal").textContent = "找回 " + found + " / " + wallyRecords.length;
  $("date-goal").textContent = "主線 " + dateCleared + " / " + requiredDateLevels;
  $("merge-bonus").textContent = mergeRemaining ? `加碼・造型 ${mergeCollectionSize - mergeRemaining} / 10` : `${mergeCollectionSize} 個造型全解鎖`;
  $("date-bonus").textContent = dateRemaining ? `加碼・${dateClears.size} / ${dateLevelCount}` : `${dateLevelCount} 關全破`;
  $("wally-card").href = found && pendingMaps.length
    ? "wally/?map=" + pendingMaps[0][0] + "&v=leaf2"
    : "wally/?v=leaf2";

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
  $("star-seoul-label").textContent = "景福宮";
  $("star-seoul-status").textContent = seoulEarned ? "已獲得星星" : "尚未獲得星星";

  const total = Object.values(lights).filter(Boolean).length;
  const stampTotal = Object.keys(lights).length;
  const unlocked = total === stampTotal;
  $("stamp-count").textContent = total + " / " + stampTotal;
  reveal.hidden = !unlocked;
  $('stamp-guide').hidden = unlocked;
  $('open-book').hidden = !unlocked;
  if (unlocked) celebrate();
  revealBonus.hidden = mergeRemaining !== 0 || dateRemaining !== 0 || !seoulEarned;
}

reveal.addEventListener("click", () => {
  updatePark();
  if (reveal.hidden) return;
  if (!giftDialog.firstElementChild) {
    giftDialog.append($("gift-ticket").content.cloneNode(true));
    $("gift-photo").src = "assets/steam-air-fryer.webp";
    $("open-telegram").addEventListener("click", () => {
      const message = "我通關了🥳🥳🥳 想再跟您約時間拿小米氣炸鍋！";
      const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
        || (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
      // Telegram Desktop requires a nonempty first field and inserts it as draft text.
      const share = mobile ? "tg://msg?text=" : "tg://msg_url?url=";
      window.location.assign(share + encodeURIComponent(message));
    });
  }
  giftDialog.showModal();
});

function setupVoucher(ticket, caption) {
  if (ticket.querySelector('.voucher-share')) return;
  ticket.querySelector('.ticket-copy').append($('voucher-actions').content.cloneNode(true));
  const share = ticket.querySelector('.voucher-share');
  const save = ticket.querySelector('.voucher-save');
  const status = ticket.querySelector('.voucher-status');
  save.href = ticket.querySelector('.voucher-image').src;
  save.download = ticket.querySelector('h2').textContent + '.png';
  ticket.querySelector('.voucher-caption').textContent = caption;
  const options = ticket.querySelector('.voucher-options');
  const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  ticket.querySelector('.voucher-send').href =
    (mobile ? 'tg://msg?text=' : 'tg://msg_url?url=') + encodeURIComponent(caption);
  ticket.querySelector('.voucher-copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(caption);
      status.textContent = '已複製，貼到 Telegram 的圖片說明即可。';
    } catch {
      status.textContent = '請長按下方文字複製。';
    }
  };
  // Prepare the file ahead of the tap so native sharing keeps user activation.
  let payload;
  async function prepareTicket() {
    share.disabled = true;
    try {
      const response = await fetch(save.href, { signal: AbortSignal.timeout?.(8000) });
      if (!response.ok) return;
      const blob = await response.blob();
      if (blob.type !== 'image/png') return;
      save.href = URL.createObjectURL(blob);
      if (!navigator.share || !navigator.canShare) return;
      const file = new File([blob], save.download, { type: blob.type });
      const data = { files: [file], text: caption };
      if (navigator.canShare(data)) payload = data;
    } catch {
      // The original image link still works without file sharing.
    } finally { share.disabled = false; }
  }
  prepareTicket();
  const manual = '請在 Telegram 選人，再附上下載的券圖。也可以長按上方圖片儲存。';
  let claimed = false;
  share.onclick = async () => {
    if (!claimed) save.click();
    claimed = true;
    options.hidden = false;
    share.textContent = '再次分享';
    if (!payload) {
      share.hidden = true;
      status.textContent = manual;
      return;
    }
    share.disabled = true;
    try {
      await navigator.share(payload);
      status.textContent = '若 Telegram 沒有帶入圖說，可複製下方文字。';
    } catch (error) {
      status.textContent = error.name === 'AbortError' ? '已取消分享，兌換券仍可隨時開啟。' : manual;
    } finally {
      share.disabled = false;
    }
  };
}

revealBonus.addEventListener("click", () => {
  updatePark();
  if (revealBonus.hidden) return;
  setupVoucher(bonusDialog, '謝謝黑貓大帥哥的德國大餐🍽️');
  bonusDialog.showModal();
});

window.addEventListener("pageshow", updatePark);
window.addEventListener("storage", updatePark);
updatePark();

function celebrate() {
  const key = 'birthday-celebrated-v1';
  try {
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, '1');
  } catch { BirthdayParkProgress.warnStorage(); return; }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.querySelectorAll('.seal-mark').forEach((seal, i) => {
    seal.animate([{ scale: 1.8, opacity: 0 }, { scale: .9, opacity: 1 }, { scale: 1 }],
      { delay: i * 270, duration: 390, fill: 'backwards' });
  });
  for (let i = 0; i < 32; i++) {
    const bit = document.createElement('i');
    bit.className = 'confetti';
    bit.style.left = Math.random() * 98 + '%';
    bit.style.background = ['#86b779', '#c7ddb2', '#86c853'][i % 3];
    document.body.append(bit);
    bit.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(95dvh) rotate(600deg)', opacity: 0 }],
      { delay: 650 + Math.random() * 350, duration: 1500, fill: 'both' }).onfinish = () => bit.remove();
  }
}

$('open-book').onclick = () => {
  const pages = $('pages');
  pages.replaceChildren();
  function add(tag, text) {
    const el = document.createElement(tag);
    el.textContent = text;
    pages.append(el);
    return el;
  }
  for (const [id, memory] of Object.entries(birthdayMemories)) {
    if (!readWallyBest(BirthdayParkProgress.wallyKeys[id])) continue;
    add('h3', memory.title);
    for (const photo of memory.photos) {
      const img = add('img', '');
      img.alt = memory.title;
      img.loading = 'lazy';
      img.src = 'wally/photos/' + photo + '.webp';
    }
    add('p', memory.text);
  }
  add('h3', '黑貓與浣熊的聖誕約會');
  const reunion = $('date-card').querySelector('.preview').cloneNode(true);
  pages.append(reunion);
  add('p', '赴約成功！一起走過了 ' + readDateClears().size + ' 關。');
  add('h3', '浣熊的造型收藏');
  const gallery = add('div', '');
  gallery.className = 'portraits';
  for (const tier of [...readMergeCollection()].sort((a,b) => a-b)) {
    const img = new Image();
    img.src = 'assets/ugly' + (tier + 1) + '.webp';
    img.alt = '第 ' + (tier + 1) + ' 級造型';
    gallery.append(img);
  }
  $('book').showModal();
  $('book').scrollTop = 0;
};
