// Curated Kazan game venues. Canonical pins remain in bars.js and clubs.js.
// Descriptions describe the game's interiors, not the current real-world venue.
(function(root){
  const themes={
    craft:{title:'Крафт и пабы',barStyle:'pub',layout:'pub',wall:'#51392e',floor:['#46332a','#382821'],trim:'#60452d',top:'#9c754e'},
    cocktail:{title:'Коктейльные',barStyle:'cocktail',layout:'islands',wall:'#263449',floor:['#292c3d','#232636'],trim:'#343850',top:'#705765'},
    wine:{title:'Винные',barStyle:'wine',layout:'booths',wall:'#63383b',floor:['#493031','#3e282c'],trim:'#5a3037',top:'#956b4b'},
    lounge:{title:'Лаунжи',barStyle:'lounge',layout:'booths',wall:'#403140',floor:['#413442','#362b38'],trim:'#493344',top:'#90705d'},
    stage:{title:'Музыка и сцена',barStyle:'lounge',layout:'stage',wall:'#342b47',floor:['#332c3d','#2a2535'],trim:'#493850',top:'#76618a'},
    club:{title:'Клубы и танцы',layout:'dance',wall:'#27263c',floor:['#28263b','#211f31'],trim:'#3d3157',top:'#685478'}
  };
  const rows=[
    ['bar','Top Hop','craft','#e8a34f','taps','Янтарные лампы и длинный ряд кранов.'],
    ['bar','Бармузей Васи Ложкина','lounge','#ed8b72','gallery','Красные диваны и стена с причудливыми картинами.'],
    ['bar','Соль','stage','#f1788b','vinyl','Винил, небольшая сцена и свободное место перед ней.'],
    ['bar','ReLab','cocktail','#8bdce2','lab','Бирюзовая стойка и подсвеченное стекло за барменом.'],
    ['bar','More','cocktail','#65cbd2','wave','Синие волны света и отдельные столики.'],
    ['bar','Максимилианс','stage','#cba561','curtain','Баварские тёплые тона, тяжёлый занавес и музыка.'],
    ['bar','Тринити','craft','#8abb77','curtain','Тёмное дерево, зелёные акценты и уголок для музыкантов.'],
    ['bar','Истина','wine','#d46c8e','arches','Кирпичные арки и винный шкаф под мягкой подсветкой.'],
    ['bar','Петцольд','craft','#e5b16b','brew','Медные ёмкости на фоне и рассадка у общего стола.'],
    ['bar','Штофъ','cocktail','#d7a478','bottles','Тёплые витрины со стеклом и короткая световая линия.'],
    ['bar','Kommunalka','cocktail','#f28c74','retro','Старые рамки и общий стол с коралловыми акцентами.'],
    ['bar','Cuba Libre','cocktail','#ff8065','palms','Коралловые огни, растения и отдельные столики.'],
    ['bar','Гадкий Койот','stage','#ff734e','neon','Красный неон и открытая площадка у стойки.'],
    ['bar','Drink Craft','craft','#d2d789','vinyl','Низкий свет, пластинки на стене и общая посадка.'],
    ['bar','5 Green Bottles','craft','#87cda7','bottles','Мятная витрина и светлая мебель в зале.'],
    ['bar','5 Green Bottles · Ахмерова','craft','#cee16f','plants','Оливковый свет и зелень у входа.'],
    ['bar','The Woods','craft','#7fca95','slats','Зелёный свет на деревянных рейках и медная стойка.'],
    ['bar','Марусовка','lounge','#dab0a6','gallery','Пудровая подсветка, картины и угловые диваны.'],
    ['bar','Приют Холостяка','lounge','#ecaa71','arches','Терракотовая стена, арки и лампы у диванов.'],
    ['bar','Wine Me','wine','#b7a3df','bottles','Лиловый свет над полками и столики на двоих.'],
    ['bar','Гудини','cocktail','#aa91e8','mirrors','Зеркальные панели и фиолетовая линия над стойкой.'],
    ['bar','Культ','cocktail','#dd7069','arches','Алые акценты на тёмных сводах.'],
    ['bar','ТупоБар','cocktail','#f1dc66','retro','Лимонная вывеска, крупная графика и высокие столики.'],
    ['bar','IQ','cocktail','#8fc7f6','lab','Холодное стекло и короткая подсвеченная стойка.'],
    ['bar','Дублин','craft','#a4b86d','slats','Зелёные панели, приглушённый свет и тёмное дерево.'],
    ['bar',"Harat's Pub",'craft','#e0ab72','screen','Медный свет, высокий общий стол и экран.'],
    ['bar','Cernovar','craft','#c48a55','brew','Матовая медь, тёмные рейки и ряды кружек.'],
    ['bar','Brew Barrel','craft','#e09552','brew','Бочки, светлая медь и общая посадка.'],
    ['bar','БирШтрассе','craft','#ebca8b','taps','Медные краны и свет над высокими столами.'],
    ['bar','Бирхаус','craft','#dfa668','slats','Рейки оттенка ореха и длинная стойка.'],
    ['bar','Beerpoint','craft','#e7c56e','taps','Тёплые лампы и ровная витрина над кранами.'],
    ['bar','Бар «Жигули»','craft','#eb8962','retro','Тёплая ретро-графика и разноцветные панели.'],
    ['bar',"Pup'n'Pub",'craft','#a6b981','screen','Зелёные акценты, экран и небольшие столы по бокам.'],
    ['bar','Старый Амбар','craft','#cda477','slats','Спокойный деревянный зал и короткий проход к бару.'],
    ['bar','Старый Амбар на Кутуя','craft','#bd8160','brew','Рыжие тона, бочки и столики у стены.'],
    ['bar','На Крыше','lounge','#87a8e8','skyline','Синие окна с видом на ночной город.'],
    ['bar','Stand Up Kazan','stage','#ee9e67','curtain','Сцена, занавес и свободный проход перед микрофоном.'],
    ['bar','Hi Lounge','lounge','#bf9cf3','mirrors','Лиловые зеркала и мягкая посадка по бокам.'],
    ['bar','Бар «Ривьера»','lounge','#75bed3','wave','Бирюзовый свет, диваны и волнистая линия стены.'],
    ['bar','Бар на «Казань Арене»','craft','#83cca2','screen','Большой экран, зелёные оттенки и длинный стол.'],
    ['club','Bazzar','club','#f66cc0','neon','Розовые световые полосы и длинный танцпол.'],
    ['club','Ravez','club','#8fc3ff','laser','Холодные световые рёбра и открытая зона перед диджеем.'],
    ['club','Werk','club','#dc9a62','grid','Индустриальная решётка, тёмный зал и янтарные полосы.'],
    ['club','Nebar','club','#cf9bff','mirrors','Фиолетовый свет, зеркальные панели и танцпол.'],
    ['club','Jungle','club','#82d69d','palms','Зелёный свет и силуэты листьев по краям зала.'],
    ['club','RV Club','club','#f5a37b','retro','Тёплая ретро-графика и танцевальная сетка.'],
    ['club','Extra Lounge','club','#deb584','skyline','Золотой свет и темнеющий город за окнами.'],
    ['club','Библиотека','club','#9eb1e8','books','Книжный силуэт за стойкой и синие огни у сцены.']
  ];
  const normalize=name=>String(name||'').trim().normalize('NFC').toLowerCase().replace(/ё/g,'е');
  const profiles=rows.map(([kind,name,theme,accent,motif,description])=>({kind,name,theme,accent,motif,description}));
  const byName=new Map(profiles.map(p=>[p.kind+'|'+normalize(p.name),p]));
  const get=(kind,name)=>byName.get(kind+'|'+normalize(name))||null;
  const seating={
    pub:[[3,4],[7,4],[11,4],[4.5,7.3],[9.5,7.3]],
    islands:[[3.15,3.9],[10.85,3.9],[4.2,7.15],[9.8,7.15]],
    booths:[[2.5,4],[11.5,4],[2.5,7.2],[11.5,7.2]],
    stage:[[2.9,4],[2.9,7.2],[10.9,7.2]]
  };
  const barSeating=name=>{const profile=get('bar',name);return profile?seating[themes[profile.theme].layout]:null;};
  const api={profiles,themes,get,barSeating};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.Nightlife=api;
})(typeof globalThis==='object'?globalThis:this);
