# Drawing Media Engine 연결

`main`의 `2312cc1`에 병합된 DME Provider를 확장했다. Studio 악보와 로컬 WAV 공급자는 그대로 동작한다. DME는 별도 프로세스다. 이 코드로 서버나 음악을 배포하지 않는다.

## 로컬 확인

1. [DME Phase 2 안내](https://github.com/codingguy1026/Drawing-Media-Engine/tree/feature/dme-media-infrastructure)에 따라 별도 개발용 서버를 열고 사용이 허가된 음원을 등록한다. 아래 예시는 DME가 `127.0.0.1:8051`, Music이 `localhost:3000`에서 실행되는 경우다.
2. **DME 쪽** `DME_CORS_ORIGINS`에 `http://localhost:3000`을 포함한다. Music에서 사용하는 브라우저의 원점과 정확히 일치해야 한다.
3. **Music 쪽** `.env.local`에 `NEXT_PUBLIC_DME_ORIGIN=http://127.0.0.1:8051`을 설정한다. 원격 서비스는 관리자가 확인한 HTTPS 원점만 지정한다. 경로, 사용자명, 토큰, 쿼리, 해시는 넣지 않는다. 관리자 키는 Music에 필요 없다.
4. Node 24에서 `npm ci`, `npm run dev`를 실행한 뒤 [둘러보기](http://localhost:3000/#/discover)를 연다. DME와 Studio는 구분해서 표시된다. 검색어, 장르와 분위기 필터가 양쪽에 적용된다. DME 곡을 재생하고 Standard와 High 전환, 파형 이동, 다음 곡, 일시정지, Studio 복귀를 확인한다.
5. 환경 변수를 지우고 재시작하면 DME 네트워크 요청과 화면이 사라진다. 빌드에 포함된 공개 설정은 재빌드해야 적용된다.

```sh
npm run typecheck
npm run lint
npm test
npm run build

# 데모곡이 등록된 로컬 DME와 FFmpeg가 필요하다. 읽기 전용 검사다.
node --experimental-strip-types scripts/verify-dme.mjs 8051
```

## 공급자 경계

- `await DmeProvider.load(origin, { quality: "standard", search, signal })`은 카탈로그 또는 검색 결과를 가져온다. API가 제공하는 100곡 단위 페이지를 읽는다. 이 MVP의 클라이언트 상한은 1,000곡이다. 앱은 계정별 워크스페이스가 열릴 때 한 번 가져오며 10초를 넘기면 Studio를 유지한다. 새로 등록한 곡은 페이지 새로고침 후 확인할 수 있다.
- Music은 기존 동기식 `resolve`로 재생 가능 여부와 표시 정보를 얻는다. Phase 2 음원은 재생 직전 `authorize(signal)`로 권한을 다시 확인한다. 서버가 준 상대 경로의 ID, 품질과 서명 형식을 검사한 뒤에만 설정한 원점에 결합한다. 작업 상태와 유형 필드가 모두 없는 Phase 1 카탈로그만 고정 공개 경로를 사용한다. Phase 2 거부 응답에서 이 경로로 전환하지 않는다.
- 재생 재개, 품질 전환, 만료 뒤 탐색 시 URL을 다시 발급한다. 새 요청이 진행 중이면 이전 요청을 취소한다. 지연 응답은 마지막 명령만 반영한다. 연결 오류, 429, 일시적 서버 오류와 미디어 오류에는 한 차례만 자동 재시도한다. 401, 403, 404는 사용자에게 권한 안내를 표시한다.
- 표시는 FFprobe가 확인한 변환물의 평균 비트레이트와 인코딩 목표를 구분한다. High가 원본에 없는 정보를 복원한다는 의미는 없다. 파형은 실제 PCM의 160개 정수다. 제한된 커버는 SDK로 인증 후 가져오고 화면을 떠날 때 객체 URL을 해제한다.
- Studio와 DME가 하나의 AudioEngine을 공유한다. 기존 계정별 저장소, Studio 보관함과 플레이리스트, 데모 복원, 공동 감상 범위를 유지한다. DME 곡은 현재 세션의 대기열에서 사용할 수 있다. 서명 URL과 세션을 플레이어 상태에 저장하지 않는다.

## Drawing ID

기본값은 공개 음원 전용이다. 로그인 연동은 서버에서 발급자, 대상과 검증 키를 구성한 다음, 신뢰하는 API 원점을 검토하고 Music에 `NEXT_PUBLIC_DME_DRAWING_ID=true`를 추가해 다시 빌드한다. 로그인한 사용자는 기존 Supabase 클라이언트의 현재 액세스 토큰만 Authorization 헤더로 전달한다. 사용자가 바뀌면 플레이어와 카탈로그를 새로 만든다. DME가 인증을 검증한다. 서버 비밀키, refresh token, 관리자 자격 증명은 이 설정에 넣지 않는다. 실제 Drawing ID 프로젝트에 대한 통합 검증은 남아 있다.

## SDK 동기화

원본은 DME의 [sdk/drawing-media.ts](https://github.com/codingguy1026/Drawing-Media-Engine/blob/bc0ac765fed462ac07962b54d023abc626769aae/sdk/drawing-media.ts)다. 이 저장소는 비공개 DME에 빌드 시 접근할 필요가 없도록 동일 소스를 `lib/vendor`에 고정했다. 직접 편집은 원본에서 한다. 새 버전으로 갱신할 때는 먼저 두 체크아웃을 비교하고 차이를 검토한다.

```sh
node scripts/sync-dme-sdk.mjs ../Drawing-Media-Engine
# 원본 갱신을 적용하는 경우만 실행한다.
node scripts/sync-dme-sdk.mjs ../Drawing-Media-Engine --write
npm run typecheck
npm test
```
