// The Shining Steps class log as a neat, downloadable PDF.
// One document, grouped class by class in chronological order, so the teacher,
// the admin and every student can look back at what was actually taught in
// every session. Shared by:
//   /api/class-log      (role-aware list: teacher, admin and student)
//   /api/class-log/pdf  (role-aware download)

import { createRequire } from "module";
import fs from "fs";
import path from "path";
import { db } from "@/lib/db";
import { respectfulName, scopeTouchesPrivateClass } from "@/lib/names";
import type { SessionUser } from "@/lib/session";

const req = createRequire(import.meta.url);
const pdfkitModule = req("pdfkit") as {
  PDFDocument: typeof import("pdfkit");
  registerStdFonts: (...fonts: object[]) => void;
};
const PDFDocument = pdfkitModule.PDFDocument;
pdfkitModule.registerStdFonts(
  req("pdfkit/standard-fonts/Helvetica"),
  req("pdfkit/standard-fonts/HelveticaBold"),
  req("pdfkit/standard-fonts/HelveticaOblique"),
  req("pdfkit/standard-fonts/HelveticaBoldOblique")
);

const INK = "#0B3B36";
const TEAL = "#15857A";
const AMBER = "#FFC53D";
const LINE = "#EAD9C9";
const SOFT = "#4A605C";
const VIOLET = "#6B4FA0";
const PAGE_W = 595.28;
const PAGE_H = 841.89;
const STAR_PATH = "M50 6 L60 36 L92 36 L66 55 L76 86 L50 67 L24 86 L34 55 L8 36 L40 36 Z";

function fontPath(name: string) {
  return path.join(process.cwd(), "public", "fonts", "report", name);
}

function fmtDate(d: Date) {
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

// logDate is the plain lesson date "YYYY-MM-DD"; render it as a calendar date
// without letting the server timezone shift it a day in either direction.
function prettyLogDate(logDate: string) {
  const d = new Date(`${logDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return logDate;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

export interface LogRowPdf {
  logDate: string;
  content: string;
  createdAt: Date;
  className: string;
  classCode: string;
  teacherName: string;
}

async function fetchLogs(whereClassId: string | { in: string[] } | undefined): Promise<LogRowPdf[]> {
  const rows = await db.classLog.findMany({
    where: whereClassId === undefined ? {} : { classId: whereClassId },
    orderBy: [{ logDate: "asc" }, { createdAt: "asc" }],
    take: 500,
    include: {
      class: { select: { name: true, code: true } },
      teacher: { select: { name: true } },
    },
  });
  return rows.map((r) => ({
    logDate: r.logDate,
    content: r.content,
    createdAt: r.createdAt,
    className: r.class.name,
    classCode: r.class.code,
    teacherName: r.teacher.name,
  }));
}

// Role-aware log loading:
//   STUDENT  sees only the classes they are enrolled in,
//   TEACHER  sees only the classes they teach,
//   ADMIN    sees everything.
// An optional classId narrows the result, and it is rejected when the caller
// has no access to that class.
export async function loadClassLogs(user: SessionUser, classId?: string): Promise<LogRowPdf[]> {
  if (user.role === "STUDENT") {
    const rows = await db.enrollment.findMany({ where: { studentId: user.id }, select: { classId: true } });
    const ids = rows.map((r) => r.classId);
    if (classId) return ids.includes(classId) ? fetchLogs(classId) : [];
    return ids.length ? fetchLogs({ in: ids }) : [];
  }
  if (user.role === "TEACHER") {
    const rows = await db.class.findMany({ where: { teacherId: user.id }, select: { id: true } });
    const ids = rows.map((r) => r.id);
    if (classId) return ids.includes(classId) ? fetchLogs(classId) : [];
    return ids.length ? fetchLogs({ in: ids }) : [];
  }
  return fetchLogs(classId);
}

export interface LogPdfPayload {
  buffer: Buffer;
  filename: string;
}

export async function buildClassLogPdf(user: SessionUser, classId?: string): Promise<LogPdfPayload | null> {
  const logs = await loadClassLogs(user, classId);
  if (logs.length === 0) return null;

  // group by class, keeping first-seen order; rows inside stay chronological
  const map = new Map<string, { name: string; code: string; rows: LogRowPdf[] }>();
  for (const l of logs) {
    let g = map.get(l.classCode);
    if (!g) {
      g = { name: l.className, code: l.classCode, rows: [] };
      map.set(l.classCode, g);
    }
    g.rows.push(l);
  }
  const groups = [...map.values()];
  const scope = groups.length === 1 ? `${groups[0].name} (${groups[0].code})` : `${groups.length} classes`;

  // SPECIAL RULE: when the log touches a private class (nothing to do with
  // PCLICK, Inc.), the whole document is presented under Mr. Ahmed Ali's own
  // name only - the center line and the footer drop the company name.
  const privateScope = scopeTouchesPrivateClass(groups.map((g) => g.code));
  const centerLine = privateScope ? "Mr. Ahmed Ali" : "ESL Center at PCLICK, Inc.";
  const footerLine = privateScope
    ? "Shining Steps Fluency Ladder - Mr. Ahmed Ali"
    : "Shining Steps Fluency Ladder - ESL Center at PCLICK, Inc.";

  const doc = new PDFDocument({
    size: "A4",
    bufferPages: true,
    margins: { top: 180, bottom: 84, left: 40, right: 40 },
    info: { Title: `Shining Steps Class Log - ${scope}`, Author: "Shining Steps" },
  });
  // Pass font BYTES, never paths: the bundled browser build of fontkit cannot read files from disk.
  const fontBytes = (name: string) => fs.readFileSync(fontPath(name));
  doc.registerFont("N400", fontBytes("Nunito-400.ttf"));
  doc.registerFont("N600", fontBytes("Nunito-600.ttf"));
  doc.registerFont("N700", fontBytes("Nunito-700.ttf"));
  doc.registerFont("N800", fontBytes("Nunito-800.ttf"));
  doc.registerFont("B800", fontBytes("Baloo2-800.ttf"));

  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<void>((res) => doc.on("end", () => res()));

  // ---------- cover band ----------
  doc.rect(0, 0, PAGE_W, 118).fill(TEAL);
  doc.save();
  doc.translate(30, 14).scale(0.86);
  doc.path(STAR_PATH).fill(AMBER);
  doc.restore();
  doc.font("B800").fontSize(25).fillColor("#FFFFFF").text("Shining Steps", 106, 24);
  doc.font("N800").fontSize(10).fillColor("#FFF3D6").text("C L A S S   L O G", 107, 60);
  doc.font("N700").fontSize(9).fillColor("#CFE8E3").text("What was taught, session by session", 107, 78);
  doc.font("N700").fontSize(10).fillColor("#FFF3D6").text(`Issued ${fmtDate(new Date())}`, PAGE_W - 190, 24, { width: 150, align: "right" });
  doc.font("N600").fontSize(8).fillColor("#CFE8E3").text(centerLine, PAGE_W - 190, 44, { width: 150, align: "right" });
  doc.font("N600").fontSize(8).fillColor("#CFE8E3").text("Panglao, Bohol, Philippines", PAGE_W - 190, 56, { width: 150, align: "right" });

  // ---------- who and what ----------
  doc.font("N600").fontSize(9).fillColor(SOFT).text("Prepared for the records of Mr. Ahmed Ali and his students", 40, 132, { width: 240 });
  const sessions = logs.length;
  doc.font("N800").fontSize(9).fillColor(TEAL).text(
    `${groups.length} class${groups.length === 1 ? "" : "es"} - ${sessions} session${sessions === 1 ? "" : "s"} recorded`,
    PAGE_W - 40 - 270, 132, { width: 270, align: "right" }
  );

  // ---------- entries ----------
  for (const g of groups) {
    if (doc.y > doc.page.maxY() - 190) doc.addPage();
    doc.font("B800").fontSize(17).fillColor(INK).text(g.name, { width: PAGE_W - 80 });
    const first = g.rows[0]?.logDate || "";
    const last = g.rows[g.rows.length - 1]?.logDate || "";
    const span = g.rows.length > 1 ? `${prettyLogDate(first)} to ${prettyLogDate(last)}` : prettyLogDate(first);
    doc.font("N800").fontSize(8.5).fillColor(VIOLET).text(
      `${g.code} - ${g.rows.length} session${g.rows.length === 1 ? "" : "s"} - ${span}`,
      { width: PAGE_W - 80 }
    );
    doc.y += 4;

    for (const row of g.rows) {
      if (doc.y > doc.page.maxY() - 150) doc.addPage();
      const pill = `${prettyLogDate(row.logDate)}  -  with ${respectfulName(row.teacherName)}`;
      doc.font("N800").fontSize(8.5);
      const pw = doc.widthOfString(pill) + 20;
      const py = doc.y;
      doc.roundedRect(40, py, pw, 20, 10).fillAndStroke("#F6F2FA", VIOLET);
      doc.fillColor(VIOLET).text(pill, 50, py + 5.5, { lineBreak: false });
      doc.x = 40;
      doc.y = py + 28;
      for (const para of row.content.split(/\n+/).map((s) => s.trim()).filter(Boolean)) {
        // Justified, like a professionally typeset record. pdfkit justifies by
        // stretching the spaces between words only - it never hyphenates or
        // divides a word across lines, so nothing is ever cut in half.
        doc.font("N600").fontSize(10.5).fillColor(INK).text(para, { width: PAGE_W - 80, lineGap: 2.5, align: "justify" });
      }
      doc.y += 8;
      doc.moveTo(40, doc.y).lineTo(PAGE_W - 40, doc.y).lineWidth(0.8).strokeColor(LINE).stroke();
      doc.y += 16;
    }
  }

  // ---------- headers and footers on every page ----------
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    // The stamps live inside the margin zones. Lift the margins for the
    // moment, or pdfkit treats the footer text as overflowing content and
    // silently adds a blank page.
    const keepTop = doc.page.margins.top;
    const keepBottom = doc.page.margins.bottom;
    doc.page.margins.top = 0;
    doc.page.margins.bottom = 0;
    if (i > range.start) {
      doc.rect(0, 0, PAGE_W, 40).fill(TEAL);
      doc.font("N800").fontSize(9).fillColor("#FFF3D6").text("SHINING STEPS - CLASS LOG", 40, 15, { lineBreak: false });
      doc.font("N700").fontSize(8.5).fillColor("#CFE8E3").text(scope, PAGE_W - 40 - 240, 16, { width: 240, align: "right", lineBreak: false });
    }
    doc.moveTo(40, PAGE_H - 56).lineTo(PAGE_W - 40, PAGE_H - 56).lineWidth(1).strokeColor(LINE).stroke();
    doc.font("N600").fontSize(8).fillColor(SOFT).text(footerLine, 40, PAGE_H - 48, { lineBreak: false });
    doc.font("N800").fontSize(8).fillColor(TEAL).text(`Page ${i - range.start + 1} of ${range.count}`, PAGE_W - 40 - 90, PAGE_H - 48, { width: 90, align: "right", lineBreak: false });
    doc.page.margins.top = keepTop;
    doc.page.margins.bottom = keepBottom;
  }

  doc.end();
  await done;

  const buffer = Buffer.concat(chunks);
  const suffix = groups.length === 1 ? `_${groups[0].code}` : "";
  return { buffer, filename: `Shining_Steps_Class_Log${suffix}.pdf` };
}
