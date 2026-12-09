# Boundra 설정 계약 실험

첫 사용 후보는 Boundra의 `checkBoundaries` 설정 중 선택 규칙 부분이다. `pnpm verify-example`에서 Rust와 TypeScript 설정 선언을 비교하는 `check-config-drift`가 실행된다. Boundra #225는 경로가 지정된 예외를 추가하면서 두 선언과 비교 스크립트를 함께 바꿨다. #238도 심각도 타입을 추가하며 같은 세 파일을 바꿨다. 커밋 `35a0217a1f12906bf0995a5d6f1331f036ea2a70`은 `additionalRules: null`을 거절하도록 고쳤다.

비교의 기준 입력은 Boundra `60a2d5e7d33e6a7cd26c69a7b493cd8356c8d18a`의 공개 설정 fixture다. 실제 수정 이력이 있는 null 사례와 현재 테스트가 다루는 불완전한 예외도 재현한다. 기존 Rust 런타임의 규칙 검사와 프로젝트 빌드는 계속 사용한다.

## 소스 결정

다음은 실제 작업에서 요구한 선언의 축소 예다. 레코드 일부를 읽을 때는 `open`으로 알려진 필드만 검사한다. 선언의 다른 레코드는 추가 필드를 거절한다.

```gyeol
contract RuleException {
  rule: string;
  sourceFile: string;
  importPath: string;
  reason: string;
}
contract OptInRules open {
  additionalRuleExceptions?: RuleException[];
}
```

`reason: string`에서 세미콜론이 빠지면 파서 오류다. `reason: Missing;`처럼 선언되지 않은 이름을 참조하면 정적 오류다. 둘 다 설정 데이터나 출력 처리 전에 실패한다. `null`은 생략과 다르며, 존재하는 필드의 값은 선언한 타입과 일치해야 한다.

지원할 타입은 문자열, 문자열 열거형, 레코드, 배열, 문자열 키 사전이다. 선택 필드와 열린 레코드는 실행 중 검사에 쓰인다. Rust와 TypeScript 선언 출력은 이번 비교에 필요한 필수 문자열 전용 닫힌 레코드와 열거형을 지원한다. GyeolScript를 공개하지 않고도 소비자가 기존 Rust와 TypeScript 빌드에서 생성된 선언을 사용할 수 있게 한다.

## 비교 기준

- 기존 CLI가 받는 정상 입력과 거절하는 형식 오류를 같은 fixture로 확인한다.
- Rust와 TypeScript에서 생성한 예외 선언이 현재 선언과 같은 동작을 하는지 정상·실패 입력으로 검증한다.
- #225 또는 #238의 계약 변경을 재현하고, 바꾸는 선언 수와 검증 경로를 비교한다. 문서 및 동작 변경 비용과 생성 도구 유지 비용을 함께 기록한다.

## 확인한 결과

두 체크아웃을 같은 Boundra 리비전에서 만들고, 한쪽에서만 예외 레코드와 심각도 선언을 GyeolScript로 생성했다. 두 경로 모두 Node 24.14.0, pnpm 11.25.0, Cargo 1.94.0의 `pnpm verify-example`을 통과했다. 여기에는 31개 필드의 Rust·TypeScript 비교와 Rust 워크스페이스 테스트가 포함된다.

| 입력 | 기존 Boundra와 생성 선언을 쓰는 Boundra | GyeolScript 사전 검사 |
| --- | --- | --- |
| 실제 conformance fixture | 두 경로 모두 성공. 구조화된 CLI 결과 동일 | 성공 |
| 실제 수정 이력의 `additionalRules: null` | 두 경로 모두 종료 코드 2. `checkBoundaries.additionalRules`와 1행 42열을 반환 | `$.checkBoundaries.additionalRules: Expected array, received null.` |
| 실제 예외 fixture에서 `reason` 누락 | 두 경로 모두 종료 코드 2. 배열 필드 이름과 `missing field reason`을 반환 | `$.checkBoundaries.additionalRuleExceptions[0].reason: Missing required field.` |

#238의 **심각도 값 선언 부분**을 재현했다. 기존 PR은 Rust 열거형, TypeScript 합집합, 비교 스크립트를 함께 변경했다. 현재의 생성 구조에서는 스키마의 `warning;` 한 줄이 양쪽 선언을 재생성한다. 실제 #238의 런타임 출력 처리, 호출부, 문서 변경은 그대로 필요하다. 생성 슬롯 연결은 일회성 비용이고, 이후 선언 변경에는 비공개 생성 도구를 실행하는 단계가 든다.

이 결과로 Boundra 적용을 검토할 근거가 생겼다. 설정의 기본값, 경로 정책 및 규칙의 유효성은 기존 Boundra 구현이 판단한다. GyeolScript의 사전 검사는 표준 JSON과 선언으로 표현한 구조에 한정되며 JSONC와 규칙 적용 결과는 비교 범위에서 제외했다.

## 재현

같은 Boundra 리비전에서 체크아웃 두 개를 만든다. `generate.mts`는 두 번째 체크아웃에서 두 파일을 다시 쓰므로 임시 작업본을 넘긴다.

```sh
node experiments/boundra-contract/generate.mts /path/to/generated-boundra
pnpm --dir /path/to/baseline-boundra install --frozen-lockfile --ignore-scripts
pnpm --dir /path/to/generated-boundra install --frozen-lockfile --ignore-scripts
pnpm --dir /path/to/baseline-boundra verify-example
pnpm --dir /path/to/generated-boundra verify-example
node experiments/boundra-contract/compare.mts /path/to/baseline-boundra /path/to/generated-boundra
```

공개 Boundra 빌드에는 공개 설정에서 생성한 두 선언만 제공한다. 생성과 대조는 비공개 GyeolScript CI에서 수행할 수 있고, Boundra의 기존 빌드는 결과 파일로 계속 실행한다.

## 적용 검증

[Boundra 적용 PR](https://github.com/Oddmash/boundra/pull/294)은 생성된 Rust와 TypeScript 선언을 기존 빌드 입력으로 연결한다. `v0.2.0-dev`가 생성한 파일을 사용하고, 기존 검증기와 31개 필드의 비교를 유지한다. [Boundra CI](https://github.com/Oddmash/boundra/actions/runs/48235036412)

`v1.0.0-rc.1`의 GitHub 소스 아카이브를 새로 내려받아 Node 24.12.0과 24.14.0에서 기본 테스트 35개를 각각 실행했다. RC에서 생성한 두 선언은 Boundra에 반영하는 파일과 바이트 단위로 일치했다. 이전 선언을 복원한 소비 프로젝트도 `pnpm verify-example`을 통과했다. [RC 검증](https://github.com/Oddmash/gyeolscript/actions/runs/48235376659)

## 후보에서 적용과 복구 재검증

`Boundra contract comparison`을 후보 리비전에서 실행한다. 비교 워크플로는 기존 병행 비교에 더해 다음 두 경로를 검증한다.

- Boundra의 [실제 적용 커밋](https://github.com/Oddmash/boundra/commit/cfd32c6df2895b3cc2aecca15fefb22c09b11599)에서 `pnpm verify-example`을 실행한다. 같은 실행에서 후보의 생성 선언을 Boundra에 커밋된 두 파일과 바이트 단위로 비교하고, 실제 CLI의 정상·실패 결과를 대조한다.
- 같은 적용 커밋에서 깨끗한 임시 작업본을 만든 뒤, 생성 선언을 도입한 [커밋](https://github.com/Oddmash/boundra/commit/43f96fc8d47753432e95f63746ed53bed26c6f1f)을 되돌린다. Rust·TypeScript 설정 소스와 비교 스크립트가 적용 전과 같은지 확인하고 `pnpm verify-example`을 다시 수행한다.
