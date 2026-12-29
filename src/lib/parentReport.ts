// Shining Steps one-page parent report, shared by three doors:
//   /api/admin/report/[studentId]   (the Sole Admin)
//   /api/teacher/report/[studentId] (the student's own teacher)
//   /api/student/report             (the student themselves)
// One page, visual, parent friendly: ladder, four pillars, result band,
// the exact book / unit / lesson to start from, and why owning that book
// matters. Confidentiality promise and signature sit in a tidy footer.

import { createRequire } from "module";
import fs from "fs";
import path from "path";
import { db } from "@/lib/db";
import { isPrivateClassCode, respectfulName } from "@/lib/names";
import { LEVEL_META } from "@/lib/questions/types";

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

export const ABOUT_URL = "https://www.phronesis-studio.com/en/about";

const INK = "#0B3B36";
const TEAL = "#15857A";
const CORAL = "#FF6A3B";
const AMBER = "#FFC53D";
const AMBER_DARK = "#E8A200";
const LINE = "#EAD9C9";
const SOFT = "#4A605C";
const CREAM = "#FFF9F0";
const VIOLET = "#6B4FA0";
const PAGE_W = 595.28;
const PAGE_H = 841.89;

const STAR_PATH = "M50 6 L60 36 L92 36 L66 55 L76 86 L50 67 L24 86 L34 55 L8 36 L40 36 Z";

const SKILL_LABEL: Record<string, string> = {
  reading: "Reading",
  listening: "Listening",
  writing: "Writing",
  speaking: "Speaking",
};
const SKILL_COLOR: Record<string, string> = {
  reading: TEAL,
  listening: AMBER_DARK,
  writing: CORAL,
  speaking: VIOLET,
};
const BAND_COLOR: Record<string, string> = {
  EXCELLENT: TEAL,
  VERY_GOOD: "#2B6CB0",
  GOOD: AMBER_DARK,
  REVISE: CORAL,
  REPEAT: "#C2410C",
};
// pdfkit cannot parse 8-digit alpha hex, so tinted fills use explicit colors
const BAND_SOFT: Record<string, string> = {
  EXCELLENT: "#E4F2EE",
  VERY_GOOD: "#E8F1FB",
  GOOD: "#FFF3D6",
  REVISE: "#FFEAE2",
  REPEAT: "#FBE9DC",
};
const SKILL_SOFT: Record<string, string> = {
  reading: "#E4F2EE",
  listening: "#FFF3D6",
  writing: "#FFEAE2",
  speaking: "#F6F2FA",
};

function fontPath(name: string) {
  // public/fonts holds WOFF2 variable fonts (despite the .ttf extension);
  // report/ holds the static TTF instances pdfkit embeds correctly.
  return path.join(process.cwd(), "public", "fonts", "report", name);
}

function fmtDate(d: Date | string | null | undefined) {
  if (!d) return "-";
  return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

export interface ReportPayload {
  buffer: Buffer;
  filename: string;
}

export async function buildParentReport(studentId: string): Promise<ReportPayload | null> {
  const student = await db.user.findUnique({
    where: { id: studentId },
    select: { id: true, name: true, email: true, role: true },
  });
  if (!student || student.role !== "STUDENT") return null;

  const attempt = await db.attempt.findFirst({
    where: { studentId: student.id, status: "COMPLETED" },
    orderBy: { finishedAt: "desc" },
  });
  const enrollment = await db.enrollment.findFirst({
    where: { studentId: student.id },
    include: { class: { include: { teacher: { select: { name: true } } } } },
  });
  const speaking = await db.speakingAssessment.findFirst({
    where: { studentId: student.id },
    orderBy: { createdAt: "desc" },
    include: { teacher: { select: { name: true } } },
  });
  const badgeCount = await db.badgeAward.count({ where: { userId: student.id } });
  const result = attempt?.resultJson ? JSON.parse(attempt.resultJson) : null;

  const firstName = student.name.split(" ")[0];
  const className = enrollment ? `${enrollment.class.name} (${enrollment.class.code})` : "Not placed in a class yet";
  const teacherName = enrollment?.class?.teacher?.name || null;

  // SPECIAL RULE: a student enrolled in a private class (nothing to do with
  // PCLICK, Inc.) gets a report presented under Mr. Ahmed Ali's own name
  // only - the header line and the signature drop the company name.
  const privateStudent = enrollment ? isPrivateClassCode(enrollment.class.code) : false;
  const centerLine = privateStudent ? "Mr. Ahmed Ali" : "ESL Center at PCLICK, Inc.";

  const doc = new PDFDocument({ size: "A4", margin: 0, info: { Title: `Shining Steps Parent Report - ${student.name}`, Author: "Shining Steps" } });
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

  // ---------- page background ----------
  doc.rect(0, 0, PAGE_W, PAGE_H).fill(CREAM);

  // Text height helper for the measured layout below.
  const measure = (text: string, font: string, size: number, width: number) => {
    if (!text) return 0;
    doc.font(font).fontSize(size);
    return doc.heightOfString(text, { width });
  };

  // ---------- header band ----------
  doc.rect(0, 0, PAGE_W, 112).fill(TEAL);
  doc.save();
  doc.translate(30, 14).scale(0.86);
  doc.path(STAR_PATH).fill(AMBER);
  doc.restore();
  doc.font("B800").fontSize(25).fillColor("#FFFFFF").text("Shining Steps", 106, 26);
  // Adult private students get the plain Progress Report title; the family
  // wording below switches with the same rule.
  doc.font("N800").fontSize(10).fillColor("#FFF3D6").text(privateStudent ? "P R O G R E S S   R E P O R T" : "P A R E N T   P R O G R E S S   R E P O R T", 107, 62);
  doc.font("N700").fontSize(9).fillColor("#CFE8E3").text("Digital Diagnostic Assessment Platform", 107, 80);
  const today = fmtDate(new Date());
  doc.font("N700").fontSize(10).fillColor("#FFF3D6").text(`Issued ${today}`, PAGE_W - 170, 30, { width: 140, align: "right" });
  doc.font("N600").fontSize(8).fillColor("#CFE8E3").text(centerLine, PAGE_W - 170, 48, { width: 140, align: "right" });
  doc.font("N600").fontSize(8).fillColor("#CFE8E3").text("Panglao, Bohol, Philippines", PAGE_W - 170, 60, { width: 140, align: "right" });

  // ---------- student strip ----------
  let y = 124;
  doc.font("B800").fontSize(21).fillColor(INK).text(student.name, 40, y);
  y = doc.y + 3;
  const strip = [
    { label: "Class", value: className },
    { label: "Teacher", value: teacherName ? respectfulName(teacherName) : "-" },
    ...(attempt?.finishedAt ? [{ label: "Assessed", value: fmtDate(attempt.finishedAt) }] : []),
  ];
  doc.font("N600").fontSize(8.5).fillColor(SOFT);
  const parts = strip.map((s) => `${s.label}: ${s.value}`).join("     |     ");
  doc.text(parts, 40, y, { width: PAGE_W - 80 });
  y = doc.y + 8;

  // thin divider
  doc.moveTo(40, y).lineTo(PAGE_W - 40, y).lineWidth(1).strokeColor(LINE).stroke();
  y += 12;

  if (!attempt || !result) {
    // graceful no-assessment page - the box is sized to its measured text
    const t1 = `${firstName} has not completed a placement assessment yet.`;
    const t2 = "Once the first full diagnostic is completed, this one-page report will show the ladder level, the four skill pillars, the result band, and the exact book, unit and lesson where lessons should begin.";
    const t3 = "Book the first assessment session with the class teacher.";
    const h1 = measure(t1, "B800", 16, PAGE_W - 128);
    const h2 = measure(t2, "N600", 10, PAGE_W - 128);
    const h3 = measure(t3, "N700", 9, PAGE_W - 128);
    const boxH = 30 + h1 + 12 + h2 + 14 + h3 + 26;
    doc.roundedRect(40, y + 30, PAGE_W - 80, boxH, 16).fillAndStroke("#FDF6EA", LINE);
    let ty = y + 30 + 30;
    doc.font("B800").fontSize(16).fillColor(INK).text(t1, 64, ty, { width: PAGE_W - 128 });
    ty += h1 + 12;
    doc.font("N600").fontSize(10).fillColor(SOFT).text(t2, 64, ty, { width: PAGE_W - 128, align: "justify" });
    ty += h2 + 14;
    doc.font("N700").fontSize(9).fillColor(SOFT).text(t3, 64, ty, { width: PAGE_W - 128 });
  } else {
    const overall = result.overallLevel ?? attempt.overallLevel ?? 0;
    const rounded = Math.round(overall);
    const fluency = result.fluencyPct ?? attempt.fluencyPct ?? 0;
    const band = result.band || { code: attempt.bandCode || "GOOD", label: "", message: "" };
    const su = result.startUnit || null;
    const meta = LEVEL_META[Math.min(8, Math.max(0, rounded))];
    const bookName = meta?.name || "";
    const bookTitle = meta?.bookTitle || "";

    // ---------- measure everything first, then draw ----------
    // Every box below is sized from the real measured height of its text, so
    // a sentence can never overflow its container or be hidden by the box
    // drawn after it. When the measured content would reach the footer, the
    // layout tightens gently instead of clipping anything.
    const metaText = meta ? `${meta.name} (${meta.bookTitle}) - CEFR ${meta.cefr}` : "";
    const metaH = measure(metaText, "N700", 9, PAGE_W - 80);

    const bandMsg = band.message || "";
    const msgH = measure(bandMsg, "N600", 9.5, PAGE_W - 112);

    const bookLine = su
      ? `Book: ${LEVEL_META[Math.min(8, Math.max(0, su.level))] ? `${LEVEL_META[Math.min(8, Math.max(0, su.level))].name} (${LEVEL_META[Math.min(8, Math.max(0, su.level))].bookTitle})` : `Level ${su.level}`}`
      : `Book: ${bookName} (${bookTitle})`;
    const hBook = measure(bookLine, "B800", 13, PAGE_W - 112);
    const unitLine = su ? `Unit ${su.unit}: ${su.unitTitle}` : "Start from the beginning of this level with the class teacher.";
    const hUnit = measure(unitLine, "N700", 10, PAGE_W - 112);
    const lessonLine = su ? `Start from Lesson ${su.lesson}: ${su.lessonTitle}` : "";
    const hLesson = lessonLine ? measure(lessonLine, "N700", 10, PAGE_W - 112) : 0;
    const WHY = privateStudent
      ? "Why this book matters: the Shining Steps books are the ladder itself. Each level continues the one before it and trains all four pillars step by step. With the exact book at home, you practise the very lessons taught in your sessions, close the gaps this report names, and keep climbing between classes."
      : "Why this book matters: the Shining Steps books are the ladder itself. Each level continues the one before it and trains all four pillars step by step. With the exact book at home, your child practises the very lessons taught at the center, closes the gaps this report names, and keeps climbing between sessions.";
    const hWhy = measure(WHY, "N600", 8.5, PAGE_W - 112);
    const perQ: { lesson: number; lessonTitle: string; skill: string; level: number; unit: number; correct: boolean }[] = result.perQuestion || [];
    const targetLevel = su ? su.level : rounded;
    const wrong = perQ.filter((q) => !q.correct && q.level === targetLevel);
    const seen = new Set<string>();
    const revise: string[] = [];
    for (const q of wrong) {
      const key = `U${q.unit}-L${q.lesson}`;
      if (seen.has(key)) continue;
      seen.add(key);
      revise.push(`Lesson ${q.lesson}: ${q.lessonTitle} (${SKILL_LABEL[q.skill] || q.skill})`);
      if (revise.length >= 3) break;
    }
    const reviseLine = revise.length > 0 ? `Lessons to revise first: ${revise.join(" | ")}` : "";
    const hRev = reviseLine ? measure(reviseLine, "N700", 8, PAGE_W - 112) : 0;

    const skills: { skill: string; accuracy: number; continuous: number; source: string; assessedBy?: string; strongTopic?: string; weakTopic?: string }[] = result.skills || [];
    const strong = skills.map((s) => s.strongTopic).find(Boolean);
    const weak = skills.map((s) => s.weakTopic).find(Boolean);
    const strongBits: string[] = [];
    if (strong) strongBits.push(`Strength seen in the placement: ${strong}`);
    if (weak) strongBits.push(`Focus for the next weeks: ${weak}`);
    const strongText = strongBits.length ? strongBits.join(". ") + (strongBits.length === 1 ? "." : "") : "";
    const strongH = strongText ? measure(strongText, "N700", 8.5, PAGE_W - 80) : 0;

    let noteText = "";
    let noteH = 0;
    if (speaking && speaking.notes) {
      noteText = speaking.notes.length > 240 ? `${speaking.notes.slice(0, 237)}...` : speaking.notes;
      noteH = measure(noteText, "N600", 7, PAGE_W - 250);
    }

    // Box sizing as functions of the current squeeze level. Every box is
    // sized to its measured text; only the breathing paddings ever shrink.
    interface Squeeze {
      rungH: number; rowH: number; gapB: number; gapS: number; gapK: number; gapStr: number;
      speakPad: number; bandPad: number; startPad: number; whyPad: number; unitPad: number;
      labelGap: number; topPad: number;
    }
    const bandHOf = (p: Squeeze) => Math.max(46, 20 + msgH + p.bandPad);
    const startHOf = (p: Squeeze) =>
      p.topPad + 11 + p.labelGap + hBook + p.unitPad + hUnit + (lessonLine ? 2 + hLesson : 0)
      + p.whyPad + hWhy + (reviseLine ? 6 + hRev : 0) + p.startPad;
    const speakHOf = (p: Squeeze) => (noteText ? Math.max(58, 42 + noteH + p.speakPad) : 58);

    // Fit the one page: squeeze continuously by exactly the overflow amount,
    // so the content ends just above the footer instead of colliding with it.
    const FOOTER_TOP = PAGE_H - 96 - 6;
    const est = (p: Squeeze) => {
      const ltY = y + 2;
      const base = ltY + 12 + 10 * p.rungH;
      let yy = base + 12 + metaH + 6;
      yy += bandHOf(p) + p.gapB;
      yy += startHOf(p) + p.gapS;
      yy += 14 + skills.length * p.rowH + 2;
      if (strongText) yy += strongH + p.gapStr;
      if (speaking) yy += speakHOf(p) + p.gapK;
      return yy;
    };
    const BASE: Squeeze = { rungH: 12, rowH: 23, gapB: 10, gapS: 12, gapK: 8, gapStr: 6, speakPad: 8, bandPad: 10, startPad: 12, whyPad: 10, unitPad: 8, labelGap: 4, topPad: 8 };
    const GIVE = 79; // total points the squeeze can reclaim at t = 1
    const t = Math.max(0, Math.min(1, (est(BASE) - FOOTER_TOP) / GIVE));
    const P: Squeeze = {
      rungH: 12 - 2 * t, rowH: 23 - 4 * t, gapB: 10 - 5 * t, gapS: 12 - 7 * t, gapK: 8 - 4 * t,
      gapStr: 6 - 4 * t, speakPad: 8 - 4 * t, bandPad: 10 - 4 * t, startPad: 12 - 4 * t,
      whyPad: 10 - 4 * t, unitPad: 8 - 3 * t, labelGap: 4 - 2 * t, topPad: 8 - 2 * t,
    };

    // ---------- ladder (left) ----------
    const ladderTitleY = y + 2;
    doc.font("N800").fontSize(9).fillColor(SOFT).text(`THE FLUENCY LADDER - WHERE ${firstName.toUpperCase()} STANDS`, 40, ladderTitleY);
    const rungH = P.rungH;
    const ladderBase = ladderTitleY + 12 + 10 * rungH;
    const rungW = 168;
    const advance = 11.5;
    for (let i = 0; i <= 10; i++) {
      const ry = ladderBase - i * rungH;
      const rx = 66 + i * advance;
      const reached = i <= rounded;
      const isCur = i === rounded;
      doc.roundedRect(rx, ry, rungW, 9, 4.5)
        .fill(reached ? (isCur ? AMBER : TEAL) : "#EFE3D3");
      if (isCur) {
        doc.circle(rx + rungW + 9, ry + 4.5, 5).fill(CORAL);
        doc.font("N800").fontSize(8.5).fillColor(CORAL).text("is here", rx + rungW + 16, ry + 0.5);
      }
      doc.font("N800").fontSize(8).fillColor(reached ? INK : "#B9A98F").text(`L${i}`, 46, ry + 0.5, { width: 16, align: "right" });
    }
    // Full width and measured: the CEFR line can never be wrapped into the
    // band box below it again.
    doc.font("N700").fontSize(9).fillColor(SOFT).text(metaText, 40, ladderBase + 12, { width: PAGE_W - 80 });

    // ---------- level card (right) ----------
    const rx0 = 356;
    doc.roundedRect(rx0, ladderTitleY - 8, PAGE_W - 40 - rx0, 116, 14).fillAndStroke("#FFFFFF", LINE);
    doc.font("B800").fontSize(30).fillColor(TEAL).text(`L${overall}`, rx0 + 18, ladderTitleY);
    doc.font("N700").fontSize(8.5).fillColor(SOFT).text(`fluency ${fluency}%`, rx0 + 18, ladderTitleY + 44, { width: 120 });
    doc.roundedRect(rx0 + 18, ladderTitleY + 58, 150, 8, 4).fill("#EFE3D3");
    doc.roundedRect(rx0 + 18, ladderTitleY + 58, Math.max(6, (150 * Math.min(100, fluency)) / 100), 8, 4).fill(TEAL);
    doc.font("N700").fontSize(8.5).fillColor(SOFT).text(
      `${attempt.correctCount}/${attempt.totalCount} correct - ${attempt.xpEarned} XP - ${badgeCount} badge${badgeCount === 1 ? "" : "s"}`,
      rx0 + 18, ladderTitleY + 72, { width: 170 }
    );

    y = ladderBase + 12 + metaH + 6;

    // ---------- band box (sized to its message) ----------
    const bandH = bandHOf(P);
    const bc = BAND_COLOR[band.code] || TEAL;
    doc.roundedRect(40, y, PAGE_W - 80, bandH, 12).fillAndStroke(BAND_SOFT[band.code] || "#E4F2EE", bc);
    doc.font("N800").fontSize(9).fillColor(bc).text(`RESULT BAND: ${(band.label || band.code).toUpperCase()}`, 56, y + 8);
    doc.font("N600").fontSize(9.5).fillColor(INK).text(bandMsg, 56, y + 20, { width: PAGE_W - 112, align: "justify" });
    y += bandH + P.gapB;

    // ---------- start here box (sized to its lines) ----------
    const startH = startHOf(P);
    doc.roundedRect(40, y, PAGE_W - 80, startH, 12).fillAndStroke("#FFF3D6", AMBER_DARK);
    let sy = y + P.topPad;
    doc.font("N800").fontSize(9).fillColor(AMBER_DARK).text("WHERE TO START THE BOOKS", 56, sy);
    sy += 11 + P.labelGap;
    doc.font("B800").fontSize(13).fillColor(INK).text(bookLine, 56, sy, { width: PAGE_W - 112 });
    sy += hBook + P.unitPad;
    doc.font("N700").fontSize(10).fillColor(INK).text(unitLine, 56, sy, { width: PAGE_W - 112 });
    if (lessonLine) {
      sy += hUnit + 2;
      doc.text(lessonLine, 56, sy, { width: PAGE_W - 112 });
      sy += hLesson;
    }
    sy += P.whyPad;
    doc.font("N600").fontSize(8.5).fillColor(SOFT).text(WHY, 56, sy, { width: PAGE_W - 112, align: "justify" });
    if (reviseLine) {
      sy += hWhy + 6;
      doc.font("N700").fontSize(8).fillColor(AMBER_DARK).text(reviseLine, 56, sy, { width: PAGE_W - 112 });
    }
    y += startH + P.gapS;

    // ---------- skill pillars ----------
    doc.font("N800").fontSize(9).fillColor(SOFT).text("THE FOUR SKILL PILLARS", 40, y);
    y += 14;
    for (const sk of skills) {
      const color = SKILL_COLOR[sk.skill] || TEAL;
      const pillH = Math.min(20, P.rowH);
      doc.roundedRect(40, y, 108, pillH, 8).fill(SKILL_SOFT[sk.skill] || "#E4F2EE");
      doc.font("N800").fontSize(9.5).fillColor(color).text(SKILL_LABEL[sk.skill] || sk.skill, 48, y + (pillH >= 20 ? 5 : 4));
      const isSpeakingLive = sk.skill === "speaking" && sk.source === "teacher";
      const pct = Math.round((sk.accuracy || 0) * 100);
      doc.roundedRect(158, y + (pillH >= 20 ? 5.5 : 4.5), 240, 9, 4.5).fill("#EFE3D3");
      doc.roundedRect(158, y + (pillH >= 20 ? 5.5 : 4.5), Math.max(6, (240 * Math.min(100, pct)) / 100), 9, 4.5).fill(color);
      doc.font("N800").fontSize(9.5).fillColor(INK).text(
        isSpeakingLive ? `L${sk.continuous} (live interview)` : `${pct}% - L${sk.continuous}`,
        406, y + (pillH >= 20 ? 4.5 : 3.5), { width: 150, align: "right" }
      );
      y += P.rowH;
    }
    y += 2;

    // strengths / focus line, measured and uncapped
    if (strongText) {
      doc.font("N700").fontSize(8.5).fillColor(SOFT).text(strongText, 40, y, { width: PAGE_W - 80, align: "justify" });
      y += strongH + P.gapStr;
    }

    // ---------- speaking interview (box grows with the notes) ----------
    if (speaking) {
      const boxTop = y;
      const speakH = speakHOf(P);
      doc.roundedRect(40, boxTop, PAGE_W - 80, speakH, 12).fillAndStroke("#F6F2FA", VIOLET);
      doc.font("N800").fontSize(8.5).fillColor(VIOLET).text(`LIVE SPEAKING INTERVIEW - WITH ${respectfulName(speaking.teacher.name).toUpperCase()}`, 56, boxTop + 6);
      const crits: [string, number][] = [
        ["Fluency", speaking.fluency],
        ["Pronunciation", speaking.pronunciation],
        ["Vocabulary", speaking.vocabulary],
        ["Grammar", speaking.grammarAccuracy],
        ["Comprehension", speaking.comprehension],
        ["Conversation", speaking.conversation],
      ];
      const cw = (PAGE_W - 130) / 6 - 8;
      crits.forEach(([label, val], i) => {
        const cx = 56 + i * (cw + 8);
        doc.font("N700").fontSize(7).fillColor(INK).text(label, cx, boxTop + 20, { width: cw });
        doc.font("N800").fontSize(9).fillColor(VIOLET).text(`${val}/4`, cx, boxTop + 29, { width: cw });
      });
      doc.font("N800").fontSize(10).fillColor(INK).text(`Speaking level L${speaking.level}`, 56, boxTop + 42, { width: 150 });
      if (noteText) {
        doc.font("N600").fontSize(7).fillColor(SOFT).text(noteText, 210, boxTop + 42, { width: PAGE_W - 250 });
      }
      y = boxTop + speakH + P.gapK;
    }
  }

  // ---------- footer (fixed at the bottom of the page) ----------
  const footerY = PAGE_H - 96;
  doc.moveTo(40, footerY).lineTo(PAGE_W - 40, footerY).lineWidth(1).strokeColor(LINE).stroke();

  doc.font("N600").fontSize(7.5).fillColor(SOFT).text(
    privateStudent
      ? "Prepared for the records of Mr. Ahmed Ali and his students by the Shining Steps Digital Diagnostic Assessment Platform. Reading this report together with your teacher is the best next step."
      : "Prepared for the family by the Shining Steps Digital Diagnostic Assessment Platform. Reading this report together with your child's teacher is the best next step.",
    40, footerY + 6, { width: PAGE_W - 80, align: "center" }
  );

  // confidentiality promise in its own pill
  const pillTop = doc.y + 6;
  const pillH = 34;
  doc.roundedRect(60, pillTop, PAGE_W - 120, pillH, 10).fillAndStroke("#F6F2FA", VIOLET);
  doc.font("N800").fontSize(7.5).fillColor(VIOLET).text("A PROMISE ON CONFIDENTIALITY", 76, pillTop + 5, { width: PAGE_W - 152, align: "center" });
  doc.font("N600").fontSize(7.5).fillColor(SOFT).text(
    "What students write about their classes is confidential. It is read only by the center admin, Mr. Ahmed Ali. Teachers never see it.",
    76, pillTop + 15, { width: PAGE_W - 152, align: "center" }
  );

  // signature line: three segments placed manually so nothing overlaps.
  // The name is a live link to the about page.
  const sigY = Math.min(pillTop + pillH + 8, PAGE_H - 20);
  const seg1 = "Shining Steps - Academic Partner: ";
  const seg2 = "Mr. Ahmed Ali";
  const seg3 = privateStudent
    ? " - Panglao, Bohol - ahmed@phronesis-studio.com"
    : " - ESL Center at PCLICK, Inc., Panglao, Bohol - ahmed@phronesis-studio.com";
  doc.font("N700").fontSize(7.5);
  const w1 = doc.widthOfString(seg1);
  doc.font("N800").fontSize(8);
  const w2 = doc.widthOfString(seg2);
  doc.font("N600").fontSize(7.5);
  const w3 = doc.widthOfString(seg3);
  let sx = (PAGE_W - (w1 + w2 + w3)) / 2;
  doc.font("N700").fontSize(7.5).fillColor(SOFT).text(seg1, sx, sigY, { lineBreak: false });
  sx += w1;
  doc.font("N800").fontSize(8).fillColor(TEAL).text(seg2, sx, sigY, { link: ABOUT_URL, underline: true, lineBreak: false });
  sx += w2;
  doc.font("N600").fontSize(7.5).fillColor(SOFT).text(seg3, sx, sigY, { lineBreak: false });

  doc.end();
  await done;

  const buffer = Buffer.concat(chunks);
  const safeName = student.name.replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "");
  return { buffer, filename: `Shining_Steps_Report_${safeName}.pdf` };
}

export function pdfResponse(payload: ReportPayload): Response {
  return new Response(new Uint8Array(payload.buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${payload.filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

export function pdfNotFound(): Response {
  return new Response(JSON.stringify({ ok: false, error: "Student not found" }), {
    status: 404,
    headers: { "Content-Type": "application/json" },
  });
}
