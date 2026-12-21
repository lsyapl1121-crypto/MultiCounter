# Multi Counter

여러 개의 카운터를 동시에 관리하고, 사용자가 작성한 텍스트 템플릿에 카운터 값을 자동으로 삽입하여 최종 결과를 즉시 생성·복사할 수 있는 **설치형 오프라인 PWA(Progressive Web App)** 입니다.

## 주요 기능

- **다중 카운터 관리**: 원하는 개수만큼 카운터 추가, 이름 변경, 개별 초기화, 삭제, 전체 초기화
- **빠른 숫자 증감**: 터치 영역 48×48px 이상의 `+` / `−` 버튼, 음수 허용, 연속 입력 안전 처리
- **드래그 앤 드롭 정렬**: 모바일 터치 및 마우스 환경 모두에서 스크롤과 충돌 없는 전용 드래그 핸들로 순서 변경
- **로컬 우선(Local-First) 저장소**: IndexedDB에 카운터 목록, 이름, 숫자, 표시 순서, 템플릿, 설정 자동 저장 (Service Worker 캐시와 분리되어 업데이트 후에도 데이터 유지)
- **텍스트 템플릿 엔진**:
  - `{1}`, `{2}`, `{-2}`, `{-1}`: 각각 1번째, 2번째, 뒤에서 2번째, 마지막 카운터의 숫자만 출력 (0 및 음수 포함, 존재하지 않거나 앞쪽과 겹치면 오류 표시 및 복사 차단)
  - `{3}`: 단독 한 줄에 1회만 사용 가능하며, 3번째부터 뒤에서 3번째(`{3}~{-3}`) 카운터 중 0이 아닌 항목을 표시 순서대로 `(이름 숫자, ...)` 한 줄 형식으로 출력 (대상이 없으면 `()`)
- **새 카운터 추가 위치**: 하단 `{-2}`, `{-1}` 고정 유지를 위해 추가되는 카운터는 뒤에서 2번째 앞(`{3}~{-3}` 영역 끝)에 자동 삽입
- **실시간 미리보기 및 복사**: 미리보기 결과와 복사 결과가 완전히 동일하며, Clipboard API 미지원 환경에서는 대체 복사 방식을 지원
- **독립 실행형 PWA & 오프라인 지원**: Web App Manifest(`standalone`), Service Worker 정적 리소스 캐싱, iOS/Android 홈 화면 아이콘, Safe Area 및 모바일 키보드 대응

## 기술 스택

- **Framework**: Next.js (App Router)
- **Language**: TypeScript
- **UI**: React 19
- **Styling**: Tailwind CSS v4
- **Storage**: IndexedDB
- **PWA**: Web App Manifest + Service Worker
- **Testing**: Vitest
- **Deployment**: Vercel

## 프로젝트 구조

```text
src/
├── app/
│   ├── globals.css          # 전역 스타일 및 모바일 터치/폰트 최적화
│   ├── layout.tsx           # PWA 메타데이터, Safe Area viewport, SW 등록
│   ├── manifest.ts          # Web App Manifest (/manifest.webmanifest)
│   └── page.tsx             # 메인 페이지 엔트리
├── components/
│   ├── CounterCard.tsx      # 개별 카운터 카드 (+ / −, 드래그 핸들, 메뉴)
│   ├── ModalSheet.tsx       # 모바일 바텀시트/데스크톱 모달
│   ├── MultiCounterApp.tsx  # 메인 앱 셸 (목록, 정렬, 다이얼로그, 오프라인 표시)
│   ├── ServiceWorkerRegistrar.tsx
│   ├── TemplateView.tsx     # 템플릿 편집, 변수 칩, 실시간 미리보기, 복사
│   └── Toast.tsx            # 토스트 알림
├── hooks/
│   └── useMultiCounterStore.ts # IndexedDB 연동 및 낙관적 로컬 상태 관리
├── lib/
│   ├── clipboard.ts         # Clipboard API + execCommand 대체 복사
│   ├── counter-helpers.ts   # 기본 이름 생성, 이름 정제, 햅틱
│   ├── storage/
│   │   └── indexeddb.ts     # IndexedDB 저장소 계층 (UI와 분리)
│   └── template/
│       ├── parser.ts        # {1}~{5} 템플릿 파서 및 치환 엔진
│       └── parser.test.ts   # 템플릿 엔진 단위 테스트
└── types/
    └── counter.ts           # 데이터 모델 (클라우드 동기화 확장 필드 포함)
public/
├── icons/                   # 192, 512, maskable-512, apple-touch-icon, svg
└── sw.js                    # 오프라인 캐싱 Service Worker
```

## 로컬 실행 방법

```bash
# 의존성 설치
npm install

# 개발 서버 실행
npm run dev

# 단위 테스트 실행 ({1}~{5} 템플릿 엔진)
npm test

# 타입 체크
npx tsc --noEmit

# 프로덕션 빌드 및 실행
npm run build
npm start
```

브라우저에서 `http://localhost:3000`으로 접속합니다.

## 모바일 PWA 설치 방법

### iPhone (Safari)
1. 배포된 HTTPS 주소에 Safari로 접속합니다.
2. 하단 **공유** 버튼을 누릅니다.
3. **홈 화면에 추가**를 선택합니다.
4. 홈 화면의 **Multi Counter** 아이콘으로 실행하면 주소창 없는 독립 실행 모드로 동작합니다.

### Android (Chrome)
1. 배포된 HTTPS 주소에 Chrome으로 접속합니다.
2. 브라우저 메뉴(⋮)에서 **앱 설치** 또는 **홈 화면에 추가**를 선택합니다.
3. 홈 화면의 **Multi Counter** 아이콘으로 실행합니다.

## Vercel 배포

1. 이 프로젝트를 GitHub 저장소에 푸시합니다.
2. [Vercel](https://vercel.com)에서 저장소를 Import합니다.
3. 프레임워크 프리셋이 `Next.js`로 자동 감지되며, 별도의 환경 변수 설정 없이 바로 배포할 수 있습니다.
4. 배포 완료 후 제공되는 HTTPS URL에서 Manifest(`/manifest.webmanifest`), Service Worker(`/sw.js`), 아이콘(`/icons/*`) 및 오프라인 실행을 확인합니다.

CLI로 직접 배포할 경우:

```bash
npx vercel
npx vercel --prod
```

## 오프라인 및 데이터 유지 정책

- Service Worker는 `multi-counter-cache-v1` 캐시에 정적 리소스와 앱 셸만 저장합니다.
- 사용자 데이터는 별도의 IndexedDB(`multi-counter-db`)에 저장되므로, 새 버전이 배포되어 캐시가 갱신되어도 기존 카운터와 템플릿 데이터는 삭제되지 않습니다.
