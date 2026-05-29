import fs from "node:fs/promises";
import { SpreadsheetFile, Workbook } from "@oai/artifact-tool";

const outputDir = "D:/my/_workspace/outputs";
await fs.mkdir(outputDir, { recursive: true });

const files = {
  collector: "D:/my/_workspace/01_collector_instructions.md",
  mapper: "D:/my/_workspace/03_mapper_tasks_mapped.md",
  tracker: "D:/my/_workspace/04_tracker_progress.md",
  validator: "D:/my/_workspace/05_validator_report.md",
  briefer: "D:/my/_workspace/06_briefer_final.md",
};

const text = {};
for (const [k, p] of Object.entries(files)) text[k] = await fs.readFile(p, "utf8");

function section(src, title) {
  const start = src.indexOf(`## ${title}`);
  if (start < 0) return "";
  const next = src.indexOf("\n## ", start + 4);
  return src.slice(start, next < 0 ? src.length : next);
}

function parseTable(src) {
  return src
    .split(/\r?\n/)
    .filter((line) => /^\|.*\|$/.test(line.trim()))
    .filter((line) => !/^\|\s*-+/.test(line.trim()))
    .map((line) => line.trim().slice(1, -1).split("|").map((c) => c.trim()))
    .filter((row) => row.length > 1);
}

function tableObjects(src) {
  const rows = parseTable(src);
  if (rows.length < 2) return [];
  const headers = rows[0];
  return rows.slice(1).map((row) => Object.fromEntries(headers.map((h, i) => [h, row[i] ?? ""])));
}

function clean(value) {
  return String(value ?? "")
    .replace(/\*\*/g, "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stripCheck(value) {
  const v = clean(value);
  return v.includes("[확인필요]") || v.includes("미정") ? "" : v.replace(/\(추정\)/g, "");
}

function statusToStage(status) {
  if (status.includes("완료")) return "Done";
  if (status.includes("진행")) return "Executing";
  if (status.includes("미시작")) return "Planning";
  return "Needs Clarification";
}

function riskText(risk) {
  if (risk.includes("🔴")) return "High";
  if (risk.includes("🟡")) return "Medium";
  if (risk.includes("🟢")) return "Low";
  return risk || "Unknown";
}

function involvement(row) {
  const report = clean(row["직원보고 요약"]);
  const status = clean(row["상태"]);
  if (report.includes("보고없음") || status.includes("미시작")) return 0;
  if (report.includes("직접 보고는 없음") || report.includes("완료 기준 미확인")) return 1;
  if (report.includes("전체 Task 완료율") || report.includes("추정")) return 2;
  return 3;
}

function nextAction(id, task, missing, report) {
  if (id === "T001" || id === "T002") return "GIS 측 협조자, 협의 목표일, 다음 협의 범위 확정";
  if (id === "T018") return "정비 담당자와 완료일 지정";
  if (id === "T003" || id === "T004") return "남은 화면 수, 우선순위, 완료 기준 확정";
  if (id === "T005") return "체크리스트 항목 수와 적용 사업 범위 확정";
  if (id === "T006") return "매출 인정 기준과 상반기 마감일 승인";
  if (id === "T010" || id === "T011") return "특허별 출원 목표일 확정";
  if (missing.includes("KPI")) return "측정 가능한 KPI와 마감일 확정";
  if (report.includes("보고없음")) return "담당자에게 진행 보고 요청";
  return "다음 산출물과 검토 기준 확인";
}

function strategicFit(task) {
  if (/로봇|AISC|AI 에이전트|특허|IP|GIS|조리|메뉴|매출/.test(task)) return 25;
  if (/정부지원|체크리스트|산학/.test(task)) return 20;
  return 15;
}

function urgency(row) {
  const id = row.ID;
  if (["T001", "T002", "T018"].includes(id)) return 20;
  if (row["마감일"] && !row["마감일"].includes("확인필요")) return 14;
  return 12;
}

function riskScore(row) {
  const risk = riskText(row["리스크"]);
  if (risk === "High") return 20;
  if (risk === "Medium") return 12;
  return 5;
}

function ceoNeed(row, missing) {
  if (["T001", "T002", "T018"].includes(row.ID)) return 15;
  if (missing.includes("마감일") || missing.includes("담당자")) return 12;
  if (missing.includes("KPI")) return 8;
  return 5;
}

function confidence(row) {
  const evidence = `${row["직원보고 요약"] ?? ""} ${row["근거"] ?? ""}`;
  if (evidence.includes("보고없음")) return 4;
  if (evidence.includes("직접 보고는 없음") || evidence.includes("원문")) return 5;
  if (evidence.length > 40) return 8;
  return 6;
}

const mapped = tableObjects(section(text.mapper, "업무 매핑 테이블")).map((r) =>
  Object.fromEntries(Object.entries(r).map(([k, v]) => [k, clean(v)])),
);
const tracked = Object.fromEntries(
  tableObjects(section(text.tracker, "업무 진행 현황 테이블")).map((r) => [clean(r.ID), r]),
);
const peopleRows = tableObjects(section(text.tracker, "담당자별 현황")).map((r) =>
  Object.fromEntries(Object.entries(r).map(([k, v]) => [k, clean(v)])),
);
const issues = tableObjects(section(text.validator, "발견된 결함")).map((r) =>
  Object.fromEntries(Object.entries(r).map(([k, v]) => [k, clean(v)])),
);

const workRows = mapped.map((m) => {
  const t = tracked[m.ID] ?? {};
  const report = clean(t["직원보고 요약"]);
  const inv = involvement(t);
  const missing = clean(m["확인필요 사항"]);
  const risk = riskText(t["리스크"]);
  return {
    id: m.ID,
    task: m["업무명"],
    aiUnderstanding: `대표 지시를 실행 가능한 업무로 해석: ${m["업무명"]}`,
    humanUnderstanding: report.includes("보고없음") ? "Unconfirmed" : report.includes("직접 보고는 없음") ? "Partial" : "Evidence Present",
    owner: m["담당자"],
    due: stripCheck(m["마감일"]),
    stage: statusToStage(m["상태"]),
    aiUseMode: "Unknown - 확인 필요",
    evidence: report,
    involvement: inv,
    nextAction: nextAction(m.ID, m["업무명"], missing, report),
    priority: ["T001", "T002", "T018"].includes(m.ID) ? "High" : m.ID === "T006" ? "High" : "Medium",
    risk,
    blocker: missing || (report.includes("보고없음") ? "보고 없음" : ""),
    hitl: missing || risk === "High" || inv <= 1 ? "Yes" : "Review",
    source: m["근거"],
    kpi: m.KPI,
  };
});

const recommendations = workRows
  .map((r) => {
    const sf = strategicFit(r.task);
    const ug = urgency({ ID: r.id, 마감일: r.due });
    const rs = riskScore({ 리스크: r.risk === "High" ? "🔴" : r.risk === "Medium" ? "🟡" : "🟢" });
    const cn = ceoNeed({ ID: r.id }, r.blocker);
    const lhi = Math.max(0, 10 - r.involvement * 2);
    const sc = confidence({ "직원보고 요약": r.evidence, 근거: r.source });
    const ev = sc;
    return {
      type: "Work",
      title: r.task,
      sf,
      ug,
      rs,
      cn,
      lhi,
      sc,
      ev,
      total: sf + ug + rs + cn + lhi + sc + ev,
      reason: `${r.risk} risk / 개입도 ${r.involvement} / ${r.blocker || "진행 근거 있음"}`,
      next: r.nextAction,
      hitl: r.hitl,
    };
  })
  .sort((a, b) => b.total - a.total)
  .map((r, i) => ({ rank: i + 1, ...r }));

const decisionRows = [
  ["D-001", "T001/T002 GIS 협의 목표 마감일과 GIS 측 협조자 확정", "T001,T002", "CEO", "A: 심재준 팀장에게 협의안 초안 마감일 지정 / B: GIS 담당자 확인 후 재배정", "Open", "확인 필요", ""],
  ["D-002", "T018 담당자/마감일 누락 77건 정비 담당자 지정", "T018", "CEO", "A: 운영 담당자 지정 후 일괄 정비 / B: 각 담당자가 본인 업무 마감일 입력", "Open", "확인 필요", ""],
  ["D-003", "마감일 일괄 확정 방식 결정", "ALL", "CEO", "A: 담당자별 입력 / B: 대표 검토 회의에서 일괄 확정", "Open", "확인 필요", ""],
  ["D-004", "화면설계서 완료 기준 확정", "T003,T004", "CEO/양은혜 책임", "A: 남은 화면 수 / B: 기능 단위 / C: MVP 범위 우선", "Open", "이번 주", ""],
  ["D-005", "KR 업무 KPI 정량화 방식 결정", "T007~T017", "CEO", "A: 산출물 개수·일자 기준 / B: 담당자별 KR 회의 확정", "Open", "이번 주", ""],
];

const wb = Workbook.create();
const colors = { navy: "#1F3A5F", teal: "#0F766E", header: "#E8EEF6", soft: "#F7FAFC", ink: "#111827", muted: "#6B7280" };

function val(v) {
  if (typeof v === "number") return v;
  return clean(v);
}

function styleTitle(sheet, title, subtitle) {
  sheet.showGridLines = false;
  sheet.getRange("A1:H1").merge();
  sheet.getRange("A1").values = [[title]];
  sheet.getRange("A1").format = { fill: colors.navy, font: { bold: true, color: "#FFFFFF", size: 18 }, verticalAlignment: "middle" };
  sheet.getRange("A1").format.rowHeightPx = 42;
  sheet.getRange("A2:H2").merge();
  sheet.getRange("A2").values = [[subtitle]];
  sheet.getRange("A2").format = { fill: colors.soft, font: { color: colors.muted }, wrapText: true };
}

function table(sheet, startRow, headers, rows, name) {
  const data = [headers, ...rows.map((r) => r.map(val))];
  const range = sheet.getRangeByIndexes(startRow, 0, data.length, headers.length);
  range.values = data;
  sheet.getRangeByIndexes(startRow, 0, 1, headers.length).format = { fill: colors.header, font: { bold: true, color: colors.ink }, horizontalAlignment: "center", wrapText: true };
  range.format.wrapText = true;
  range.format.verticalAlignment = "top";
  sheet.tables.add(range.address, true, name);
  sheet.freezePanes.freezeRows(startRow + 1);
}

function widths(sheet, arr) {
  arr.forEach((w, i) => (sheet.getRangeByIndexes(0, i, 1, 1).format.columnWidthPx = w));
}

const dash = wb.worksheets.add("CEO_Dashboard");
styleTitle(dash, "CEO/CVO Operating Harness - Live", "기존 회사 데이터를 새 운영 구조에 이관한 첫 Live 버전");
widths(dash, [160, 120, 180, 160, 120, 220, 180, 220]);
dash.getRange("A4:H10").values = [
  ["Metric", "Value", "Meaning", "Metric", "Value", "Meaning", "Gate", "Status"],
  ["전체 업무", workRows.length, "등록된 업무", "오늘 Top 추천", recommendations[0]?.title ?? "", "최고 추천점수 항목", "HITL 필요", decisionRows.length],
  ["고위험 업무", workRows.filter((r) => r.risk === "High").length, "Risk=High", "AI/실무 개입도 경고", workRows.filter((r) => r.involvement <= 1).length, "개입도 0~1", "마감일 미정", workRows.filter((r) => !r.due).length],
  ["진행중", workRows.filter((r) => r.stage === "Executing").length, "현재 실행 단계", "미시작/계획", workRows.filter((r) => r.stage === "Planning").length, "실행 전 단계", "담당자 미정", workRows.filter((r) => r.owner.includes("확인필요")).length],
  ["정합성 점수", "72/100", "검증 에이전트 기준", "직접 보고 부족", issues.length, "검증 결함", "최종 책임", "사람"],
  ["핵심 병목", "마감일 누락", "18건 중 17건", "다음 행동", "담당자별 마감일 수집", "운영 체계 회복", "Audit Trail", "기록"],
  ["오늘 결정", "GIS/T018/KPI", "대표 판단 필요", "로봇 뉴스", "미수집", "8시 자동 브리핑에서 보강", "자동화", "활성"],
];
dash.getRange("A12:F12").merge();
dash.getRange("A12").values = [["오늘 대표가 먼저 볼 Top 5"]];
dash.getRange("A12").format = { fill: colors.teal, font: { bold: true, color: "#FFFFFF" } };
table(
  dash,
  12,
  ["Rank", "Type", "Title", "Score", "Reason", "Next Action"],
  recommendations.slice(0, 5).map((r) => [r.rank, r.type, r.title, r.total, r.reason, r.next]),
  "DashboardTop5",
);

const inbox = wb.worksheets.add("CEO_Inbox");
styleTitle(inbox, "CEO Inbox - Live", "대표 지시와 대표 확인 후보 원본");
widths(inbox, [90, 110, 150, 140, 150, 420, 180, 110, 110, 150, 220]);
table(
  inbox,
  3,
  ["Inbox ID", "Date", "Channel", "From", "To/Owner", "Original Text", "Source Link", "Type", "Urgency", "CEO Role", "Notes"],
  workRows.map((r) => [`IN-${r.id}`, "2026-05-23", "Google Sheets/_workspace", "대표/시스템", r.owner, r.source || r.task, r.id, "Instruction", r.priority, r.hitl === "Yes" ? "Decision/Approval" : "Monitor", r.blocker]),
  "CEOInboxLive",
);

const process = wb.worksheets.add("Work_Process");
styleTitle(process, "Work Process - Live", "업무 결과보다 진행과정, 이해도, 개입도, AI 위임 상태를 추적");
widths(process, [80, 280, 260, 150, 140, 110, 130, 150, 360, 95, 260, 100, 100, 260, 90, 280]);
table(
  process,
  3,
  ["Task ID", "Task", "AI Understanding", "Human Understanding", "Owner", "Due Date", "Stage", "AI Use Mode", "Human Evidence", "Involvement", "Next Action", "Priority", "Risk", "Blocker", "HITL", "Source"],
  workRows.map((r) => [r.id, r.task, r.aiUnderstanding, r.humanUnderstanding, r.owner, r.due, r.stage, r.aiUseMode, r.evidence, r.involvement, r.nextAction, r.priority, r.risk, r.blocker, r.hitl, r.source]),
  "WorkProcessLive",
);

const rec = wb.worksheets.add("Recommendations");
styleTitle(rec, "Recommendations - Live", "수업 추천 시스템 구조 적용: 의도 파악 -> 랭킹 -> 실행 연결");
widths(rec, [70, 110, 300, 90, 90, 80, 90, 120, 120, 110, 80, 280, 260, 80]);
table(
  rec,
  3,
  ["Rank", "Type", "Title", "Strategic Fit", "Urgency", "Risk", "CEO Need", "Low Human Involvement", "Source Confidence", "Evidence Score", "Total", "Reason", "Next Action", "HITL"],
  recommendations.map((r) => [r.rank, r.type, r.title, r.sf, r.ug, r.rs, r.cn, r.lhi, r.sc, r.ev, r.total, r.reason, r.next, r.hitl]),
  "RecommendationsLive",
);

const people = wb.worksheets.add("People_Load");
styleTitle(people, "People Load - Live", "담당자별 업무량, 병목, 리스크");
widths(people, [150, 90, 90, 90, 90, 110, 160, 280]);
table(
  people,
  3,
  ["Person", "Total Tasks", "In Progress", "Delayed", "Done", "Not Started", "Risk", "Bottleneck / CEO Action"],
  peopleRows.map((r) => [r["담당자"], r["총업무"], r["진행중"], r["지연"], r["완료"], r["미시작"], r["리스크"], r["병목여부"]]),
  "PeopleLoadLive",
);

const decisions = wb.worksheets.add("CEO_Decisions");
styleTitle(decisions, "CEO Decisions - Live", "AI가 확정하지 않고 대표 또는 책임자가 승인해야 하는 항목");
widths(decisions, [100, 340, 130, 160, 420, 100, 130, 260]);
table(decisions, 3, ["Decision ID", "Decision", "Related ID", "Decision Owner", "Options", "Status", "Due Date", "Decision Log"], decisionRows, "CEODecisionsLive");

const briefing = wb.worksheets.add("Daily_Briefing");
styleTitle(briefing, "Daily Briefing - Live", "첫 이관 브리핑 기록");
widths(briefing, [110, 190, 520, 240, 220]);
table(
  briefing,
  3,
  ["Date", "Section", "Briefing", "Evidence", "Follow-up"],
  [
    ["2026-05-23", "오늘 대표가 먼저 볼 것", recommendations.slice(0, 3).map((r) => `${r.rank}. ${r.title}(${r.total})`).join(" / "), "Recommendations", "Top 5 검토"],
    ["2026-05-23", "핵심 리스크", "18건 중 17건 마감일 미확정, T018 담당자 없음, 직접 보고 근거 부족", "Validator", "담당자별 마감일 수집"],
    ["2026-05-23", "실무자 개입도", "중요 업무 중 보고없음 또는 직접 산출물 근거 부족 항목 존재", "Work_Process", "실무자별 산출물 링크 요청"],
  ],
  "DailyBriefingLive",
);

const news = wb.worksheets.add("Robot_News");
styleTitle(news, "Robot News - Live", "로봇 뉴스는 매일 8시 자동 브리핑에서 최신 기사로 보강");
widths(news, [110, 320, 160, 140, 100, 100, 360, 240]);
table(news, 3, ["Date", "News Title", "Source", "Category", "Strategic Fit", "Urgency", "Company Implication", "Recommended Action"], [["2026-05-23", "초기 이관 시점에는 뉴스 미수집", "자동 브리핑 예정", "Robot/AI/Food", "", "", "매일 8시 최신 뉴스에서 회사 시사점 도출", "자동화 브리핑 결과 반영"]], "RobotNewsLive");

const audit = wb.worksheets.add("Audit_Log");
styleTitle(audit, "Audit Log - Live", "판단 근거, 검증 결과, 사람 승인 이력");
widths(audit, [150, 160, 130, 260, 360, 180, 150]);
table(
  audit,
  3,
  ["Timestamp", "Agent", "Action", "Input Source", "Output/Decision", "Validation", "Human Approval"],
  [
    ["2026-05-23", "Collector/Mapper/Tracker", "Migrate", "_workspace 01~04", "18개 업무 이관", "완료", "Pending"],
    ["2026-05-23", "Validator", "Validate", "_workspace 05", "정합성 72/100, 결함 10건", "HITL 필요", "Pending"],
    ["2026-05-23", "Recommendation Ranker", "Rank", "Work_Process", "대표 Top 추천 생성", "점수 산정 완료", "Pending"],
    ["2026-05-23", "Human Involvement Auditor", "Audit", "Tracker reports", "개입도 0~3 초기 산정", "근거 부족 항목 존재", "Pending"],
  ],
  "AuditLogLive",
);

const scoring = wb.worksheets.add("Scoring_Model");
styleTitle(scoring, "Scoring Model", "추천 점수와 실무자 개입도 기준");
widths(scoring, [220, 120, 440, 220]);
table(
  scoring,
  3,
  ["Factor", "Max Score", "Definition", "Evidence"],
  [
    ["Strategic Fit", 25, "대표 전략 관심사와의 연관도", "로봇, 조리 자동화, AI 에이전트, 매출, 파트너십"],
    ["Urgency", 20, "오늘/이번 주 처리 필요성", "마감일, 일정, 이메일 요청"],
    ["Risk", 20, "지연, 담당자 부재, KPI 부재, 외부 의존", "검증 에이전트 결함"],
    ["CEO Need", 15, "대표만 결정할 수 있는 정도", "승인, 외부 협상, 예산, 범위"],
    ["Low Human Involvement", 10, "중요 업무에 실무자 개입이 부족한 정도", "개입도 0~1 경고"],
    ["Source Confidence", 10, "근거 출처의 신뢰도", "원문, 링크, 보고, 산출물"],
  ],
  "ScoringModelLive",
);

const errors = await wb.inspect({
  kind: "match",
  searchTerm: "#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A",
  options: { useRegex: true, maxResults: 100 },
  summary: "formula error scan",
});
console.log(errors.ndjson);

await wb.render({ sheetName: "CEO_Dashboard", range: "A1:H18", scale: 1, format: "png" });
const out = await SpreadsheetFile.exportXlsx(wb);
const outPath = `${outputDir}/ceo_cvo_operating_harness_v2_live.xlsx`;
await out.save(outPath);
console.log(outPath);
