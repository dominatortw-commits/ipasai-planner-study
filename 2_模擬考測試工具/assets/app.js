(() => {
  "use strict";
  const officialBank = (window.IPAS_QUESTION_BANK?.questions || []).map(q=>({...q,origin:q.origin||"official"}));
  const variantBank = window.IPAS_VARIANT_QUESTION_BANK?.questions || [];
  const originalBank = window.IPAS_ORIGINAL_QUESTION_BANK?.questions || [];
  const bank = [...officialBank,...variantBank,...originalBank];
  const bankIds = new Set(bank.map(q=>q.id));
  const subjects = {
    "初級":[["L11","科目一｜人工智慧基礎概論"],["L12","科目二｜生成式 AI 應用與規劃"]],
    "中級":[["L21","科目一｜人工智慧技術應用與規劃"],["L22","科目二｜大數據處理分析與應用"],["L23","科目三｜機器學習技術與應用"]]
  };
  const $ = id => document.getElementById(id);
  const WRONG_KEY = "ipas-wrong-question-ids-v1";       // 舊版：錯題 ID 陣列（讀到即轉移）
  const WRONG_KEY2 = "ipas-wrong-streak-v2";            // 新版：{題目ID: 連續答對次數}，連續答對 2 次才移除
  const INSTANT_MODES = new Set(["learn","wrongOnly"]); // 逐題即時回饋的模式
  const STATS_KEY = "ipas-answer-stats-v1";            // 弱點分析：{題目ID: [作答次數, 答對次數]}
  const PART_MAP = window.IPAS_PART_MAP || {};          // 初級題目 → 七部（data/part_map.js）
  const PARTS = window.IPAS_PARTS || {list:[],minAttempts:5,weakPct:70};
  let state = null, timerHandle = null, exporting = false;
  function escapeHtml(value){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
  function shuffle(items){const a=[...items];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
  function remapAnswerLetter(text,oldLetter,newLetter){
    if(typeof text!=="string"||oldLetter===newLetter)return text;
    return text
      .replace(new RegExp(`(應選\\s*)${oldLetter}(?=[。；，,\\s]|$)`,"g"),`$1${newLetter}`)
      .replace(new RegExp(`(正解\\s*(?:為|是|：|:)?\\s*)${oldLetter}(?=[。；，,\\s]|$)`,"g"),`$1${newLetter}`)
      .replace(new RegExp(`((?:正確)?答案\\s*(?:(?:為|是|：|:)\\s*)?)${oldLetter}(?=[。；，,\\s]|$)`,"g"),`$1${newLetter}`)
      .replace(new RegExp(`(正確選項\\s*(?:為|是|：|:)\\s*)${oldLetter}(?=[。；，,\\s]|$)`,"g"),`$1${newLetter}`);
  }
  // 官方試題的附圖與題組說明（由公告試題 PDF 擷取的圖檔）；點圖可開原尺寸
  function contextHtml(q){
    if(!q.context?.length)return "";
    return `<div class="q-context"><span class="eyebrow">題組說明（原試卷擷取）</span>${q.context.map(f=>`<a href="${escapeHtml(f.src)}" target="_blank"><img src="${escapeHtml(f.src)}" width="${Number(f.w)||""}" alt="題組說明" loading="lazy"></a>`).join("")}</div>`;
  }
  function figuresHtml(q){
    if(!q.figures?.length)return "";
    return `<div class="q-figures">${q.figures.map(f=>`<figure>${f.label?`<figcaption>${escapeHtml(f.label)}</figcaption>`:""}<a href="${escapeHtml(f.src)}" target="_blank"><img src="${escapeHtml(f.src)}" width="${Number(f.w)||""}" alt="${escapeHtml(f.label||"題目附圖")}" loading="lazy"></a></figure>`).join("")}</div>`;
  }
  function shuffleQuestionOptions(q){
    const letters=["A","B","C","D"],oldAnswer=q.answer;
    const entries=shuffle(Object.entries(q.options));
    const options={},optionReasons={};
    let answer=oldAnswer;
    entries.forEach(([oldKey,value],index)=>{
      const newKey=letters[index];
      options[newKey]=value;
      optionReasons[newKey]=remapAnswerLetter(q.analysis?.optionReasons?.[oldKey]||"",oldAnswer,letters[entries.findIndex(([key])=>key===oldAnswer)]);
      if(oldKey===oldAnswer)answer=newKey;
    });
    const analysis={...q.analysis,optionReasons};
    // 畫面顯示的是 concept 與 judgment，rationale 只是 fallback；三者都要一併重新對應，
    // 否則解析中若出現答案字母，洗牌後會指向錯誤的選項。
    analysis.concept=remapAnswerLetter(analysis.concept,oldAnswer,answer);
    analysis.judgment=remapAnswerLetter(analysis.judgment,oldAnswer,answer);
    analysis.rationale=remapAnswerLetter(analysis.rationale,oldAnswer,answer);
    return {...q,options,answer,analysis};
  }
  function readWrongMap(){
    try{
      let m=JSON.parse(localStorage.getItem(WRONG_KEY2)||"null");
      if(!m||typeof m!=="object"||Array.isArray(m)){
        // 由舊版陣列轉移：既有錯題以 0 次連續答對起算
        const old=JSON.parse(localStorage.getItem(WRONG_KEY)||"[]");
        m={};
        if(Array.isArray(old))old.forEach(id=>{if(typeof id==="string")m[id]=0;});
      }
      const out={};
      Object.keys(m).forEach(id=>{if(bankIds.has(id)&&Number.isInteger(m[id])&&m[id]>=0)out[id]=m[id];});
      return out;
    }catch(_){return {};}
  }
  function writeWrongMap(m){try{localStorage.setItem(WRONG_KEY2,JSON.stringify(m));localStorage.removeItem(WRONG_KEY);}catch(_){}}
  function readWrongIds(){return new Set(Object.keys(readWrongMap()));}
  // 作答統計：損壞或格式不對的紀錄直接略過，不讓整個分析壞掉
  function readStats(){
    try{
      const m=JSON.parse(localStorage.getItem(STATS_KEY)||"{}"),out={};
      if(m&&typeof m==="object"&&!Array.isArray(m))Object.keys(m).forEach(id=>{
        const v=m[id];
        if(bankIds.has(id)&&Array.isArray(v)&&Number.isInteger(v[0])&&Number.isInteger(v[1])&&v[0]>=v[1]&&v[1]>=0)out[id]=v;
      });
      return out;
    }catch(_){return {};}
  }
  function writeStats(m){try{localStorage.setItem(STATS_KEY,JSON.stringify(m));}catch(_){}}
  // 依七部彙總：回傳 [{...part, attempts, correct, pct(null=資料不足), weak}]
  function partSummary(stats){
    return PARTS.list.map(p=>{
      let attempts=0,correct=0;
      Object.keys(stats).forEach(id=>{if(PART_MAP[id]===p.no){attempts+=stats[id][0];correct+=stats[id][1];}});
      const pct=attempts>=PARTS.minAttempts?Math.round(correct/attempts*100):null;
      return {...p,attempts,correct,pct,weak:pct!==null&&pct<PARTS.weakPct};
    });
  }
  function currentPool(){
    const origin=$("origin").value;
    const base=bank.filter(q=>q.level===$("level").value&&q.subject===$("subject").value);
    if(origin==="mixed")return base;
    if(origin==="path")return base.filter(q=>q.origin==="original"||q.origin==="official"); // 新手路徑：自編題＋官方題
    return base.filter(q=>q.origin===origin);
  }
  function setView(id){["setup","quiz","result","concepts","analysis"].forEach(x=>$(x).classList.toggle("hidden",x!==id));}
  function updateSubjects(){
    $("subject").innerHTML=subjects[$("level").value].map(([v,t])=>`<option value="${v}">${t}</option>`).join("");
    updateAvailability();
  }
  function updateAvailability(){
    const origin=$("origin").value,mode=$("mode").value;
    const pool=currentPool();
    const official=pool.filter(q=>q.origin==="official").length,variant=pool.filter(q=>q.origin==="variant").length,original=pool.filter(q=>q.origin==="original").length;
    const minutes=$("level").value==="中級"?90:75;
    const wrongCount=pool.filter(q=>readWrongIds().has(q.id)).length;
    let text,disabled=false,title="";
    if(origin==="path"&&mode==="exam"){
      text="新手路徑為循序學習設計，不提供 50 題正式模擬考；請搭配學習模式或隨機測驗。";
      disabled=true;title=text;
    }else if(mode==="wrongOnly"){
      text=`此組合目前待複習錯題 ${wrongCount} 題，每次最多抽 10 題；連續答對 2 次才會從錯題清單移除。`;
      disabled=wrongCount<1;
      title=disabled?"目前沒有待複習錯題；先用學習模式或隨機測驗累積作答紀錄。":"";
    }else if(origin==="path"){
      const def=pool.filter(q=>q.origin==="original"&&q.analysis?.questionType==="definition").length;
      const scen=pool.filter(q=>q.origin==="original"&&q.analysis?.questionType==="scenario").length;
      text=`新手路徑每次 12 題：先做定義題 4 題認識名詞，再做情境題 4 題，最後官方題 4 題（此科可用：定義 ${def}／情境 ${scen}／官方 ${official}）。`;
      disabled=def<4||scen<4||official<4;
    }else{
      const required=mode==="exam"?50:10;
      const timing=mode==="exam"?`；本級正式模式倒數 ${minutes} 分鐘`:mode==="learn"?"；每題作答後立即顯示解析，不計時":"；隨機測驗不計時";
      const retry=(mode==="practice"||mode==="learn")?`；其中 ${wrongCount} 題為待複習錯題，會優先隨機抽入`:"";
      text=`目前可用 ${pool.length} 題（官方 ${official}／變形 ${variant}／自編 ${original}）${timing}${retry}`;
      disabled=pool.length<required;
      title=disabled?`此組合至少需要 ${required} 題；請改選混合題庫、官方歷屆題或隨機測驗。`:"";
    }
    $("availability").textContent=text;
    $("start").disabled=disabled;
    $("start").title=title;
  }
  function start(focusPart){
    focusPart=typeof focusPart==="number"?focusPart:null; // 從按鈕事件呼叫時會收到 Event，不是部別
    const mode=focusPart?"learn":$("mode").value,origin=focusPart?"mixed":$("origin").value;
    // 專攻某部：初級兩科都抽，只留該部題目，用學習模式逐題看解析
    const pool=focusPart?bank.filter(q=>q.level==="初級"&&PART_MAP[q.id]===focusPart):currentPool();
    const minutes=$("level").value==="中級"?90:75;
    let selected,keepOrder=false;
    if(mode==="wrongOnly"){
      selected=shuffle(pool.filter(q=>readWrongIds().has(q.id))).slice(0,10);
    }else if(origin==="path"){
      // 循序學習：定義→情境→官方，各組內隨機、組間順序固定
      selected=[
        ...shuffle(pool.filter(q=>q.origin==="original"&&q.analysis?.questionType==="definition")).slice(0,4),
        ...shuffle(pool.filter(q=>q.origin==="original"&&q.analysis?.questionType==="scenario")).slice(0,4),
        ...shuffle(pool.filter(q=>q.origin==="official")).slice(0,4),
      ];
      keepOrder=true;
    }else if(mode==="exam"){
      selected=shuffle(pool).slice(0,50);
    }else{ // practice 與 learn：錯題優先
      const wrongIds=readWrongIds();
      const retry=shuffle(pool.filter(q=>wrongIds.has(q.id))).slice(0,10);
      const retryIds=new Set(retry.map(q=>q.id));
      selected=[...retry,...shuffle(pool.filter(q=>!retryIds.has(q.id))).slice(0,10-retry.length)];
    }
    state={questions:(keepOrder?selected:shuffle(selected)).map(shuffleQuestionOptions),answers:{},current:0,mode,origin,remaining:minutes*60,submitted:false,
      // 以下欄位只給「匯出 Word」用：把開始測驗當下的設定存起來，之後不必再回頭讀下拉選單
      level:focusPart?"初級":$("level").value,subjectLabel:focusPart?`弱點專攻・${PARTS.list[focusPart-1].name}`:$("subject").selectedOptions[0].textContent,originLabel:focusPart?"混合題庫":$("origin").selectedOptions[0].textContent,focusPart,
      minutes,startedAt:Date.now(),finishedAt:null,timeout:false};
    setView("quiz"); renderNavigator(); renderQuestion();
    if(state.mode==="exam"){ $("timer").classList.remove("hidden"); tick(); timerHandle=setInterval(tick,1000); }
  }
  function tick(){
    const m=Math.floor(state.remaining/60),s=state.remaining%60;
    $("timer").textContent=`剩餘 ${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}`;
    if(state.remaining<=0){clearInterval(timerHandle);submit(true);return;} state.remaining--;
  }
  function renderNavigator(){
    $("progress").textContent=`已作答 ${Object.keys(state.answers).length} / ${state.questions.length}`;
    $("numbers").innerHTML=state.questions.map((_,i)=>`<button data-index="${i}" class="${state.answers[i]?'answered ':''}${i===state.current?'current':''}">${i+1}</button>`).join("");
    $("numbers").querySelectorAll("button").forEach(b=>b.addEventListener("click",()=>{state.current=Number(b.dataset.index);renderNavigator();renderQuestion();}));
  }
  function renderQuestion(){
    const q=state.questions[state.current];
    const instant=INSTANT_MODES.has(state.mode);
    const chosen=state.answers[state.current];
    const locked=instant&&chosen!==undefined; // 即時回饋模式：作答後鎖定選項
    const stageLabel=state.focusPart?`弱點專攻・${PARTS.list[state.focusPart-1].name}・`:state.origin==="path"?(q.origin==="original"?(q.analysis?.questionType==="definition"?"新手路徑・第一步 認識名詞":"新手路徑・第二步 情境應用"):"新手路徑・第三步 官方實戰")+"・":"";
    const originLabel=q.origin==="original"?`自編題・${q.scopeCode}`:q.origin==="variant"?`變形題・來源 ${q.parentId}`:"官方歷屆題";
    $("questionMeta").textContent=`${stageLabel}${q.level}・${q.subjectName}・${originLabel}・第 ${state.current+1} / ${state.questions.length} 題`;
    $("questionContext").innerHTML=contextHtml(q);
    $("questionText").textContent=q.prompt;
    $("questionFigures").innerHTML=figuresHtml(q);
    $("options").innerHTML=Object.entries(q.options).map(([key,value])=>{
      const mark=locked?(key===q.answer?" ✓":key===chosen?" ✗":""):"";
      return `<label class="option ${chosen===key?'selected':''} ${locked&&key===q.answer?'reveal-correct':''}"><input type="radio" name="answer" value="${key}" ${chosen===key?'checked':''} ${locked?'disabled':''}><strong>${key}${mark}</strong><span>${escapeHtml(value)}</span></label>`;
    }).join("");
    $("options").querySelectorAll("input").forEach(input=>input.addEventListener("change",()=>{state.answers[state.current]=input.value;renderNavigator();renderQuestion();}));
    if(locked){
      const ok=chosen===q.answer;
      const optionAnalysis=Object.keys(q.options).map(k=>`<div class="option-analysis"><strong>${k} 選項${k===q.answer?"（正解）":k===chosen?"（你的選擇）":""}：</strong>${escapeHtml(q.analysis?.optionReasons?.[k]||"尚無解析")}</div>`).join("");
      $("feedback").innerHTML=`<div class="verdict ${ok?'good':'bad'}">${ok?"答對了！":`答錯了，正確答案是 ${q.answer}`}</div><p><strong>核心觀念：</strong>${escapeHtml(q.analysis?.concept||"")}</p><p><strong>本題判斷：</strong>${escapeHtml(q.analysis?.judgment||"")}</p>${optionAnalysis}`;
      $("feedback").classList.remove("hidden");
    }else{
      $("feedback").classList.add("hidden");$("feedback").innerHTML="";
    }
    $("prev").disabled=state.current===0;$("next").disabled=state.current===state.questions.length-1;
  }
  function submit(timeout=false){
    if(state.submitted)return;
    const unanswered=state.questions.length-Object.keys(state.answers).length;
    if(!timeout&&!confirm(unanswered?`尚有 ${unanswered} 題未作答，確定送出？`:"確定送出並批改？"))return;
    state.submitted=true;clearInterval(timerHandle);$("timer").classList.add("hidden");
    state.finishedAt=Date.now();state.timeout=timeout;
    const correct=state.questions.reduce((n,q,i)=>n+(state.answers[i]===q.answer?1:0),0);
    const pct=Math.round(correct/state.questions.length*100);
    const wrongMap=readWrongMap();
    state.questions.forEach((q,i)=>{
      if(state.answers[i]===q.answer){
        if(q.id in wrongMap){wrongMap[q.id]+=1;if(wrongMap[q.id]>=2)delete wrongMap[q.id];} // 連續答對 2 次才移除
      }else{
        wrongMap[q.id]=0; // 答錯或未答：加入錯題並重設連續答對次數
      }
    });
    writeWrongMap(wrongMap);
    const stats=readStats();
    state.questions.forEach((q,i)=>{
      if(state.answers[i]===undefined)return; // 未作答不代表不會，不計入正確率
      const v=stats[q.id]||[0,0];v[0]+=1;if(state.answers[i]===q.answer)v[1]+=1;stats[q.id]=v;
    });
    writeStats(stats);
    const wrongTotal=Object.keys(wrongMap).length;
    $("score").textContent=`${pct} 分`;
    $("summary").textContent=`答對 ${correct} 題、答錯或未答 ${state.questions.length-correct} 題${timeout?"（時間到自動交卷）":""}。本機待複習錯題共 ${wrongTotal} 題（連續答對 2 次自動移除）。`;
    // 本次各部表現：只看初級題；至少 2 題才比較，避免 0/1 就被點名
    const round={};
    state.questions.forEach((q,i)=>{const p=PART_MAP[q.id];if(!p)return;round[p]=round[p]||[0,0];round[p][0]++;if(state.answers[i]===q.answer)round[p][1]++;});
    const worst=Object.entries(round).filter(([,v])=>v[0]>=2&&v[1]<v[0]).sort((a,b)=>a[1][1]/a[1][0]-b[1][1]/b[1][0])[0];
    const roundEl=document.getElementById("roundWeak")||Object.assign(document.createElement("p"),{id:"roundWeak",className:"round-weak"});
    $("summary").after(roundEl);
    roundEl.textContent=worst?`這次最弱：${PARTS.list[worst[0]-1].name}（答對 ${worst[1][1]}/${worst[1][0]}）`:"";
    roundEl.classList.toggle("hidden",!worst);
    $("resultAnalysis").classList.toggle("hidden",!Object.keys(round).length);
    $("review").innerHTML=state.questions.map((q,i)=>{
      const chosen=state.answers[i],ok=chosen===q.answer;
      const choices=Object.entries(q.options).map(([k,v])=>`<div class="choice ${k===q.answer?'correct-choice':''} ${k===chosen&&!ok?'user-wrong':''}">${k}. ${escapeHtml(v)}${k===q.answer?" ✓ 正確答案":k===chosen?" ← 你的答案":""}</div>`).join("");
      const optionAnalysis=Object.entries(q.options).map(([k])=>`<div class="option-analysis"><strong>${k} 選項：</strong>${escapeHtml(q.analysis?.optionReasons?.[k]||"尚無解析")}</div>`).join("");
      const sourceLabel=q.origin==="original"?`自編題・${escapeHtml(q.scopeCode||"")}`:q.origin==="variant"?`變形題・來源 ${escapeHtml(q.parentId||"")}`:`${escapeHtml(q.session)} 第 ${q.number} 題`;
      const concept=q.analysis?.concept||q.analysis?.rationale||"尚無解析";
      const judgment=q.analysis?.judgment||q.analysis?.rationale||"尚無解析";
      return `<article class="panel review-card ${ok?'correct':'wrong'}"><span class="eyebrow">${ok?'答對':'需要複習'}・${sourceLabel}</span>${contextHtml(q)}<h3>${i+1}. ${escapeHtml(q.prompt)}</h3>${figuresHtml(q)}${choices}<div class="explanation"><p><strong>核心觀念：</strong>${escapeHtml(concept)}</p><p><strong>本題判斷：</strong>${escapeHtml(judgment)}</p><details ${ok?'':'open'}><summary>查看四個選項的辨析</summary>${optionAnalysis}</details></div></article>`;
    }).join("");
    try{localStorage.setItem("ipas-last-result",JSON.stringify({date:new Date().toISOString(),level:$("level").value,subject:$("subject").value,mode:state.mode,score:pct}));}catch(_){}
    // 匯出 Word 只在「正式模擬考」提供；其他模式一律隱藏按鈕
    $("exportDocx").classList.toggle("hidden",state.mode!=="exam");
    setExportStatus("","");
    setView("result");window.scrollTo(0,0);
  }
  // ───────────── 匯出考試結果（Word）─────────────
  // 轉檔邏輯在 assets/export-docx.js（不碰畫面）；這裡只負責「蒐集資料」與「讓使用者選位置存檔」
  function pad2(n){return String(n).padStart(2,"0");}
  function formatTime(ms){const d=new Date(ms);return `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;}
  // 與畫面上的來源標籤同一規則，但輸出純文字（Word 不需要 HTML 跳脫）
  function sourceText(q){
    return q.origin==="original"?`自編題・${q.scopeCode||""}`:q.origin==="variant"?`變形題・來源 ${q.parentId||""}`:`${q.session} 第 ${q.number} 題`;
  }
  function buildExamReport(){
    const total=state.questions.length;
    // 時間到自動交卷時，tick 的計時誤差可能讓實際秒數略多於限時，這裡夾在限時以內以免顯示「75 分 1 秒」
    const elapsed=Math.min(Math.round((state.finishedAt-state.startedAt)/1000),state.minutes*60);
    const items=state.questions.map((q,i)=>({
      no:i+1,
      source:sourceText(q),
      prompt:q.prompt,
      attachments:[...(q.context||[]).map(f=>({kind:"題組說明",src:f.src})),...(q.figures||[]).map(f=>({kind:f.label||"題目附圖",src:f.src}))],
      options:Object.entries(q.options).map(([key,text])=>({key,text})),
      chosen:state.answers[i]||null,
      answer:q.answer,
      concept:q.analysis?.concept||q.analysis?.rationale||"",
      judgment:q.analysis?.judgment||q.analysis?.rationale||"",
      optionReasons:q.analysis?.optionReasons||{},
    }));
    return {
      title:"iPAS AI 應用規劃師 正式模擬考結果",
      subtitle:"非官方練習工具・本檔案在本機產生，未上傳任何資料",
      meta:[
        ["級別",state.level],["科目",state.subjectLabel],["題庫來源",state.originLabel],["題數",`${total} 題`],
        ["開始時間",formatTime(state.startedAt)],["交卷時間",formatTime(state.finishedAt)],
        ["作答用時",`${Math.floor(elapsed/60)} 分 ${elapsed%60} 秒（限時 ${state.minutes} 分鐘）`],
        ["交卷方式",state.timeout?"時間到自動交卷":"手動送出"],
      ],
      items,
    };
  }
  function exportFileName(){
    const d=new Date(state.finishedAt);
    const stamp=`${d.getFullYear()}${pad2(d.getMonth()+1)}${pad2(d.getDate())}_${pad2(d.getHours())}${pad2(d.getMinutes())}`;
    const subject=state.subjectLabel.replace(/[\\/:*?"<>|｜\s]+/g,"_"); // 去掉 Windows 檔名不能用的字元
    return `iPAS模擬考結果_${state.level}_${subject}_${stamp}.docx`;
  }
  function setExportStatus(text,kind){
    const el=$("exportStatus");
    el.textContent=text;
    el.className="export-status"+(text?` ${kind}`:" hidden");
  }
  function downloadBlob(blob,fileName){
    const url=URL.createObjectURL(blob),a=document.createElement("a");
    a.href=url;a.download=fileName;document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),10000);
  }
  async function exportExamDocx(){
    if(!state||!state.submitted||state.mode!=="exam"||exporting)return; // 只有正式模擬考交卷後才能匯出
    exporting=true;$("exportDocx").disabled=true;
    const fileName=exportFileName();
    let handle=null,fallbackNote="";
    try{
      if(!window.IpasDocxExport)throw new Error("找不到匯出模組 assets/export-docx.js");
      // 一定要「先」開另存新檔視窗再產檔：瀏覽器只在按下按鈕後的短時間內允許開啟這個視窗
      if(typeof window.showSaveFilePicker==="function"){
        try{
          handle=await window.showSaveFilePicker({suggestedName:fileName,types:[{description:"Word 文件 (.docx)",accept:{[window.IpasDocxExport.MIME]:[".docx"]}}]});
        }catch(err){
          if(err&&err.name==="AbortError"){setExportStatus("已取消匯出（成績與解析仍在畫面上）。","");return;}
          console.warn("無法開啟另存新檔視窗，改用一般下載：",err);
          fallbackNote=`（無法開啟另存新檔視窗：${err&&err.message||err}）`;
        }
      }
      const blob=new Blob([window.IpasDocxExport.build(buildExamReport())],{type:window.IpasDocxExport.MIME});
      if(handle){
        const writable=await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        setExportStatus(`已儲存「${handle.name}」到你選的位置。`,"ok");
      }else{
        downloadBlob(blob,fileName);
        setExportStatus(`已下載「${fileName}」。${fallbackNote||"此瀏覽器不支援自選儲存位置"}，檔案會放在瀏覽器的下載資料夾；若想自選位置，請改用 Edge 或 Chrome，或在瀏覽器設定開啟「下載前詢問儲存位置」。`,"ok");
      }
    }catch(err){
      console.error(err);
      setExportStatus(`匯出失敗：${err&&err.message||err}。成績與解析仍在畫面上，可再按一次匯出。`,"err");
    }finally{
      exporting=false;$("exportDocx").disabled=false;
    }
  }
  // ───────────── 弱點分析（初級七部）─────────────
  // 雷達圖用內嵌 SVG 畫，不依賴外部函式庫，離線可用
  function radarSvg(rows){
    const cx=210,cy=190,R=135,n=rows.length;
    const pt=(i,r)=>{const a=-Math.PI/2+i*2*Math.PI/n;return [cx+r*Math.cos(a),cy+r*Math.sin(a)];};
    const poly=r=>rows.map((_,i)=>pt(i,r).map(v=>v.toFixed(1)).join(",")).join(" ");
    let g=[25,50,75,100].map(v=>`<polygon points="${poly(R*v/100)}" fill="none" stroke="#dbe2ea"/>`).join("");
    g+=rows.map((_,i)=>{const [x,y]=pt(i,R);return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#dbe2ea"/>`;}).join("");
    g+=`<polygon points="${poly(R*PARTS.weakPct/100)}" fill="none" stroke="#a82d3f" stroke-dasharray="4 4" opacity=".6"/>`;
    const data=rows.map((r,i)=>pt(i,R*(r.pct||0)/100).map(v=>v.toFixed(1)).join(",")).join(" ");
    g+=`<polygon points="${data}" fill="#0d6b6633" stroke="#0d6b66" stroke-width="2"/>`;
    g+=rows.map((r,i)=>{const [x,y]=pt(i,R*(r.pct||0)/100);return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5" fill="${r.pct===null?"#fff":r.weak?"#a82d3f":"#0d6b66"}" stroke="${r.pct===null?"#9aa7b5":"#fff"}" stroke-width="1.5"/>`;}).join("");
    g+=rows.map((r,i)=>{const [x,y]=pt(i,R+30);const anchor=Math.abs(x-cx)<8?"middle":x>cx?"start":"end";
      return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}" font-size="13" font-weight="700" fill="#18212f">${"一二三四五六七"[i]}部<tspan x="${x.toFixed(1)}" dy="16" font-weight="400" fill="${r.weak?"#a82d3f":"#617084"}">${r.pct===null?"資料不足":r.pct+"%"}</tspan></text>`;}).join("");
    return `<svg viewBox="0 0 420 400" role="img" aria-label="七部掌握度雷達圖">${g}</svg>`;
  }
  function showAnalysis(){
    const stats=readStats(),rows=partSummary(stats);
    const seen=Object.keys(stats).filter(id=>PART_MAP[id]).length,total=Object.keys(PART_MAP).length;
    const attempts=rows.reduce((n,r)=>n+r.attempts,0);
    $("analysisLead").textContent=attempts?`已練過初級 ${seen} / ${total} 題，共作答 ${attempts} 次。紅色虛線是 ${PARTS.weakPct}% 弱點線。`:"還沒有初級作答紀錄。先用學習模式或隨機測驗做幾回初級題目，這裡就會出現七部掌握度。";
    $("radar").innerHTML=radarSvg(rows);
    $("partBars").innerHTML=rows.map(r=>`<div class="part-row ${r.weak?"weak":""} ${r.pct===null?"nodata":""}"><div class="part-head"><span>${escapeHtml(r.name)}</span><span>${r.pct===null?`資料不足（${r.attempts} 次）`:`${r.pct}%（${r.correct}/${r.attempts}）`}</span></div><div class="bar"><i style="width:${r.pct||0}%"></i></div></div>`).join("");
    const weak=rows.filter(r=>r.weak).sort((a,b)=>a.pct-b.pct).slice(0,2);
    const nodata=rows.filter(r=>r.pct===null);
    let advice=weak.map(r=>`<div class="advice-card"><h4>${escapeHtml(r.name)}：正確率 ${r.pct}%</h4>
      <div>建議順序：先讀講義這一部 → 到首頁看這一部的影片 → 到遊戲挑戰「${escapeHtml(r.gym)}」→ 回來專攻 10 題。</div>
      <div class="row"><a href="${encodeURI(PARTS.handout)}#${r.anchor}" target="_blank" rel="noopener">📘 讀講義</a><a href="${encodeURI(PARTS.home)}" target="_blank" rel="noopener">🎬 看影片（首頁學習地圖）</a><button class="primary" data-focus="${r.no}">🎯 專攻這一部 10 題</button></div></div>`).join("");
    if(!weak.length&&attempts)advice=`<p class="lead">目前沒有低於 ${PARTS.weakPct}% 的部。${nodata.length?`還有 ${nodata.length} 部資料不足，可以用下面的按鈕各練一回：`:"維持手感，考前用正式模擬考確認即可。"}</p>`;
    if(nodata.length&&attempts)advice+=`<div class="row" style="display:flex;gap:10px;flex-wrap:wrap">${nodata.map(r=>`<button data-focus="${r.no}">練 ${escapeHtml(r.name)}</button>`).join("")}</div>`;
    $("weakAdvice").innerHTML=advice;
    $("weakAdvice").querySelectorAll("[data-focus]").forEach(b=>b.addEventListener("click",()=>start(Number(b.dataset.focus))));
    setView("analysis");window.scrollTo(0,0);
  }
  // 觀念複習的主題分區規則：由上而下第一個命中的主題生效，未命中歸入「其他」
  const CONCEPT_TOPICS=[
    ["AI 基本概念與導入規劃",["弱人工智慧", "強人工智慧", "通用人工智慧", "超級人工智慧", "具身", "圖靈", "人工智慧的", "AI 的分類", "需求定義", "資源規劃", "成本效益", "目標架構", "總體擁有成本", "導入規劃", "導入評估", "商業價值", "投資報酬", "ROI"]],
    ["AI 代理與自動化開發",["AI 代理", "AI Agent", "多代理", "MCP", "ReAct", "工具呼叫", "Tool Calling", "解決方案圖", "知識圖", "聚合器", "路由（", "篩選器", "迭代／迴圈", "Low-Code", "No-Code", "Low-code", "低程式碼", "公民開發", "Vibe Coding", "提示鏈", "Prompt Chaining", "自主", "工作流程", "自動化流程", "RPA", "技能模組"]],
    ["提示工程與 LLM 應用",["提示", "Prompt", "Few-Shot", "Zero-Shot", "零樣本", "少樣本", "思維鏈", "溫度", "Token", "token", "上下文", "斷詞", "Tokenization", "子詞", "幻覺", "RAG", "檢索", "向量", "嵌入", "Embedding", "微調", "Fine-tuning", "Fine-Tuning", "RLHF", "獎勵模型", "模型路由", "量化（", "思考預算", "蒸餾", "大型語言模型", "LLM", "語言模型", "聊天機器人", "對話", "摘要", "翻譯", "文案", "語意快取", "多模態", "越獄", "注入", "護欄", "Guardrail", "系統提示"]],
    ["生成式 AI 模型",["生成式", "GAN", "生成對抗", "擴散模型", "Diffusion", "VAE", "變分自編碼", "模式崩潰", "鑑別式", "影像生成", "生成器"]],
    ["深度學習與神經網路",["神經網路", "深度學習", "CNN", "卷積", "RNN", "循環", "LSTM", "Transformer", "注意力", "梯度", "損失函數", "激活", "優化器", "反向傳播", "Epoch", "過擬合", "欠擬合", "Dropout", "學習率", "預訓練", "遷移學習", "權重", "神經元", "ReLU", "Softmax", "張量", "參數量", "低秩", "LoRA", "NumPy", "矩陣", "批次", "早期停止"]],
    ["機器學習方法",["監督式", "非監督", "半監督", "強化學習", "獎勵", "代理人", "Q-learning", "分群", "叢集", "K-means", "KNN", "DBSCAN", "最近鄰", "鄰居", "迴歸", "分類", "決策樹", "隨機森林", "支援向量", "SVM", "貝氏", "樸素", "集成", "XGBoost", "梯度提升", "吉尼", "基尼", "熵", "機器學習", "異常偵測", "推薦系統", "協同過濾", "AutoML", "聯邦學習", "增量學習", "冷啟動", "線性模型", "專家系統", "超參數"]],
    ["模型評估與驗證",["準確率", "精確率", "召回率", "Precision", "Recall", "F1", "混淆矩陣", "ROC", "AUC", "IoU", "MSE", "MAE", "MAPE", "RMSE", "殘差", "交叉驗證", "保留法", "滾動窗口", "測試集", "驗證集", "訓練集", "驗證曲線", "基準", "baseline", "Baseline", "資料洩漏", "前視", "評估指標", "門檻值", "泛化", "重現性", "隨機種子", "資料漂移", "概念漂移", "A/B", "對抗性測試", "評估方式", "效能評估", "延遲測試", "吞吐"]],
    ["資料處理與統計",["資料清理", "前處理", "預處理", "標準化", "正規化", "Z-Score", "Min-Max", "縮放", "遺漏值", "缺失", "插補", "離群", "異常值", "偏態", "對數轉換", "平均數", "中位數", "眾數", "標準差", "變異", "相關", "因果", "混淆變數", "機率", "分配", "抽樣", "取樣", "母體", "樣本", "假說檢定", "假設檢定", "虛無假", "第一類錯誤", "第二類錯誤", "型一錯誤", "顯著", "p 值", "信賴區間", "時間序列", "自相關", "白噪音", "滑動窗口", "滯後", "結構化", "特徵工程", "特徵選擇", "降維", "PCA", "主成分", "編碼", "One-Hot", "Label Encoding", "資料增強", "資料庫", "資料倉儲", "資料湖", "大數據", "Volume", "Velocity", "ETL", "SQL", "ACID", "JSON", "欄位", "資料表", "分片", "排序", "視覺化", "長條圖", "散布圖", "直方圖", "盒鬚圖", "儀表板", "圖表", "Python"]],
    ["視覺、語音與文字分析",["影像分割", "全景分割", "物件偵測", "影像分類", "影像辨識", "電腦視覺", "人臉", "OCR", "光學字元", "語音", "顯著性圖", "瑕疵檢測", "視覺", "情感分析", "命名實體", "NER", "詞性", "剖析", "文字探勘", "主題模型", "關鍵字提取", "TF-IDF", "TextRank", "詞頻", "文本"]],
    ["治理、安全與倫理",["隱私", "個資", "去識別", "差分隱私", "匿名", "假名", "遮罩", "加密", "偏誤", "偏差", "偏見", "公平", "歧視", "可解釋", "XAI", "LIME", "SHAP", "特徵重要性", "依賴圖", "透明", "治理", "倫理", "法規", "合規", "責任", "問責", "資安", "下毒", "污染", "對抗", "人在迴圈", "Human-in-the-loop", "人工複核", "揭露", "智慧財產", "著作權", "授權", "風險管理", "稽核", "權限", "存取控制", "斷路器", "備援", "韌性"]],
  ];
  function conceptTopic(c){
    const hit=CONCEPT_TOPICS.find(([,kws])=>kws.some(k=>c.includes(k)));
    return hit?hit[0]:"其他";
  }
  function showConcepts(){
    const lvl=$("level").value,sub=$("subject").value;
    const map=new Map(); // 觀念文字 → 出現題數（變形題沿用母題解析會在此自然去重）
    bank.filter(q=>q.level===lvl&&q.subject===sub).forEach(q=>{
      const c=(q.analysis?.concept||"").trim();
      if(c)map.set(c,(map.get(c)||0)+1);
    });
    // 每條觀念標上主題；同主題內再依繁中排序，讓相似觀念連續排列
    const items=[...map.entries()].map(([c,n])=>[c,n,conceptTopic(c)])
      .sort((a,b)=>a[0].localeCompare(b[0],"zh-Hant"));
    const topicOrder=[...CONCEPT_TOPICS.map(r=>r[0]),"其他"];
    $("conceptsTitle").textContent=`${lvl}・${$("subject").selectedOptions[0].textContent}・共 ${items.length} 條觀念`;
    const render=kw=>{
      const hit=items.filter(([c])=>!kw||c.toLowerCase().includes(kw.toLowerCase()));
      $("conceptList").innerHTML=topicOrder.map(t=>{
        const rows=hit.filter(x=>x[2]===t);
        if(!rows.length)return "";
        return `<h3 class="concept-topic"><span>${escapeHtml(t)}</span><span class="concept-count">${rows.length} 條</span></h3>`
          +rows.map(([c,n])=>`<div class="concept-card"><span>${escapeHtml(c)}</span><span class="concept-count">${n} 題</span></div>`).join("");
      }).join("")
        ||`<p class="lead">沒有符合「${escapeHtml(kw)}」的觀念。</p>`;
    };
    $("conceptSearch").value="";render("");
    $("conceptSearch").oninput=e=>render(e.target.value.trim());
    setView("concepts");window.scrollTo(0,0);
  }
  $("level").addEventListener("change",updateSubjects);$("subject").addEventListener("change",updateAvailability);
  $("origin").addEventListener("change",updateAvailability);$("mode").addEventListener("change",updateAvailability);
  $("start").addEventListener("click",start);$("prev").addEventListener("click",()=>{state.current--;renderNavigator();renderQuestion();});
  $("next").addEventListener("click",()=>{state.current++;renderNavigator();renderQuestion();});$("submit").addEventListener("click",()=>submit(false));
  $("restart").addEventListener("click",()=>{state=null;setView("setup");updateAvailability();window.scrollTo(0,0);});
  $("exportDocx").addEventListener("click",exportExamDocx);
  $("openConcepts").addEventListener("click",showConcepts);
  $("conceptsBack").addEventListener("click",()=>{setView("setup");window.scrollTo(0,0);});
  $("openAnalysis").addEventListener("click",showAnalysis);$("resultAnalysis").addEventListener("click",()=>{state=null;showAnalysis();});
  $("analysisBack").addEventListener("click",()=>{setView("setup");updateAvailability();window.scrollTo(0,0);});
  $("resetStats").addEventListener("click",()=>{if(confirm("清除弱點分析的作答紀錄？錯題清單不受影響。")){localStorage.removeItem(STATS_KEY);showAnalysis();}});
  // 從首頁開啟時可帶 ?level=中級（或初級），直接選好級別
  const askedLevel = new URLSearchParams(location.search).get("level");
  if (askedLevel && subjects[askedLevel]) $("level").value = askedLevel;
  updateSubjects();
})();
