// Суммы взаимного бонуса и тексты для окна приглашения и уведомления.
// Сервер (server/node/referrals.js) берёт отсюда те же числа, чтобы подпись и начисление не разъехались.
(function(root){
  'use strict';
  const YOU=5000, FRIEND=5000, PLAY_SEC=300;
  function money(n,fmt){
    if(typeof fmt==='function')return fmt(n);
    return Math.round(+n||0).toLocaleString('ru-RU')+' игровых ₽';
  }
  function pitch(fmt){
    const you=money(YOU,fmt), friend=money(FRIEND,fmt);
    return {
      you:YOU, friend:FRIEND, playSec:PLAY_SEC, youText:you, friendText:friend,
      body:'Друг получает '+friend+'. Вы получаете '+you+'. Оба бонуса приходят на карту, когда друг пробудет в городе пять минут. Себя пригласить нельзя. Бонус приглашённого — один раз: повторный переход по ссылке ничего не начисляет.',
      ready:'Ссылка готова. Другу — '+friend+', вам — '+you+', когда друг пробудет в городе пять минут.'
    };
  }
  function notice(item,fmt){
    const name=String(item&&item.name||'Игрок').slice(0,24);
    const sum=money(item&&item.amt,fmt);
    if(item&&item.role==='friend')return '👋 Приглашение от '+name+'. На карту пришло '+sum+'.';
    return '👋 '+name+' провёл в городе 5 минут. Вам '+sum+'.';
  }
  const api={YOU,FRIEND,PLAY_SEC,money,pitch,notice};
  if(typeof module==='object'&&module.exports)module.exports=api;
  root.cityReferrals=api;
})(typeof globalThis!=='undefined'?globalThis:this);
