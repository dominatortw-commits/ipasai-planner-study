/*
 * 匯出考試結果為 Word（.docx）— 純資料轉檔，不碰畫面、不依賴任何套件，離線可用。
 *
 * 為什麼自己寫而不是用套件：測驗工具是雙擊 index.html 以 file:// 開啟的離線工具，
 * 不能依賴網路（CDN）或打包流程。.docx 本質上是一個 zip，裡面放幾個 XML；
 * 我們只需要「不壓縮的 zip」（method 0）就合法，所以 zip 寫入器只有約 40 行。
 *
 * 對外只有一個入口：IpasDocxExport.build(report) → Uint8Array（docx 檔的位元組）
 *
 * report 的格式（由 app.js 的 buildExamReport() 產生）：
 *   title, subtitle      標題與副標
 *   meta                 [[欄位名, 值], ...]，會畫成「考試資訊」表格
 *   items                逐題資料，每題：
 *     no, source, prompt
 *     attachments        [{kind, src}]  題目附圖/題組說明的檔名（見下方「已知限制」）
 *     options            [{key, text}]
 *     chosen             使用者選的字母，未作答為 null
 *     answer             正確答案字母
 *     concept, judgment, optionReasons({A:..., B:...})
 *
 * 已知限制：附圖不內嵌。原因是工具以 file:// 開啟，瀏覽器不允許 fetch/canvas 讀取
 * 本機圖檔的位元組。含附圖的題目（僅中級官方題）會在 Word 內註明圖檔名稱。
 */
(function (root) {
  "use strict";

  const GOOD = "16734B", BAD = "A82D3F", MUTED = "617084", BRAND = "0D6B66";
  const FILL_GOOD = "E2F3E9", FILL_BAD = "F8E5E8", FILL_HEAD = "EDF7F5";
  const MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

  // ───────────── ZIP（只用「儲存」不壓縮）─────────────
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  // files: [{name: string, data: Uint8Array}]；檔名一律 ASCII，所以不需要處理編碼旗標
  function zipStore(files, date) {
    const enc = new TextEncoder();
    const dosTime = ((date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1)) & 0xFFFF;
    const dosDate = ((((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate())) & 0xFFFF;
    const locals = [], centrals = [];
    let offset = 0;
    for (const f of files) {
      const name = enc.encode(f.name), crc = crc32(f.data), size = f.data.length;
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0, true);
      lh.setUint16(8, 0, true); lh.setUint16(10, dosTime, true); lh.setUint16(12, dosDate, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, size, true); lh.setUint32(22, size, true);
      lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
      locals.push(new Uint8Array(lh.buffer), name, f.data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true);
      ch.setUint16(8, 0, true); ch.setUint16(10, 0, true); ch.setUint16(12, dosTime, true); ch.setUint16(14, dosDate, true);
      ch.setUint32(16, crc, true); ch.setUint32(20, size, true); ch.setUint32(24, size, true);
      ch.setUint16(28, name.length, true); ch.setUint32(42, offset, true);
      centrals.push(new Uint8Array(ch.buffer), name);
      offset += 30 + name.length + size;
    }
    const cdSize = centrals.reduce((n, p) => n + p.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
    const parts = [...locals, ...centrals, new Uint8Array(end.buffer)];
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let pos = 0;
    for (const p of parts) { out.set(p, pos); pos += p.length; }
    return out;
  }

  // ───────────── WordprocessingML 小工具 ─────────────
  // 移除 XML 1.0 不允許的控制字元，否則 Word 會說檔案毀損
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, "")
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  // 文字樣式：b 粗體、i 斜體、color 十六進位色、size 半點數（21 = 10.5pt）
  function run(text, o = {}) {
    const rpr = (o.b ? "<w:b/>" : "") + (o.i ? "<w:i/>" : "") +
      (o.color ? `<w:color w:val="${o.color}"/>` : "") +
      (o.size ? `<w:sz w:val="${o.size}"/><w:szCs w:val="${o.size}"/>` : "");
    // 題目文字內的換行要轉成 <w:br/>，否則 Word 會把它當空白
    const body = String(text == null ? "" : text).split(/\r\n|\r|\n/)
      .map((line, i) => (i ? "<w:br/>" : "") + `<w:t xml:space="preserve">${esc(line)}</w:t>`).join("");
    return `<w:r>${rpr ? `<w:rPr>${rpr}</w:rPr>` : ""}${body}</w:r>`;
  }
  // pPr 子元素順序依 OOXML 規定：pStyle → keepNext → pageBreakBefore → shd → spacing → ind → jc
  function para(runs, o = {}) {
    const ppr = (o.style ? `<w:pStyle w:val="${o.style}"/>` : "") +
      (o.keepNext ? "<w:keepNext/>" : "") +
      (o.pageBreakBefore ? "<w:pageBreakBefore/>" : "") +
      (o.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.fill}"/>` : "") +
      (o.before != null || o.after != null
        ? `<w:spacing${o.before != null ? ` w:before="${o.before}"` : ""}${o.after != null ? ` w:after="${o.after}"` : ""}/>` : "") +
      (o.left ? `<w:ind w:left="${o.left}"/>` : "") +
      (o.align ? `<w:jc w:val="${o.align}"/>` : "");
    return `<w:p>${ppr ? `<w:pPr>${ppr}</w:pPr>` : ""}${Array.isArray(runs) ? runs.join("") : runs}</w:p>`;
  }
  function cell(text, w, o = {}) {
    const tcpr = `<w:tcW w:w="${w}" w:type="dxa"/>` +
      (o.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.fill}"/>` : "") + `<w:vAlign w:val="center"/>`;
    return `<w:tc><w:tcPr>${tcpr}</w:tcPr>${para(run(text, { b: o.b, color: o.color }), { align: o.align, before: 40, after: 40 })}</w:tc>`;
  }
  function table(widths, rows) {
    const sum = widths.reduce((a, b) => a + b, 0);
    return `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="${sum}" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr>` +
      `<w:tblGrid>${widths.map(w => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>` +
      rows.map(r => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${r.join("")}</w:tr>`).join("") + `</w:tbl>`;
  }

  // 答對 / 答錯 / 未作答 的判斷只在這裡定義一次，總覽、逐題、統計都用它
  function statusOf(it) {
    if (!it.chosen) return { key: "blank", label: "未作答", color: BAD };
    return it.chosen === it.answer ? { key: "ok", label: "答對", color: GOOD } : { key: "bad", label: "答錯", color: BAD };
  }

  function buildDocumentXml(report) {
    const items = report.items || [];
    const total = items.length;
    const st = items.map(statusOf);
    const correct = st.filter(s => s.key === "ok").length;
    const blank = st.filter(s => s.key === "blank").length;
    const wrong = total - correct - blank;
    const pct = total ? Math.round(correct / total * 100) : 0; // 與畫面上的分數同一算法
    const out = [];

    out.push(para(run(report.title), { style: "Title" }));
    if (report.subtitle) out.push(para(run(report.subtitle, { color: MUTED, size: 18 }), { after: 160 }));
    out.push(para([
      run(`${pct} 分`, { b: true, color: BRAND, size: 48 }),
      run(`　答對 ${correct} ／ ${total} 題・答錯 ${wrong} 題・未作答 ${blank} 題`, { size: 24 }),
    ], { after: 160 }));

    // 考試資訊表（2 欄：欄位名 / 值），總寬 9600 dxa ≈ A4 扣掉左右各 2 cm
    out.push(table([2400, 7200], (report.meta || []).map(([k, v]) =>
      [cell(k, 2400, { b: true, fill: FILL_HEAD }), cell(v, 7200)])));

    // 答題總覽：左右各放一半題目，50 題只佔 25 列
    out.push(para(run("答題總覽"), { style: "Heading1" }));
    out.push(para(run("紅底代表答錯或未作答，建議優先複習。", { color: MUTED, size: 18 }), { after: 80 }));
    const W = [800, 1250, 1250, 1500];
    const head = ["題號", "你的答案", "正確答案", "結果"];
    const headRow = [...head, ...head].map((t, i) => cell(t, W[i % 4], { b: true, fill: FILL_HEAD, align: "center" }));
    const half = Math.ceil(total / 2);
    const rows = [headRow];
    for (let r = 0; r < half; r++) {
      const row = [];
      for (const idx of [r, r + half]) {
        const it = items[idx], s = st[idx];
        if (!it) { W.forEach(w => row.push(cell("", w))); continue; }
        const fill = s.key === "ok" ? null : FILL_BAD;
        row.push(cell(String(it.no), W[0], { align: "center", fill }));
        row.push(cell(it.chosen || "—", W[1], { align: "center", fill, color: s.key === "ok" ? undefined : BAD }));
        row.push(cell(it.answer, W[2], { align: "center", fill }));
        row.push(cell(s.label, W[3], { align: "center", fill, b: true, color: s.color }));
      }
      rows.push(row);
    }
    out.push(table([...W, ...W], rows));

    // 逐題解析（從新的一頁開始）
    out.push(para(run("逐題解析"), { style: "Heading1", pageBreakBefore: true }));
    items.forEach((it, i) => {
      const s = st[i];
      out.push(para([
        run(`第 ${it.no} 題　`, { b: true }),
        run(`【${s.label}】`, { b: true, color: s.color }),
        run(it.source ? `　${it.source}` : "", { color: MUTED, size: 18 }),
      ], { style: "Heading2", keepNext: true }));
      out.push(para(run(it.prompt), { keepNext: true, after: 100 }));
      (it.attachments || []).forEach(a => out.push(para(
        run(`［${a.kind}］${a.src}（Word 檔未內嵌圖片，請回測驗工具畫面或開啟此圖檔對照）`, { i: true, color: MUTED, size: 18 }),
        { left: 360, after: 60 })));
      (it.options || []).forEach(o => {
        const isAns = o.key === it.answer, isMine = o.key === it.chosen;
        const runs = [run(`${o.key}. ${o.text}`, { b: isAns })];
        if (isAns) runs.push(run("　✓ 正確答案", { b: true, color: GOOD }));
        else if (isMine) runs.push(run("　← 你的答案", { b: true, color: BAD }));
        out.push(para(runs, { left: 360, after: 40, fill: isAns ? FILL_GOOD : isMine ? FILL_BAD : null }));
      });
      out.push(para([
        run("你的答案：", { b: true }), run(it.chosen || "（未作答）", { b: true, color: s.color }),
        run("　　正確答案：", { b: true }), run(it.answer, { b: true, color: GOOD }),
      ], { before: 80, after: 60 }));
      out.push(para([run("核心觀念：", { b: true }), run(it.concept || "尚無解析")], { after: 60 }));
      out.push(para([run("本題判斷：", { b: true }), run(it.judgment || "尚無解析")], { after: 60 }));
      out.push(para(run("各選項辨析：", { b: true }), { after: 40, keepNext: true }));
      (it.options || []).forEach(o => out.push(para(
        [run(`${o.key} 選項：`, { b: true }), run((it.optionReasons && it.optionReasons[o.key]) || "尚無解析")],
        { left: 360, after: 40 })));
    });

    const sect = `<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr>`;
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${out.join("")}${sect}</w:body></w:document>`;
  }

  // 中文字型指定 eastAsia=微軟正黑體（Windows 內建，免授權疑慮）；Mac 沒有時 Word 會自動替代
  const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Microsoft JhengHei" w:cs="Calibri"/><w:sz w:val="21"/><w:szCs w:val="21"/><w:lang w:val="en-US" w:eastAsia="zh-TW"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="80" w:line="320" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:before="0" w:after="60"/></w:pPr><w:rPr><w:b/><w:color w:val="084C49"/><w:sz w:val="40"/><w:szCs w:val="40"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="360" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:color w:val="0D6B66"/><w:sz w:val="30"/><w:szCs w:val="30"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="320" w:after="80"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:style>
<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:unhideWhenUsed/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:basedOn w:val="TableNormal"/><w:uiPriority w:val="39"/><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="BFC9D4"/><w:left w:val="single" w:sz="4" w:space="0" w:color="BFC9D4"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="BFC9D4"/><w:right w:val="single" w:sz="4" w:space="0" w:color="BFC9D4"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="BFC9D4"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="BFC9D4"/></w:tblBorders></w:tblPr></w:style>
</w:styles>`;

  const CONTENT_TYPES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`;
  const ROOT_RELS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
  const DOC_RELS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

  function build(report) {
    const enc = new TextEncoder();
    return zipStore([
      { name: "[Content_Types].xml", data: enc.encode(CONTENT_TYPES_XML) },
      { name: "_rels/.rels", data: enc.encode(ROOT_RELS_XML) },
      { name: "word/document.xml", data: enc.encode(buildDocumentXml(report)) },
      { name: "word/styles.xml", data: enc.encode(STYLES_XML) },
      { name: "word/_rels/document.xml.rels", data: enc.encode(DOC_RELS_XML) },
    ], new Date());
  }

  const api = { build, MIME, _crc32: crc32, _zipStore: zipStore }; // 底線開頭的只給測試用
  root.IpasDocxExport = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
