// 空耳對照表。想換某個音的字，只要改這個檔案。
//
// 每一列是聲母，裡面是「母音＋尾音: 中文字」。韓文和日文共用。
//   eo = ㅓ，eu = ㅡ，e = ㅔ／ㅐ／エ，尾音 n = ㄴ／ン，ng = ㅇ，l = ㄹ，m = ㅁ
// 沒列出來的音會自動拼，例如 kya = ki + ya →「奇呀」。
export const SYLLABLES = {
  '': {
    a: '阿', eo: '喔', o: '歐', u: '屋', eu: '呃', i: '伊', e: '欸', ai: '愛',
    ya: '呀', yeo: '唷', yo: '喲', yu: '優', ye: '耶', wa: '哇', wo: '窩', we: '喂', wi: '威', ui: '呃伊',
    an: '安', eon: '恩', on: '翁', un: '溫', eun: '恩', in: '音', en: '言',
    yan: '央', yeon: '妍', yon: '庸', yun: '允', yen: '言', wan: '彎', won: '溫', wen: '溫', win: '溫',
    ang: '昂', eong: '翁', ong: '翁', ung: '翁', eung: '嗯', ing: '英',
    yang: '央', yeong: '勇', yong: '庸', yung: '庸', wang: '汪', wong: '翁',
    eul: '爾', eum: '嗯',
  },
  k: {
    a: '卡', eo: '科', o: '口', u: '庫', eu: '克', i: '奇', e: '給', ai: '凱',
    yu: '丘', wa: '誇', wo: '闊', we: '虧', wi: '葵',
    an: '侃', eon: '肯', on: '空', un: '坤', eun: '肯', in: '琴', en: '肯', yeon: '牽', wan: '寬', won: '坤', wen: '坤',
    ang: '康', eong: '鏗', ong: '空', ung: '空', eung: '鏗', ing: '清', eng: '鏗',
    yang: '腔', yeong: '瓊', yong: '瓊', wang: '匡',
  },
  g: {
    a: '嘎', eo: '歌', o: '夠', u: '姑', eu: '格', i: '基', e: '給', ai: '該',
    yu: '糾', wa: '瓜', wo: '郭', we: '貴', wi: '歸',
    an: '甘', eon: '根', on: '公', un: '棍', eun: '根', in: '金', en: '根', yeon: '堅', wan: '關', won: '棍', wen: '棍',
    ang: '剛', eong: '耿', ong: '公', ung: '公', eung: '耿', ing: '京', eng: '耿',
    yang: '江', yeong: '炯', yong: '炯', wang: '光',
  },
  t: {
    a: '他', eo: '托', o: '透', u: '圖', eu: '特', i: '提', e: '貼', ai: '太', we: '推', wi: '推',
    an: '坦', eon: '騰', on: '通', un: '吞', eun: '騰', in: '廷', en: '天',
    ang: '湯', eong: '騰', ong: '通', ung: '通', eung: '騰', ing: '廷', eng: '天',
  },
  d: {
    a: '達', eo: '德', o: '多', u: '度', eu: '德', i: '迪', e: '碟', ai: '帶', we: '對', wi: '堆',
    an: '單', eon: '登', on: '東', un: '敦', eun: '登', in: '丁', en: '點',
    ang: '當', eong: '登', ong: '東', ung: '東', eung: '登', ing: '丁', eng: '點',
  },
  p: {
    a: '帕', eo: '坡', o: '坡', u: '普', eu: '普', i: '皮', e: '佩', ai: '派', yo: '飄', we: '佩',
    an: '潘', eon: '盆', on: '朋', un: '盆', eun: '盆', in: '拼', en: '偏', yeon: '偏',
    ang: '旁', eong: '朋', ong: '朋', ung: '朋', eung: '朋', ing: '平', eng: '朋', yeong: '平',
  },
  b: {
    a: '巴', eo: '播', o: '波', u: '布', eu: '布', i: '比', e: '貝', ai: '拜', yo: '標', we: '貝',
    an: '班', eon: '奔', on: '蹦', un: '奔', eun: '奔', in: '賓', en: '邊', yeon: '邊',
    ang: '邦', eong: '蹦', ong: '蹦', ung: '蹦', eung: '蹦', ing: '冰', eng: '蹦', yeong: '冰',
  },
  ch: {
    a: '恰', eo: '抽', o: '秋', u: '處', yu: '丘', eu: '此', i: '七', e: '切', we: '吹', wi: '吹',
    an: '產', eon: '沖', on: '沖', un: '春', eun: '稱', in: '親', en: '千',
    ang: '強', eong: '瓊', ong: '沖', ung: '沖', eung: '稱', ing: '清', eng: '清',
  },
  j: {
    a: '家', eo: '周', o: '揪', u: '住', yu: '啾', eu: '子', i: '吉', e: '接', wa: '抓', we: '追', wi: '追',
    an: '展', eon: '忠', on: '忠', un: '準', eun: '真', in: '今', en: '尖',
    ang: '將', eong: '炯', ong: '忠', ung: '忠', eung: '正', ing: '京', eng: '京',
  },
  s: {
    a: '薩', eo: '索', o: '搜', u: '蘇', eu: '斯', i: '西', e: '誰', ai: '賽',
    ya: '夏', yeo: '秀', yo: '秀', yu: '修', ye: '謝', wa: '刷', wo: '索', we: '雖', wi: '雖',
    an: '三', eon: '松', on: '松', un: '孫', eun: '森', in: '新', en: '先', yan: '祥', yon: '兄', yun: '勳',
    ang: '桑', eong: '松', ong: '松', ung: '松', eung: '僧', ing: '星', eng: '先', yang: '香',
  },
  z: { a: '砸', o: '走', u: '滋', e: '澤', ai: '在', an: '贊', on: '宗', un: '尊', en: '怎' },
  ts: { a: '擦', o: '湊', u: '次', i: '七', e: '冊' },
  h: {
    a: '哈', eo: '呵', o: '厚', u: '呼', eu: '呵', i: '希', e: '嘿', ai: '嗨',
    yeo: '休', yo: '休', yu: '休', wa: '花', wo: '火', we: '會', wi: '揮',
    an: '韓', eon: '恆', on: '宏', un: '婚', eun: '很', in: '欣', en: '很', yeon: '賢', wan: '歡', won: '婚',
    ang: '航', eong: '恆', ong: '宏', ung: '宏', eung: '恆', ing: '興', eng: '恆',
    yang: '香', yeong: '兄', yong: '雄', yung: '雄', wang: '黃',
  },
  f: { a: '發', o: '佛', u: '夫', i: '菲', e: '菲', an: '凡', on: '風', in: '芬', en: '芬' },
  m: {
    a: '瑪', eo: '默', o: '摸', u: '木', eu: '木', i: '米', e: '美', ai: '麥', yo: '妙', yu: '謬', wo: '莫', we: '美',
    an: '滿', eon: '門', on: '蒙', un: '門', eun: '門', in: '敏', en: '棉', yeon: '棉',
    ang: '忙', eong: '蒙', ong: '蒙', ung: '蒙', eung: '蒙', ing: '明', eng: '蒙', yeong: '明',
  },
  n: {
    a: '娜', eo: '諾', o: '諾', u: '努', eu: '呢', i: '尼', e: '內', ai: '奈', yeo: '妞', yo: '妞', yu: '妞', we: '內', wi: '內',
    an: '南', eon: '嫩', on: '農', un: '嫩', eun: '嫩', in: '您', en: '年', yeon: '年',
    ang: '囊', eong: '能', ong: '農', ung: '農', eung: '能', ing: '寧', eng: '能', yang: '娘', yeong: '寧', yong: '農',
  },
  l: {
    a: '拉', eo: '洛', o: '樓', u: '嚕', eu: '勒', i: '里', e: '雷', ai: '來',
    yeo: '溜', yo: '溜', yu: '溜', ye: '列', we: '雷', wi: '雷',
    an: '蘭', eon: '輪', on: '龍', un: '輪', eun: '輪', in: '林', en: '連', yeon: '連',
    ang: '郎', eong: '冷', ong: '龍', ung: '龍', eung: '冷', ing: '玲', eng: '冷', yang: '良', yeong: '玲',
  },
};

// 中文沒有的尾音，補一個輕輕帶過的字。ㄷ 尾音只是停頓一下，不補字。
export const ENDINGS = { n: '恩', ng: '嗯', k: '克', p: '普', l: '爾', m: '姆' };

// 連在一起唸會變成不雅詞的組合
export const AVOID = [
  ['基巴', '奇芭'], ['吉巴', '奇芭'], ['尼瑪', '妮馬'], ['薩比', '撒碧'], ['甘尼', '剛妮'], ['奇米', '奇咪'],
];
export const soften = (text) => AVOID.reduce((s, [from, to]) => s.replaceAll(from, to), text);

/** 一個音節 → 中文字。coda 是 ''、n、ng、k、p、l、m */
export function syllable(onset, vowel, coda = '') {
  const row = SYLLABLES[onset];
  const exact = row[vowel + coda];
  if (exact) return exact;
  if (coda) {
    // 介音沒有現成的字時，把尾音留給後半，例如 kyan = 奇央
    if (!row[vowel] && /^[yw]./.test(vowel)) return glide(row, vowel) + syllable('', vowel, coda);
    return syllable(onset, vowel) + ENDINGS[coda];
  }
  if (vowel === 'ai') return syllable(onset, 'a') + SYLLABLES[''].i;
  if (vowel === 'ui') return syllable(onset, 'i');
  return glide(row, vowel) + SYLLABLES[''][vowel];
}
const glide = (row, vowel) => (vowel[0] === 'y' ? row.i : row.u);
