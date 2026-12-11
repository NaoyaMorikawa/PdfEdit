/* global PDFLib, fontkit */
(() => {
  const { PDFDocument, StandardFonts, rgb, degrees } = PDFLib;

  const toBytes = (value) =>
    value instanceof Uint8Array ? value : new Uint8Array(value);

  function load(bytes, options = {}) {
    // 暗号化PDFはapp.jsで必ず復号してから渡される。
    return PDFDocument.load(toBytes(bytes), {
      updateMetadata: false,
      ...options,
    });
  }

  function save(document) {
    return document.save({
      useObjectStreams: true,
      addDefaultPage: false,
      objectsPerTick: 30,
    });
  }

  function range(specification, pageCount) {
    if (!specification?.trim()) return [...Array(pageCount).keys()];
    const pages = new Set();
    for (const token of specification.split(",")) {
      const match = token.trim().match(/^(\d+)(?:-(\d+))?$/);
      if (!match) continue;
      let first = Number(match[1]);
      let last = Number(match[2] || match[1]);
      if (first > last) [first, last] = [last, first];
      for (let page = first; page <= last; page += 1) {
        if (page > 0 && page <= pageCount) pages.add(page - 1);
      }
    }
    return [...pages].sort((left, right) => left - right);
  }

  async function embedJapaneseFont(document, fontBytes) {
    if (!fontBytes) return document.embedFont(StandardFonts.Helvetica);
    document.registerFontkit(fontkit);
    // fontkitの日本語サブセットは輪郭が壊れるため、表示の正しさを優先する。
    return document.embedFont(toBytes(fontBytes), { subset: false });
  }

  async function merge(files) {
    const output = await PDFDocument.create();
    for (const bytes of files) {
      const source = await load(bytes);
      const pages = await output.copyPages(source, source.getPageIndices());
      pages.forEach((page) => output.addPage(page));
    }
    return save(output);
  }

  async function split(bytes, mode, value) {
    const source = await load(bytes);
    const pageCount = source.getPageCount();
    let groups = [];
    if (mode === "all") {
      groups = [...Array(pageCount)].map((_value, index) => [index]);
    } else if (mode === "fixed") {
      const step = Math.max(1, Number(value) || 1);
      for (let start = 0; start < pageCount; start += step) {
        groups.push(
          [...Array(Math.min(step, pageCount - start))].map(
            (_value, index) => start + index,
          ),
        );
      }
    } else {
      groups = String(value || "1")
        .split(";")
        .map((item) => range(item, pageCount))
        .filter(Boolean);
    }

    const outputs = [];
    for (let index = 0; index < groups.length; index += 1) {
      const document = await PDFDocument.create();
      const pages = await document.copyPages(source, groups[index]);
      pages.forEach((page) => document.addPage(page));
      outputs.push({
        name: `分割_${index + 1}.pdf`,
        data: await save(document),
      });
    }
    return outputs;
  }

  async function selectPages(bytes, specification, invert = false) {
    const source = await load(bytes);
    const selected = new Set(range(specification, source.getPageCount()));
    const indices = source
      .getPageIndices()
      .filter((index) => (invert ? !selected.has(index) : selected.has(index)));
    const output = await PDFDocument.create();
    const pages = await output.copyPages(source, indices);
    pages.forEach((page) => output.addPage(page));
    return save(output);
  }

  async function rotate(bytes, angle, specification) {
    const document = await load(bytes);
    range(specification, document.getPageCount()).forEach((index) => {
      const page = document.getPage(index);
      page.setRotation(
        degrees((page.getRotation().angle + Number(angle) + 360) % 360),
      );
    });
    return save(document);
  }

  async function organize(bytes, items) {
    const source = await load(bytes);
    const output = await PDFDocument.create();
    for (const item of items) {
      if (item.blank) {
        output.addPage(item.size || [595.28, 841.89]);
        continue;
      }
      const [page] = await output.copyPages(source, [item.page]);
      if (item.rotation)
        page.setRotation(
          degrees((page.getRotation().angle + item.rotation) % 360),
        );
      output.addPage(page);
    }
    return save(output);
  }

  async function imageToPdf(images, options = {}) {
    const document = await PDFDocument.create();
    for (const item of images) {
      const image =
        item.type === "image/png"
          ? await document.embedPng(toBytes(item.data))
          : await document.embedJpg(toBytes(item.data));
      let width = image.width;
      let height = image.height;
      if (options.paper === "a4")
        [width, height] =
          options.orientation === "landscape"
            ? [841.89, 595.28]
            : [595.28, 841.89];
      if (options.paper === "letter")
        [width, height] =
          options.orientation === "landscape" ? [792, 612] : [612, 792];
      const page = document.addPage([width, height]);
      const margin = Number(options.margin) || 0;
      const scale = Math.min(
        (width - margin * 2) / image.width,
        (height - margin * 2) / image.height,
      );
      page.drawImage(image, {
        x: (width - image.width * scale) / 2,
        y: (height - image.height * scale) / 2,
        width: image.width * scale,
        height: image.height * scale,
      });
    }
    return save(document);
  }

  async function watermark(bytes, options, imageBytes, fontBytes) {
    const document = await load(bytes);
    const font = await embedJapaneseFont(document, fontBytes);
    let image;
    if (imageBytes) {
      try {
        image = await document.embedPng(toBytes(imageBytes));
      } catch {
        image = await document.embedJpg(toBytes(imageBytes));
      }
    }
    const positionMap = {
      tl: [0.15, 0.85],
      tc: [0.5, 0.85],
      tr: [0.85, 0.85],
      ml: [0.15, 0.5],
      mc: [0.5, 0.5],
      mr: [0.85, 0.5],
      bl: [0.15, 0.15],
      bc: [0.5, 0.15],
      br: [0.85, 0.15],
    };
    for (const index of range(options.pages, document.getPageCount())) {
      const page = document.getPage(index);
      const { width, height } = page.getSize();
      const opacity = Math.max(0, Math.min(1, Number(options.opacity) || 0.25));
      const positions = options.mosaic
        ? [
            [0.2, 0.2],
            [0.5, 0.2],
            [0.8, 0.2],
            [0.2, 0.5],
            [0.5, 0.5],
            [0.8, 0.5],
            [0.2, 0.8],
            [0.5, 0.8],
            [0.8, 0.8],
          ]
        : [positionMap[options.position] || [0.5, 0.5]];
      for (const [x, y] of positions) {
        if (image) {
          const scale =
            Math.min(width / image.width, height / image.height) *
            (Number(options.scale) || 0.22);
          page.drawImage(image, {
            x: width * x - (image.width * scale) / 2,
            y: height * y - (image.height * scale) / 2,
            width: image.width * scale,
            height: image.height * scale,
            opacity,
            rotate: degrees(Number(options.rotation) || 0),
          });
        } else {
          const text = options.text || "社外秘";
          const size = Number(options.size) || 30;
          const textWidth = font.widthOfTextAtSize(text, size);
          page.drawText(text, {
            x: width * x - textWidth / 2,
            y: height * y,
            size,
            font,
            color: rgb(0.08, 0.35, 0.44),
            opacity,
            rotate: degrees(Number(options.rotation) || 0),
          });
        }
      }
    }
    return save(document);
  }

  async function pageNumbers(bytes, options, fontBytes) {
    const document = await load(bytes);
    const font = await embedJapaneseFont(document, fontBytes);
    const indices = range(options.pages, document.getPageCount());
    indices.forEach((pageIndex, sequence) => {
      const page = document.getPage(pageIndex);
      const { width, height } = page.getSize();
      const number = (Number(options.start) || 1) + sequence;
      const text = (options.format || "{n}")
        .replaceAll("{n}", number)
        .replaceAll("{total}", document.getPageCount());
      const size = Number(options.size) || 12;
      const textWidth = font.widthOfTextAtSize(text, size);
      const positions = {
        bc: [(width - textWidth) / 2, 18],
        bl: [24, 18],
        br: [width - textWidth - 24, 18],
        tc: [(width - textWidth) / 2, height - size - 18],
        tl: [24, height - size - 18],
        tr: [width - textWidth - 24, height - size - 18],
      };
      const [x, y] = positions[options.position] || positions.bc;
      page.drawText(text, { x, y, size, font, color: rgb(0.12, 0.18, 0.22) });
    });
    return save(document);
  }

  async function crop(bytes, options) {
    const document = await load(bytes);
    const indices = options.all
      ? document.getPageIndices()
      : [Number(options.page) || 0];
    indices.forEach((index) => {
      const page = document.getPage(index);
      const { width, height } = page.getSize();
      page.setCropBox(
        options.x * width,
        (1 - options.y - options.h) * height,
        options.w * width,
        options.h * height,
      );
    });
    return save(document);
  }

  async function annotate(bytes, marks, fontBytes) {
    const document = await load(bytes);
    const font = await embedJapaneseFont(document, fontBytes);
    for (const mark of marks) {
      const page = document.getPage(mark.page || 0);
      const { width, height } = page.getSize();
      const x = mark.x * width;
      const y = (1 - mark.y - mark.h) * height;
      if (mark.type === "text") {
        page.drawText(mark.text || "", {
          x,
          y,
          size: mark.size || 18,
          font,
          color: rgb(0.08, 0.14, 0.18),
        });
      } else if (mark.type === "image") {
        let image;
        try {
          image = await document.embedPng(toBytes(mark.data));
        } catch {
          image = await document.embedJpg(toBytes(mark.data));
        }
        page.drawImage(image, {
          x,
          y,
          width: mark.w * width,
          height: mark.h * height,
        });
      } else if (mark.type === "line" || mark.type === "freehand") {
        const points = mark.points || [
          [mark.x, mark.y],
          [mark.x + mark.w, mark.y + mark.h],
        ];
        for (let index = 1; index < points.length; index += 1) {
          page.drawLine({
            start: {
              x: points[index - 1][0] * width,
              y: (1 - points[index - 1][1]) * height,
            },
            end: {
              x: points[index][0] * width,
              y: (1 - points[index][1]) * height,
            },
            thickness: mark.thickness || 2,
            color: rgb(0.05, 0.45, 0.55),
          });
        }
      } else {
        page.drawRectangle({
          x,
          y,
          width: mark.w * width,
          height: mark.h * height,
          borderWidth: mark.thickness || 2,
          borderColor: rgb(0.05, 0.45, 0.55),
          color: mark.fill ? rgb(0.75, 0.93, 0.94) : undefined,
          opacity: mark.fill ? 0.35 : 1,
        });
      }
    }
    return save(document);
  }

  function signature(bytes, options, png, fontBytes) {
    const mark = png
      ? { type: "image", ...options, data: png }
      : {
          type: "text",
          ...options,
          text: options.text,
          size: options.size || 28,
        };
    return annotate(bytes, [mark], fontBytes);
  }

  function compareText(left, right) {
    const leftLines = String(left).split(/\r?\n/);
    const rightLines = String(right).split(/\r?\n/);
    const output = [];
    for (
      let index = 0;
      index < Math.max(leftLines.length, rightLines.length);
      index += 1
    ) {
      if (leftLines[index] !== rightLines[index]) {
        output.push({
          line: index + 1,
          left: leftLines[index] || "",
          right: rightLines[index] || "",
        });
      }
    }
    return output;
  }

  window.PdfTools = {
    range,
    load,
    save,
    merge,
    split,
    selectPages,
    rotate,
    organize,
    imageToPdf,
    watermark,
    pageNumbers,
    crop,
    annotate,
    signature,
    compareText,
  };
})();
