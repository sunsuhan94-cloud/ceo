---
name: dashboard-orchestrator
description: >
  업무지시 통합 대시보드 하네스의 오케스트레이터. 여러 채널(회의록·메신저·이메일·구글시트·구두메모)의 업무 지시를
  수집하고, 담당자·마감일·KPI를 매핑하여 진행 현황을 추적한 뒤, 대표용 대시보드와 주간 브리핑을 자동 생성한다.
  "업무 현황 정리", "대시보드 만들어줘", "이번 주 업무 보고", "지시사항 취합", "담당자별 진행상황",
  "지연 업무 확인", "주간 브리핑 작성", "다시 실행", "업데이트", "지난번 결과 갱신", "재실행" 등
  업무지시 통합 또는 현황 파악 요청이 있으면 반드시 이 스킬을 사용할 것.
---

# 업무지시 통합 대시보드 오케스트레이터

**실행 모드:** 서브 에이전트 순차 파이프라인
각 에이전트를 순서대로 `Agent` 도구로 호출하며, 중간 산출물은 `_workspace/` 폴더에 파일로 저장하여 다음 에이전트에게 전달한다. 모든 `Agent` 호출에 `model: "opus"` 파라미터를 명시한다.

## 연결된 구글 시트

| 탭 | gid | 역할 |
|----|-----|------|
| AI_지시입력 | 202605231 | 대표 지시 입력 (읽기) |
| AI_지시보고추적 | 202605232 | 지시·보고 추적 (읽기) |
| AI_대표대시보드 | 202605230 | 최종 대시보드 (쓰기) |

- **시트 URL:** `https://docs.google.com/spreadsheets/d/1OBbr8jkGl1LGHvXpO7LpXZZK_nU70TRvgqnZC6wG30k/edit`

## 전체 파이프라인

```
[구글 시트 자동 읽기] → collector → decomposer → mapper → tracker → validator → [HITL 게이트] → briefer → [구글 시트 쓰기 + 최종 출력]
```

---

## Phase 0: 컨텍스트 확인

실행 시작 전 `_workspace/` 폴더 존재 여부를 확인하여 실행 모드를 결정한다.

- `_workspace/` 없음 → **초기 실행**: Phase 1부터 전체 실행
- `_workspace/` 존재 + 사용자가 새 데이터 제공 → **갱신 실행**: 기존 `_workspace/`를 `_workspace_prev/`로 이동 후 전체 재실행
- `_workspace/` 존재 + 사용자가 특정 단계만 재실행 요청 → **부분 재실행**: 해당 단계 에이전트만 호출, 이후 단계도 다시 실행

---

## Phase 1: 구글 시트 자동 읽기

Playwright(`mcp__playwright__browser_navigate`, `mcp__playwright__browser_snapshot`)를 사용해 구글 시트 3개 탭을 순서대로 읽는다.

### 1-A. AI_지시입력 탭 읽기
```
URL: https://docs.google.com/spreadsheets/d/1OBbr8jkGl1LGHvXpO7LpXZZK_nU70TRvgqnZC6wG30k/edit?gid=202605231
```
- 지시ID, 지시일, 지시자, 우선순위, 원지시, 담당자 컬럼 전체를 읽는다.

### 1-B. AI_지시보고추적 탭 읽기
```
URL: https://docs.google.com/spreadsheets/d/1OBbr8jkGl1LGHvXpO7LpXZZK_nU70TRvgqnZC6wG30k/edit?gid=202605232
```
- 지시별 진행 상태, 직원 보고 후보, 지연/리스크 현황을 읽는다.

### 1-C. 추가 채널 데이터 병합 (선택)
시트 외에 사용자가 추가로 붙여넣는 데이터가 있으면 함께 수집한다.

```
구글 시트 외에 추가할 데이터가 있으면 붙여넣어 주세요.
(카카오톡, 이메일, 회의록 등 — 없으면 그냥 엔터)
```

### 1-D. 입력 요약 저장
`_workspace/` 폴더를 생성하고 `_workspace/input_summary.md`에 읽어온 데이터를 기록한다.

**에러 처리:** 시트 접근 실패(로그인 필요 등) 시 사용자에게 알리고 수동 붙여넣기로 전환한다.

---

## Phase 2: 지시 수집 (Collector)

`.claude/agents/collector.md`를 읽고 collector 에이전트를 실행한다.

**Agent 호출:**
- model: "opus"
- prompt: collector.md 내용 + Phase 1에서 받은 입력 데이터 전체

**완료 조건:** `_workspace/01_collector_instructions.md` 파일 생성 확인
**에러 처리:** 파일 미생성 시 1회 재시도, 재실패 시 "수집 실패 — 입력 데이터 없음"으로 기록하고 Phase 3 진행

---

## Phase 3: 업무 분해 (Decomposer)

`.claude/agents/decomposer.md`를 읽고 decomposer 에이전트를 실행한다.

**Agent 호출:**
- model: "opus"
- prompt: decomposer.md 내용 + `_workspace/01_collector_instructions.md` 읽기 지시

**완료 조건:** `_workspace/02_decomposer_tasks.md` 파일 생성 확인
**에러 처리:** 파일 미생성 시 1회 재시도, 재실패 시 Phase 4 진행 (collector 결과를 그대로 사용)

---

## Phase 4: 담당자·기한·KPI 매핑 (Mapper)

`.claude/agents/mapper.md`를 읽고 mapper 에이전트를 실행한다.

**Agent 호출:**
- model: "opus"
- prompt: mapper.md 내용 + `_workspace/01~02` 파일 읽기 지시 + 사용자 제공 담당자 목록

**완료 조건:** `_workspace/03_mapper_tasks_mapped.md` 파일 생성 확인

---

## Phase 5: 진행 추적 (Tracker)

`.claude/agents/tracker.md`를 읽고 tracker 에이전트를 실행한다.

**Agent 호출:**
- model: "opus"
- prompt: tracker.md 내용 + `_workspace/01~03` 파일 읽기 지시 + 사용자 제공 직원 보고 자료 + 오늘 날짜

**완료 조건:** `_workspace/04_tracker_progress.md` 파일 생성 확인

---

## Phase 6: 정합성 검증 (Validator)

`.claude/agents/validator.md`를 읽고 validator 에이전트를 실행한다.

**Agent 호출:**
- model: "opus"
- prompt: validator.md 내용 + `_workspace/01~04` 파일 전체 읽기 지시

**완료 조건:** `_workspace/05_validator_report.md` 파일 생성 확인

---

## Phase 7: HITL 게이트

검증 보고서의 HITL 체크리스트를 사용자(대표)에게 제시하고 확인을 요청한다.

```
[HITL 게이트] 대표님 확인이 필요한 항목입니다:

{05_validator_report.md의 HITL 게이트 체크리스트 내용}

확인 후 다음 중 선택해주세요:
1. 그대로 진행 (현재 데이터 기준으로 브리핑 생성)
2. 수정 사항 입력 (말씀해 주시면 반영 후 진행)
3. 특정 업무 상태 변경 (예: "T003 담당자는 김팀장으로 확정")
```

사용자 응답을 `_workspace/hitl_decisions.md`에 기록한다.

---

## Phase 8: 브리핑 생성 (Briefer)

`.claude/agents/briefer.md`를 읽고 briefer 에이전트를 실행한다.

**Agent 호출:**
- model: "opus"
- prompt: briefer.md 내용 + `_workspace/01~05` 파일 전체 읽기 지시 + `_workspace/hitl_decisions.md` 내용

**완료 조건:** `_workspace/06_briefer_final.md` 파일 생성 + 화면 출력 확인

---

## Phase 9: 구글 시트 결과 쓰기

briefer 완료 후 `_workspace/06_briefer_final.md` 내용을 `AI_대표대시보드` 탭에 반영한다.

```
URL: https://docs.google.com/spreadsheets/d/1OBbr8jkGl1LGHvXpO7LpXZZK_nU70TRvgqnZC6wG30k/edit?gid=202605230
```

Playwright를 사용해 다음을 업데이트한다:
1. 기준일 셀 → 오늘 날짜
2. 전체 Task / 완료 / 진행 / 대기 수치
3. 완료율
4. 담당자별 현황 행
5. "대표가 먼저 볼 것" 섹션 → HITL 게이트 결정 사항 반영

**에러 처리:** 시트 쓰기 실패 시 로컬 파일(`_workspace/06_briefer_final.md`)이 최종 산출물이 되며 사용자에게 안내한다.

---

## 에러 핸들링

- **각 Phase 에이전트 실패**: 1회 재시도, 재실패 시 해당 Phase 결과를 "처리 실패"로 기록하고 다음 Phase 진행. 최종 브리핑에 누락 Phase를 명시.
- **입력 데이터 없음**: 모든 채널 데이터가 없으면 실행 중단. 사용자에게 최소 1개 채널 데이터 필요 안내.
- **상충 데이터**: 삭제하지 않고 양쪽 출처를 모두 기재하여 사용자가 판단하게 한다.

---

## 데이터 흐름

```
구글 시트 (AI_지시입력 + AI_지시보고추적)
    ↓ [Playwright 자동 읽기]
input_summary.md              (읽어온 원본 데이터)
    ↓
01_collector_instructions.md  (지시·보고 후보 원문)
    ↓
02_decomposer_tasks.md        (실행 가능한 업무 단위)
    ↓
03_mapper_tasks_mapped.md     (담당자·기한·KPI 매핑)
    ↓
04_tracker_progress.md        (진행률·지연·리스크)
    ↓
05_validator_report.md        (정합성 검증 결과)
    ↓ [HITL 게이트]
06_briefer_final.md           (대표용 대시보드·브리핑)
    ↓ [Playwright 자동 쓰기]
구글 시트 (AI_대표대시보드) 업데이트
```

중간 파일은 `_workspace/`에 보존한다. 최종 산출물 `06_briefer_final.md`는 화면에 직접 출력한다.

---

## 테스트 시나리오

### 정상 흐름
**입력**: 회의록 1건(3개 지시사항), 카카오톡 대화 1건(2개 지시사항), 직원 주간보고 2명분
**기대 출력**: 업무 5건 추출 → 담당자·마감일 매핑 → 진행률 추적 → 대시보드 생성

### 에러 흐름: 담당자 정보 없음
**입력**: 회의록만 제공, 담당자 목록 없음, 직원 보고 없음
**기대 동작**: 업무 추출 완료, 담당자 전체 `[확인필요]` 표시, HITL 게이트에서 담당자 배정 요청, 그 후 브리핑 생성

### 후속 갱신 흐름
**입력**: "지난번 결과에 오늘 카카오톡 내용 추가해줘" + 카카오톡 대화
**기대 동작**: Phase 0에서 갱신 실행 감지, 기존 _workspace 보존, 새 데이터 반영 후 전체 재실행
