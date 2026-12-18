import type { ReadingHistory } from "../../services/api";
import { instanteMs } from "../copiloto-agua/analise";
import { calendarDays, fullDate, localDay } from "./domain";
import type { SeasonReportData } from "./types";

type CellValue = string | number | null | undefined;

interface SheetCell {
  value: CellValue;
  style: number;
}

interface SheetRow {
  cells: SheetCell[];
  height?: number;
}

interface WorksheetSpec {
  name: string;
  colWidths: number[];
  rows: SheetRow[];
  freezeRows: number;
  autoFilter?: { headerRow: number; lastDataRow: number; colCount: number };
  merges?: { startCol: number; startRow: number; endCol: number; endRow: number }[];
}

// Índices de estilos definidos em buildStylesXml()
const STYLE = {
  TITLE: 1,
  SUBTITLE: 2,
  HEADER: 3,
  CENTER_EVEN: 4,
  CENTER_ODD: 5,
  NUM1_EVEN: 6,
  NUM1_ODD: 7,
  NUM2_EVEN: 8,
  NUM2_ODD: 9,
  SUMMARY_LABEL: 10,
  SUMMARY_NUM1: 11,
  SUMMARY_NUM2: 12,
  EMPTY_STATE: 13,
} as const;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]!) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function escapeXml(text: string): string {
  // Remove caracteres de controle inválidos em XML 1.0
  // eslint-disable-next-line no-control-regex
  const clean = text.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "");
  return clean
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function colLetter(zeroBasedIndex: number): string {
  let n = zeroBasedIndex + 1;
  let out = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function buildStylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="2">
    <numFmt numFmtId="164" formatCode="#,##0.0"/>
    <numFmt numFmtId="165" formatCode="#,##0.00"/>
  </numFmts>
  <fonts count="6">
    <font><sz val="10"/><color rgb="FF1A202C"/><name val="Calibri"/></font>
    <font><b/><sz val="13"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><sz val="10"/><color rgb="FF2A4365"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF1A365D"/><name val="Calibri"/></font>
    <font><i/><sz val="10"/><color rgb="FF4A5568"/><name val="Calibri"/></font>
  </fonts>
  <fills count="7">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1A365D"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFEBF4FF"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF2B6CB0"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF7FAFC"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE2E8F0"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="3">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFD9E2EC"/></left>
      <right style="thin"><color rgb="FFD9E2EC"/></right>
      <top style="thin"><color rgb="FFD9E2EC"/></top>
      <bottom style="thin"><color rgb="FFD9E2EC"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left style="thin"><color rgb="FFCBD5E0"/></left>
      <right style="thin"><color rgb="FFCBD5E0"/></right>
      <top style="medium"><color rgb="FF2B6CB0"/></top>
      <bottom style="medium"><color rgb="FF2B6CB0"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="14">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center"/>
    </xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center"/>
    </xf>
    <xf numFmtId="0" fontId="3" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center"/>
    </xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="right" vertical="center"/>
    </xf>
    <xf numFmtId="164" fontId="0" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="right" vertical="center"/>
    </xf>
    <xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="right" vertical="center"/>
    </xf>
    <xf numFmtId="165" fontId="0" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="right" vertical="center"/>
    </xf>
    <xf numFmtId="0" fontId="4" fillId="6" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center"/>
    </xf>
    <xf numFmtId="164" fontId="4" fillId="6" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="right" vertical="center"/>
    </xf>
    <xf numFmtId="165" fontId="4" fillId="6" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="right" vertical="center"/>
    </xf>
    <xf numFmtId="0" fontId="5" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center"/>
    </xf>
  </cellXfs>
  <cellStyles count="1">
    <cellStyle name="Normal" xfId="0" builtinId="0"/>
  </cellStyles>
</styleSheet>`;
}

function buildWorksheetXml(sheet: WorksheetSpec, tabSelected: boolean): string {
  const parts: string[] = [];
  parts.push(
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
    `<sheetViews><sheetView${tabSelected ? ' tabSelected="1"' : ""} workbookViewId="0">`,
  );

  if (sheet.freezeRows > 0) {
    parts.push(
      `<pane ySplit="${sheet.freezeRows}" topLeftCell="A${sheet.freezeRows + 1}" activePane="bottomLeft" state="frozen"/>`,
    );
  }

  parts.push(
    "</sheetView></sheetViews>",
    '<sheetFormatPr defaultRowHeight="19"/>',
  );

  if (sheet.colWidths.length > 0) {
    parts.push("<cols>");
    sheet.colWidths.forEach((w, idx) => {
      const colNum = idx + 1;
      parts.push(
        `<col min="${colNum}" max="${colNum}" width="${w.toFixed(1)}" customWidth="1"/>`,
      );
    });
    parts.push("</cols>");
  }

  parts.push("<sheetData>");
  sheet.rows.forEach((row, rIdx) => {
    const rowNum = rIdx + 1;
    const heightAttr =
      row.height !== undefined
        ? ` ht="${row.height}" customHeight="1"`
        : "";
    if (row.cells.length === 0) {
      parts.push(`<row r="${rowNum}"${heightAttr}/>`);
      return;
    }
    const rowCells: string[] = [];
    row.cells.forEach((cell, cIdx) => {
      const ref = `${colLetter(cIdx)}${rowNum}`;
      const val = cell.value;
      if (val === null || val === undefined || val === "") {
        rowCells.push(`<c r="${ref}" s="${cell.style}"/>`);
      } else if (typeof val === "number" && Number.isFinite(val)) {
        rowCells.push(`<c r="${ref}" s="${cell.style}"><v>${val}</v></c>`);
      } else {
        rowCells.push(
          `<c r="${ref}" t="inlineStr" s="${cell.style}"><is><t>${escapeXml(String(val))}</t></is></c>`,
        );
      }
    });
    parts.push(`<row r="${rowNum}"${heightAttr}>${rowCells.join("")}</row>`);
  });
  parts.push("</sheetData>");

  if (
    sheet.autoFilter &&
    sheet.autoFilter.lastDataRow >= sheet.autoFilter.headerRow &&
    sheet.autoFilter.colCount > 0
  ) {
    const endCol = colLetter(sheet.autoFilter.colCount - 1);
    parts.push(
      `<autoFilter ref="A${sheet.autoFilter.headerRow}:${endCol}${sheet.autoFilter.lastDataRow}"/>`,
    );
  }

  if (sheet.merges && sheet.merges.length > 0) {
    const validMerges = sheet.merges.filter(
      (m) => m.endCol > m.startCol || m.endRow > m.startRow,
    );
    if (validMerges.length > 0) {
      parts.push(`<mergeCells count="${validMerges.length}">`);
      for (const m of validMerges) {
        parts.push(
          `<mergeCell ref="${colLetter(m.startCol)}${m.startRow}:${colLetter(m.endCol)}${m.endRow}"/>`,
        );
      }
      parts.push("</mergeCells>");
    }
  }

  parts.push('<pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>');
  parts.push("</worksheet>");
  return parts.join("");
}

async function compressDeflateRaw(data: Uint8Array): Promise<{
  bytes: Uint8Array;
  method: number;
}> {
  if (typeof CompressionStream === "undefined") {
    return { bytes: data, method: 0 };
  }
  try {
    const cs = new CompressionStream("deflate-raw");
    const writer = cs.writable.getWriter();
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    const writePromise = writer.write(copy).then(() => writer.close());
    const reader = cs.readable.getReader();
    const chunks: Uint8Array[] = [];
    let totalLen = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        totalLen += value.byteLength;
      }
    }
    await writePromise;
    const out = new Uint8Array(totalLen);
    let offset = 0;
    for (const chunk of chunks) {
      out.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return { bytes: out, method: 8 };
  } catch {
    return { bytes: data, method: 0 };
  }
}

async function buildZipArchive(
  files: { name: string; content: string }[],
): Promise<Uint8Array> {
  const encoder = new TextEncoder();
  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const rawBytes = encoder.encode(file.content);
    const crc = crc32(rawBytes);
    const { bytes: compBytes, method } = await compressDeflateRaw(rawBytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true); // version needed: 2.0
    lv.setUint16(6, 0x0800, true); // UTF-8 flag
    lv.setUint16(8, method, true);
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, compBytes.length, true);
    lv.setUint32(22, rawBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, compBytes);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true); // version made by
    cv.setUint16(6, 20, true); // version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 flag
    cv.setUint16(10, method, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, compBytes.length, true);
    cv.setUint32(24, rawBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + compBytes.length;
  }

  const centralSize = centralParts.reduce((sum, p) => sum + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const archive = new Uint8Array(totalSize);
  let cursor = 0;
  for (const part of localParts) {
    archive.set(part, cursor);
    cursor += part.length;
  }
  for (const part of centralParts) {
    archive.set(part, cursor);
    cursor += part.length;
  }
  archive.set(eocd, cursor);
  return archive;
}

function localDateTimeParts(
  ms: number,
  timeZone: string,
): { isoDay: string; brDate: string; time: string; minuteKey: string } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(ms));

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  const y = get("year");
  const m = get("month");
  const d = get("day");
  const hh = get("hour");
  const mm = get("minute");
  const isoDay = `${y}-${m}-${d}`;
  return {
    isoDay,
    brDate: `${d}/${m}/${y}`,
    time: `${hh}:${mm}`,
    minuteKey: `${isoDay} ${hh}:${mm}`,
  };
}

interface ProbeTimestampBucket {
  minuteKey: string;
  brDate: string;
  time: string;
  moistureByDepth: Map<number, number>;
  tempByDepth: Map<number, number>;
  rainByMs: Map<number, number>;
}

function buildBannerRows(
  title: string,
  subtitle: string,
  colCount: number,
): SheetRow[] {
  const makeMergedRow = (text: string, style: number, height: number): SheetRow => ({
    height,
    cells: Array.from({ length: colCount }, (_, i) => ({
      value: i === 0 ? text : null,
      style,
    })),
  });
  return [
    makeMergedRow(title, STYLE.TITLE, 26),
    makeMergedRow(subtitle, STYLE.SUBTITLE, 20),
    { cells: [], height: 8 },
  ];
}

function meanOf(values: number[]): number | null {
  if (!values.length) return null;
  return Number((values.reduce((a, b) => a + b, 0) / values.length).toFixed(2));
}

function sumOf(values: number[]): number | null {
  if (!values.length) return null;
  return Number(values.reduce((a, b) => a + b, 0).toFixed(2));
}

function buildProbeMeasurementsSheet(
  report: SeasonReportData,
  rawHistory: ReadingHistory[] | undefined,
  subtitle: string,
): WorksheetSpec {
  const days = calendarDays(report.period);
  const daySet = new Set(days);
  const buckets = new Map<string, ProbeTimestampBucket>();
  const moistureDepthSet = new Set<number>();
  const tempDepthSet = new Set<number>();

  const ensureBucket = (ms: number): ProbeTimestampBucket | null => {
    const info = localDateTimeParts(ms, report.timeZone);
    if (!daySet.has(info.isoDay)) return null;
    let bucket = buckets.get(info.minuteKey);
    if (!bucket) {
      bucket = {
        minuteKey: info.minuteKey,
        brDate: info.brDate,
        time: info.time,
        moistureByDepth: new Map(),
        tempByDepth: new Map(),
        rainByMs: new Map(),
      };
      buckets.set(info.minuteKey, bucket);
    }
    return bucket;
  };

  if (rawHistory && rawHistory.length > 0) {
    for (const item of rawHistory) {
      if (!item.timestamp) continue;
      const ms = instanteMs(item.timestamp);
      if (!Number.isFinite(ms)) continue;
      const bucket = ensureBucket(ms);
      if (!bucket) continue;

      if (item.rain_cm !== null && item.rain_cm !== undefined) {
        const rainVal = Number(item.rain_cm);
        if (Number.isFinite(rainVal) && rainVal > 0) {
          const prev = bucket.rainByMs.get(ms) ?? 0;
          if (rainVal > prev) bucket.rainByMs.set(ms, rainVal);
        }
      }

      const depth =
        item.depth_cm !== null && item.depth_cm !== undefined
          ? Math.round(Number(item.depth_cm))
          : null;
      if (depth === null || !Number.isFinite(depth) || depth <= 0) continue;

      if (
        item.moisture_pct !== null &&
        item.moisture_pct !== undefined &&
        (!item.reading_type || item.reading_type === "H" || item.reading_type === "U")
      ) {
        const val = Number(item.moisture_pct);
        if (Number.isFinite(val) && val >= 0 && val <= 100) {
          moistureDepthSet.add(depth);
          bucket.moistureByDepth.set(depth, Number(val.toFixed(1)));
        }
      }

      if (
        item.temperature_c !== null &&
        item.temperature_c !== undefined &&
        (!item.reading_type || item.reading_type === "T")
      ) {
        const tVal = Number(item.temperature_c);
        if (Number.isFinite(tVal) && tVal > -30 && tVal < 90) {
          tempDepthSet.add(depth);
          bucket.tempByDepth.set(depth, Number(tVal.toFixed(1)));
        }
      }
    }
  } else {
    // Fallback caso rawHistory não seja passado
    for (const layer of report.layers) {
      for (const r of layer.moisture) {
        if (r.status !== "valid" || r.value === null) continue;
        const ms = Date.parse(r.measuredAt);
        if (!Number.isFinite(ms)) continue;
        const bucket = ensureBucket(ms);
        if (!bucket) continue;
        moistureDepthSet.add(layer.depthCm);
        bucket.moistureByDepth.set(layer.depthCm, Number(r.value.toFixed(1)));
      }
      for (const r of layer.temperature) {
        if (r.status !== "valid" || r.value === null) continue;
        const ms = Date.parse(r.measuredAt);
        if (!Number.isFinite(ms)) continue;
        const bucket = ensureBucket(ms);
        if (!bucket) continue;
        tempDepthSet.add(layer.depthCm);
        bucket.tempByDepth.set(layer.depthCm, Number(r.value.toFixed(1)));
      }
    }
    for (const ev of report.waterEvents) {
      const ms = Date.parse(ev.startedAt);
      if (!Number.isFinite(ms)) continue;
      const bucket = ensureBucket(ms);
      if (!bucket) continue;
      bucket.rainByMs.set(ms, ev.capturedMm);
    }
  }

  const moistureDepths = [...moistureDepthSet].sort((a, b) => a - b);
  const tempDepths = [...tempDepthSet].sort((a, b) => a - b);

  const headers = [
    "Data",
    "Hora",
    "Pluviometria Sonda (mm)",
    ...moistureDepths.map((d) => `Umidade ${d} cm (%)`),
    ...tempDepths.map((d) => `Temp. Solo ${d} cm (°C)`),
  ];

  const colCount = headers.length;
  const colWidths = [
    13, // Data
    9, // Hora
    22, // Pluviometria
    ...moistureDepths.map(() => 17),
    ...tempDepths.map(() => 19),
  ];

  const rows: SheetRow[] = [
    ...buildBannerRows(
      "BR Sense — Medições da Sonda (Umidade, Temperatura e Pluviometria)",
      subtitle,
      colCount,
    ),
    {
      height: 28,
      cells: headers.map((h) => ({ value: h, style: STYLE.HEADER })),
    },
  ];

  const sortedBuckets = [...buckets.values()].sort((a, b) =>
    a.minuteKey.localeCompare(b.minuteKey),
  );

  const rainValues: number[] = [];
  const moistureSums = moistureDepths.map(() => [] as number[]);
  const tempSums = tempDepths.map(() => [] as number[]);

  if (sortedBuckets.length === 0) {
    rows.push({
      height: 22,
      cells: Array.from({ length: colCount }, (_, i) => ({
        value:
          i === 0
            ? "Nenhuma leitura de sonda registrada no período selecionado."
            : null,
        style: STYLE.EMPTY_STATE,
      })),
    });

    return {
      name: "Medições da Sonda",
      colWidths,
      rows,
      freezeRows: 4,
      merges: [
        { startCol: 0, startRow: 1, endCol: colCount - 1, endRow: 1 },
        { startCol: 0, startRow: 2, endCol: colCount - 1, endRow: 2 },
        { startCol: 0, startRow: 5, endCol: colCount - 1, endRow: 5 },
      ],
    };
  }

  sortedBuckets.forEach((bucket, idx) => {
    const isOdd = idx % 2 === 1;
    const centerStyle = isOdd ? STYLE.CENTER_ODD : STYLE.CENTER_EVEN;
    const numStyle = isOdd ? STYLE.NUM1_ODD : STYLE.NUM1_EVEN;

    let rainTotal = 0;
    for (const val of bucket.rainByMs.values()) {
      rainTotal += val;
    }
    const rainCellVal = rainTotal > 0 ? Number(rainTotal.toFixed(1)) : null;
    if (rainCellVal !== null) rainValues.push(rainCellVal);

    const cells: SheetCell[] = [
      { value: bucket.brDate, style: centerStyle },
      { value: bucket.time, style: centerStyle },
      { value: rainCellVal, style: numStyle },
    ];

    moistureDepths.forEach((d, dIdx) => {
      const val = bucket.moistureByDepth.get(d) ?? null;
      if (val !== null) moistureSums[dIdx]!.push(val);
      cells.push({ value: val, style: numStyle });
    });

    tempDepths.forEach((d, dIdx) => {
      const val = bucket.tempByDepth.get(d) ?? null;
      if (val !== null) tempSums[dIdx]!.push(val);
      cells.push({ value: val, style: numStyle });
    });

    rows.push({ height: 19, cells });
  });

  const lastDataRow = rows.length; // 1-based row number

  // Linha em branco + linha de resumo (Total para chuva, Média para umidade e temperatura)
  rows.push({ cells: [], height: 8 });
  const summaryRowNum = rows.length + 1;
  rows.push({
    height: 22,
    cells: [
      { value: "Resumo (Total Chuva / Média)", style: STYLE.SUMMARY_LABEL },
      { value: null, style: STYLE.SUMMARY_LABEL },
      { value: sumOf(rainValues) ?? 0, style: STYLE.SUMMARY_NUM1 },
      ...moistureSums.map((vals) => ({
        value: meanOf(vals),
        style: STYLE.SUMMARY_NUM1,
      })),
      ...tempSums.map((vals) => ({
        value: meanOf(vals),
        style: STYLE.SUMMARY_NUM1,
      })),
    ],
  });

  return {
    name: "Medições da Sonda",
    colWidths,
    rows,
    freezeRows: 4,
    autoFilter: { headerRow: 4, lastDataRow, colCount },
    merges: [
      { startCol: 0, startRow: 1, endCol: colCount - 1, endRow: 1 },
      { startCol: 0, startRow: 2, endCol: colCount - 1, endRow: 2 },
      { startCol: 0, startRow: summaryRowNum, endCol: 1, endRow: summaryRowNum },
    ],
  };
}

function buildOpenMeteoSheet(
  report: SeasonReportData,
  subtitle: string,
): WorksheetSpec {
  const headers = [
    "Data",
    "ET0 Open-Meteo (mm)",
    "Chuva Open-Meteo (mm)",
    "Pluviometria Sonda (mm)",
    "Temp. Mín. Open-Meteo (°C)",
    "Temp. Média Open-Meteo (°C)",
    "Temp. Máx. Open-Meteo (°C)",
  ];
  const colCount = headers.length;
  const colWidths = [14, 21, 22, 23, 25, 26, 25];

  const rows: SheetRow[] = [
    ...buildBannerRows(
      "BR Sense — Dados Climáticos Diários (Open-Meteo)",
      subtitle,
      colCount,
    ),
    {
      height: 28,
      cells: headers.map((h) => ({ value: h, style: STYLE.HEADER })),
    },
  ];

  const days = calendarDays(report.period);
  const weatherByDate = new Map(report.weatherDaily.map((w) => [w.date, w]));
  const waterByDate = new Map(report.waterDaily.map((w) => [w.date, w]));

  const et0Vals: number[] = [];
  const meteoRainVals: number[] = [];
  const probeRainVals: number[] = [];
  const tMinVals: number[] = [];
  const tMeanVals: number[] = [];
  const tMaxVals: number[] = [];

  days.forEach((date, idx) => {
    const isOdd = idx % 2 === 1;
    const centerStyle = isOdd ? STYLE.CENTER_ODD : STYLE.CENTER_EVEN;
    const num1Style = isOdd ? STYLE.NUM1_ODD : STYLE.NUM1_EVEN;
    const num2Style = isOdd ? STYLE.NUM2_ODD : STYLE.NUM2_EVEN;

    const w = weatherByDate.get(date);
    const probeWater = waterByDate.get(date)?.capturedMm ?? null;
    const et0 = w?.et0Mm ?? null;
    const meteoRain = w?.precipitationMm ?? null;
    const tMin = w?.tempMinC ?? null;
    const tMax = w?.tempMaxC ?? null;
    const tMean =
      tMin !== null && tMax !== null
        ? Number(((tMin + tMax) / 2).toFixed(1))
        : null;

    if (et0 !== null) et0Vals.push(et0);
    if (meteoRain !== null) meteoRainVals.push(meteoRain);
    if (probeWater !== null) probeRainVals.push(probeWater);
    if (tMin !== null) tMinVals.push(tMin);
    if (tMean !== null) tMeanVals.push(tMean);
    if (tMax !== null) tMaxVals.push(tMax);

    rows.push({
      height: 19,
      cells: [
        { value: fullDate(date), style: centerStyle },
        { value: et0, style: num2Style },
        { value: meteoRain, style: num1Style },
        { value: probeWater, style: num1Style },
        { value: tMin, style: num1Style },
        { value: tMean, style: num1Style },
        { value: tMax, style: num1Style },
      ],
    });
  });

  const lastDataRow = rows.length;

  rows.push({ cells: [], height: 8 });

  // Linha de Total no período (ET0 e Chuvas)
  rows.push({
    height: 22,
    cells: [
      { value: "Total no período", style: STYLE.SUMMARY_LABEL },
      { value: sumOf(et0Vals), style: STYLE.SUMMARY_NUM2 },
      { value: sumOf(meteoRainVals), style: STYLE.SUMMARY_NUM1 },
      { value: sumOf(probeRainVals), style: STYLE.SUMMARY_NUM1 },
      { value: null, style: STYLE.SUMMARY_NUM1 },
      { value: null, style: STYLE.SUMMARY_NUM1 },
      { value: null, style: STYLE.SUMMARY_NUM1 },
    ],
  });

  // Linha de Média diária
  rows.push({
    height: 22,
    cells: [
      { value: "Média diária", style: STYLE.SUMMARY_LABEL },
      { value: meanOf(et0Vals), style: STYLE.SUMMARY_NUM2 },
      { value: meanOf(meteoRainVals), style: STYLE.SUMMARY_NUM1 },
      { value: meanOf(probeRainVals), style: STYLE.SUMMARY_NUM1 },
      { value: meanOf(tMinVals), style: STYLE.SUMMARY_NUM1 },
      { value: meanOf(tMeanVals), style: STYLE.SUMMARY_NUM1 },
      { value: meanOf(tMaxVals), style: STYLE.SUMMARY_NUM1 },
    ],
  });

  return {
    name: "Clima (Open-Meteo)",
    colWidths,
    rows,
    freezeRows: 4,
    autoFilter: { headerRow: 4, lastDataRow, colCount },
    merges: [
      { startCol: 0, startRow: 1, endCol: colCount - 1, endRow: 1 },
      { startCol: 0, startRow: 2, endCol: colCount - 1, endRow: 2 },
    ],
  };
}

export async function buildReportExcelBytes(
  report: SeasonReportData,
  rawHistory?: ReadingHistory[],
): Promise<Uint8Array> {
  const probeLabel =
    report.point.name && report.point.name !== report.point.esn
      ? `${report.point.name} (${report.point.esn})`
      : report.point.esn || report.point.name;

  const subtitle = `Fazenda: ${report.farm.name}  |  Sonda: ${probeLabel}  |  Período: ${fullDate(report.period.start)} a ${fullDate(report.period.end)}  |  Gerado em: ${fullDate(localDay(report.generatedAt, report.timeZone))}`;

  const sheets: WorksheetSpec[] = [
    buildProbeMeasurementsSheet(report, rawHistory, subtitle),
    buildOpenMeteoSheet(report, subtitle),
  ];

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${sheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    )
    .join("\n  ")}
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    ${sheets
      .map(
        (s, i) =>
          `<sheet name="${escapeXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`,
      )
      .join("\n    ")}
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${sheets
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
    )
    .join("\n  ")}
  <Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const files = [
    { name: "[Content_Types].xml", content: contentTypesXml },
    { name: "_rels/.rels", content: rootRelsXml },
    { name: "xl/workbook.xml", content: workbookXml },
    { name: "xl/_rels/workbook.xml.rels", content: workbookRelsXml },
    { name: "xl/styles.xml", content: buildStylesXml() },
    ...sheets.map((s, i) => ({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      content: buildWorksheetXml(s, i === 0),
    })),
  ];

  return buildZipArchive(files);
}

function sanitizeFileSegment(raw: string): string {
  return (
    raw
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 48) || "sonda"
  );
}

export async function exportReportExcel(
  report: SeasonReportData,
  rawHistory?: ReadingHistory[],
): Promise<void> {
  const bytes = await buildReportExcelBytes(report, rawHistory);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const safeName = sanitizeFileSegment(report.point.name || report.point.esn);
  const filename = `BRSense_${safeName}_${report.period.start}_a_${report.period.end}.xlsx`;
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
