const {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  session,
  shell,
} = require("electron");
const fs = require("fs/promises");
const fsSync = require("fs");
const path = require("path");
const os = require("os");
const { execFile } = require("child_process");
const { promisify } = require("util");

const run = promisify(execFile);
let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1024,
    minHeight: 700,
    icon: path.join(__dirname, "build", "icon.ico"),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.removeMenu();
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  mainWindow.webContents.on("will-navigate", (event) => event.preventDefault());
  mainWindow.loadFile(path.join(__dirname, "app", "index.html"));
}

app.whenReady().then(() => {
  // 外部通信はElectronのセッション層で遮断する。
  session.defaultSession.webRequest.onBeforeRequest(
    { urls: ["http://*/*", "https://*/*"] },
    (_details, callback) => callback({ cancel: true }),
  );
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

ipcMain.handle("dialog:open", async (_event, options = {}) => {
  const properties = ["openFile"];
  if (options.multiple) properties.push("multiSelections");
  const result = await dialog.showOpenDialog(mainWindow, {
    title: options.title || "ファイルを選択",
    filters: options.filters || [{ name: "PDF", extensions: ["pdf"] }],
    properties,
  });
  return result.canceled ? [] : result.filePaths;
});

ipcMain.handle("file:read", async (_event, filePath) => {
  return new Uint8Array(await fs.readFile(filePath));
});

ipcMain.handle("file:save", async (_event, payload) => {
  const result = await dialog.showSaveDialog(mainWindow, {
    defaultPath: payload.defaultName,
    filters: payload.filters,
  });
  if (result.canceled) return null;
  await fs.writeFile(result.filePath, Buffer.from(payload.data));
  return result.filePath;
});

ipcMain.handle("file:saveMany", async (_event, { files }) => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: "保存先フォルダー",
    properties: ["openDirectory", "createDirectory"],
  });
  if (result.canceled) return [];
  const saved = [];
  for (const file of files) {
    const outputPath = path.join(result.filePaths[0], path.basename(file.name));
    await fs.writeFile(outputPath, Buffer.from(file.data));
    saved.push(outputPath);
  }
  return saved;
});

ipcMain.handle("file:show", (_event, filePath) => {
  if (filePath) shell.showItemInFolder(filePath);
});

ipcMain.handle("system:font", async () => {
  const bundled = path.join(
    __dirname,
    "node_modules",
    "@expo-google-fonts",
    "noto-sans-jp",
    "400Regular",
    "NotoSansJP_400Regular.ttf",
  );
  if (fsSync.existsSync(bundled))
    return new Uint8Array(await fs.readFile(bundled));

  for (const name of ["YuGothM.ttc", "meiryo.ttc", "msgothic.ttc"]) {
    const candidate = path.join(
      process.env.WINDIR || "C:\\Windows",
      "Fonts",
      name,
    );
    if (fsSync.existsSync(candidate))
      return new Uint8Array(await fs.readFile(candidate));
  }
  throw new Error("日本語フォントが見つかりません。");
});

ipcMain.handle("system:assets", async () => {
  const langPath = path.join(app.getPath("userData"), "ocr-data");
  await fs.mkdir(langPath, { recursive: true });
  for (const language of ["jpn", "eng"]) {
    const source = path.join(
      __dirname,
      "node_modules",
      "@tesseract.js-data",
      language,
      "4.0.0_best_int",
      `${language}.traineddata.gz`,
    );
    const destination = path.join(langPath, `${language}.traineddata.gz`);
    if (!fsSync.existsSync(destination)) await fs.copyFile(source, destination);
  }
  return {
    workerPath: path.join(
      __dirname,
      "node_modules",
      "tesseract.js",
      "dist",
      "worker.min.js",
    ),
    corePath: path.join(__dirname, "node_modules", "tesseract.js-core"),
    langPath,
  };
});

function findLibreOffice() {
  const roots = [
    process.env.ProgramFiles,
    process.env["ProgramFiles(x86)"],
  ].filter(Boolean);
  for (const root of roots) {
    const executable = path.join(root, "LibreOffice", "program", "soffice.exe");
    if (fsSync.existsSync(executable)) return executable;
  }
  return null;
}

ipcMain.handle("convert:office", async (_event, inputPath) => {
  const temporaryDirectory = await fs.mkdtemp(
    path.join(os.tmpdir(), "pdfedit-office-"),
  );
  try {
    const extension = path.extname(inputPath).toLowerCase();
    const outputPath = path.join(
      temporaryDirectory,
      `${path.basename(inputPath, extension)}.pdf`,
    );
    const program = /doc/.test(extension)
      ? "Word"
      : /ppt/.test(extension)
        ? "PowerPoint"
        : "Excel";
    const input = inputPath.replace(/'/g, "''");
    const output = outputPath.replace(/'/g, "''");
    const scripts = {
      Word: `$a=New-Object -ComObject Word.Application;$a.Visible=$false;$d=$a.Documents.Open('${input}');$d.ExportAsFixedFormat('${output}',17);$d.Close();$a.Quit()`,
      PowerPoint: `$a=New-Object -ComObject PowerPoint.Application;$d=$a.Presentations.Open('${input}',0,0,0);$d.SaveAs('${output}',32);$d.Close();$a.Quit()`,
      Excel: `$a=New-Object -ComObject Excel.Application;$a.Visible=$false;$d=$a.Workbooks.Open('${input}');$d.ExportAsFixedFormat(0,'${output}');$d.Close($false);$a.Quit()`,
    };

    try {
      await run(
        "powershell.exe",
        ["-NoProfile", "-NonInteractive", "-Command", scripts[program]],
        {
          timeout: 180000,
        },
      );
    } catch {
      const libreOffice = findLibreOffice();
      if (!libreOffice)
        throw new Error(
          "Microsoft Office または LibreOffice が見つかりません。",
        );
      await run(
        libreOffice,
        [
          "--headless",
          "--convert-to",
          "pdf",
          "--outdir",
          temporaryDirectory,
          inputPath,
        ],
        {
          timeout: 180000,
        },
      );
    }
    return {
      data: new Uint8Array(await fs.readFile(outputPath)),
      name: path.basename(outputPath),
    };
  } finally {
    await fs.rm(temporaryDirectory, { recursive: true, force: true });
  }
});

ipcMain.handle("convert:html", async (_event, inputPath) => {
  const window = new BrowserWindow({
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  try {
    await window.loadFile(inputPath);
    return new Uint8Array(
      await window.webContents.printToPDF({
        printBackground: true,
        preferCSSPageSize: true,
      }),
    );
  } finally {
    window.destroy();
  }
});

ipcMain.handle("convert:word", async (_event, { pages }) => {
  const { Document, Packer, Paragraph, PageBreak } = require("docx");
  const children = [];
  pages.forEach((text, index) => {
    if (index > 0)
      children.push(new Paragraph({ children: [new PageBreak()] }));
    String(text)
      .split(/\r?\n/)
      .forEach((line) => children.push(new Paragraph(line)));
  });
  return new Uint8Array(
    await Packer.toBuffer(new Document({ sections: [{ children }] })),
  );
});

ipcMain.handle("convert:pptx", async (_event, { images }) => {
  const PptxGenJS = require("pptxgenjs");
  const presentation = new PptxGenJS();
  presentation.layout = "LAYOUT_WIDE";
  images.forEach((data) => {
    const slide = presentation.addSlide();
    slide.addImage({ data, x: 0, y: 0, w: 13.333, h: 7.5, sizing: "contain" });
  });
  return new Uint8Array(await presentation.write({ outputType: "nodebuffer" }));
});

ipcMain.handle("convert:xlsx", async (_event, { pages }) => {
  const ExcelJS = require("exceljs");
  const workbook = new ExcelJS.Workbook();
  pages.forEach((text, index) => {
    const sheet = workbook.addWorksheet(`ページ${index + 1}`);
    String(text)
      .split(/\r?\n/)
      .filter(Boolean)
      .forEach((line) => {
        sheet.addRow(line.trim().split(/\s{2,}|\t/));
      });
  });
  return new Uint8Array(await workbook.xlsx.writeBuffer());
});

async function openMuPdf(data, password) {
  const mupdf = await import("mupdf");
  const document = mupdf.Document.openDocument(
    Buffer.from(data),
    "application/pdf",
  );
  const encrypted = document.needsPassword();
  if (encrypted && (!password || !document.authenticatePassword(password))) {
    document.destroy();
    throw new Error("PASSWORD_REQUIRED");
  }
  return { mupdf, document, pdf: document.asPDF(), encrypted };
}

function validatePasswordOption(password) {
  if (/[=,]/.test(password || "")) {
    throw new Error("パスワードに「,」または「=」は使用できません。");
  }
}

ipcMain.handle("pdf:native", async (_event, request) => {
  let handle;
  try {
    handle = await openMuPdf(request.data, request.password);
    const { mupdf, document, pdf, encrypted } = handle;
    const save = (options) => {
      const buffer = pdf.saveToBuffer(options);
      try {
        return new Uint8Array(buffer.asUint8Array());
      } finally {
        buffer.destroy();
      }
    };

    if (request.action === "info") {
      return {
        pages: document.countPages(),
        encrypted,
        repaired: pdf.wasRepaired(),
      };
    }
    if (request.action === "decrypt" || request.action === "unlock") {
      return save("garbage=deduplicate,compress,encrypt=none");
    }
    if (request.action === "render") {
      const page = document.loadPage(request.page || 0);
      const scale = request.scale || 1.4;
      const pixmap = page.toPixmap(
        mupdf.Matrix.scale(scale, scale),
        mupdf.ColorSpace.DeviceRGB,
        false,
        true,
      );
      const output = new Uint8Array(pixmap.asPNG());
      pixmap.destroy();
      page.destroy();
      return output;
    }
    if (request.action === "text") {
      const output = [];
      for (let index = 0; index < document.countPages(); index += 1) {
        const page = document.loadPage(index);
        const structuredText = page.toStructuredText("preserve-whitespace");
        output.push(structuredText.asText());
        structuredText.destroy();
        page.destroy();
      }
      return output;
    }
    if (request.action === "images") {
      const output = [];
      for (let index = 0; index < document.countPages(); index += 1) {
        const page = document.loadPage(index);
        const scale = request.scale || 2;
        const pixmap = page.toPixmap(
          mupdf.Matrix.scale(scale, scale),
          mupdf.ColorSpace.DeviceRGB,
          false,
          true,
        );
        output.push(
          new Uint8Array(
            request.format === "jpg" ? pixmap.asJPEG(82) : pixmap.asPNG(),
          ),
        );
        pixmap.destroy();
        page.destroy();
      }
      return output;
    }
    if (request.action === "save") {
      return save(
        request.options ||
          "garbage=deduplicate,compress,compress-images,compress-fonts",
      );
    }
    if (request.action === "protect") {
      validatePasswordOption(request.user);
      validatePasswordOption(request.owner);
      return save(
        `garbage=deduplicate,compress,encrypt=aes-256,user-password=${request.user || ""},` +
          `owner-password=${request.owner || request.user || ""},permissions=${Number(request.permissions) || 0}`,
      );
    }
    if (request.action === "redact") {
      const rectanglesByPage = new Map();
      const addRectangle = (pageIndex, rectangle) => {
        const current = rectanglesByPage.get(pageIndex) || [];
        current.push(rectangle);
        rectanglesByPage.set(pageIndex, current);
      };

      for (const item of request.rects || []) {
        const page = pdf.loadPage(item.page || 0);
        const bounds = page.getBounds();
        page.destroy();
        const width = bounds[2] - bounds[0];
        const height = bounds[3] - bounds[1];
        addRectangle(item.page || 0, [
          bounds[0] + item.x * width,
          bounds[1] + item.y * height,
          bounds[0] + (item.x + item.w) * width,
          bounds[1] + (item.y + item.h) * height,
        ]);
      }

      if (request.keyword) {
        for (let index = 0; index < pdf.countPages(); index += 1) {
          const page = pdf.loadPage(index);
          for (const group of page.search(request.keyword, {})) {
            for (const quad of group) {
              const values = Array.isArray(quad)
                ? quad
                : [
                    quad.ul.x,
                    quad.ul.y,
                    quad.ur.x,
                    quad.ur.y,
                    quad.ll.x,
                    quad.ll.y,
                    quad.lr.x,
                    quad.lr.y,
                  ];
              const xs = [values[0], values[2], values[4], values[6]];
              const ys = [values[1], values[3], values[5], values[7]];
              addRectangle(index, [
                Math.min(...xs),
                Math.min(...ys),
                Math.max(...xs),
                Math.max(...ys),
              ]);
            }
          }
          page.destroy();
        }
      }

      for (const [pageIndex, rectangles] of rectanglesByPage) {
        const page = pdf.loadPage(pageIndex);
        for (const rectangle of rectangles) {
          const annotation = page.createAnnotation("Redact");
          annotation.setRect(rectangle);
          annotation.update();
          annotation.destroy();
        }
        page.applyRedactions(
          true,
          mupdf.PDFPage.REDACT_IMAGE_PIXELS,
          mupdf.PDFPage.REDACT_LINE_ART_REMOVE_IF_TOUCHED,
          mupdf.PDFPage.REDACT_TEXT_REMOVE,
        );
        page.destroy();
      }
      return save("garbage=deduplicate,compress,clean,sanitize");
    }
    throw new Error("未対応のPDF操作です。");
  } catch (error) {
    if (error.message === "PASSWORD_REQUIRED") throw error;
    throw new Error(`PDF処理に失敗しました: ${error.message}`);
  } finally {
    handle?.document?.destroy?.();
  }
});
