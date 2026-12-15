# HTTP 계약 서비스 예제

Node.js 24.12.0 이상에서 외부 의존성 없이 실행한다. `preview.gyeol`은 요청과 응답의 구조를 정의한다. Node는 HTTP 입출력을 맡고, `handler.gyeol`이 제목·슬러그를 검사해 미리보기 또는 오류를 반환한다. 서버가 시작될 때 요청·성공·오류 계약과 핸들러를 검사해 요청마다 재사용한다.

```sh
node examples/contract-http/server.ts
```

다른 터미널에서 요청을 보낸다.

```sh
curl -i http://127.0.0.1:3000/v1/preview \
  -H 'Content-Type: application/json' \
  -d '{"title":"키보드 포커스","slug":"keyboard-focus"}'
```

정상 요청은 HTTP 200과 `{"label":"키보드 포커스","href":"/articles/keyboard-focus"}`를 반환한다. 숫자 제목은 `422`와 `{"code":"invalid_contract","path":"$.title"}`을 반환한다. 잘못된 JSON은 400, 다른 미디어 유형은 415, 8 KiB를 넘는 본문은 413이다. 성공·오류 반환 레코드도 전송 전에 해당 계약을 검사한다.

같은 파일에서 소비자 선언을 생성할 수 있다.

```sh
node src/contract-cli.ts emit examples/contract-http/preview.gyeol PreviewResponse typescript
node src/contract-cli.ts emit examples/contract-http/preview.gyeol PreviewResponse rust
node --test examples/contract-http/server.test.ts
```

로컬 예제는 루프백 주소에서 동작한다. 실제 서비스에 적용할 때 서비스의 저장소, 인증, 배포 방식은 해당 서비스에서 결정한다. 다음 검증은 실제 소비 서비스 한 곳의 입출력을 이 구조로 연결하는 것이다. [서비스 런타임 문법](../../docs/service-runtime.md)에서 함수 호출과 분기, 호스트 경계를 확인할 수 있다.
