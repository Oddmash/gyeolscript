# 소비자 호환성과 후보 사용 안내

## N1. 후보와 배포 경로

현재 내부 소비자는 **`v0.3.0-rc.1`**의 커밋 `49d9ceab5007d14fc1421f2ebb0e836bc9d6e304`를 검증 기준으로 사용한다. 이 안내를 처음 검증할 당시의 후속 변경은 테스트와 문서에 한정됐다. 이후 추가된 HTTP 예제와 내부 진입점을 아카이브로 배포할 때는 별도 후보 리비전에서 검증한다. 현재 [GitHub Release](https://github.com/Oddmash/gyeolscript/releases/tag/v0.3.0-rc.1)는 비공개 저장소의 프리릴리즈로 발행됐다. 앞서 생성한 `v1.0.0-rc.1`은 별도 프리릴리즈 기록이며 이 후보나 안정판을 대신하지 않는다. 최종 버전 번호와 배포 공개 여부는 이번 작업에서 변경하지 않는다.

같은 후보 커밋에서 [체크아웃 CI](https://github.com/Oddmash/gyeolscript/actions/runs/48242787114), [소스 아카이브 CI](https://github.com/Oddmash/gyeolscript/actions/runs/48242787135), [Boundra 적용·복구 CI](https://github.com/Oddmash/gyeolscript/actions/runs/48242787253)가 통과했고 해당 릴리즈 노트에 링크돼 있다. 태그를 바꾸면 [세 검증을 새 커밋에서 다시 실행](release-verification.md)한다.

### 깨끗한 환경에서 사용하기

비공개 저장소를 읽을 권한과 Node.js 24.12.0 이상이 필요하다. CLI 사용에 pnpm 설치는 필요하지 않다. Git을 쓰지 않는 소비자는 같은 태그의 승인된 소스 아카이브를 새 경로에 풀고 동일한 명령을 실행한다.

```sh
git clone --branch v0.3.0-rc.1 https://github.com/Oddmash/gyeolscript.git gyeolscript-rc
cd gyeolscript-rc
git rev-parse HEAD
node src/contract-cli.ts --version
node src/contract-cli.ts check examples/verification/catalog/catalog.gyeol Catalog examples/verification/catalog/input.json
node src/contract-cli.ts emit fixtures/boundra/opt-in-rules.gyeol RuleException typescript BoundraRuleException
node src/contract-cli.ts emit fixtures/boundra/opt-in-rules.gyeol RuleException rust RawRuleException
```

`git rev-parse HEAD`는 위 커밋을, `--version`은 `0.3.0-rc.1`을 출력한다. 정상 `check`는 종료 코드 0에 stdout과 stderr가 비어 있다. `emit`은 요청한 이름의 TS 인터페이스 또는 Rust 선언을 stdout으로 반환한다. GitHub에서 새로 내려받은 후보 아카이브로 버전, 검사, 두 선언 출력을 재현했다.

되돌릴 때는 현재 폴더나 태그를 덮어쓰지 않는다. 별도 폴더에 이전 검증 태그 `v0.3.0-beta.1`을 받아 버전과 일반 계약을 확인한 뒤, 아래 재현에서 해당 소비 계약이 베타로 돌아갈 수 있는지 확인한다. Boundra의 공개 빌드는 커밋된 생성 파일을 사용하므로 비공개 저장소 자격증명이 필요 없다.

### 버전 간 롤백 확인

현재 저장소에서 새로 풀어 둔 두 소스 디렉터리를 지정한다. 추가 패키지 설치는 필요 없고, 두 소스는 수정하지 않는다. 이 명령은 버전 문자열도 확인하므로 인자를 뒤집거나 다른 버전으로 실행하면 실패한다.

```sh
node experiments/release-compatibility/replay.mts /path/to/gyeolscript-beta /path/to/gyeolscript-rc
```

GitHub에서 내려받은 베타와 RC 소스로 실행한 결과다.

| 같은 입력 및 명령 | 결과 |
| --- | --- |
| 정상 JSON, 필수 문자열 누락·타입 불일치, 잘못된 JSON | 두 버전의 종료 코드와 stdout·stderr가 동일했다. 잘못된 필드는 `$.exceptions[0].reason`을 가리켰다. |
| 일반 레코드·열거형의 TypeScript와 Rust 생성 | 두 버전의 출력 바이트가 일치했다. 예약 이름을 포함한 소스도 TypeScript 출력은 일치했다. |
| Rust의 `type`, `self` 필드 및 `self` 열거 값 | 베타는 생성을 거절했다. RC는 생성된 Rust 이름과 실제 JSON 키를 분리한다. |
| Rust의 `String` 선언 | 베타는 자기 타입을 필드에 그대로 내보낸다. RC는 표준 `String`을 사용한다. [RC Rust 소비 프로젝트 테스트](../examples/verification/verify.mts)에서 실제 선언을 컴파일한다. |

따라서 **검증한 공통 계약의 소비 경로만** 기존 베타로 되돌릴 수 있다. Rust 예약 이름 또는 `String` 선언의 재생성이 필요한 소비자는 베타로 바꾸지 않는다. 이미 생성된 파일로 빌드하는 경로와 소스에서 재생성하는 경로도 구분해야 한다. 검증하지 않은 계약의 롤백 안전성까지 보장하지 않는다.

## N2. 현재 호환성 범위와 회귀 테스트

아래 표는 [현재 계약 동작](beta-contract.md)에서 소비자가 의존하는 부분과 검증 위치를 연결한다. 안정판 호환성 후보는 문법, 인자와 종료 코드, stdout·stderr의 역할, 진단 위치 형식, 생성 선언이 표현하는 JSON 이름과 타입이다. 오류 설명의 문장 전체, 내부 import 경로와 생성 코드의 들여쓰기는 안정성 약속이 아니다. Boundra에 커밋되는 생성 파일만 의도하지 않은 변경을 막기 위해 바이트 단위로 비교한다.

| 소비자 계약 | 기존 및 추가 검증 |
| --- | --- |
| 산술 문법과 오류 전 미실행 | [산술 CLI 테스트](../src/cli.test.ts)에서 우선순위, 괄호, 세미콜론과 부분 출력 방지를 검사한다. |
| 계약 문법, 구문·정적 오류와 소스 위치 | [계약 테스트](../src/contracts/contracts.test.ts)에서 알 수 없는 타입, 중복·순환, 구문 오류의 1부터 시작하는 위치를 검사한다. |
| CLI 인자·종료 코드·출력 스트림 | 같은 테스트에서 정상 검사 0, JSON·데이터 오류 1, 인자·파일·지원하지 않는 생성 오류 2를 확인한다. 인자가 빠지거나 넘치는 경우, 알 수 없는 타입·대상, 없는 파일 및 생성 실패의 빈 stdout을 추가 검증한다. |
| 데이터 진단 경로 | [계약 테스트](../src/contracts/contracts.test.ts)와 [소비 프로젝트 테스트](../examples/verification/verify.mts)에서 배열 인덱스, 따옴표가 필요한 키, 명시적 `null`과 필드 누락을 구분한다. CLI의 `root-field`가 점을 포함한 키도 경로가 아닌 리터럴 키 하나로 취급하는지 검증한다. |
| TypeScript와 Rust 선언의 이름·타입 | 소비 프로젝트에서 TS 선언을 컴파일하고 Rust의 Serde 이름 매핑을 검증한다. 같은 입력에서 필수 필드가 없거나 숫자를 문자열 자리에 둔 경우를 GyeolScript 검사와 각 소비자 검사 양쪽에 적용한다. TS의 부정 검증은 JSON을 직접 실행하는 것이 아니라 해당 값을 넣은 선언 사용 코드를 `tsc`로 검사한다. |
| Boundra의 생성 파일 | 후보에서 Rust·TS 선언 두 파일을 재생성해 [적용 검증 커밋](https://github.com/Oddmash/boundra/commit/cfd32c6df2895b3cc2aecca15fefb22c09b11599)과 [확인 당시 main](https://github.com/Oddmash/boundra/commit/dba9db34b8fcfd715f76592b9cfb458477dc426f)의 파일과 바이트 단위로 대조했다. 두 리비전에서 모두 일치했다. 소비 레포에 변경을 쓰지 않았다. |

재현하려면 루트에서 `node --test`를 실행한다. 소비 프로젝트는 TypeScript 비교 의존성 및 Cargo가 필요하며, [검증 예제 안내](../examples/verification/README.md)의 명령을 따른다. 새 테스트는 현재 작업 리비전에만 있다. 기존 RC CI로 새 테스트까지 실행했다고 간주하지 않는다.

## N3. 새 생성 기능은 보류

확인한 GyeolScript와 Boundra의 열린 작업에서, 현재 생성기가 막고 있는 구체적인 두 번째 소비 계약을 찾지 못했다. [Boundra #288](https://github.com/Oddmash/boundra/issues/288)은 경계 검사 자체의 안정성에 관한 요청이지 생성기 타입 확대 요청이 아니다. 소비 예제 세 개는 회귀 테스트이지 실제 두 번째 도입 프로젝트가 아니다.

현재 세트를 유지하고, 새 요청이 들어오면 실제 계약·입력 및 양 언어의 기대 동작을 먼저 확보한다. 그때 기존 수동 선언 방식과 변경 비용을 비교한다. 그 전에는 선택 필드·중첩 레코드 생성, 여백 도입, 공개 채널을 추가하지 않는다.
