---
description: 개인용 노션 스타일 일정 관리 앱의 개발 환경 조건 및 REA 분석 가드레일
---

# 개발 환경 및 REA 분석 규칙

## 1. 기본 전제 및 적용 범위
- 본 프로젝트는 1단계에서 확정한 **개인용 노션 스타일 일정 관리 앱**(로컬 단일 사용자, Next.js + TypeScript + Tailwind CSS + `node:sqlite`) 설계를 전제로 진행합니다.
- 초기 기능 분석은 이미 완료된 상태이므로, 본 규칙은 개발 환경 재점검이나 추가 구조 분석이 필요할 때 기준 지침으로 적용합니다.

## 2. Node.js 버전 요구사항
- REA(Reverse Engineer Anything) 도구를 실행하기 전에 반드시 `node -v` 명령으로 현재 버전을 먼저 확인합니다.
- 허용되는 Node.js 버전 조건은 **22.19 이상, 24.11 이상 또는 26 이상**입니다. 기준 미달 환경에서는 분석을 진행하지 않고 버전을 먼저 맞춥니다.

## 3. REA 설치 및 Antigravity 연동 절차
- `npx rea-agents setup` 명령은 **분석 대상 앱 폴더가 아닌 신뢰할 수 있는 작업 폴더**에서만 실행합니다.
- 설치 과정에서 연동 에이전트로 **Antigravity**를 선택하고 설정 변경 계획을 승인한 뒤, Antigravity를 재시작하여 MCP(Model Context Protocol, 모델과 외부 도구를 연결하는 표준 프로토콜) 연결을 완료합니다.

## 4. 분석 대상 경로 및 도구 제한 원칙
- 로컬 PC에 설치된 Notion 데스크톱 앱의 패키지 파일인 **ASAR(Atom Shell Archive Format, Electron 앱의 소스 파일을 하나로 묶은 아카이브 형식)** 위치를 확인합니다.
- Windows 환경의 기본 확인 경로는 `%LOCALAPPDATA%\Programs\Notion\resources\app.asar`입니다.
- Notion 데스크톱 앱은 JavaScript와 Electron 기반이므로 별도의 외부 역공학(바이너리 디컴파일러 등) 프로그램을 사용하지 않고 Node.js 기반의 REA만으로 분석합니다.

## 5. 참고 범위 및 클린룸 구현 원칙 (최우선 가드레일)
- REA를 통해 파악한 구조는 **기능의 동작 원리와 UI(사용자 인터페이스) 설계 방식을 이해하는 용도로만** 활용합니다.
- Notion 데스크톱 앱의 원본 코드나 자산 파일을 그대로 복제·이식하지 않으며, 개인용 일정 관리 앱의 아키텍처에 맞게 새로 구현합니다.
