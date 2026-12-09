# GyeolScript 베타 동작

Node.js 24.12.0 이상에서 저장소의 검증된 태그를 체크아웃하고 명령을 실행한다. 두 CLI 실행에 패키지 설치가 필요하지 않다.

```sh
node src/contract-cli.ts --version
node src/contract-cli.ts --help
node src/cli.ts run examples/arithmetic.gyeol
node --test
```

## 소스 문법

- 산술 CLI는 [0.1 산술 문법](syntax-v0.1.md)을 유지한다. 전체 소스를 먼저 검사하고 오류가 있으면 출력하지 않는다.
- 계약 소스는 대문자로 시작하는 이름의 `contract` 및 `enum` 선언을 지원한다. 레코드 필드는 소문자로 시작하며 `name: Type;` 또는 `name?: Type;`으로 쓴다. 식별자는 ASCII 영문자와 뒤따르는 숫자로 구성한다.
- 기본형은 `string`이다. 선언한 이름, `Type[]`, `map<Type>`를 쓸 수 있다. 열거형은 `enum Severity { error; warning; }`처럼 소문자로 시작하는 문자열 값을 열거한다. 중복 이름과 순환 참조는 소스 오류다.
- 닫힌 레코드는 추가 키를 거절한다. `contract Name open`은 선언 바깥 키를 무시한다. 선택 필드는 생략할 수 있으며, 값이 주어지면 타입을 검사한다.

## CLI와 파일 형식

```text
node src/contract-cli.ts check <contract.gyeol> <Type> <input.json> [<root-field>]
node src/contract-cli.ts emit <contract.gyeol> <Type> <typescript|rust> [<output-name>]
```

| 종료 코드 | 계약 CLI 동작 |
| --- | --- |
| `0` | `check`는 성공 시 출력하지 않는다. `emit`은 선언을 stdout에 UTF-8 텍스트로 쓴다. `--help`와 `--version`은 stdout에 쓴다. |
| `1` | JSON 디코딩 또는 데이터 검증 실패. 파일과 첫 오류를 stderr에 표시한다. 데이터 오류는 `$`로 시작하는 경로를 표시한다. |
| `2` | 인자, 파일 접근, 계약 구문·정적 검사, 선언 생성 오류. stdout은 비어 있고 stderr에 진단이 나온다. 계약 소스 진단의 줄과 열은 1부터 센다. |

`check` 입력은 표준 JSON이다. `root-field`는 최상위 객체 키 하나이며 생략하면 문서 전체를 검사한다. `emit`은 필수 문자열 필드를 가진 닫힌 레코드와 문자열 열거형 한 개를 생성한다. Rust 출력은 Serde와 표준 `String`을 사용하는 모듈을 전제로 한다. `type`과 `self`처럼 Rust에 예약된 필드명도 JSON 키 그대로 읽는다. 명령이 직접 출력 파일을 열지 않으므로 파일을 교체할 때는 임시 파일에 먼저 생성하고 성공 후 교체한다.

위 소스·명령·종료 코드·결과 형식은 현재 베타의 문서화된 동작이다. 정식판 호환성 정책은 후속 버전에서 확정한다. 진단 설명 문구와 내부 모듈 경로는 바뀔 수 있다. 글 목록 파일럿의 소스 문법, 클래스, JSONC, Rust와 TypeScript의 임의 타입 생성은 현재 베타의 지원 범위 밖이다. Boundra의 규칙 ID, 예외 경로, 중복과 기본값 정책은 Boundra에서 유지한다.

## 실제 사용처 재검증

[Boundra 통합 PR](https://github.com/Oddmash/boundra/pull/294)의 변경 전과 적용 후를 각각 깨끗하게 체크아웃한다. 두 곳에서 아래 명령으로 기존 빌드를 검증한다.

```sh
pnpm install --frozen-lockfile
pnpm verify-example
```

GyeolScript 체크아웃에서 실제 입력의 정상·실패 결과와 두 소비 선언의 바이트를 비교한다.

```sh
node experiments/boundra-contract/compare.mts /path/to/baseline-boundra /path/to/adopted-boundra --adopted
```

복구 검증은 별도 Boundra 작업본에서 생성 파일과 연결부를 추가한 커밋 전체를 되돌리고 `pnpm verify-example`을 실행한다. 적용 상태와 복구 상태 모두 기존 conformance fixture와 선택 규칙 실패 테스트를 통과해야 한다.
