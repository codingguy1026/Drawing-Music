# Drawing Media Engine 연결

`feature/music-account-isolation`의 `3798dc6`에서 분기한 선택 기능이다. Studio 악보와 로컬 WAV 공급자는 그대로 동작한다. DME는 별도 프로세스다. 이 코드로 서버나 음악을 배포하지 않는다.

## 로컬 확인

1. DME의 Phase 1 안내에 따라 별도 개발용 서버를 열고 사용이 허가된 음원을 등록한다. 아래 예시는 DME가 `127.0.0.1:8051`, Music이 `localhost:3000`에서 실행되는 경우다.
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
- 기존 동기식 `MusicProvider.resolve`를 유지한다. ID에 `dme:`를 붙이고 검증한 32자리 ID, 설정한 원점, 두 프로필로만 공개 스트림 경로를 만든다. 실서버 검사는 두 프로필 모두 `/playback`과 대조한 뒤 반환된 바이트, CORS와 중간 지점 디코딩을 검증한다. 일회용 URL 단계에서는 재생 직전의 비동기 허가 절차가 추가로 필요하다.
- 서버가 각 스트림 요청에서 권리를 다시 검사한다. 목록을 받은 뒤 철회된 곡은 새 요청에서 차단된다. 이미 버퍼에 있는 소리를 회수할 수는 없다. 세션, 닉네임, 토큰을 DME로 보내지 않는다. Web Audio 사용을 위해 오디오를 익명 CORS로 읽는다.
- 음질은 목표 비트레이트 기준이다. 파형은 실제 PCM에서 얻은 160개 값이다. 커버가 없으면 기존 기본 이미지를 쓴다. BPM이 없으면 생략한다.
- 같은 AudioEngine에서 DME 재생과 대기열을 처리한다. Studio 전용 보관함, 재생 복원, 추천, 공동 감상 및 다운로드에는 DME 곡을 넣지 않는다. 계정 동기화와 지역별 권한은 이 변경에 포함하지 않았다.
