import fs from "node:fs/promises";
import { SpreadsheetFile, Workbook } from "@oai/artifact-tool";

const outputDir = "D:/my/_workspace/outputs";
await fs.mkdir(outputDir, { recursive: true });

const wb = Workbook.create();

const palette = {
  ink: "#111827",
  muted: "#6B7280",
  navy: "#1F3A5F",
  teal: "#0F766E",
  red: "#B91C1C",
  amber: "#B45309",
  green: "#047857",
  header: "#E8EEF6",
  soft: "#F7FAFC",
  line: "#CBD5E1",
};

function styleTitle(sheet, title, subtitle = "") {
  sheet.showGridLines = false;
  sheet.getRange("A1:H1").merge();
  sheet.getRange("A1").values = [[title]];
  sheet.getRange("A1").format = {
    fill: palette.navy,
    font: { bold: true, color: "#FFFFFF", size: 18 },
    horizontalAlignment: "left",
    verticalAlignment: "middle",
  };
  sheet.getRange("A1").format.rowHeightPx = 42;
  if (subtitle) {
    sheet.getRange("A2:H2").merge();
    sheet.getRange("A2").values = [[subtitle]];
    sheet.getRange("A2").format = {
      fill: palette.soft,
      font: { color: palette.muted, size: 10 },
      wrapText: true,
    };
    sheet.getRange("A2").format.rowHeightPx = 34;
  }
}

function writeTable(sheet, start, headers, rows, tableName) {
  const rowCount = Math.max(rows.length + 1, 2);
  const colCount = headers.length;
  const range = sheet.getRangeByIndexes(start.row, start.col, rowCount, colCount);
  const values = [headers, ...rows];
  while (values.length < rowCount) values.push(Array(colCount).fill(""));
  range.values = values;
  const header = sheet.getRangeByIndexes(start.row, start.col, 1, colCount);
  header.format = {
    fill: palette.header,
    font: { bold: true, color: palette.ink },
    wrapText: true,
    horizontalAlignment: "center",
    verticalAlignment: "middle",
  };
  range.format = { wrapText: true, verticalAlignment: "top" };
  sheet.tables.add(range.address, true, tableName);
  sheet.freezePanes.freezeRows(start.row + 1);
  return range;
}

function setWidths(sheet, widths) {
  widths.forEach((w, idx) => {
    sheet.getRangeByIndexes(0, idx, 1, 1).format.columnWidthPx = w;
  });
}

const dashboard = wb.worksheets.add("CEO_Dashboard");
styleTitle(
  dashboard,
  "CEO/CVO Operating Harness",
  "수업 개념 적용: 의도 파악, 추천 랭킹, 실행 연결, 검증 에이전트, HITL 게이트, 감사 추적"
);
setWidths(dashboard, [160, 120, 130, 130, 130, 150, 160, 180]);
dashboard.getRange("A4:H4").values = [["Metric", "Value", "Meaning", "Metric", "Value", "Meaning", "Gate", "Status"]];
dashboard.getRange("A4:H4").format = { fill: palette.header, font: { bold: true } };
dashboard.getRange("A5:H10").values = [
  ["전체 업무", "", "Work_Process 등록 업무", "오늘 Top 추천", "", "Recommendations 상위 항목", "HITL 필요", ""],
  ["고위험 업무", "", "Risk=High", "AI 과위임 경고", "", "개입도 0~1 중요 업무", "외부 발송", "사람 승인"],
  ["담당자 미정", "", "Owner 미정", "마감일 미정", "", "Due Date 공백", "일정 관련", "사람 확인"],
  ["평균 개입도", "", "0~5", "근거 부족", "", "Source Confidence 낮음", "뉴스 전략", "대표 판단"],
  ["오늘 결정", "", "CEO_Decisions 미결", "받은 요청", "", "CEO_Inbox 요청", "최종 책임", "사람"],
  ["로봇 뉴스", "", "Robot_News 등록", "브리핑 기록", "", "Daily_Briefing", "Audit Trail", "필수"],
];
dashboard.getRange("B5").formulas = [["=COUNTA(Work_Process!A2:A200)"]];
dashboard.getRange("B6").formulas = [["=COUNTIF(Work_Process!M2:M200,\"High\")"]];
dashboard.getRange("B7").formulas = [["=COUNTBLANK(Work_Process!E2:E200)"]];
dashboard.getRange("B8").formulas = [["=IFERROR(AVERAGE(Work_Process!J2:J200),0)"]];
dashboard.getRange("B9").formulas = [["=COUNTIF(CEO_Decisions!F2:F200,\"Open\")"]];
dashboard.getRange("B10").formulas = [["=COUNTA(Robot_News!A2:A200)"]];
dashboard.getRange("E5").formulas = [["=IFERROR(INDEX(Recommendations!C2:C200,MATCH(MAX(Recommendations!K2:K200),Recommendations!K2:K200,0)),\"\")"]];
dashboard.getRange("E6").formulas = [["=COUNTIFS(Work_Process!J2:J200,\"<=1\",Work_Process!L2:L200,\"High\")"]];
dashboard.getRange("E7").formulas = [["=COUNTBLANK(Work_Process!F2:F200)"]];
dashboard.getRange("E8").formulas = [["=COUNTIF(Recommendations!J2:J200,\"<6\")"]];
dashboard.getRange("E9").formulas = [["=COUNTIF(CEO_Inbox!H2:H200,\"Request\")"]];
dashboard.getRange("E10").formulas = [["=COUNTA(Daily_Briefing!A2:A200)"]];
dashboard.getRange("A12:H12").merge();
dashboard.getRange("A12").values = [["오늘 대표가 먼저 볼 추천 항목"]];
dashboard.getRange("A12").format = { fill: palette.teal, font: { bold: true, color: "#FFFFFF" } };
dashboard.getRange("A13:F18").values = [
  ["Rank", "Type", "Title", "Score", "Why", "Next Action"],
  [1, "", "", "", "", ""],
  [2, "", "", "", "", ""],
  [3, "", "", "", "", ""],
  [4, "", "", "", "", ""],
  [5, "", "", "", "", ""],
];
dashboard.getRange("B14:F14").formulas = [["=IFERROR(INDEX(Recommendations!B:B,MATCH($A14,Recommendations!A:A,0)),\"\")", "=IFERROR(INDEX(Recommendations!C:C,MATCH($A14,Recommendations!A:A,0)),\"\")", "=IFERROR(INDEX(Recommendations!K:K,MATCH($A14,Recommendations!A:A,0)),\"\")", "=IFERROR(INDEX(Recommendations!L:L,MATCH($A14,Recommendations!A:A,0)),\"\")", "=IFERROR(INDEX(Recommendations!M:M,MATCH($A14,Recommendations!A:A,0)),\"\")"]];
dashboard.getRange("B14:F18").fillDown();

const inbox = wb.worksheets.add("CEO_Inbox");
styleTitle(inbox, "CEO Inbox", "대표 지시, 대표가 요청받은 일, 이메일 액션, 일정성 입력의 원본 수집 탭");
setWidths(inbox, [90, 110, 130, 140, 180, 360, 120, 120, 120, 160, 220]);
writeTable(
  inbox,
  { row: 3, col: 0 },
  ["Inbox ID", "Date", "Channel", "From", "To/Owner", "Original Text", "Source Link", "Type", "Urgency", "CEO Role", "Notes"],
  [
    ["IN-001", "2026-05-23", "Sheet", "CEO", "심재준 팀장", "GIS 개발비 부담 및 통신 개발 협의 방향 정리", "기존 시트", "Instruction", "High", "Decision Maker", "기존 데이터 이관 예시"],
    ["IN-002", "2026-05-23", "Email", "Partner", "CEO", "다음 주 로봇 협력 미팅 가능 일정 요청", "Gmail", "Request", "Medium", "Direct Owner", "이메일/일정 연동 예시"],
  ],
  "CEOInboxTable"
);

const process = wb.worksheets.add("Work_Process");
styleTitle(process, "Work Process", "결과보다 진행과정, 이해도, 실무자 개입도, AI 위임 상태를 추적");
setWidths(process, [80, 260, 180, 150, 130, 110, 140, 150, 130, 100, 150, 100, 100, 220, 110, 180]);
writeTable(
  process,
  { row: 3, col: 0 },
  ["Task ID", "Task", "AI Understanding", "Human Understanding", "Owner", "Due Date", "Stage", "AI Use Mode", "Human Evidence", "Involvement", "Next Action", "Priority", "Risk", "Blocker", "HITL", "Source"],
  [
    ["T001", "GIS 개발비 부담 및 통신 개발 협의 방향 정리", "GIS 협상 방향과 비용 부담 기준을 정해야 함", "Unconfirmed", "심재준 팀장", "", "Planning", "Research Draft", "보고 없음", 0, "협의 목표일과 GIS 측 담당자 확정", "High", "High", "담당자 실행 근거 없음", "Yes", "IN-001"],
    ["T002", "파트너 일정 요청 대응", "대표가 가능한 시간을 선택하고 회신해야 함", "Confirmed", "CEO", "2026-05-26", "Review", "Email Summary", "이메일 요청 확인", 3, "가능 일정 2개 회신", "Medium", "Medium", "대표 일정 확인 필요", "Yes", "IN-002"],
  ],
  "WorkProcessTable"
);

const rec = wb.worksheets.add("Recommendations");
styleTitle(rec, "Recommendations", "추천 시스템 원리 적용: 의도 파악, 후보 랭킹, 다음 행동 연결");
setWidths(rec, [70, 120, 260, 90, 90, 90, 90, 110, 120, 110, 80, 260, 220, 100]);
writeTable(
  rec,
  { row: 3, col: 0 },
  ["Rank", "Type", "Title", "Strategic Fit", "Urgency", "Risk", "CEO Need", "Low Human Involvement", "Source Confidence", "Evidence Score", "Total", "Reason", "Next Action", "HITL"],
  [
    [1, "Work", "GIS 협의 방향 확정", 25, 18, 20, 15, 10, 6, 6, 100, "전략 연관도와 리스크가 모두 높고 실무자 개입 근거가 부족함", "대표가 협의 목표일과 외부 협조자를 확정", "Yes"],
    [2, "Request", "파트너 일정 요청 회신", 15, 15, 8, 15, 2, 8, 8, 71, "대표가 직접 응답해야 하는 일정성 요청", "오늘 가능한 시간 후보를 회신", "Yes"],
  ],
  "RecommendationsTable"
);
rec.getRange("K5").formulas = [["=SUM(D5:J5)"]];
rec.getRange("K5:K200").fillDown();

const people = wb.worksheets.add("People_Load");
styleTitle(people, "People Load", "담당자별 부하, 병목, AI 위임 상태, 대표 개입 필요도");
setWidths(people, [150, 90, 100, 110, 130, 130, 120, 220]);
writeTable(
  people,
  { row: 3, col: 0 },
  ["Person", "Total Tasks", "High Risk", "Avg Involvement", "AI Delegated", "No Report", "Bottleneck", "CEO Action"],
  [
    ["심재준 팀장", 1, 1, 0, 1, 1, "Yes", "GIS 협의 범위와 마감일 확인"],
    ["CEO", 1, 0, 3, 0, 0, "No", "일정 회신"],
  ],
  "PeopleLoadTable"
);

const decisions = wb.worksheets.add("CEO_Decisions");
styleTitle(decisions, "CEO Decisions", "AI가 확정하지 않고 대표 또는 책임자가 승인해야 하는 항목");
setWidths(decisions, [100, 260, 140, 160, 220, 100, 130, 220]);
writeTable(
  decisions,
  { row: 3, col: 0 },
  ["Decision ID", "Decision", "Related ID", "Decision Owner", "Options", "Status", "Due Date", "Decision Log"],
  [
    ["D-001", "GIS 협의 목표일과 GIS 측 협조자 확정", "T001", "CEO", "A: 심재준 팀장에게 초안 지시 / B: GIS 담당자 확인 후 재배정", "Open", "2026-05-24", ""],
  ],
  "CEODecisionsTable"
);

const briefing = wb.worksheets.add("Daily_Briefing");
styleTitle(briefing, "Daily Briefing", "매일 오전 8시 대표 브리핑 기록");
setWidths(briefing, [110, 160, 380, 220, 180]);
writeTable(
  briefing,
  { row: 3, col: 0 },
  ["Date", "Section", "Briefing", "Evidence", "Follow-up"],
  [
    ["2026-05-23", "오늘 대표가 먼저 볼 것", "GIS 협의 방향 확정과 일정 요청 회신", "Recommendations", "D-001 처리"],
  ],
  "DailyBriefingTable"
);

const news = wb.worksheets.add("Robot_News");
styleTitle(news, "Robot News", "로봇 뉴스의 회사 전략 연관도와 실행 시사점");
setWidths(news, [110, 260, 160, 100, 100, 100, 300, 180]);
writeTable(
  news,
  { row: 3, col: 0 },
  ["Date", "News Title", "Source", "Category", "Strategic Fit", "Urgency", "Company Implication", "Recommended Action"],
  [
    ["", "", "", "Food/Service/AI/Hardware", "", "", "", ""],
  ],
  "RobotNewsTable"
);

const audit = wb.worksheets.add("Audit_Log");
styleTitle(audit, "Audit Log", "추천, 판단, 검증, 사람 승인 이력을 남기는 감사 추적");
setWidths(audit, [150, 130, 160, 260, 280, 140, 140]);
writeTable(
  audit,
  { row: 3, col: 0 },
  ["Timestamp", "Agent", "Action", "Input Source", "Output/Decision", "Validation", "Human Approval"],
  [
    ["2026-05-23 08:00", "Recommendation Ranker", "Rank", "Work_Process + CEO_Inbox", "GIS 협의 Top 1 추천", "Needs HITL", "Pending"],
  ],
  "AuditLogTable"
);

const model = wb.worksheets.add("Scoring_Model");
styleTitle(model, "Scoring Model", "추천 점수와 실무자 개입도 기준");
setWidths(model, [220, 120, 420, 180]);
writeTable(
  model,
  { row: 3, col: 0 },
  ["Factor", "Max Score", "Definition", "Evidence"],
  [
    ["Strategic Fit", 25, "대표 전략 관심사와의 연관도", "로봇, 조리 자동화, AI 에이전트, 매출, 파트너십"],
    ["Urgency", 20, "오늘/이번 주 처리 필요성", "마감일, 일정, 이메일 요청"],
    ["Risk", 20, "지연, 담당자 부재, KPI 부재, 외부 의존", "검증 에이전트 결함"],
    ["CEO Need", 15, "대표만 결정할 수 있는 정도", "승인, 외부 협상, 예산, 범위"],
    ["Low Human Involvement", 10, "중요 업무에 실무자 개입이 부족한 정도", "개입도 0~1 경고"],
    ["Source Confidence", 10, "근거 출처의 신뢰도", "원문, 링크, 보고, 산출물"],
  ],
  "ScoringModelTable"
);

for (const sheet of wb.worksheets.items) {
  const used = sheet.getUsedRange();
  if (used) used.format.wrapText = true;
}

const errors = await wb.inspect({
  kind: "match",
  searchTerm: "#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A",
  options: { useRegex: true, maxResults: 100 },
  summary: "formula error scan",
});
console.log(errors.ndjson);

await wb.render({ sheetName: "CEO_Dashboard", range: "A1:H18", scale: 1, format: "png" });

const xlsx = await SpreadsheetFile.exportXlsx(wb);
const outputPath = `${outputDir}/ceo_cvo_operating_harness_v2.xlsx`;
await xlsx.save(outputPath);
console.log(outputPath);
