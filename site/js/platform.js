// Platega доступна только на сайте. Признаки запуска Mini App учитываем ещё до загрузки SDK.
const PLATFORM=(()=>{const q=new URLSearchParams(location.search);const forced=q.get('platform');
  let id='web';if(window.Telegram?.WebApp?.initData||window.zkTg?.on||/[?&#]tgWebApp(Data|Platform|Version)=/.test(location.search+location.hash))id='tg';
  else if(/yandex/i.test(document.referrer)||q.has('yandex')||window.YaGames)id='yandex';
  else if(q.has('vk_app_id')||/vk(play)?\.com/i.test(document.referrer))id='vk';
  if(id==='web'&&forced&&/^(tg|yandex|vk|web)$/.test(forced))id=forced;
  return {id,
    // true после ответа сервера, только для веб-версии с настроенной Platega
    canPay:false,
    async pay(item){return {ok:false,err:'no_payments',platform:id};}};})();
window.cityPlatform=PLATFORM;
