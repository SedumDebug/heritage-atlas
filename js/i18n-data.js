/* ============================================================
   内容双语数据：非遗项目 / 民俗条目 / 传承人 / 门类 / 地域
   - 中文原名一律保留，英文为译名与简短说明，不替代原始资料
   - 译名为国际通用译法或直译；具体史实以官方名录与中文原文为准
   - 来源链接、核实日期等事实字段不翻译
   ============================================================ */
(function () {
  'use strict';

  // 非遗项目：title -> { en, desc }
  var HERITAGE = {
    '中国书法': { en: 'Chinese Calligraphy', desc: 'The art of writing Chinese characters with brush and ink, inscribed on UNESCO’s Representative List in 2009.' },
    '京剧': { en: 'Peking Opera', desc: 'A synthesis of music, singing, mime and acrobatics, recognised by UNESCO in 2010.' },
    '中国剪纸': { en: 'Chinese Paper Cutting', desc: 'Folk paper-cutting traditions inscribed on UNESCO’s Representative List in 2009.' },
    '古琴艺术': { en: 'Guqin Music', desc: 'The music and craftsmanship of the seven-stringed guqin, proclaimed a UNESCO Masterpiece in 2003.' },
    '南京云锦': { en: 'Nanjing Yunjin Brocade', desc: 'A lavish woven silk brocade once reserved for imperial use, inscribed by UNESCO in 2009.' },
    '昆曲': { en: 'Kun Qu Opera', desc: 'One of the oldest forms of Chinese theatre, proclaimed a UNESCO Masterpiece in 2001.' },
    '端午节': { en: 'Dragon Boat Festival', desc: 'A traditional festival marked by dragon boat racing and zongzi rice dumplings, inscribed by UNESCO in 2009.' },
    '中医针灸': { en: 'Acupuncture and Moxibustion of TCM', desc: 'Traditional Chinese acupuncture and moxibustion, inscribed by UNESCO in 2010.' },
    '皮影戏': { en: 'Chinese Shadow Puppetry', desc: 'Storytelling with illuminated leather puppets, inscribed by UNESCO in 2011.' },
    '景德镇手工制瓷': { en: 'Jingdezhen Handmade Porcelain', desc: 'The traditional porcelain-making craft of Jingdezhen, a national-level heritage item.' },
    '苏州刺绣': { en: 'Suzhou Embroidery', desc: 'A refined silk embroidery tradition from Suzhou, a national-level heritage item.' },
    '二十四节气': { en: 'The 24 Solar Terms', desc: 'The traditional calendar of twenty-four solar terms, inscribed by UNESCO in 2016.' },
    '龙泉青瓷': { en: 'Longquan Celadon', desc: 'The craft of Longquan celadon ware, inscribed by UNESCO in 2009.' },
    '太极拳': { en: 'Tai Chi (Taijiquan)', desc: 'A martial art of slow, flowing movements, inscribed by UNESCO in 2020.' },
    '惠山泥人': { en: 'Huishan Clay Figurines', desc: 'Painted clay figurines from Wuxi, a national-level heritage item.' },
    '宣纸制作技艺': { en: 'Xuan Paper Making', desc: 'The traditional craft of making Xuan paper for calligraphy and painting, inscribed by UNESCO in 2009.' },
    '蒙古族长调民歌': { en: 'Mongolian Long Song', desc: 'A repertoire of long, melismatic folk songs, jointly inscribed by UNESCO in 2005.' },
    '木版年画': { en: 'Woodblock New Year Prints', desc: 'Folk woodblock-printed pictures for the New Year, a national-level heritage item.' },
    '相声': { en: 'Xiangsheng (Cross-talk)', desc: 'A comic dialogue art of spoken humour, a national-level heritage item.' },
    '福建土楼营造技艺': { en: 'Fujian Tulou Construction', desc: 'The rammed-earth construction of Fujian’s circular Tulou houses, inscribed by UNESCO in 2008.' },
    '梁祝传说': { en: 'Legend of the Butterfly Lovers', desc: 'The tragic romance of Liang Shanbo and Zhu Yingtai, one of China’s four great folk legends.' },
    '阿诗玛': { en: 'Ashima', desc: 'A narrative folk poem of the Yi people from Shilin, Yunnan, a national-level heritage item.' },
    '玛纳斯': { en: 'Manas Epic', desc: 'The monumental oral epic of the Kyrgyz people, inscribed on UNESCO’s Representative List in 2009.' },
    '安塞腰鼓': { en: 'Ansai Waist Drum', desc: 'A vigorous folk drum dance from Ansai, Shaanxi, a national-level heritage item.' },
    '铜梁龙舞': { en: 'Tongliang Dragon Dance', desc: 'An acrobatic dragon dance from Tongliang, Chongqing, a national-level heritage item.' },
    '傣族孔雀舞': { en: 'Dai Peacock Dance', desc: 'A graceful dance imitating peacocks, from the Dai people of Yunnan.' },
    '苏州评弹': { en: 'Suzhou Pingtan', desc: 'A narrative singing art of storytelling and ballads in the Suzhou dialect.' },
    '东北二人转': { en: 'Dongbei Errenzhuan', desc: 'A folk song-and-dance duet art from Northeast China.' },
    '吴桥杂技': { en: 'Wuqiao Acrobatics', desc: 'The acrobatic tradition of Wuqiao, Hebei, a national-level heritage item.' },
    '少林功夫': { en: 'Shaolin Kung Fu', desc: 'The martial arts tradition of the Shaolin Temple in Dengfeng, Henan.' },
    '中医诊法': { en: 'TCM Diagnostic Methods', desc: 'Traditional Chinese diagnostic practices, a national-level heritage item.' },
    '藏医药': { en: 'Tibetan Medicine', desc: 'The traditional medical system of Tibet, a national-level heritage item.' },
    '同仁堂中医药文化': { en: 'Tongrentang TCM Culture', desc: 'The pharmaceutical culture and craftsmanship of Beijing’s Tongrentang.' },
    '茅台酒酿制技艺': { en: 'Moutai Liquor Brewing', desc: 'The traditional brewing craft of Moutai liquor in Renhuai, Guizhou.' }
  };

  // 民俗条目：name -> { en, desc }
  var CUSTOM = {
    '春节': { en: 'Spring Festival (Chinese New Year)', desc: 'The Lunar New Year, China’s most important family reunion festival.' },
    '元宵节': { en: 'Lantern Festival', desc: 'The fifteenth day of the first lunar month, celebrated with lanterns and yuanxiao.' },
    '清明节': { en: 'Qingming Festival', desc: 'The tomb-sweeping festival for honouring ancestors in early spring.' },
    '中秋节': { en: 'Mid-Autumn Festival', desc: 'A harvest moon festival celebrated with mooncakes and family reunions.' },
    '重阳节': { en: 'Double Ninth Festival', desc: 'The ninth day of the ninth lunar month, a day for climbing and respecting elders.' },
    '七夕节': { en: 'Qixi Festival', desc: 'The Chinese Valentine’s Day, based on the legend of the Weaver Girl and Cowherd.' },
    '那达慕大会': { en: 'Naadam Festival', desc: 'A Mongolian festival of wrestling, horse racing and archery.' },
    '傣族泼水节': { en: 'Dai Water Festival', desc: 'The Dai New Year, celebrated by splashing water for blessings.' },
    '舞龙舞狮': { en: 'Dragon and Lion Dance', desc: 'Festive dances of dragons and lions for luck and prosperity.' },
    '庙会': { en: 'Temple Fair', desc: 'A traditional fair with stalls, performances and local crafts.' },
    '火把节': { en: 'Torch Festival', desc: 'A festival of light with torches, celebrated by ethnic groups in southwest China.' },
    '祭祖': { en: 'Ancestor Worship', desc: 'Rituals honouring deceased ancestors, central to Chinese family tradition.' },
    '婚嫁习俗': { en: 'Wedding Customs', desc: 'Traditional courtship and marriage rituals across Chinese regions.' },
    '茶道文化': { en: 'Tea Culture', desc: 'The art and customs of preparing and appreciating Chinese tea.' },
    '龙舟竞渡': { en: 'Dragon Boat Racing', desc: 'Traditional boat races held during the Dragon Boat Festival.' },
    '踩高跷': { en: 'Stilt Walking', desc: 'A folk performance in which dancers walk on tall wooden stilts.' },
    '剪纸窗花': { en: 'Paper-cut Window Flowers', desc: 'Decorative paper cuttings pasted on windows for festivals.' },
    '川剧变脸': { en: 'Sichuan Opera Face-changing', desc: 'The Sichuan opera art of rapidly changing painted masks.' }
  };

  // 传承人姓名：中文 -> 拼音（保留中文原名，英文模式显示「拼音 · 中文」）
  var MASTER_NAMES = {
    '陈秋强': 'Chen Qiuqiang', '骆玉华': 'Luo Yuhua', '王玉芳': 'Wang Yufang',
    '毕华玉': 'Bi Huayu', '居素甫·玛玛依': 'Jusup Mamay', '吾肉孜·卡地尔': 'Wuruzi Kadel',
    '曹怀荣': 'Cao Huairong', '刘延河': 'Liu Yanhe', '黄廷炎': 'Huang Tingyan',
    '旺腊': 'Wang La', '约相': 'Yue Xiang', '金声伯': 'Jin Shengbo',
    '邢晏芝': 'Xing Yanzhi', '王中堂': 'Wang Zhongtang', '韩子平': 'Han Ziping',
    '王保合': 'Wang Baohe', '于金生': 'Yu Jinsheng', '邓铁涛': 'Deng Tietao',
    '周仲瑛': 'Zhou Zhongying', '强巴赤列': 'Qiangba Chilie', '尼玛次仁': 'Nima Ciren',
    '卢广荣': 'Lu Guangrong', '金霭英': 'Jin Aiying', '季克良': 'Ji Keliang'
  };

  // 门类：中文 -> 英文
  var CATEGORY = {
    '民间文学': 'Folk Literature', '传统音乐': 'Traditional Music',
    '传统舞蹈': 'Traditional Dance', '传统戏剧': 'Traditional Theatre',
    '曲艺': 'Quyi (Folk Arts)', '传统体育游艺与杂技': 'Sports, Games & Acrobatics',
    '传统美术': 'Traditional Arts', '传统技艺': 'Traditional Crafts',
    '传统医药': 'Traditional Medicine', '民俗': 'Folk Customs',
    '岁时节令': 'Seasonal Customs', '人生礼仪': 'Life Rituals',
    '游艺': 'Games & Pastimes', '生活': 'Daily Life', '礼仪': 'Rituals',
    '节庆': 'Festivals', '饮食文化': 'Food Culture'
  };

  // 省份 / 地域：中文 -> 英文
  var REGION = {
    '全国': 'Nationwide', '北京': 'Beijing', '天津': 'Tianjin', '河北': 'Hebei',
    '山西': 'Shanxi', '内蒙古': 'Inner Mongolia', '辽宁': 'Liaoning', '江苏': 'Jiangsu',
    '浙江': 'Zhejiang', '安徽': 'Anhui', '福建': 'Fujian', '江西': 'Jiangxi',
    '河南': 'Henan', '湖北': 'Hubei', '广东': 'Guangdong', '重庆': 'Chongqing',
    '四川': 'Sichuan', '贵州': 'Guizhou', '云南': 'Yunnan', '西藏': 'Tibet',
    '陕西': 'Shaanxi', '新疆': 'Xinjiang', '山东': 'Shandong', '湖南': 'Hunan',
    '广西': 'Guangxi', '海南': 'Hainan', '甘肃': 'Gansu', '青海': 'Qinghai',
    '宁夏': 'Ningxia', '黑龙江': 'Heilongjiang', '吉林': 'Jilin', '上海': 'Shanghai',
    '南方地区': 'Southern China', '北方地区': 'Northern China', '西南地区': 'Southwest China',
    '浙江宁波': 'Ningbo, Zhejiang', '云南石林': 'Shilin, Yunnan', '新疆克州': 'Kizilsu, Xinjiang',
    '陕西安塞': 'Ansai, Shaanxi', '重庆铜梁': 'Tongliang, Chongqing', '云南瑞丽': 'Ruili, Yunnan',
    '江苏苏州': 'Suzhou, Jiangsu', '辽宁黑山': 'Heishan, Liaoning', '河北吴桥': 'Wuqiao, Hebei',
    '河南登封': 'Dengfeng, Henan', '西藏拉萨': 'Lhasa, Tibet', '贵州仁怀': 'Renhuai, Guizhou',
    '浙江绍兴（上虞）': 'Shaoxing (Shangyu), Zhejiang'
  };

  var I18N_DATA = {
    heritage: HERITAGE,
    custom: CUSTOM,
    masterName: MASTER_NAMES,
    category: CATEGORY,
    region: REGION,
    // 取项目英文名：优先 heritage，其次 custom
    itemName: function (zh, type) {
      var d = (type === 'custom' ? CUSTOM[zh] : HERITAGE[zh]) || HERITAGE[zh] || CUSTOM[zh];
      return d && d.en ? d.en : null;
    },
    itemDesc: function (zh, type) {
      var d = (type === 'custom' ? CUSTOM[zh] : HERITAGE[zh]) || HERITAGE[zh] || CUSTOM[zh];
      return d && d.desc ? d.desc : null;
    },
    cat: function (zh) { return CATEGORY[zh] || null; },
    reg: function (zh) { return REGION[zh] || null; },
    master: function (zh) { return MASTER_NAMES[zh] || null; }
  };

  window.I18N_DATA = I18N_DATA;
})();
