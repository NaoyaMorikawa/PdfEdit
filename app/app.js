/* global PdfTools, PDFLib, Tesseract, desktop, fontkit */
const $ = (selector) => document.querySelector(selector);

const icon =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h10l4 4v14H5V3Zm2 2v14h10V9h-4V5H7Zm2 7h6v2H9v-2Zm0 4h6v2H9v-2Z"/></svg>';
const tools = [
  {
    id: "merge",
    name: "PDF結合",
    category: "整理",
    description: "複数のPDFを1つにまとめます。",
  },
  {
    id: "split",
    name: "PDF分割",
    category: "整理",
    description: "ページごと、または指定範囲で分割します。",
  },
  {
    id: "delete",
    name: "ページ削除",
    category: "整理",
    description: "指定したページを削除します。",
  },
  {
    id: "extract",
    name: "ページ抽出",
    category: "整理",
    description: "指定したページだけを新しいPDFにします。",
  },
  {
    id: "organize",
    name: "ページ整理",
    category: "整理",
    description: "並べ替え、回転、削除、空白ページ追加を行います。",
  },
  {
    id: "rotate",
    name: "回転",
    category: "整理",
    description: "指定ページを90度単位で回転します。",
  },
  {
    id: "compress",
    name: "圧縮",
    category: "最適化",
    description: "PDFのデータを整理してファイルサイズを抑えます。",
  },
  {
    id: "repair",
    name: "修復",
    category: "最適化",
    description: "PDF構造を再構築します。",
  },
  {
    id: "ocr",
    name: "OCR",
    category: "最適化",
    description: "画像PDFに検索可能な不可視テキストを追加します。",
  },
  {
    id: "imagepdf",
    name: "画像 → PDF",
    category: "変換",
    description: "JPG・PNG画像からPDFを作成します。",
  },
  {
    id: "pdfimage",
    name: "PDF → 画像",
    category: "変換",
    description: "各ページをJPGまたはPNGへ変換します。",
  },
  {
    id: "officepdf",
    name: "Office → PDF",
    category: "変換",
    description: "Word・PowerPoint・ExcelをPDFへ変換します。",
  },
  {
    id: "pdfword",
    name: "PDF → Word",
    category: "変換",
    description: "抽出テキストをWord文書へ変換します。",
  },
  {
    id: "pdfppt",
    name: "PDF → PowerPoint",
    category: "変換",
    description: "各ページをスライドへ変換します。",
  },
  {
    id: "pdfexcel",
    name: "PDF → Excel",
    category: "変換",
    description: "抽出した表形式テキストをExcelへ変換します。",
  },
  {
    id: "htmlpdf",
    name: "HTML → PDF",
    category: "変換",
    description: "ローカルHTMLをPDFへ変換します。",
  },
  {
    id: "edit",
    name: "PDF編集",
    category: "編集",
    description: "文字、画像、図形、線を追加します。",
  },
  {
    id: "watermark",
    name: "透かし",
    category: "編集",
    description: "文字または画像の透かしを追加します。",
  },
  {
    id: "numbers",
    name: "ページ番号",
    category: "編集",
    description: "書式と位置を指定して番号を追加します。",
  },
  {
    id: "crop",
    name: "トリミング",
    category: "編集",
    description: "選択範囲でページを切り抜きます。",
  },
  {
    id: "sign",
    name: "署名",
    category: "編集",
    description: "手書きまたは文字の署名を配置します。",
  },
  {
    id: "redact",
    name: "墨消し",
    category: "セキュリティ",
    description: "矩形またはキーワードを完全に削除します。",
  },
  {
    id: "protect",
    name: "保護",
    category: "セキュリティ",
    description: "パスワードと権限を設定します。",
  },
  {
    id: "unlock",
    name: "ロック解除",
    category: "セキュリティ",
    description: "パスワード保護を解除します。",
  },
  {
    id: "compare",
    name: "PDF比較",
    category: "セキュリティ",
    description: "2つのPDFを左右に並べ、差分行を強調します。",
  },
];

let currentTool = null;
let files = [];
let pageIndex = 0;
let selection = null;
let marks = [];
let selectedMarkIndex = -1;
let redactRectangles = [];
let organizeItems = [];
let result = null;
let savedPath = null;
let processing = false;

function field(label, control) {
  return `<label>${label}</label>${control}`;
}

function input(id, value = "", type = "text") {
  return `<input id="${id}" type="${type}" value="${value}">`;
}

function select(id, choices) {
  const options = choices
    .map(([value, label]) => `<option value="${value}">${label}</option>`)
    .join("");
  return `<select id="${id}">${options}</select>`;
}

const buildOptions = {
  merge: () =>
    '<div class="notice">左の一覧をドラッグして結合順を変更できます。</div>',
  split: () =>
    field(
      "分割方法",
      select("mode", [
        ["all", "1ページずつ"],
        ["fixed", "固定ページ数"],
        ["range", "範囲指定"],
      ]),
    ) + field("ページ数 / 範囲", input("pages", "1")),
  delete: () => field("削除ページ", input("pages", "1")),
  extract: () => field("抽出ページ", input("pages", "1")),
  rotate: () =>
    field(
      "角度",
      select("angle", [
        ["90", "右へ90°"],
        ["-90", "左へ90°"],
        ["180", "180°"],
      ]),
    ) + field("対象ページ", input("pages")),
  compress: () =>
    field(
      "圧縮レベル",
      select("level", [
        ["recommended", "推奨（構造・画像を再圧縮）"],
        ["standard", "標準（構造を最適化）"],
        ["high", "強（画像化：検索・コピー不可）"],
      ]),
    ),
  repair: () =>
    '<div class="notice">壊れた参照や不要データを整理して保存し直します。</div>',
  ocr: () =>
    field(
      "認識解像度",
      select("scale", [
        ["2", "標準"],
        ["3", "高精細"],
      ]),
    ) +
    '<div class="notice">日本語と英語を認識し、単語の位置に不可視テキストを配置します。</div>',
  imagepdf: () =>
    field(
      "用紙",
      select("paper", [
        ["image", "画像に合わせる"],
        ["a4", "A4"],
        ["letter", "Letter"],
      ]),
    ) +
    field(
      "向き",
      select("orientation", [
        ["portrait", "縦"],
        ["landscape", "横"],
      ]),
    ) +
    field("余白 pt", input("margin", "24", "number")),
  pdfimage: () =>
    field(
      "形式",
      select("format", [
        ["jpg", "JPG"],
        ["png", "PNG"],
      ]),
    ) +
    field(
      "解像度",
      select("scale", [
        ["1.5", "標準"],
        ["2.5", "高精細"],
      ]),
    ),
  watermark: () =>
    field(
      "種類",
      select("wmType", [
        ["text", "文字"],
        ["image", "画像"],
      ]),
    ) +
    field("文字", input("text", "社外秘")) +
    field(
      "画像",
      '<input id="wmImage" type="file" accept="image/png,image/jpeg">',
    ) +
    field(
      "位置",
      select("position", [
        ["mc", "中央"],
        ["tl", "左上"],
        ["tr", "右上"],
        ["bl", "左下"],
        ["br", "右下"],
      ]),
    ) +
    field("不透明度", input("opacity", ".25", "number")) +
    field("回転", input("rotation", "-30", "number")) +
    field("対象ページ", input("pages")) +
    field("繰り返す", '<input id="mosaic" type="checkbox">'),
  numbers: () =>
    field("書式", input("format", "{n} / {total}")) +
    field(
      "位置",
      select("position", [
        ["bc", "下中央"],
        ["bl", "左下"],
        ["br", "右下"],
        ["tc", "上中央"],
        ["tl", "左上"],
        ["tr", "右上"],
      ]),
    ) +
    field("開始番号", input("start", "1", "number")) +
    field("文字サイズ", input("size", "12", "number")) +
    field("対象ページ", input("pages")),
  crop: () =>
    '<div class="notice">プレビュー上をドラッグして残す範囲を選択します。</div>' +
    field("全ページに適用", '<input id="all" type="checkbox" checked>'),
  redact: () =>
    field(
      "方法",
      select("redactMode", [
        ["rect", "矩形を追加"],
        ["keyword", "キーワード一括"],
      ]),
    ) +
    field("キーワード", input("redactValue")) +
    '<div class="notice">矩形は複数ページに何個でも追加できます。選択後に「矩形を追加」を押してください。</div><button id="addRedact" class="secondary" type="button">矩形を追加</button><button id="deleteRedact" class="secondary" type="button">選択矩形を削除</button>',
  edit: () =>
    field(
      "追加要素",
      select("editType", [
        ["text", "テキスト"],
        ["image", "画像"],
        ["rect", "四角形"],
        ["line", "直線"],
        ["freehand", "フリーハンド"],
      ]),
    ) +
    field("文字", input("editText", "追記テキスト")) +
    field(
      "画像",
      '<input id="editImage" type="file" accept="image/png,image/jpeg">',
    ) +
    field("文字サイズ", input("editSize", "18", "number")) +
    '<button id="addMark" class="secondary" type="button">選択範囲に追加</button><button id="deleteMark" class="secondary" type="button">選択要素を削除</button>',
  sign: () =>
    field(
      "方式",
      select("signType", [
        ["draw", "手書き"],
        ["text", "文字"],
      ]),
    ) +
    field("署名文字", input("signText", "山田 太郎")) +
    '<canvas id="signature" class="signature" width="260" height="110"></canvas><button id="clearSig" class="secondary" type="button">消去</button><div class="notice">プレビュー上で配置範囲を指定します。</div>',
  protect: () =>
    field("閲覧パスワード", input("userpass", "", "password")) +
    field("所有者パスワード", input("ownerpass", "", "password")) +
    field(
      "許可",
      '<label><input id="allowPrint" type="checkbox"> 印刷</label><label><input id="allowCopy" type="checkbox"> コピー</label>',
    ) +
    '<div class="notice">「,」と「=」はパスワードに使用できません。</div>',
  unlock: () => field("パスワード", input("password", "", "password")),
  organize: () =>
    '<div class="notice">サムネイルをドラッグして並べ替えできます。各ページの回転・削除・空白挿入も行えます。</div>',
  compare: () =>
    '<div class="notice">2つのPDFの抽出テキストをページごとに左右表示し、異なる行を黄色で強調します。</div>',
};

function renderNavigation() {
  const navigation = $("#toolList");
  navigation.innerHTML = "";
  for (const category of [...new Set(tools.map((tool) => tool.category))]) {
    const heading = document.createElement("div");
    heading.className = "nav-category";
    heading.textContent = category;
    navigation.append(heading);
    tools
      .filter((tool) => tool.category === category)
      .forEach((tool) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "tool-button";
        button.dataset.tool = tool.id;
        button.innerHTML = `${icon}<span>${tool.name}</span>`;
        button.onclick = () => openTool(tool);
        navigation.append(button);
      });
  }
}

function openTool(tool) {
  currentTool = tool;
  files = [];
  marks = [];
  redactRectangles = [];
  selection = null;
  pageIndex = 0;
  result = null;
  $("#home").classList.add("hidden");
  $("#workspace").classList.remove("hidden");
  $("#dropZone").classList.remove("hidden");
  $("#editor").classList.add("hidden");
  $("#progress").classList.add("hidden");
  $("#done").classList.add("hidden");
  $("#errorBox").classList.add("hidden");
  $("#toolName").textContent = tool.name;
  $("#toolDesc").textContent = tool.description;
  $("#fileHint").textContent = ["merge", "compare"].includes(tool.id)
    ? "PDFを2つ以上選択できます。"
    : "ファイルはこのPC内だけで処理されます。";
  document
    .querySelectorAll(".tool-button")
    .forEach((button) =>
      button.classList.toggle("active", button.dataset.tool === tool.id),
    );
}

function value(id, fallback = "") {
  const element = $(`#${id}`);
  if (!element) return fallback;
  return element.type === "checkbox" ? element.checked : element.value;
}

function showPasswordDialog(showError = false) {
  const dialog = $("#passwordDialog");
  $("#passwordError").classList.toggle("hidden", !showError);
  $("#passwordInput").value = "";
  dialog.showModal();
  $("#passwordInput").focus();
  return new Promise((resolve, reject) => {
    dialog.addEventListener(
      "close",
      () => {
        if (dialog.returnValue !== "ok")
          reject(new Error("パスワード入力をキャンセルしました。"));
        else resolve($("#passwordInput").value);
      },
      { once: true },
    );
  });
}

async function openPdf(bytes) {
  try {
    const info = await desktop.pdfNative({ action: "info", data: bytes });
    return { data: bytes, info };
  } catch (error) {
    if (!String(error).includes("PASSWORD_REQUIRED")) throw error;
  }

  let wrongPassword = false;
  while (true) {
    const password = await showPasswordDialog(wrongPassword);
    try {
      const info = await desktop.pdfNative({
        action: "info",
        data: bytes,
        password,
      });
      // ロック解除ツールだけは元データとパスワードを保持する。
      if (currentTool.id === "unlock") return { data: bytes, info, password };
      const decrypted = await desktop.pdfNative({
        action: "decrypt",
        data: bytes,
        password,
      });
      return {
        data: new Uint8Array(decrypted),
        info: { ...info, encrypted: false },
      };
    } catch (error) {
      if (!String(error).includes("PASSWORD_REQUIRED")) throw error;
      wrongPassword = true;
    }
  }
}

async function pickFiles() {
  const imageMode = currentTool.id === "imagepdf";
  const officeMode = currentTool.id === "officepdf";
  const htmlMode = currentTool.id === "htmlpdf";
  const paths = await desktop.openFiles({
    multiple: ["merge", "compare", "imagepdf"].includes(currentTool.id),
    filters: imageMode
      ? [{ name: "画像", extensions: ["jpg", "jpeg", "png"] }]
      : officeMode
        ? [
            {
              name: "Office",
              extensions: ["doc", "docx", "ppt", "pptx", "xls", "xlsx"],
            },
          ]
        : htmlMode
          ? [{ name: "HTML", extensions: ["html", "htm"] }]
          : [{ name: "PDF", extensions: ["pdf"] }],
  });
  if (paths.length) await loadPaths(paths);
}

async function loadPaths(paths) {
  files = [];
  for (const filePath of paths) {
    const data = new Uint8Array(await desktop.readFile(filePath));
    let type = "application/octet-stream";
    if (/\.pdf$/i.test(filePath)) type = "application/pdf";
    if (/\.png$/i.test(filePath)) type = "image/png";
    if (/\.jpe?g$/i.test(filePath)) type = "image/jpeg";
    if (/\.html?$/i.test(filePath)) type = "text/html";
    const file = {
      path: filePath,
      name: filePath.split(/[\\/]/).pop(),
      data,
      type,
      pages: 1,
    };
    if (type === "application/pdf") {
      const opened = await openPdf(data);
      file.data = opened.data;
      file.pages = opened.info.pages;
      file.password = opened.password;
    }
    files.push(file);
  }
  if (currentTool.id === "organize" && files[0]) {
    organizeItems = [...Array(files[0].pages)].map((_value, index) => ({
      page: index,
      rotation: 0,
    }));
  }
  showEditor();
}

function showEditor() {
  $("#dropZone").classList.add("hidden");
  $("#editor").classList.remove("hidden");
  $("#compareView").classList.add("hidden");
  $("#canvasWrap").classList.remove("hidden");
  $("#optionFields").innerHTML = (
    buildOptions[currentTool.id] ||
    (() => '<div class="notice">設定はありません。</div>')
  )();
  bindOptionEvents();
  renderThumbnails();
  preview(0);
}

function bindOptionEvents() {
  if (currentTool.id === "edit") {
    $("#addMark").onclick = addMark;
    $("#deleteMark").onclick = deleteSelectedMark;
  }
  if (currentTool.id === "redact") {
    $("#addRedact").onclick = addRedaction;
    $("#deleteRedact").onclick = deleteSelectedRedaction;
  }
  if (currentTool.id === "sign") setupSignature();
}

function pageMode() {
  return (
    files.length === 1 &&
    files[0].type === "application/pdf" &&
    !["split", "merge", "compare"].includes(currentTool.id)
  );
}

async function renderThumbnails() {
  const container = $("#thumbs");
  container.innerHTML = "";
  const list =
    currentTool.id === "organize"
      ? organizeItems
      : pageMode()
        ? [...Array(files[0].pages)].map((_value, index) => ({
            file: 0,
            page: index,
          }))
        : files.map((_file, index) => ({ file: index, page: 0 }));

  for (let index = 0; index < list.length; index += 1) {
    const item = list[index];
    const thumbnail = document.createElement("div");
    thumbnail.className = `thumb${index === pageIndex ? " selected" : ""}`;
    thumbnail.draggable = true;
    const page = currentTool.id === "organize" ? item.page : item.page || 0;
    thumbnail.innerHTML = `<canvas width="180" height="125"></canvas><div class="label">${item.blank ? "空白ページ" : pageMode() || currentTool.id === "organize" ? `ページ ${page + 1}` : files[item.file].name}</div>${currentTool.id === "organize" ? '<div class="actions"><button data-action="rotate">↻ 回転</button><button data-action="delete">削除</button><button data-action="blank">＋空白</button></div>' : ""}`;
    thumbnail.onclick = (event) => {
      if (event.target.dataset.action) return;
      pageIndex = index;
      selectedMarkIndex = -1;
      renderThumbnails();
      preview(index);
    };
    thumbnail.ondragstart = (event) =>
      event.dataTransfer.setData("text/plain", index);
    thumbnail.ondragover = (event) => event.preventDefault();
    thumbnail.ondrop = (event) => {
      event.preventDefault();
      const from = Number(event.dataTransfer.getData("text/plain"));
      const listToReorder =
        currentTool.id === "organize" ? organizeItems : files;
      const [moved] = listToReorder.splice(from, 1);
      listToReorder.splice(index, 0, moved);
      renderThumbnails();
    };
    if (currentTool.id === "organize") {
      thumbnail.querySelector(".actions").onclick = (event) => {
        const action = event.target.dataset.action;
        if (action === "rotate") item.rotation = (item.rotation + 90) % 360;
        if (action === "delete") organizeItems.splice(index, 1);
        if (action === "blank")
          organizeItems.splice(index + 1, 0, {
            blank: true,
            size: [595.28, 841.89],
          });
        renderThumbnails();
      };
    }
    container.append(thumbnail);
    if (!item.blank) {
      const file = currentTool.id === "organize" ? files[0] : files[item.file];
      if (file.type === "application/pdf")
        renderCanvas(file, thumbnail.querySelector("canvas"), page, 0.28).catch(
          () => {},
        );
      else drawImage(file, thumbnail.querySelector("canvas"));
    }
  }
}

async function renderCanvas(file, canvas, page = 0, scale = 1.15) {
  const png = await desktop.pdfNative({
    action: "render",
    data: file.data,
    page,
    scale,
  });
  const image = new Image();
  const url = URL.createObjectURL(new Blob([png], { type: "image/png" }));
  await new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = reject;
    image.src = url;
  });
  canvas.width = image.width;
  canvas.height = image.height;
  canvas.getContext("2d").drawImage(image, 0, 0);
  URL.revokeObjectURL(url);
}

function drawImage(file, canvas) {
  const image = new Image();
  const url = URL.createObjectURL(new Blob([file.data], { type: file.type }));
  image.onload = () => {
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext("2d").drawImage(image, 0, 0);
    URL.revokeObjectURL(url);
  };
  image.src = url;
}

async function preview(index) {
  selection = null;
  selectedMarkIndex = -1;
  const canvas = $("#previewCanvas");
  if (!files.length) return;
  const page =
    currentTool.id === "organize"
      ? organizeItems[index]?.page || 0
      : pageMode()
        ? index
        : 0;
  const file =
    currentTool.id === "organize" || pageMode()
      ? files[0]
      : files[index] || files[0];
  if (file.type === "application/pdf") await renderCanvas(file, canvas, page);
  else drawImage(file, canvas);
  setupSelection();
  drawOverlay();
}

function pointerPosition(event, canvas) {
  const bounds = canvas.getBoundingClientRect();
  return [
    Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)),
    Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height)),
  ];
}

function setupSelection() {
  const canvas = $("#previewCanvas");
  let start = null;
  let freehand = null;
  canvas.onpointerdown = (event) => {
    if (!["crop", "redact", "edit", "sign"].includes(currentTool.id)) return;
    const point = pointerPosition(event, canvas);
    if (currentTool.id === "edit" && value("editType") === "freehand") {
      freehand = [point];
      canvas.setPointerCapture(event.pointerId);
      return;
    }
    start = point;
    selection = { x: point[0], y: point[1], w: 0, h: 0 };
    drawOverlay();
  };
  canvas.onpointermove = (event) => {
    const point = pointerPosition(event, canvas);
    if (freehand) {
      freehand.push(point);
      drawFreehandPreview(freehand);
      return;
    }
    if (!start) return;
    selection = {
      x: Math.min(start[0], point[0]),
      y: Math.min(start[1], point[1]),
      w: Math.abs(point[0] - start[0]),
      h: Math.abs(point[1] - start[1]),
    };
    drawOverlay();
  };
  canvas.onpointerup = () => {
    if (freehand?.length > 1) {
      const xs = freehand.map((point) => point[0]);
      const ys = freehand.map((point) => point[1]);
      marks.push({
        type: "freehand",
        page: pageIndex,
        points: freehand,
        x: Math.min(...xs),
        y: Math.min(...ys),
        w: Math.max(...xs) - Math.min(...xs),
        h: Math.max(...ys) - Math.min(...ys),
        thickness: 2,
      });
      selectedMarkIndex = marks.length - 1;
    }
    start = null;
    freehand = null;
    drawOverlay();
  };
}

function drawFreehandPreview(points) {
  drawOverlay();
  const overlay = $("#overlay");
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 1 1");
  svg.style.cssText =
    "position:absolute;inset:0;width:100%;height:100%;pointer-events:none";
  const polyline = document.createElementNS(
    "http://www.w3.org/2000/svg",
    "polyline",
  );
  polyline.setAttribute(
    "points",
    points.map((point) => point.join(",")).join(" "),
  );
  polyline.setAttribute("fill", "none");
  polyline.setAttribute("stroke", "#087f8c");
  polyline.setAttribute("stroke-width", ".004");
  svg.append(polyline);
  overlay.append(svg);
}

function drawOverlay() {
  const overlay = $("#overlay");
  const canvasBounds = $("#previewCanvas").getBoundingClientRect();
  overlay.style.width = `${canvasBounds.width}px`;
  overlay.style.height = `${canvasBounds.height}px`;
  overlay.innerHTML = "";

  const addBox = (mark, className, index, type) => {
    const box = document.createElement("div");
    box.className = `${className}${index === selectedMarkIndex ? " selected" : ""}`;
    box.style.cssText = `left:${mark.x * 100}%;top:${mark.y * 100}%;width:${mark.w * 100}%;height:${mark.h * 100}%`;
    if (index >= 0) {
      box.onclick = (event) => {
        event.stopPropagation();
        selectedMarkIndex = index;
        drawOverlay();
      };
      if (type === "mark" && mark.type !== "freehand") {
        const handle = document.createElement("i");
        handle.className = "handle";
        box.append(handle);
        bindMarkDrag(box, handle, mark, canvasBounds);
      }
    }
    overlay.append(box);
  };

  if (selection) addBox(selection, "selection", -1, "selection");
  marks
    .filter((mark) => mark.page === pageIndex)
    .forEach((mark) =>
      addBox(
        mark,
        `mark-box${mark.type === "freehand" ? " freehand" : ""}`,
        marks.indexOf(mark),
        "mark",
      ),
    );
  redactRectangles
    .filter((mark) => mark.page === pageIndex)
    .forEach((mark) =>
      addBox(mark, "mark-box", redactRectangles.indexOf(mark), "redact"),
    );
}

function bindMarkDrag(box, handle, mark, canvasBounds) {
  let mode = null;
  let start;
  let original;
  box.onpointerdown = (event) => {
    event.stopPropagation();
    mode = event.target === handle ? "resize" : "move";
    start = [event.clientX, event.clientY];
    original = { ...mark };
    box.setPointerCapture(event.pointerId);
  };
  box.onpointermove = (event) => {
    if (!mode) return;
    const deltaX = (event.clientX - start[0]) / canvasBounds.width;
    const deltaY = (event.clientY - start[1]) / canvasBounds.height;
    if (mode === "move") {
      mark.x = Math.max(0, Math.min(1 - mark.w, original.x + deltaX));
      mark.y = Math.max(0, Math.min(1 - mark.h, original.y + deltaY));
    } else {
      mark.w = Math.max(0.02, Math.min(1 - mark.x, original.w + deltaX));
      mark.h = Math.max(0.02, Math.min(1 - mark.y, original.h + deltaY));
    }
    drawOverlay();
  };
  box.onpointerup = () => {
    mode = null;
  };
}

async function fileBytes(id) {
  const file = $(`#${id}`)?.files?.[0];
  return file ? new Uint8Array(await file.arrayBuffer()) : null;
}

async function addMark() {
  const type = value("editType");
  if (type === "freehand")
    throw new Error("プレビュー上で線を描いてください。");
  if (!selection) throw new Error("プレビュー上で配置範囲を選択してください。");
  const mark = {
    ...selection,
    type,
    page: pageIndex,
    text: value("editText"),
    size: Number(value("editSize")),
  };
  if (type === "image") {
    mark.data = await fileBytes("editImage");
    if (!mark.data) throw new Error("画像を選択してください。");
  }
  marks.push(mark);
  selectedMarkIndex = marks.length - 1;
  selection = null;
  drawOverlay();
}

function deleteSelectedMark() {
  if (selectedMarkIndex >= 0 && marks[selectedMarkIndex]?.page === pageIndex) {
    marks.splice(selectedMarkIndex, 1);
  }
  selectedMarkIndex = -1;
  drawOverlay();
}

function addRedaction() {
  if (!selection) throw new Error("プレビュー上で矩形を選択してください。");
  redactRectangles.push({ page: pageIndex, ...selection });
  selectedMarkIndex = redactRectangles.length - 1;
  selection = null;
  drawOverlay();
}

function deleteSelectedRedaction() {
  if (
    selectedMarkIndex >= 0 &&
    redactRectangles[selectedMarkIndex]?.page === pageIndex
  ) {
    redactRectangles.splice(selectedMarkIndex, 1);
  }
  selectedMarkIndex = -1;
  drawOverlay();
}

function setProgress(percent, text) {
  $("#progressBar").style.width = `${percent}%`;
  $("#progressText").textContent = text;
}

function output(data, name, extra = {}) {
  return { data: new Uint8Array(data), name, ...extra };
}

const runners = {
  merge: async () =>
    output(await PdfTools.merge(files.map((file) => file.data)), "結合.pdf"),
  split: async (data) => ({
    files: await PdfTools.split(data, value("mode"), value("pages")),
  }),
  delete: async (data) =>
    output(
      await PdfTools.selectPages(data, value("pages"), true),
      "ページ削除.pdf",
    ),
  extract: async (data) =>
    output(await PdfTools.selectPages(data, value("pages")), "ページ抽出.pdf"),
  rotate: async (data) =>
    output(
      await PdfTools.rotate(data, value("angle"), value("pages")),
      "回転.pdf",
    ),
  organize: async (data) =>
    output(await PdfTools.organize(data, organizeItems), "整理.pdf"),
  imagepdf: async () =>
    output(
      await PdfTools.imageToPdf(files, {
        paper: value("paper"),
        orientation: value("orientation"),
        margin: value("margin"),
      }),
      "画像.pdf",
    ),
  watermark: async (data, font) =>
    output(
      await PdfTools.watermark(
        data,
        {
          text: value("text"),
          position: value("position"),
          opacity: value("opacity"),
          rotation: value("rotation"),
          mosaic: value("mosaic"),
          pages: value("pages"),
        },
        value("wmType") === "image" ? await fileBytes("wmImage") : null,
        font,
      ),
      "透かし.pdf",
    ),
  numbers: async (data, font) =>
    output(
      await PdfTools.pageNumbers(
        data,
        {
          format: value("format"),
          position: value("position"),
          start: value("start"),
          size: value("size"),
          pages: value("pages"),
        },
        font,
      ),
      "ページ番号.pdf",
    ),
  crop: async (data) => {
    if (!selection) throw new Error("残す範囲をドラッグしてください。");
    return output(
      await PdfTools.crop(data, {
        ...selection,
        all: value("all"),
        page: pageIndex,
      }),
      "トリミング.pdf",
    );
  },
  edit: async (data, font) =>
    output(await PdfTools.annotate(data, marks, font), "編集.pdf"),
  sign: async (data, font) => {
    if (!selection) throw new Error("署名の配置範囲をドラッグしてください。");
    const options = { ...selection, page: pageIndex, text: value("signText") };
    let png;
    if (value("signType") === "draw") {
      png = await new Promise((resolve) =>
        $("#signature").toBlob(async (blob) =>
          resolve(new Uint8Array(await blob.arrayBuffer())),
        ),
      );
    }
    return output(
      await PdfTools.signature(data, options, png, font),
      "署名.pdf",
    );
  },
  compress: async (data) => {
    const level = value("level");
    if (level === "high") {
      const images = await desktop.pdfNative({
        action: "images",
        data,
        scale: 1,
        format: "jpg",
      });
      const converted = images.map((image) => ({
        data: new Uint8Array(image),
        type: "image/jpeg",
      }));
      return output(
        await PdfTools.imageToPdf(converted, { paper: "image" }),
        "圧縮.pdf",
      );
    }
    const options =
      level === "recommended"
        ? "garbage=deduplicate,compress,compress-images,compress-fonts"
        : "garbage=deduplicate,compress";
    const compressed = await desktop.pdfNative({
      action: "save",
      data,
      options,
    });
    return output(compressed, "圧縮.pdf", {
      info: `${formatSize(data.length)} → ${formatSize(compressed.length)}`,
    });
  },
  repair: async (data) =>
    output(
      await desktop.pdfNative({
        action: "save",
        data,
        options: "garbage=deduplicate,compress,clean,sanitize",
      }),
      "修復.pdf",
    ),
  unlock: async (data) =>
    output(
      await desktop.pdfNative({
        action: "unlock",
        data,
        password: value("password") || files[0].password,
      }),
      "ロック解除.pdf",
    ),
  protect: async (data) =>
    output(
      await desktop.pdfNative({
        action: "protect",
        data,
        user: value("userpass"),
        owner: value("ownerpass"),
        permissions:
          (value("allowPrint") ? 4 : 0) | (value("allowCopy") ? 16 : 0),
      }),
      "保護.pdf",
    ),
  redact: async (data) => {
    const keyword =
      value("redactMode") === "keyword" ? value("redactValue").trim() : "";
    if (!keyword && redactRectangles.length === 0)
      throw new Error("矩形またはキーワードを指定してください。");
    return output(
      await desktop.pdfNative({
        action: "redact",
        data,
        rects: redactRectangles,
        keyword,
      }),
      "墨消し.pdf",
    );
  },
  pdfimage: async (data) => {
    const format = value("format");
    const images = await desktop.pdfNative({
      action: "images",
      data,
      scale: Number(value("scale")),
      format,
    });
    return {
      files: images.map((image, index) => ({
        name: `ページ_${index + 1}.${format}`,
        data: new Uint8Array(image),
      })),
    };
  },
  officepdf: async () => {
    const converted = await desktop.officeToPdf(files[0].path);
    return output(converted.data, converted.name);
  },
  htmlpdf: async () =>
    output(await desktop.htmlToPdf(files[0].path), "HTML.pdf"),
  pdfword: async (data) => {
    const pages = await desktop.pdfNative({ action: "text", data });
    return output(await desktop.pdfToWord({ pages }), "変換.docx", {
      type: "docx",
    });
  },
  pdfexcel: async (data) => {
    const pages = await desktop.pdfNative({ action: "text", data });
    return output(await desktop.pdfToExcel({ pages }), "変換.xlsx", {
      type: "xlsx",
    });
  },
  pdfppt: async (data) => {
    const images = await desktop.pdfNative({
      action: "images",
      data,
      scale: 1.5,
      format: "png",
    });
    const encoded = images.map(
      (image) => `data:image/png;base64,${base64(new Uint8Array(image))}`,
    );
    return output(
      await desktop.pdfToPowerPoint({ images: encoded }),
      "変換.pptx",
      { type: "pptx" },
    );
  },
  compare: async () => showComparison(),
  ocr: async (data, font) => runOcr(data, font),
};

async function execute() {
  if (!files.length || processing) return;
  if (currentTool.id === "compare" && files.length < 2) {
    showError(new Error("比較するPDFを2つ選択してください。"));
    return;
  }
  processing = true;
  $("#editor").classList.add("hidden");
  $("#progress").classList.remove("hidden");
  $("#errorBox").classList.add("hidden");
  try {
    setProgress(15, "ファイルを解析しています…");
    const data = files[0].data;
    const font = await desktop.getFont();
    result = await runners[currentTool.id](data, font);
    if (currentTool.id === "compare") {
      $("#progress").classList.add("hidden");
      $("#editor").classList.remove("hidden");
      return;
    }
    setProgress(100, "完了");
    finish();
  } catch (error) {
    showError(error);
  } finally {
    processing = false;
  }
}

async function showComparison() {
  const [leftPages, rightPages] = await Promise.all([
    desktop.pdfNative({ action: "text", data: files[0].data }),
    desktop.pdfNative({ action: "text", data: files[1].data }),
  ]);
  const view = $("#compareView");
  view.innerHTML = "";
  let differenceCount = 0;
  for (
    let page = 0;
    page < Math.max(leftPages.length, rightPages.length);
    page += 1
  ) {
    const leftLines = String(leftPages[page] || "").split(/\r?\n/);
    const rightLines = String(rightPages[page] || "").split(/\r?\n/);
    const row = document.createElement("div");
    row.className = "compare-page";
    const left = document.createElement("div");
    const right = document.createElement("div");
    left.className = right.className = "compare-column";
    left.innerHTML = `<h3>${files[0].name} — ページ ${page + 1}</h3>`;
    right.innerHTML = `<h3>${files[1].name} — ページ ${page + 1}</h3>`;
    for (
      let line = 0;
      line < Math.max(leftLines.length, rightLines.length);
      line += 1
    ) {
      const different = leftLines[line] !== rightLines[line];
      if (different) differenceCount += 1;
      const leftLine = document.createElement("span");
      const rightLine = document.createElement("span");
      leftLine.className = rightLine.className = different ? "diff-line" : "";
      leftLine.textContent = `${leftLines[line] || ""}\n`;
      rightLine.textContent = `${rightLines[line] || ""}\n`;
      left.append(leftLine);
      right.append(rightLine);
    }
    row.append(left, right);
    view.append(row);
  }
  $("#canvasWrap").classList.add("hidden");
  view.classList.remove("hidden");
  $("#stageHelp").textContent = `差分行: ${differenceCount}件`;
  return { comparison: true };
}

function collectOcrWords(data) {
  if (Array.isArray(data.words)) return data.words;
  const words = [];
  const visit = (node) => {
    if (!node || typeof node !== "object") return;
    if (
      node.text &&
      node.bbox &&
      !node.words &&
      !node.lines &&
      !node.paragraphs &&
      !node.blocks
    )
      words.push(node);
    for (const key of ["blocks", "paragraphs", "lines", "words"]) {
      if (Array.isArray(node[key])) node[key].forEach(visit);
    }
  };
  visit(data);
  return words;
}

function pngDimensions(bytes) {
  // PNGのIHDRにある実画像寸法を使い、OCR座標をページ全体へ正しく対応させる。
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return {
    width: view.getUint32(16),
    height: view.getUint32(20),
  };
}

async function runOcr(data, fontBytes) {
  const scale = Number(value("scale"));
  const images = await desktop.pdfNative({
    action: "images",
    data,
    scale,
    format: "png",
  });
  const assets = await desktop.getAssetPaths();
  const worker = await Tesseract.createWorker("jpn+eng", 1, {
    ...assets,
    logger: (message) =>
      setProgress(
        25 + Math.round((message.progress || 0) * 65),
        message.status,
      ),
  });
  const pageWords = [];
  try {
    for (const image of images) {
      const recognized = await worker.recognize(
        new Blob([image], { type: "image/png" }),
        {},
        { blocks: true, text: true },
      );
      pageWords.push({
        words: collectOcrWords(recognized.data),
        ...pngDimensions(new Uint8Array(image)),
      });
    }
  } finally {
    await worker.terminate();
  }

  const document = await PDFLib.PDFDocument.load(data);
  document.registerFontkit(fontkit);
  // Noto Sans JPのサブセットは一部のPDF描画系で輪郭が壊れる。
  const font = await document.embedFont(fontBytes, { subset: false });
  document.getPages().forEach((page, index) => {
    const { width, height } = page.getSize();
    const recognizedPage = pageWords[index];
    recognizedPage.words.forEach((word) => {
      const text = String(word.text || "").trim();
      if (!text) return;
      const boxWidth =
        ((word.bbox.x1 - word.bbox.x0) / recognizedPage.width) * width;
      const boxHeight =
        ((word.bbox.y1 - word.bbox.y0) / recognizedPage.height) * height;
      const naturalWidth = Math.max(font.widthOfTextAtSize(text, 1), 0.01);
      const size = Math.max(1, Math.min(boxHeight, boxWidth / naturalWidth));
      try {
        page.drawText(text, {
          x: (word.bbox.x0 / recognizedPage.width) * width,
          y: height - (word.bbox.y1 / recognizedPage.height) * height,
          size,
          font,
          opacity: 0,
        });
      } catch {
        // 認識結果にフォント未収録文字がある場合は、その単語だけを飛ばす。
      }
    });
  });
  return output(await document.save({ useObjectStreams: true }), "OCR.pdf", {
    info: "単語位置に不可視OCRテキストを追加しました。",
  });
}

function finish() {
  $("#progress").classList.add("hidden");
  $("#done").classList.remove("hidden");
  $("#resultInfo").textContent =
    result.info ||
    (result.files
      ? `${result.files.length}ファイルを作成しました。`
      : `${result.name}（${formatSize(result.data.length)}）`);
}

function showError(error) {
  $("#progress").classList.add("hidden");
  $("#editor").classList.remove("hidden");
  const box = $("#errorBox");
  box.textContent = `エラー: ${String(error.message || error).replace(/^Error invoking remote method '[^']+': Error: /, "")}`;
  box.classList.remove("hidden");
}

function formatSize(bytes) {
  return bytes > 1048576
    ? `${(bytes / 1048576).toFixed(1)} MB`
    : `${(bytes / 1024).toFixed(1)} KB`;
}

function base64(bytes) {
  let binary = "";
  for (let index = 0; index < bytes.length; index += 32768) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 32768));
  }
  return btoa(binary);
}

async function saveResult() {
  if (!result || result.comparison) return;
  if (result.files) {
    const paths = await desktop.saveMany({ files: result.files });
    savedPath = paths[0];
  } else {
    const extension = result.type || "pdf";
    const names = {
      pdf: "PDF",
      docx: "Word",
      pptx: "PowerPoint",
      xlsx: "Excel",
    };
    savedPath = await desktop.saveFile({
      data: result.data,
      defaultName: result.name,
      filters: [{ name: names[extension], extensions: [extension] }],
    });
  }
  if (savedPath) $("#showBtn").classList.remove("hidden");
}

function setupSignature() {
  const canvas = $("#signature");
  const context = canvas.getContext("2d");
  context.lineWidth = 3;
  context.lineCap = "round";
  let drawing = false;
  canvas.onpointerdown = (event) => {
    drawing = true;
    context.beginPath();
    context.moveTo(event.offsetX, event.offsetY);
  };
  canvas.onpointermove = (event) => {
    if (!drawing) return;
    context.lineTo(event.offsetX, event.offsetY);
    context.stroke();
  };
  canvas.onpointerup = () => {
    drawing = false;
  };
  $("#clearSig").onclick = () =>
    context.clearRect(0, 0, canvas.width, canvas.height);
}

function goHome() {
  if (processing) return;
  $("#workspace").classList.add("hidden");
  $("#home").classList.remove("hidden");
  document
    .querySelectorAll(".tool-button")
    .forEach((button) => button.classList.remove("active"));
}

renderNavigation();
$("#pickBtn").onclick = pickFiles;
$("#quickOpen").onclick = () => {
  openTool(tools[0]);
  pickFiles();
};
$("#addBtn").onclick = pickFiles;
$("#runBtn").onclick = execute;
$("#saveBtn").onclick = saveResult;
$("#showBtn").onclick = () => desktop.showInFolder(savedPath);
$("#continueBtn").onclick = () => {
  $("#done").classList.add("hidden");
  $("#editor").classList.remove("hidden");
};
$("#backBtn").onclick = goHome;
$("#homeBtn").onclick = goHome;

const dropZone = $("#dropZone");
dropZone.ondragover = (event) => {
  event.preventDefault();
  dropZone.classList.add("drag");
};
dropZone.ondragleave = () => dropZone.classList.remove("drag");
dropZone.ondrop = async (event) => {
  event.preventDefault();
  dropZone.classList.remove("drag");
  const paths = [...event.dataTransfer.files]
    .map((file) => desktop.getPathForFile(file))
    .filter(Boolean);
  if (paths.length) await loadPaths(paths);
};

addEventListener("resize", drawOverlay);
addEventListener("keydown", (event) => {
  if (event.ctrlKey && event.key.toLowerCase() === "o") {
    event.preventDefault();
    if (!currentTool) openTool(tools[0]);
    pickFiles();
  }
  if (event.ctrlKey && event.key.toLowerCase() === "s") {
    event.preventDefault();
    saveResult();
  }
  if (
    event.key === "Escape" &&
    !processing &&
    !$("#workspace").classList.contains("hidden")
  )
    goHome();
});
