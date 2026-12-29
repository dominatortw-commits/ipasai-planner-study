// 道館養成系統的設定：數值、角色、對白、素材檔名。
// 數值為起始值，需依試玩調整；公式與設計理由見 docs/設計文件.md。
window.RPG = {
  // ---------- 經驗值與等級 ----------
  // 升到下一級所需 EXP ＝ expBase ＋ expStep × 目前等級
  expBase: 60,
  expStep: 20,
  maxLevel: 30,
  // 普通關：EXP ＝ round(gameExp × 答對率) ＋（答對率 ≥ 80% 時）starBonus ＋（該遊戲第一次拿星）firstStarBonus
  gameExp: 100,
  starBonus: 20,
  firstStarBonus: 30,
  // 已通過道館的舊區域重玩，EXP 打折，避免一直刷最簡單的關卡
  oldAreaRate: 0.5,

  // ---------- 戰鬥（血量制） ----------
  // 答對：館主 HP −= 玩家攻擊力；答錯：玩家 HP −= 館主攻擊力。誰的 HP 先歸零誰就輸。
  // 玩家 HP ＝ hpBase ＋ hpStep ×（等級 − 1）；攻擊力 ＝ atkBase ＋ atkStep ×（等級 − 1）
  // 第 i 位館主（從 0 起算）HP ＝ leaderHpBase ＋ leaderHpStep × i，攻擊力 ＝ leaderAtkBase ＋ leaderAtkStep × i；冠軍另外設定
  battle: {
    hpBase: 50, hpStep: 5,
    atkBase: 10, atkStep: 1,
    leaderHpBase: 50, leaderHpStep: 50,
    leaderAtkBase: 15, leaderAtkStep: 10,
    defendRate: 0.5,                     // 「防禦」：看答案、這回合不攻擊，館主的傷害 ×0.5（無條件進位）；用過的那場拿不到無錯誤成就
    hints: 2,                            // 每場免費的「講義小抄」次數（刪去兩個錯誤選項）；用完才會用背包裡的小抄
    winExp: 200,                         // 第一次打贏館主
    rematchExp: 50                       // 已拿到徽章後再挑戰
  },

  // ---------- 館主與冠軍的小動作、ゴゴゴ特效字、最後一擊過場 ----------
  // 閉眼圖：assets/img/<立繪檔名>_blink.webp（例如 leader1_blink.webp），沒有這張就只呼吸、不眨眼。
  // 電腦開了「減少動態效果」時：不呼吸、特效字不震動、過場不滑動（眨眼照常）。
  fx: {
    breathSec: 4,          // 呼吸一次幾秒。合理 3～5；越大越放鬆，越小越像在喘（人安靜時約 3～5 秒呼吸一次）
    breathScale: 0.012,    // 吸氣時往上伸長多少（0.012＝1.2%）。合理 0.008～0.02；超過 0.02 看起來像在彈跳（電腦關掉動畫效果時不會呼吸）
    blinkMin: 2.5,         // 兩次眨眼的間隔：在 blinkMin～blinkMax 秒之間隨機，固定間隔會像機器人
    blinkMax: 6,
    blinkMs: 130,          // 閉眼多久（毫秒）。合理 100～180；太長像在打瞌睡
    doubleBlink: 0.15,     // 連眨兩下的機率。合理 0～0.25
    menaceShake: 1.5,      // 特效字震動幅度（像素）。合理 1～3；超過 3 字會看不清楚
    menaceStep: 0.08,      // 特效字多久換一次位置（秒）。合理 0.05～0.12；太快像故障，太慢像在晃
    menaceFlashMs: 2000,   // 館主剩一半血、快輸時，特效字閃現幾毫秒（作答時特效字不顯示）
    versusMs: 2000,        // 開戰 VS 過場的長度（毫秒）：館主講完開場白後播，點一下或按 Enter 可跳過
    finisherMs: 1500       // 玩家輸掉時「最後一擊」過場的長度（毫秒），點一下或按 Enter 可跳過
  },

  // ---------- 成就徽章（地圖上方的「🏅 成就徽章」區塊，不放在道具欄） ----------
  // 取得條件：打贏館主或冠軍，而且整場「一題都沒答錯」（用小抄、道具都算；開發者模式中不會獲得）
  // 每枚永久讓 HP 上限 ＋hpBonus。7 館＋冠軍共 8 枚，全拿再得白金冠軍徽章，可以看開發者模式密技
  achievements: {
    hpBonus: 20,
    // 成就名稱（像 Steam 成就）：順序＝七館、冠軍。title 盡量 6 個字以內，徽章下面才放得下
    titles: [
      { title: "圖靈測試滿分", flavor: "AI 是什麼、能做什麼、做不到什麼，你一題都沒搞混。" },          // 第一部 認識 AI
      { title: "零雜訊資料", flavor: "遺缺值、離群值、偏態，全部一眼看穿，資料乾淨得發亮。" },        // 第二部 資料
      { title: "Loss 歸零", flavor: "不欠擬合、不過擬合，損失函數一路降到底。" },                     // 第三部 機器學習
      { title: "零幻覺", flavor: "判斷與生成分得清清楚楚，一次幻覺都沒出現。" },                       // 第四部 深度學習與生成式 AI
      { title: "一次就問對", flavor: "提示詞、RAG、微調，每次都挑對工具。" },                          // 第五部 動手用 AI
      { title: "ROI 無限大", flavor: "目標、預算、KPI 全部算準，這筆投資零虧損。" },                    // 第六部 企業導入
      { title: "零違規紀錄", flavor: "隱私、偏見、提示詞注入，防線一處都沒被突破。" },                  // 第七部 治理與風險
      { title: "七域全知", flavor: "冠軍從七個領域出題，你還是一題都沒錯。" }                        // 冠軍
    ],
    championBadge: { name: "冠軍徽章", color: "#eab308" },   // 冠軍本身的代表色太黑，徽章另外用金色
    platinum: { name: "白金冠軍徽章", title: "完美規劃師", flavor: "八場戰鬥全部零失誤，你已經不需要背答案了。", hint: "5Zyo6Zec5Y2h5Zyw5ZyW55Wr6Z2i5L6d5bqP5oyJ77ya4oaRIOKGkSDihpMg4oaTIOKGkCDihpIg4oaQIOKGkiBBIELvvIzlsLHog73plovllZ/plovnmbzogIXmqKHlvI/vvIjlj6/mlLnph5HpjKLjgIHnrYnntJrjgIHpgZPlhbfvvInjgILlho3ovLjlhaXkuIDmrKHlsLHmnIPpl5zplonjgII=" }
  },

  // ---------- 金錢與道具屋 ----------
  // 普通關結束時，該局的分數直接加進金錢。賣價 ＝ 買價 × sellRate（無條件捨去）。
  shop: {
    currency: "元",
    sellRate: 0.5,
    // 裝備部位：每個部位只能裝一件
    slots: { hand: "手部", body: "身體" },
    greet: "歡迎光臨！這裡賣的都是對付館主的好東西。",
    // 道具都在戰鬥中、回答問題前使用。effect：shield＝擋下一次傷害、hint＝刪去兩個錯誤選項、heal＝回復 HP（數值在 heal）、
    //   boost＝這一題攻擊力 ＋boost、ball＝chance 機率讓館主 HP −dmg、revive＝倒下時回復 HP 上限 × revive。
    //   full: true＝heal 改成完全回復；unlimited／special 見下方特殊道具；stand＝替身，被動發動，不出現在戰鬥道具欄；once: true＝一場戰鬥只能用一次；shopOnly: true＝只能在道具屋買（打贏館主不會抽到）；cutin＝使用時播金色過場（line 台詞、img 圖）
    items: [
      { id: "at_field", icon: "🛡️", name: "AT力場", price: 1000, effect: "shield", desc: "道館戰專用。回答問題前使用，效果持續到被攻擊為止，可免除一次傷害。" },
      { id: "cheat_sheet", icon: "📜", name: "小抄", price: 1000, effect: "hint", desc: "道館戰專用。回答問題前使用，可刪除 2 個錯誤答案。" },
      { id: "milk", icon: "🥛", name: "牛奶", price: 300, effect: "heal", heal: 30, desc: "道館戰專用。回答問題前使用，可回復 30 點 HP。" },
      { id: "bread", icon: "🍞", name: "麵包", price: 200, effect: "heal", heal: 20, desc: "道館戰專用。回答問題前使用，可回復 20 點 HP。" },
      { id: "star_platinum", icon: "⭐", name: "白金之星歐拉歐拉", price: 500, effect: "boost", boost: 20, once: true, cutin: { line: "歐拉歐拉歐拉", img: "player_musou.webp" }, desc: "道館戰專用。一場戰鬥能使用一次。回答問題前使用，這一回合攻擊力上升 20。" },
      // 特殊道具：每位玩家開始遊戲就有。special＝不在道具屋販賣、不能賣、打贏館主不會抽到；unlimited＝用了不會減少
      { id: "backprop", icon: "🧠", name: "Backpropagation（替身）", price: 0, effect: "stand", grad: 5, gradMax: 3, unlimited: true, special: true, desc: "只有特定名字的人才會覺醒的替身。被動能力，不用按：每答錯一題累積 1 層「梯度」（最多 3 層）；下一題答對時，每層讓攻擊力 ＋5，然後清空。AI 就是這樣從錯誤中學習的。" },
      { id: "phoenix", icon: "🪶", name: "不死鳥之羽", price: 600, effect: "revive", revive: 0.5, once: true, desc: "道館戰專用。一場戰鬥能使用一次。回答問題前使用，效果到戰鬥結束：如果敗北，回復 50% HP 繼續戰鬥。" },
      { id: "elixir", icon: "💊", name: "萬靈藥", price: 1000, effect: "heal", full: true, once: true, shopOnly: true, desc: "道館戰專用。一場戰鬥能使用一次。回答問題前使用，完全回復 HP。只能在道具屋購買。" },
      { id: "pokeball", icon: "🔴", name: "寶貝球", price: 100, effect: "ball", chance: 0.5, dmg: 10, desc: "道館戰專用。回答問題前使用，無法收服對手。50% 機率讓館主 HP −10。" },
      // 普通關道具：effect "time"＝輸送帶計時關卡每題時間 ＋seconds 秒，一場關卡用一次，效果到關卡結束（戰鬥中不會出現）
      { id: "the_world", icon: "⏱️", name: "世界(THE WORLD)", price: 500, effect: "time", seconds: 5, desc: "輸送帶普通關卡專用。一場關卡只能使用一次，效果到關卡結束。每題時間 ＋5 秒。" },
      // 裝備：effect "equip"，slot 是部位（hand＝手部、body＝身體），每個部位一件；只在道具屋賣，打贏館主不會掉落。
      //   atk＝攻擊力加成、hp＝HP 上限加成、regen＝每回合（每答完一題）回復的 HP
      { id: "excalibur", icon: "🗡️", name: "石中劍", price: 3000, effect: "equip", slot: "hand", atk: 30, desc: "手部裝備。攻擊力 ＋30。" },
      { id: "mastersword", icon: "🗡️", name: "大師之劍", price: 5000, effect: "equip", slot: "hand", atk: 50, desc: "手部裝備。攻擊力 ＋50。" },
      { id: "longinus", icon: "🔱", name: "朗基努斯之槍", price: 2000, effect: "equip", slot: "hand", atk: 20, desc: "手部裝備。攻擊力 ＋20。" },
      { id: "chickenknife", icon: "🗡️", name: "小雞刀", price: 1000, effect: "equip", slot: "hand", atk: 10, desc: "手部裝備。攻擊力 ＋10。" },
      // ult＝奧義：這件裝備在身上時，道館戰（含冠軍戰）連續答對 streak 題就發動，傷害 atk 而且一定打倒對手；line＝過場台詞、img＝過場用的圖
      { id: "hokuto", icon: "📕", name: "秘笈 北斗神拳", price: 5000, effect: "equip", slot: "hand", atk: 0, ult: { streak: 7, atk: 1000, name: "無想轉生", line: "北斗神拳奧義!!無想轉生!!", img: "player_musou.webp" }, desc: "手部裝備。攻擊力 ＋0。道館戰中連續答對 7 題，發動奧義「無想轉生」：攻擊力 1000，強制獲勝。答錯或防禦會重新計算。" },
      { id: "vest", icon: "🦺", name: "防彈衣", price: 2000, effect: "equip", slot: "body", hp: 100, desc: "身體裝備。HP ＋100。" },
      { id: "studentcloth", icon: "🦺", name: "學生服", price: 1000, effect: "equip", slot: "body", hp: 50, desc: "身體裝備。HP ＋50。" },
      { id: "stone_mask", icon: "🗿", name: "石假面", price: 4000, effect: "equip", slot: "body", hp: 50, regen: 15, desc: "身體裝備。HP ＋50，每回合回復 15 點 HP。" }
    ]
  },

  // 遊戲最下方的標註：每次改版請更新 version
  about: { purpose: "本遊戲為教育學習用途（iPAS AI 應用規劃師備考），非商業用途", made: "2026-10-13 ～ 2026-12-18", version: "2026.12.18" },
  // 過場劇情路人（story.js 寫成 "npc:名字"）的立繪；沒列在這裡的路人只顯示名字
  npcs: { "雜貨店長": "npc_grocer.webp", "年輕工程師": "npc_engineer.webp", "森林居民": "npc_forest.webp", "飲料店老闆": "npc_drinks.webp", "專案經理": "npc_pm.webp", "人資主管": "npc_hr.webp" },
  player: { defaultName: "學員", sprite: "player_back.webp", front: "player_front.webp" },   // front：開戰 VS 過場用的正面立繪（沒有這張就只顯示名字）

  professor: {
    name: "阿力博士",
    sprite: "professor.webp",
    greet: "歡迎！冒險開始之前，先告訴我你的名字吧。",
    loseLines: ["輸了沒關係，傾聽、感受、思考，答錯的題目就是最好的老師。", "回練習場多練幾次，等級和觀念都會一起成長。"]
  },

  // ---------- 七位道館館主（順序＝挑戰順序＝講義七部分） ----------
  gyms: [
    {
      part: 1, level: 4,
      gym: "智魔道館", leader: "許智魔", title: "退休資訊老師",
      badge: "智魔徽章", color: "#3b82f6",
      sprite: "leader1.webp", bgm: "gym1", bg: "bg_gym1.webp", platform: "plat_gym1.webp",
      menace: "ゴゴゴ",                 // 登場時立繪兩側的特效字
      finisher: "……下課鐘，響了。",   // 玩家輸掉時，最後一擊過場的台詞
      personality: "溫和、愛說故事的老教師，用生活例子考你 AI 的基本觀念。",
      intro: ["年輕人，你知道 AI 是什麼嗎？", "先別急著用工具，基本觀念才是一切的起點。讓我看看你的底子！"],
      attacks: ["圖靈測試", "弱 AI 迷宮", "三層架構壓制"],
      lose: "很好！基礎打穩了，後面的路就好走。這枚智魔徽章給你。",
      win: "觀念還有點模糊喔。回去看看講義第 1 章，再來找我吧。",
      reactHit: ["喔？打個比方，你這就像一次就找到教室的新生。", "不錯，觀念很清楚。", "嗯，這題我當年可是講了三堂課呢。"],
      reactMiss: ["打個比方……猜明天下雨，是在「預測」，不是在「分析」喔。", "別急，先想想題目問的是「功能」還是「能力」。", "現在的 AI 再厲害，也都還是弱 AI 喔。"],
      half: "哈哈，好久沒遇到這麼認真的學生了！",
      low: "看來……我要準備下課鐘了。",
      playerLow: "深呼吸，回想一下講義第 1 章的表格。",
      rematch: "回來複習啦？好，老師最喜歡會溫故知新的學生。",
      growth: []
    },
    {
      part: 2, level: 9,
      gym: "清流道館", leader: "白淨川", title: "資料清潔師",
      badge: "清流徽章", color: "#0ea5e9",
      sprite: "leader2.webp", bgm: "gym2", bg: "bg_gym2.webp", platform: "plat_gym2.webp",
      menace: "シーン……",                 // 登場時立繪兩側的特效字
      finisher: "髒資料，清除完畢。",   // 玩家輸掉時，最後一擊過場的台詞
      personality: "有潔癖的完美主義者，看到髒資料就受不了。說話精準，愛用統計數字。",
      intro: ["你的資料……乾淨嗎？", "遺缺值、重複值、離群值，一個都逃不過我的眼睛！"],
      attacks: ["遺缺值黑洞", "離群值奇襲", "型一錯誤審判", "偏態漩渦"],
      lose: "……資料很乾淨。我承認你的實力，拿去吧，清流徽章。",
      win: "髒資料進，垃圾結果出。回去複習講義第 2、3 章。",
      reactHit: ["……正確。精確度 100%。", "嗯，這個答案很乾淨。", "不錯，沒有雜訊。"],
      reactMiss: ["這筆資料，不乾淨。年齡 −5 歲是錯誤值，不是離群值。", "有極端值時，用中位數。平均數會被拉走。", "p 值小於 α 才拒絕 H0，別搞反了。"],
      half: "……我的數據出現偏差了？",
      low: "不可能……我的標準差從來沒這麼大過。",
      playerLow: "你的答案，離群了。",
      rematch: "又來了？好。這次的資料，給我更乾淨一點。",
      growth: ["……其實，我以前把一筆離群值刪掉，後來才發現那是最重要的客戶。"]
    },
    {
      part: 3, level: 13,
      gym: "訓練場道館", leader: "葛瑞迪", title: "梯度教練",
      badge: "梯度徽章", color: "#16a34a",
      vsY: -16,   // VS 過場立繪上下微調（像素）：負數往上、正數往下；沒寫就是 0
      sprite: "leader3.webp", bgm: "gym3", bg: "bg_gym3.webp", platform: "plat_gym3.webp",
      menace: "ドドド",                 // 登場時立繪兩側的特效字
      finisher: "Loss 太高了！訓練結束！",   // 玩家輸掉時，最後一擊過場的台詞
      personality: "熱血體育教練，把模型訓練當成健身。口頭禪是「再一個 epoch！」",
      intro: ["監督、非監督、強化學習，你分得清楚嗎？", "訓練不夠就欠擬合，訓練過頭就過擬合！來吧，再一個 epoch！"],
      attacks: ["梯度下降", "過擬合鎖鏈", "交叉驗證連打", "召回率掃描"],
      lose: "漂亮！損失函數降到最低了！梯度徽章是你的！",
      win: "Loss 還太高了！回去看講義第 4～6 章，好好訓練！",
      reactHit: ["好！Loss 下降了！", "漂亮！這就是梯度下降的感覺！", "再來！保持這個節奏！"],
      reactMiss: ["有標準答案的是監督式！沒答案的才是非監督式！", "練習 98 分、考試 72 分？那是過擬合！", "癌症篩檢怕漏掉，要看召回率，不是精確率！"],
      half: "好！很好！你的學習率剛剛好！",
      low: "等等……我是不是練過頭了……",
      playerLow: "撐住！再一個 epoch！",
      rematch: "回來加練了？好樣的！熱身完畢，開始！",
      growth: ["……教練也要學會休息。驗證分數開始下降的時候，就該停了。"]
    },
    {
      part: 4, level: 15,
      gym: "幻生道館", leader: "繪音", title: "擴散藝術家",
      badge: "幻生徽章", color: "#a855f7",
      sprite: "leader4.webp", bgm: "gym4", bg: "bg_gym4.webp", platform: "plat_gym4.webp",
      menace: "ザワザワ",                 // 登場時立繪兩側的特效字
      finisher: "你的畫面……被雜訊吞沒了。",   // 玩家輸掉時，最後一擊過場的台詞
      personality: "神祕的藝術家，從雜訊中創作作品。說話像詩，偶爾分不清真假。",
      intro: ["從一片雜訊中……浮現出一幅畫。", "你分得出什麼是判斷、什麼是創造嗎？還是會被我的幻覺迷惑？"],
      attacks: ["擴散迷霧", "GAN 對決", "幻覺幻象", "模式崩潰"],
      lose: "你看穿了雜訊背後的真相……幻生徽章，送給你。",
      win: "雜訊太多，看不清了吧？講義第 7～9 章會告訴你答案。",
      reactHit: ["……你看穿了這一層雜訊。", "判斷，與創造……你分得很清楚。", "美麗的答案。"],
      reactMiss: ["判斷「是什麼」的，是鑑別式；做出「新東西」的，才是生成式。", "CNN 看的是空間；RNN 看的是時間。", "溫度越高……越有創意，也越容易離題。"],
      half: "畫布……開始出現裂痕了。",
      low: "雜訊……散去了……",
      playerLow: "你的視線，被幻覺遮住了嗎？",
      rematch: "又是你……這次，我會畫出更深的迷霧。",
      growth: ["……我在畫的角落簽上「AI 生成」了。真實，比完美更重要。"]
    },
    {
      part: 5, level: 18,
      gym: "提示工坊", leader: "鍊詞", title: "提示詞工匠",
      badge: "提示徽章", color: "#f59e0b",
      sprite: "leader5.webp", bgm: "gym5", bg: "bg_gym5.webp", platform: "plat_gym5.webp",
      menace: "ゴゴゴ",                 // 登場時立繪兩側的特效字
      finisher: "提示鏈，斷在你這一環。",   // 玩家輸掉時，最後一擊過場的台詞
      personality: "講究每個字的工匠，相信好的提示詞能讓 AI 發揮十倍實力。",
      intro: ["同一個 AI，問法不同，答案天差地遠。", "RAG、微調、提示鏈……你知道什麼時候該用哪一招嗎？"],
      attacks: ["提示鏈連擊", "思維樹分身", "RAG 檢索槍", "工具呼叫"],
      lose: "精準的判斷！提示徽章是你的了。",
      win: "提示還不夠精準。回去讀講義第 10～11 章。",
      reactHit: ["精準。一個字都沒浪費。", "好問題，就有好答案。", "你懂得挑對工具。"],
      reactMiss: ["資料每天更新？那是 RAG 的工作，不是微調。", "想要它照格式做？給範例就好，這叫 Few-shot。", "RAG 補的是知識，MCP 給的是工具。"],
      half: "嗯……你的提示比我想的還精準。",
      low: "我的提示鏈……斷了？",
      playerLow: "你的回答，少了關鍵的那幾個字。",
      rematch: "再來切磋？好，這次我準備了更長的提示鏈。",
      growth: ["……原來，再好的提示，也比不上一份最新的文件。"]
    },
    {
      part: 6, level: 19,
      gym: "大亨商會", leader: "塔路薇娜", title: "企業導入顧問",
      badge: "投報徽章", color: "#d97706",
      sprite: "leader6.webp", bgm: "gym6", bg: "bg_gym6.webp", platform: "plat_gym6.webp",
      menace: "ジャラジャラ",                 // 登場時立繪兩側的特效字
      finisher: "這筆投資，認賠殺出。",   // 玩家輸掉時，最後一擊過場的台詞
      personality: "精明的商人，什麼都要算 ROI。看到沒有 KPI 的專案就皺眉。",
      intro: ["導入 AI？很好。KPI 呢？ROI 呢？", "沒有目標就花錢，是最貴的學費。讓我看看你的導入規劃！"],
      attacks: ["ROI 計算機", "預算凍結", "POC 審查", "資料漂移"],
      lose: "這筆投資值得！投報徽章給你，回本了。",
      win: "這個專案我不投資。回去研究講義第 12～13 章。",
      reactHit: ["這個決策，值得投資。", "好！先設目標，再做事。", "數字算得很準。"],
      reactMiss: ["第一步是設目標、找痛點，不是先買 GPU。", "每月省下的錢，要扣掉 AI 的費用才算。", "POC 是小規模驗證，不是全公司上線。"],
      half: "嗯……這個人的投報率，不容小覷。",
      low: "我的預算……快見底了！",
      playerLow: "你為什麼要跑啊?",
      rematch: "回來追加投資？好，讓我看看你的新提案。",
      growth: ["……客戶的笑容，算不進 ROI 表格裡。但它確實是收益。"]
    },
    {
      part: 7, level: 21,
      gym: "仁心道館", leader: "黃人薰", title: "法遵長",
      badge: "仁心徽章", color: "#dc2626",
      sprite: "leader7.webp", bgm: "gym7", bg: "bg_gym7.webp", platform: "plat_gym7.webp",
      menace: "ゴゴゴ",                 // 登場時立繪兩側的特效字
      finisher: "風險超標。駁回。",   // 玩家輸掉時，最後一擊過場的台詞
      personality: "喜歡夜市小吃的守門人，負責擋下所有風險。不輕易給人通過。",
      intro: ["AI 很強大，但沒有治理的 AI 很危險。", "隱私、偏見、提示詞注入……你能守住防線嗎？"],
      attacks: ["GDPR 結界", "風險矩陣封印", "提示詞注入", "黑箱審判"],
      lose: "防線很穩固。仁心徽章交給你，冠軍在等你了。",
      win: "風險失控了。回去讀講義第 14～15 章，再來挑戰。",
      reactHit: ["合規。通過。", "判斷正確，風險已控制。", "很好，你守住了這一條防線。"],
      reactMiss: ["外包、買保險是風險轉移，不是迴避。", "壞指令藏在文件裡的，叫間接注入。", "影響民眾權益的決定，要人在迴圈內審核。"],
      half: "防線……被突破了一部分。",
      low: "……啟動最終審查程序。",
      playerLow: "警告：你的風險等級已達紅色。",
      rematch: "定期審查是必要的。開始吧。",
      growth: ["……我以前什麼都擋。現在我知道，管好風險，是為了讓創新走得更遠。"]
    }
  ],

  // ---------- 冠軍 ----------
  champion: {
    level: 22, hp: 600, atk: 100,
    leader: "久利生靜平", title: "AI 應用規劃師冠軍",
    color: "#111827",
    sprite: "champion.webp", bgm: "champion", bg: "bg_champion.webp", platform: "plat_champion.webp",
    menace: ["ゴゴゴ", "ドドド"],          // 冠軍：兩種特效字交錯，字更多更大
    finisher: "結束了。你的弱點，還在原地。",
    personality: "精通七個領域的全能規劃師。冷靜、公平，七個領域的題目都會考。",
    intro: ["挖嘎偷摸優……你終於來了。", "我會從七個領域出題。只懂其中幾個，是贏不了我的。", "來吧，讓我看看你成為 AI 應用規劃師的覺悟！"],
    attacks: ["全知審視", "弱點追擊", "七域連鎖", "終局推論"],
    lose: "……你贏了。從今天起，你就是新的 AI 應用規劃師冠軍！",
    win: "還差一步。回去複習你答錯的題目，冠軍之位等著你。",
    reactHit: ["……這題，沒有真的懂，是答不出來的。", "很好。許老師會很欣慰的。", "平衡。你七個領域都顧到了。"],
    reactMiss: ["這是你的弱點。記住它，下次就不會再錯。", "白淨川會說：這筆資料，不乾淨。", "葛瑞迪會說：再一個 epoch。"],
    half: "……原來如此。你確實走過了七座道館。",
    low: "哈哈哈!就是這種感覺!!!!",
    playerLow: "傾聽!感受!思考!",
    rematch: "新任冠軍回來了？很好!再來一場吧!!",
    growth: ["這本筆記，寫滿了我以前答錯的題目。", "現在，它是你的了。"]
  },

  // 答對時的戰鬥文字（隨機挑一句）
  hitLines: ["效果絕佳！", "命中要害！", "觀念正確！", "一擊命中！"],

  // ---------- 素材檔名（放在 GAME/assets/ 下；沒有檔案時自動用文字與色塊代替） ----------
  audio: {
    title: "audio/bgm_title.ogg",
    field: "audio/bgm_field.ogg",
    stage: "audio/bgm_stage.ogg",
    gym1: "audio/bgm_gym1.ogg",
    gym2: "audio/bgm_gym2.ogg",
    gym3: "audio/bgm_gym3.ogg",
    gym4: "audio/bgm_gym4.ogg",
    gym5: "audio/bgm_gym5.ogg",
    gym6: "audio/bgm_gym6.ogg",
    gym7: "audio/bgm_gym7.ogg",
    champion: "audio/bgm_champion.ogg",
    finish: "audio/bgm_finish.ogg",          // 處刑曲：對手 HP 進入紅色（≤ 20%）時切換
    victory: "audio/bgm_victory.ogg",
    championVictory: "audio/bgm_champion_victory.ogg",
    lose: "audio/bgm_lose.ogg",
    sfxHit: "audio/sfx_hit.ogg",
    sfxMiss: "audio/sfx_miss.ogg",
    sfxOra: "audio/sfx_ora.ogg",     // 白金之星連打（tools/make_sfx_ora.py 合成）
    sfxLevelUp: "audio/sfx_levelup.ogg",
    sfxSelect: "audio/sfx_select.ogg",
    ending: "audio/bgm_ending.ogg"
  }
};
