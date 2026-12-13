const adjectives = [
  "勇敢", "堅定", "專注", "踏實", "溫柔", "明亮", "有趣", "靈活", "沉穩", "自在",
  "細心", "真誠", "積極", "從容", "熱情", "敏銳", "好奇", "可靠", "耐心", "輕盈",
  "務實", "豐盛", "謙遜", "果決", "堅韌", "開闊", "勤勉", "樂觀", "穩健", "燦爛", "不滿"
];

const nouns = [
  "你", "我們", "夢想家", "貓咪", "狗狗", "兔子", "熊貓", "老虎", "獅子", "大象",
  "長頸鹿", "海豚", "鯨魚", "海龜", "企鵝", "袋鼠", "松鼠", "刺蝟", "水獺", "狐狸",
  "小熊", "麻雀", "蝴蝶", "朋友", "孩子", "家人", "學生", "老師", "同學", "鄰居",
  "靈感", "目標", "勇氣", "步伐", "篇章", "火花", "成果", "時間", "專注力", "能量",
  "根基", "節奏", "藍圖", "路徑", "晨光", "星光", "雲朵", "雨滴", "微風", "山峰",
  "森林", "海洋", "遠方", "畫布", "旋律", "色彩", "橋樑", "燈火", "起點", "軌跡"
];

const adverbs = [
  "懶懶地", "認真地", "勇敢地", "踏實地", "持續地", "安靜地", "專注地", "自在地", "耐心地", "慢慢地",
  "默默地", "積極地", "清楚地", "一步步地", "溫柔地", "誠實地", "果斷地", "靈活地", "細心地", "突然地",
  "穩定地", "堅定地", "盡情地", "從容地", "開心地", "熱情地", "隨意地", "全心全意地", "大膽地", "緩緩地", "輕輕"
];

const transitiveVerbs = [
  "收藏", "整理", "記錄", "完成", "探索", "規劃", "閱讀", "保存", "吃掉", "追蹤",
  "回顧", "理解", "運用", "看見", "建立", "累積", "凝視", "啟動", "分享", "傳遞",
  "祝福", "尋找", "找回", "安排", "挑選", "描繪", "拍打", "落實", "實現", "練習"
];

const intransitiveVerbs = [
  "轉圈", "成長", "發光", "起步", "出發", "前行", "綻放", "閃耀", "沉澱", "大笑",
  "呼吸", "飛翔", "蛻變", "睡覺", "堅持", "爬行", "休息", "轉身", "躍進", "啟程",
  "發光", "靜心", "冥想", "進步", "茁壯", "甦醒", "靠近", "起舞", "發芽", "翻滾"
];

const adjectiveConnectors = [
  "真的好", "實在很", "實在是", "依然很", "果然很",
  "依舊很", "也很", "格外", "越來越", "看起來很"
];

const sessionKey = "linkkeeper.daily-motto.v1";
const lastMottoKey = "linkkeeper.last-motto.v1";
const pick = items => items[Math.floor(Math.random() * items.length)];
const dateKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

function createMotto() {
  const firstAdjective = pick(adjectives);
  const subject = pick(nouns);
  const adverb = pick(adverbs);
  if (Math.random() < 0.5) {
    const object = pick(nouns.filter(noun => noun !== subject));
    return `${firstAdjective}的${subject}${adverb}${pick(transitiveVerbs)}${pick(adjectives)}的${object}！`;
  }
  return `${firstAdjective}的${subject}${adverb}${pick(intransitiveVerbs)}，${pick(adjectiveConnectors)}${pick(adjectives)}！`;
}

export function getDailyMotto(date = new Date()) {
  const today = dateKey(date);
  try {
    const saved = JSON.parse(sessionStorage.getItem(sessionKey) || "null");
    if (saved?.date === today && saved.text) return saved.text;
  } catch {}

  let text = createMotto();
  try {
    if (localStorage.getItem(lastMottoKey) === text) text = createMotto();
    sessionStorage.setItem(sessionKey, JSON.stringify({ date: today, text }));
    localStorage.setItem(lastMottoKey, text);
  } catch {}
  return text;
}

export function clearMottoSession() {
  try { sessionStorage.removeItem(sessionKey); } catch {}
}
