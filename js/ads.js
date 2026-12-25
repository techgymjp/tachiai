// Google AdMob の広告（Android アプリのときだけ読み込む。Web 版には出ない）
import { AD_MODE } from './build-info.js';

const UNITS = {
  // Google 公式のテスト用広告ユニット
  test: { interstitial: 'ca-app-pub-3940256099942544/1033173712', rewarded: 'ca-app-pub-3940256099942544/5224354917', banner: 'ca-app-pub-3940256099942544/9214589741' },
  // 本番の広告ユニット（空の種類は、本番では出さない）。
  // アプリ ID は android/app/src/main/res/values/strings.xml の admob_app_id
  production: { interstitial: 'ca-app-pub-6411535997477460/7257848229', rewarded: 'ca-app-pub-6411535997477460/6303538407', banner: 'ca-app-pub-6411535997477460/8431329091' },
};
const RETRY_MS = 20000; // 読み込みに失敗したら、少し待って再挑戦する

export function makeAds(AdMob, { onShow, onClose }) {
  const testing = AD_MODE !== 'production', ids = UNITS[testing ? 'test' : 'production'];
  let ready = false;           // 広告をリクエストしてよい（初期化と同意確認が済んだ）
  let showing = false;
  let privacyRequired = false; // 「広告の設定」を開けるようにする必要があるか（EU など）
  const waiters = {};
  const slots = {
    inter: { id: ids.interstitial, loaded: false, pending: null, load: (o) => AdMob.prepareInterstitial(o) },
    reward: { id: ids.rewarded, loaded: false, pending: null, load: (o) => AdMob.prepareRewardVideoAd(o) },
  };

  function prepare(kind) { // 読み込めたら true。読み込み中なら同じ Promise を返す
    const s = slots[kind];
    if (!ready || !s.id) return Promise.resolve(false);
    if (s.loaded) return Promise.resolve(true);
    s.pending ??= s.load({ adId: s.id, isTesting: testing })
      .then(() => { s.loaded = true; return true; })
      .catch(() => { setTimeout(() => prepare(kind), RETRY_MS); return false; })
      .finally(() => { s.pending = null; });
    return s.pending;
  }
  function open(kind, call) { // 全画面の広告を出し、閉じたら結果を返す
    showing = true; slots[kind].loaded = false; banner(); onShow();
    return new Promise(resolve => { waiters[kind] = resolve; call().catch(() => finish(kind, false)); });
  }
  function finish(kind, result) {
    const w = waiters[kind]; if (!w) return;
    waiters[kind] = null; showing = false; onClose(); prepare(kind); w(result);
    setTimeout(banner); // 次の画面が決まってから。取組に戻る時に、一瞬だけ出ないようにする
  }

  async function init() {
    try { await AdMob.initialize({ initializeForTesting: testing }); } catch { return; }
    // EU・英国などで必要な同意の確認（必要な地域でだけ画面が出る）。確認そのものが失敗したら、不要な地域とみなして続ける
    try {
      let c = await AdMob.requestConsentInfo();
      if (c.status === 'REQUIRED' && c.isConsentFormAvailable) c = await AdMob.showConsentForm();
      ready = c.canRequestAds !== false;
      privacyRequired = c.privacyOptionsRequirementStatus === 'REQUIRED';
    } catch { ready = true; }
    AdMob.addListener('bannerAdSizeChanged', i => { height = i?.height || 0; space(); });
    AdMob.addListener('bannerAdFailedToLoad', () => { height = 0; space(); });
    let rewarded = false; // 最後まで見た時だけ true
    AdMob.addListener('interstitialAdDismissed', () => finish('inter'));
    AdMob.addListener('interstitialAdFailedToShow', () => finish('inter'));
    AdMob.addListener('onRewardedVideoAdShowed', () => { rewarded = false; });
    AdMob.addListener('onRewardedVideoAdReward', () => { rewarded = true; });
    AdMob.addListener('onRewardedVideoAdDismissed', () => finish('reward', rewarded));
    AdMob.addListener('onRewardedVideoAdFailedToShow', () => finish('reward', false));
    prepare('inter'); prepare('reward'); banner();
  }

  // ---- バナー（題名・遊び方・一時停止・結果の画面だけ。取組の間は出さない）
  let wanted = false, created = false, visible = false, height = 0;
  function space() { document.documentElement.style.setProperty('--banner-h', (visible ? height : 0) + 'px'); }
  function banner() {
    const want = wanted && !showing;
    if (!ready || !ids.banner || want === visible) return;
    visible = want; space();
    if (want && !created) {
      created = true;
      AdMob.showBanner({ adId: ids.banner, adSize: 'ADAPTIVE_BANNER', position: 'BOTTOM_CENTER', margin: 0, isTesting: testing })
        .catch(() => { created = visible = false; space(); });
    } else if (want) AdMob.resumeBanner().catch(() => {});
    else AdMob.hideBanner().catch(() => {});
  }

  const initDone = init();
  return {
    initDone,
    get privacyRequired() { return privacyRequired; },
    get rewardable() { return !!slots.reward.id; },
    setBanner(on) { wanted = on; banner(); },
    // 読み込めていない時は、出さずにすぐ先へ進む
    async interstitial() { if (ready && !showing && slots.inter.loaded) await open('inter', () => AdMob.showInterstitial()); },
    // 'rewarded'（最後まで見た）/ 'skipped'（途中で閉じた）/ 'unavailable'（読み込めなかった）
    async rewarded() {
      if (showing) return 'unavailable';
      const ok = await Promise.race([initDone.then(() => prepare('reward')), new Promise(r => setTimeout(() => r(false), 8000))]);
      if (!ok || showing) return 'unavailable';
      return await open('reward', () => AdMob.showRewardVideoAd()) ? 'rewarded' : 'skipped';
    },
    privacyOptions() { return AdMob.showPrivacyOptionsForm().catch(() => {}); },
  };
}
