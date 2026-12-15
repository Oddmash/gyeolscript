# 서비스 로직 런타임

## 첫 문법 결정

서비스 모듈은 타입을 명시한 함수 선언으로 구성한다. 매개변수와 지역 바인딩은 블록 범위를 가지며 같은 이름을 다시 선언할 수 없다. `if`는 불리언을 요구한다. 모든 함수 경로에 명시적인 `return`이 있어야 한다. 표현식에는 문자열, 불리언, 변수, 함수 호출, 문자열 연결 `+`, 동일 타입의 스칼라 비교 `==`, `!`, 레코드 리터럴을 지원한다. 레코드 키는 식별자이며 타입은 문자열 필드의 집합이다. 순환 호출을 실행 전에 거절한다.

```gyeol
function label(title: string): string {
  if (title == "") { return "Untitled"; }
  return trim(title);
}
```

실패 예제에서는 `if (title)`을 작성한다. 파싱은 성공하지만 정적 검사에서 조건에 문자열을 전달한 위치를 보고한다. 알 수 없는 함수, 인자 수·타입 불일치, 반환 누락도 실행 전에 확인한다.

Node는 파일 읽기와 HTTP를 처리한다. 런타임은 순수한 함수 평가와 문자열 내장 함수 `trim`, `isSlug`를 제공한다. `isSlug`는 소문자 ASCII 영숫자를 하이픈으로 연결한 문자열을 받는다. HTTP 호스트는 요청 계약을 통과한 값을 함수에 넘기고, 반환 레코드는 성공 또는 오류 계약으로 검사한다. 문법은 기존 산술·계약 진입점과 분리한다.

HTTP 예제의 [handler.gyeol](../examples/contract-http/handler.gyeol)에 실제 서비스 함수가 있다. 호출마다 지역 범위와 10,000단계 예산을 새로 만들며, 문자열 연결 결과는 65,536 UTF-16 코드 단위까지 허용한다. 로컬 소스는 호스트가 제공하고 HTTP 본문은 이미 검사한 함수의 데이터 인자로 전달한다.

```sh
node --test src/service-language/service-language.test.ts examples/contract-http/server.test.ts
node examples/contract-http/server.ts
```

## 등록·조회 API의 데이터 타입 결정

함수 시그니처는 유한한 `number`, 배열 `T[]`, 필드가 정해진 레코드 `{ title: string; tags: string[]; }`를 지원한다. 레코드 필드는 선언한 이름과 타입으로 읽고, 배열 리터럴은 같은 타입의 항목으로 구성한다. 빈 배열은 구체적인 배열 타입에 맞춰 사용할 수 있다. 배열 인덱스는 0부터 시작하며 범위를 벗어나면 실행 오류를 반환한다. `+`는 문자열 연결 또는 유한한 숫자의 합을 처리한다. 타입 변환은 없고, 기존 `record` 반환은 문자열 필드에 대한 호환 경로로 유지한다.

정상 예제는 `function first(input: { tags: string[]; }): string { return input.tags[0]; }`이다. `input.missing`은 실행 전에 존재하지 않는 필드로 진단한다. 호스트가 배열의 원소나 레코드 필드에 다른 타입을 넘기면 정확한 값 경로를 반환하고 함수를 실행하지 않는다.
