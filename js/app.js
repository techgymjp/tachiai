// Android アプリ版だけの画面と機能（広告、戻るボタン、共有メニュー、一時停止、やり直し）。
// Web 版では読み込まない。ゲームの進行は main.js にあり、ここからは hooks を呼ぶだけ。
import { makeAds } from './ads.js';
import { appTexts } from './i18n_app.js';
import { APP_VERSION } from './build-info.js';

const $ = (id) => document.getElementById(id);
const PRIVACY = { ja: 'https://techgym.jp/privacy-policy/', en: 'https://techgym.jp/privacy-policy-en/' };

export function startApp(hooks) {
  const { App, Share, AdMob } = window.Capacitor.Plugins;
  document.documentElement.classList.add('app');
  const add = (parent, html) => parent.insertAdjacentHTML('beforeend', html);
  add(document.body, `
    <section id="pause" class="veil" hidden><h2 data-t="app_paused"></h2><div class="menu"><button id="resume" class="main" data-t="app_resume"></button><button id="pauseTop" data-t="app_top"></button></div></section>
    <section id="offer" class="veil" hidden><h2 id="offerKeep"></h2><div class="menu"><button id="offerWatch" class="main" data-t="app_watch"></button><button id="offerNo" data-t="app_giveUp"></button></div><p id="offerNote" class="note" aria-live="polite"></p></section>`);
  add(document.querySelector('#help .sheet'), '<p id="appInfo" class="note"><a id="privacy" target="_blank" rel="noopener" data-t="app_privacy"></a><a id="adPref" href="#" data-t="app_adPref" hidden></a><span id="appVer" dir="ltr"></span></p>');
  $('result').querySelector('.row').insertAdjacentHTML('afterbegin', '<button id="again" class="main" data-t="app_again"></button>');
  $('share').classList.remove('main');
  $('appVer').textContent = APP_VERSION;

  const ads = makeAds(AdMob, { onShow: hooks.quiet, onClose: hooks.sound });
  ads.initDone.then(() => { $('adPref').hidden = !ads.privacyRequired; });
  $('adPref').onclick = (e) => { e.preventDefault(); ads.privacyOptions(); };

  let busy = false;
  async function breakThen(next) { // 全画面の広告をはさんでから次へ進む。二度押しは無視する
    if (busy) return; busy = true;
    try { await ads.interstitial(); } finally { busy = false; }
    next();
  }
  $('again').onclick = () => breakThen(hooks.again);
  $('resume').onclick = () => breakThen(() => { $('pause').hidden = true; hooks.resume(); });
  $('pauseTop').onclick = () => breakThen(() => { $('pause').hidden = true; hooks.top(); });

  // ---- 連勝が止まった時のやり直し（リワード広告）
  let T, offering = null, left = 0, watching = false;
  function closeOffer(redo) { $('offer').hidden = true; const done = offering; offering = null; done?.(redo); }
  $('offerNo').onclick = () => { if (!watching) closeOffer(false); };
  $('offerWatch').onclick = async () => {
    if (watching || !offering) return; watching = true;
    $('offerWatch').disabled = $('offerNo').disabled = true; $('offerNote').textContent = T.app_wait;
    const r = await ads.rewarded();
    if (r === 'unavailable') { $('offerNote').textContent = T.app_fail; await new Promise(ok => setTimeout(ok, 2000)); }
    watching = false; closeOffer(r === 'rewarded');
  };

  App.addListener('backButton', () => {
    if (busy || watching) return;
    if (!$('help').hidden) $('helpClose').click();
    else if (!$('pause').hidden) $('resume').click();
    else if (offering) closeOffer(false);
    else if (hooks.playing()) { $('pause').hidden = false; hooks.pause(); }
    else App.exitApp();
  });

  return {
    breakThen,
    banner: (on) => ads.setBanner(on),
    get paused() { return !$('pause').hidden; },
    get canOffer() { return ads.rewardable; },
    texts(lang) { $('privacy').href = PRIVACY[lang] ?? PRIVACY.en; return T = appTexts(lang); },
    offer(streak, seconds) { // やり直すなら true
      $('offerKeep').textContent = T.app_keep.replace('{n}', streak); $('offerNote').textContent = '';
      $('offerWatch').disabled = $('offerNo').disabled = false; $('offer').hidden = false; left = seconds;
      return new Promise(ok => { offering = ok; });
    },
    tick(dt) { if (offering && !watching && (left -= dt) <= 0) closeOffer(false); }, // 選ばなければ先へ進む
    async share(data) { try { await Share.share({ ...data, dialogTitle: data.dialogTitle }); } catch { /* 共有をやめた */ } },
  };
}
