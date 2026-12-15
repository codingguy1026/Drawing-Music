# Drawing Music

**Music is more than sound.** 드뮤직에서 음악을 찾고, 감상하고, 다시 들을 곡을 모을 수 있습니다.

이 버전은 Phase 1의 앱 구조와 Phase 2의 재생 기능을 중심으로 구현했습니다. 기존 저장소의 데모 악보 6곡, 라이브러리 키, 취향 추천, 자막, Drawing ID 경로를 사용합니다. 기본 카탈로그는 Drawing Studio의 합성 연주곡입니다. [DME 공급자 설정](docs/dme.md)을 추가하면 둘러보기와 검색에서 별도 서버가 발급하는 서명 URL로 허가된 음원도 재생할 수 있습니다. Drawing ID 토큰 연동은 기본적으로 꺼져 있습니다. 홈의 믹스 6개와 앨범 3개는 이 곡들을 묶은 편집 목록입니다.

## 실행

Node.js 22.13 이상과 npm을 사용합니다. 빌드와 테스트는 Node 24에서 확인했습니다.

```sh
npm ci
npm run dev
```

[로컬 홈](http://localhost:3000)을 열어 재생을 누르세요. 로컬 감상에 계정, 외부 음원 API 키, 데이터베이스 설정은 필요하지 않습니다. `predev`, `prebuild`, `pretest`가 악보를 읽어 약 31 MiB의 WAV와 파형 JSON을 `public/demo`에 생성합니다. 최초 실행 시 몇 초가 걸립니다. 개별 재생성 명령은 `npm run audio`입니다. 생성물은 Git에서 제외합니다.

```sh
npm run typecheck
npm run lint
npm test
npm run build
npm start
```

기본 프로덕션 빌드는 기존 Next.js standalone 출력을 유지합니다. 별도 서버에 standalone 폴더를 복사한다면 `public`과 `.next/static`도 각각 해당 폴더의 `public`, `.next/static` 위치에 배포하세요. 음원 탐색을 위해 호스트의 WAV MIME 및 HTTP Range 응답을 확인하세요.

### 게스트 전용 미리보기

GitHub 원본에서 `.env.example`을 참고해 `.env.local`에 `NEXT_PUBLIC_MUSIC_PREVIEW=true`를 지정하고 빌드하면 정적 폴더 `out`이 만들어집니다. 정적 서버의 루트에 이 폴더를 배포합니다. 이 모드에서는 Drawing ID, OAuth 라우트와 함께 듣기를 꺼 둡니다. 개인용 미리보기의 배포 설정은 이 모드를 기본값으로 사용합니다. 서버 버전으로 전환하려면 환경 변수를 해제하고 다시 빌드하세요.

## 사용할 수 있는 기능

- 헤더에서 곡, 아티스트, 앨범을 검색하고 장르와 분위기로 좁힐 수 있습니다. 믹스와 앨범 커버를 선택하면 수록곡이 열립니다. 홈의 Spotlight는 선택한 추천곡을 재생하는 영역입니다.
- 하단 플레이어는 화면 이동 중에도 유지됩니다. 이전·다음 곡, 일시정지, 탐색, 음량, 음소거, 셔플, 반복, 대기열, 전체 화면을 지원합니다. 3초가 지난 뒤 이전 곡을 누르면 현재 곡 처음으로 이동합니다. 반복을 끄면 마지막 곡에서 자동 재생이 끝납니다.
- 곡의 더보기 메뉴에서 다음 곡 지정, 플레이리스트 추가, 앨범·아티스트 이동이 가능합니다. 대기열은 한 곡당 하나의 항목을 유지합니다. 재생 중인 곡은 대기열에서 삭제할 수 없습니다.
- 전체 화면과 곡 정보 패널에는 실제 음원 구간의 최대 진폭을 표시합니다. 파형을 누르면 해당 시각으로 이동합니다. Afterglow와 Paper Planets에는 연주곡용 창작 자막이 있습니다.
- 좋아요, 최근 재생, 플레이리스트 만들기·이름 변경·곡 추가 및 제거·삭제, JSON 백업 복원과 CSV 메타데이터 가져오기를 지원합니다. CSV는 `title,artist` 열의 제목과 아티스트가 데모곡에 일치할 때만 등록합니다.
- 설정에서 다크·라이트 테마와 최근 재생 기록을 관리할 수 있습니다. 취향 스튜디오는 BPM과 편집자가 정한 장르·분위기 가중치를 사용합니다.

단축키는 본문에서 Space로 재생·일시정지, / 또는 Ctrl/⌘+K로 검색, Esc로 패널·대화상자 닫기입니다. Tab으로 조작부에 접근하고 방향키로 슬라이더를 변경할 수 있습니다. 휴대폰에서는 왼쪽 위 메뉴와 하단 확장 버튼을 사용하세요.

## 구현 구조

| 파일 | 역할 |
| --- | --- |
| `app/layout.tsx`, `components/MusicState.tsx` | 앱 수명 동안 한 번 생성되는 재생 엔진, React Context, useSyncExternalStore 구독, 기기 저장 |
| `lib/musicNavigation.ts`, `components/ListeningHub.tsx` | 기존 해시 경로와 하위 화면. 예를 들어 `#/track/afterglow`, `#/mix/drive`, `#/library` |
| `components/MusicSidebar.tsx`, `components/Primitives.tsx` | 공통 헤더·검색·사이드바, 키보드 포커스가 유지되는 네이티브 대화상자, 공통 버튼 |
| `app/globals.css`, `app/player.css`, `app/responsive.css` | Drawing 공통 색상 이름과 드뮤직 전용 토큰, 플레이어, 화면 폭·높이 대응 |
| `lib/demoTracks.ts`, `scripts/render-audio.mjs` | 원본 멜로디, 반주와 리듬 합성, 22,050 Hz 16-bit mono PCM, 파형 160개 구간 |
| `lib/musicProvider.ts`, `lib/distribution/contracts.ts` | 기기 내 데모 카탈로그와 허용 동작, 향후 권리 검토와 공급사 연동 계약 |
| `lib/audioEngine.ts`, `lib/queue.ts` | HTMLAudioElement, 가능한 환경에서 Web Audio GainNode, Media Session, 셔플 순서·반복·복원 |
| `lib/library.ts`, `components/Popups.tsx` | 기존 브라우저 보관함 형식 검증, 목록 관리와 백업 |
| `lib/identity.ts`, `lib/ecosystem.ts` | Drawing ID 어댑터와 다른 서비스가 구현할 선택적 인터페이스 |

클라이언트는 페이지를 열거나 새로고침할 때 자동 재생하지 않습니다. 재생 위치는 약 2.5초마다, 조작 시점과 페이지를 떠날 때 저장합니다. 저장소 읽기나 쓰기가 막힌 경우 경고와 함께 메모리에서 작동합니다. 기기 잠금, 절전 정책, 다른 앱의 오디오 사용에 따른 중단은 브라우저와 운영체제에 따라 달라집니다.

## 설정과 개인정보

일반 서버 빌드의 Drawing ID 로그인은 기존 Supabase 프로젝트와 연결할 수 있습니다. 이 저장소에 이미 있던 공개용 설정은 두 변수가 모두 비어 있을 때 사용됩니다. 다른 프로젝트를 쓰려면 두 값을 함께 교체하세요. 보관함, 테마와 재생 상태는 인증 상태가 확인된 뒤 Drawing ID별 로컬 키로 분리됩니다. 계정 전환 시 이전 재생 엔진과 화면 상태를 종료하고 새 계정의 데이터를 불러옵니다. 이전 공용 키는 게스트용으로 보존하며 로그인 계정으로 자동 이전하지 않습니다. 게스트 상태에서 JSON 백업 후 원하는 계정에서 가져올 수 있습니다. 브라우저 저장소는 암호화 또는 서버 권한 경계가 아니며 같은 브라우저 프로필에 직접 접근할 수 있는 사람은 데이터를 열람할 수 있습니다. 사이트 데이터 삭제 시 목록과 기록도 삭제됩니다. 서버 동기화와 활동 공유 기능은 연결되어 있지 않습니다.

| 환경 변수 | 의미 |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Drawing ID가 사용하는 프로젝트 URL과 브라우저용 공개 키. 한쪽만 입력하면 로그인 비활성화 |
| `NEXT_PUBLIC_DRAWING_SSO_ENABLED` | OAuth 앱을 등록하고 서버 설정을 완료한 경우에만 true |
| `DRAWING_SSO_ORIGIN`, `DRAWING_SSO_CLIENT_ID` | 서버의 정식 Music 원점과 등록된 OAuth client ID |
| `NEXT_PUBLIC_DRAWING_VERSE_URL`, `NEXT_PUBLIC_DRAWING_TV_URL`, `NEXT_PUBLIC_DRAWING_GAMES_URL` | 확인한 서비스의 HTTPS 주소. 미설정 시 미연결 표시 |
| `NEXT_PUBLIC_MUSIC_PREVIEW` | 게스트 전용 정적 내보내기 |
| `NEXT_PUBLIC_MUSIC_ROOMS` | 기존 실험용 함께 듣기 화면. 기본값 false |

`NEXT_PUBLIC_*` 값은 브라우저에 공개됩니다. 비밀키와 관리자 키를 넣지 마세요. [연동 지침](docs/integration.md)에 OAuth 콜백, 활동 공유 제한과 데이터 경계를 정리했습니다.

## 검증과 남은 작업

`npm test`는 실제 WAV와 파형 비교, 필터, URL 검증, 저장소 복원, 셔플·반복과 가짜 미디어 객체를 이용한 요청 경합·오류 처리를 검사합니다. [화면 및 수동 테스트](docs/design-quality.md)에 별도 검증 항목이 있습니다. GitHub에 포함된 `legacy/2025-12-26` 보존본은 현재 앱의 타입 검사 대상에서 제외합니다.

상용 음원, 다운로드, 실시간 차트와 라디오, 통합 알림, 서버 보관함, Music Universe·Atlas, Sound Lab EQ, 청취 통계와 Studio 등록 기능은 이 버전에 포함하지 않았습니다. 기존 함께 듣기 실험의 데이터베이스 변경은 적용하지 않았습니다. SSO 실계정 인증과 다중 기기 동기화는 별도 검증이 필요합니다.

커버 이미지는 이 프로젝트를 위해 새로 생성했습니다. 기존 서비스의 커버, 녹음 또는 로고를 사용하지 않습니다. Pretendard Variable은 패키지에서 로컬로 로드하며 아이콘은 Lucide를 사용합니다. [이전 버전 기록](docs/prototype-notes.md)은 당시 설계와 구현 이력입니다.
