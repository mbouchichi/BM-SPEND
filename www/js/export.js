/* BM-SPEND v5.3.1 — Module: export.js (Générateur PDF 1.4 hors ligne & export XLSX/CSV) */
/* =========================================================================
   6. PURE-JS PDF 1.4 GENERATOR (Section 15 — 100% Offline, Multi-page, JPEG)
   ========================================================================= */
const PdfBuilder = {
  winAnsiBytes(str) {
    const map = {
      '€': 0x80, '’': 0x92, '‘': 0x91, '“': 0x93, '”': 0x94, '–': 0x96, '—': 0x97, 'œ': 0x9C, 'Œ': 0x8C
    };
    const out = [];
    for (const ch of String(str || '')) {
      const code = ch.charCodeAt(0);
      if (map[ch] !== undefined) out.push(map[ch]);
      else if (code < 256) out.push(code);
      else out.push(63); // '?'
    }
    return out;
  },
  pdfStr(str) {
    const bytes = this.winAnsiBytes(str);
    let s = '(';
    for (const b of bytes) {
      if (b === 40 || b === 41 || b === 92) s += '\\' + String.fromCharCode(b);
      else if (b >= 32 && b <= 126) s += String.fromCharCode(b);
      else s += '\\' + b.toString(8).padStart(3, '0');
    }
    return s + ')';
  },
  parseJpegInfo(dataUrl) {
    try {
      const b64 = dataUrl.split(',')[1];
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      let i = 2;
      while (i < bytes.length) {
        if (bytes[i] !== 0xFF) break;
        const marker = bytes[i + 1];
        const len = (bytes[i + 2] << 8) | bytes[i + 3];
        if (marker >= 0xC0 && marker <= 0xC3) {
          const h = (bytes[i + 5] << 8) | bytes[i + 6];
          const w = (bytes[i + 7] << 8) | bytes[i + 8];
          const comps = bytes[i + 9];
          return { bytes, w, h, comps };
        }
        i += 2 + len;
      }
      return { bytes, w: 800, h: 600, comps: 3 };
    } catch (_) {
      return null;
    }
  },
  createDoc(landscape = false) {
    const W = landscape ? 842 : 595;
    const H = landscape ? 595 : 842;
    const pages = [];
    const images = [];
    let cur = null;

    const newPage = () => {
      cur = { ops: [], imgs: [] };
      pages.push(cur);
    };
    newPage();

    return {
      W, H, pages, images,
      newPage,
      setColor(r, g, b, fill = true) {
        cur.ops.push(`${(r / 255).toFixed(3)} ${(g / 255).toFixed(3)} ${(b / 255).toFixed(3)} ${fill ? 'rg' : 'RG'}`);
      },
      rect(x, y, w, h, fill = true, stroke = false) {
        const pdfY = H - y - h;
        const op = fill && stroke ? 'B' : fill ? 'f' : 'S';
        cur.ops.push(`${x.toFixed(1)} ${pdfY.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re ${op}`);
      },
      line(x1, y1, x2, y2, lw = 0.5) {
        cur.ops.push(`${lw} w ${x1.toFixed(1)} ${(H - y1).toFixed(1)} m ${x2.toFixed(1)} ${(H - y2).toFixed(1)} l S`);
      },
      text(str, x, y, size = 10, bold = false, align = 'left') {
        const s = String(str == null ? '' : str);
        if (/[^\x00-\xFF€œŒŸ]/.test(s) && typeof document !== 'undefined') {
          try {
            const c = document.createElement('canvas');
            const scale = 2;
            const ctx = c.getContext('2d');
            ctx.font = `${bold ? 'bold ' : ''}${size * scale}px sans-serif`;
            const tw = Math.max(20, Math.ceil(ctx.measureText(s).width) + 8);
            const th = Math.ceil(size * scale * 1.45);
            c.width = tw;
            c.height = th;
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, tw, th);
            ctx.fillStyle = '#000000';
            ctx.font = `${bold ? 'bold ' : ''}${size * scale}px sans-serif`;
            ctx.textBaseline = 'middle';
            if (/[\u0600-\u06FF]/.test(s)) ctx.direction = 'rtl';
            ctx.fillText(s, /[\u0600-\u06FF]/.test(s) ? tw - 4 : 2, th / 2);
            const jpg = c.toDataURL('image/jpeg', 0.92);
            const drawW = tw / scale;
            const drawH = th / scale;
            let drawX = x;
            if (align === 'right') drawX = x - drawW;
            else if (align === 'center') drawX = x - drawW / 2;
            this.addJpeg(jpg, drawX, y - size * 0.85, drawW, drawH);
            return;
          } catch (_) {}
        }
        const font = bold ? '/F2' : '/F1';
        const approxW = s.length * size * 0.48;
        let drawX = x;
        if (align === 'right') drawX = x - approxW;
        else if (align === 'center') drawX = x - approxW / 2;
        cur.ops.push(`BT ${font} ${size} Tf ${drawX.toFixed(1)} ${(H - y).toFixed(1)} Td ${PdfBuilder.pdfStr(s)} Tj ET`);
      },
      wrapText(str, maxChars) {
        const words = String(str || '').split(/\s+/);
        const lines = [];
        let line = '';
        for (const w of words) {
          if ((line + ' ' + w).trim().length > maxChars) {
            if (line) lines.push(line);
            line = w;
          } else {
            line = (line + ' ' + w).trim();
          }
        }
        if (line) lines.push(line);
        return lines.length ? lines : [''];
      },
      addJpeg(dataUrl, x, y, maxW, maxH) {
        const info = PdfBuilder.parseJpegInfo(dataUrl);
        if (!info) return;
        const ratio = Math.min(maxW / info.w, maxH / info.h);
        const dw = info.w * ratio;
        const dh = info.h * ratio;
        const imgIdx = images.length + 1;
        images.push(info);
        cur.imgs.push(imgIdx);
        const pdfY = H - y - dh;
        cur.ops.push(`q ${dw.toFixed(1)} 0 0 ${dh.toFixed(1)} ${x.toFixed(1)} ${pdfY.toFixed(1)} cm /Im${imgIdx} Do Q`);
      },
      build() {
        const objs = [];
        const addObj = (bodyBytes) => {
          objs.push(bodyBytes);
          return objs.length;
        };
        const strBytes = (s) => {
          const a = new Uint8Array(s.length);
          for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i) & 0xFF;
          return a;
        };

        const f1Id = addObj(strBytes('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'));
        const f2Id = addObj(strBytes('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'));

        const imgIds = [];
        for (const info of images) {
          const cs = info.comps === 1 ? '/DeviceGray' : '/DeviceRGB';
          const head = strBytes(`<< /Type /XObject /Subtype /Image /Width ${info.w} /Height ${info.h} /ColorSpace ${cs} /BitsPerComponent 8 /Filter /DCTDecode /Length ${info.bytes.length} >>\nstream\n`);
          const tail = strBytes('\nendstream');
          const combined = new Uint8Array(head.length + info.bytes.length + tail.length);
          combined.set(head, 0);
          combined.set(info.bytes, head.length);
          combined.set(tail, head.length + info.bytes.length);
          imgIds.push(addObj(combined));
        }

        // Add page numbers to all pages
        pages.forEach((p, idx) => {
          p.ops.push('0.45 0.50 0.58 rg');
          p.ops.push(`BT /F1 8 Tf ${(W - 90).toFixed(1)} 20 Td ${PdfBuilder.pdfStr(`Page ${idx + 1} / ${pages.length}`)} Tj ET`);
        });

        const pagesRootPlaceholderId = objs.length + 1;
        addObj(new Uint8Array(0)); // placeholder for /Pages

        const pageIds = [];
        for (const p of pages) {
          const streamStr = p.ops.join('\n');
          const contentId = addObj(strBytes(`<< /Length ${streamStr.length} >>\nstream\n${streamStr}\nendstream`));
          const xobjEntries = p.imgs.map((idx) => `/Im${idx} ${imgIds[idx - 1]} 0 R`).join(' ');
          const resDict = `<< /Font << /F1 ${f1Id} 0 R /F2 ${f2Id} 0 R >> ${xobjEntries ? `/XObject << ${xobjEntries} >>` : ''} >>`;
          const pageId = addObj(strBytes(`<< /Type /Page /Parent ${pagesRootPlaceholderId} 0 R /MediaBox [0 0 ${W} ${H}] /Resources ${resDict} /Contents ${contentId} 0 R >>`));
          pageIds.push(pageId);
        }

        objs[pagesRootPlaceholderId - 1] = strBytes(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`);
        const catalogId = addObj(strBytes(`<< /Type /Catalog /Pages ${pagesRootPlaceholderId} 0 R >>`));

        // Assemble PDF
        const parts = [strBytes('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n')];
        const offsets = [0];
        let pos = parts[0].length;
        for (let i = 0; i < objs.length; i++) {
          offsets.push(pos);
          const head = strBytes(`${i + 1} 0 obj\n`);
          const foot = strBytes('\nendobj\n');
          parts.push(head, objs[i], foot);
          pos += head.length + objs[i].length + foot.length;
        }
        const xrefStart = pos;
        let xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
        for (let i = 1; i <= objs.length; i++) {
          xref += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
        }
        xref += `trailer\n<< /Size ${objs.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
        parts.push(strBytes(xref));

        const total = parts.reduce((s, p) => s + p.length, 0);
        const out = new Uint8Array(total);
        let off = 0;
        for (const p of parts) { out.set(p, off); off += p.length; }
        return new Blob([out], { type: 'application/pdf' });
      }
    };
  }
};

/* =========================================================================
   7. PURE-JS XLSX & CSV EXPORTER (Section 15.4 — Real .xlsx OpenXML)
   ========================================================================= */
const SpreadsheetExporter = {
  crcTable: (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })(),
  crc32(bytes) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) c = this.crcTable[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  },
  buildZip(files) {
    const enc = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const f of files) {
      const nameBytes = enc.encode(f.name);
      const data = typeof f.content === 'string' ? enc.encode(f.content) : f.content;
      const crc = this.crc32(data);

      const lh = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true); // STORE
      lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lh.set(nameBytes, 30);

      localParts.push(lh, data);

      const ch = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint32(42, offset, true);
      ch.set(nameBytes, 46);

      centralParts.push(ch);
      offset += lh.length + data.length;
    }

    const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);

    const total = offset + centralSize + 22;
    const out = new Uint8Array(total);
    let p = 0;
    for (const part of localParts) { out.set(part, p); p += part.length; }
    for (const part of centralParts) { out.set(part, p); p += part.length; }
    out.set(eocd, p);
    return out;
  },
  colName(idx) {
    let s = '';
    let n = idx + 1;
    while (n > 0) {
      const r = (n - 1) % 26;
      s = String.fromCharCode(65 + r) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  },
  sheetXml(rows) {
    const xmlEsc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    let body = '';
    rows.forEach((row, rIdx) => {
      body += `<row r="${rIdx + 1}">`;
      row.forEach((cell, cIdx) => {
        const ref = `${this.colName(cIdx)}${rIdx + 1}`;
        if (typeof cell === 'number' && Number.isFinite(cell)) {
          body += `<c r="${ref}"><v>${cell}</v></c>`;
        } else {
          body += `<c r="${ref}" t="inlineStr"><is><t>${xmlEsc(cell)}</t></is></c>`;
        }
      });
      body += `</row>`;
    });
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${body}</sheetData></worksheet>`;
  },
  exportXlsx(sheets) {
    const files = [
      {
        name: '[Content_Types].xml',
        content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
          `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
          `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
          `<Default Extension="xml" ContentType="application/xml"/>` +
          `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
          sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') +
          `</Types>`
      },
      {
        name: '_rels/.rels',
        content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
          `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
          `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
          `</Relationships>`
      },
      {
        name: 'xl/_rels/workbook.xml.rels',
        content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
          `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
          sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') +
          `</Relationships>`
      },
      {
        name: 'xl/workbook.xml',
        content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
          `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
          `<sheets>${sheets.map((s, i) => `<sheet name="${s.name.replace(/["&<>]/g, '')}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`
      }
    ];
    sheets.forEach((s, i) => {
      files.push({ name: `xl/worksheets/sheet${i + 1}.xml`, content: this.sheetXml(s.rows) });
    });
    return new Blob([this.buildZip(files)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  },
  exportCsv(rows) {
    const safeCell = (v) => {
      let s = String(v == null ? '' : v);
      const trimmed = s.replace(/^[\s\u00A0]+/, '');
      if (/^[=+@\t\r]/.test(trimmed) || (/^-/.test(trimmed) && !/^-\d+([.,]\d+)?$/.test(trimmed))) {
        s = "'" + s;
      }
      return `"${s.replace(/"/g, '""')}"`;
    };
    const csvLine = (row) => row.map(safeCell).join(';');
    const content = '\uFEFF' + rows.map(csvLine).join('\r\n');
    return new Blob([content], { type: 'text/csv;charset=utf-8;' });
  }
};

