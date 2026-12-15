# 글 등록과 조회 서비스

Node.js 24.12.0 이상에서 저장소 루트의 명령으로 실행한다. 저장 파일의 상위 디렉터리는 미리 만든다.

```sh
node examples/article-service/server.ts ./articles.local.json
```

다른 터미널에서 등록한다.

```sh
curl -i http://127.0.0.1:3001/v1/articles \
  -H 'Content-Type: application/json' \
  -d '{"title":"키보드 포커스","slug":"keyboard-focus","tags":["a11y"]}'
curl http://127.0.0.1:3001/v1/articles
```

등록은 HTTP 201, 생성한 레코드와 `Location` 헤더를 반환한다. `GET /v1/articles`로 목록을 읽고 `Location`의 경로에서 글 하나를 읽을 수 있다. 같은 슬러그는 409, 선언과 다른 입력은 422와 해당 경로를 반환한다. 예를 들어 태그 배열에 숫자가 있으면 경로는 `$.tags[0]`이다. 서버를 내렸다가 같은 파일로 다시 시작하면 같은 레코드를 읽는다.

[handlers.gyeol](handlers.gyeol)은 등록 규칙, 글과 목록의 응답 구성을 맡는다. Node는 HTTP 입출력과 ID 생성, 버전이 있는 JSON 파일 저장을 맡는다. 동시에 요청이 들어와도 한 프로세스에서 중복 검사와 파일 교체를 순서대로 수행하고, 쓰기를 마친 결과만 메모리에 반영한다.

이 예제의 실행 조건은 루프백 주소, 저장 파일당 하나의 쓰기 프로세스, 최대 1,000개 글이다. 여러 프로세스가 같은 데이터를 쓰는 서비스라면 공유 저장소 어댑터를 사용한다. 계약과 맞지 않는 기존 파일은 시작 단계에서 오류를 반환하며 원본 파일을 보존한다.

```sh
node --test examples/article-service/server.test.ts
```
