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

지원할 타입은 문자열, 문자열 열거형, 레코드, 배열, 문자열 키 사전이다. 선택 필드와 열린 레코드는 실행 중 검사에 쓰인다. Rust 선언 출력은 이번 비교에 필요한 닫힌 레코드와 열거형부터 지원한다. GyeolScript를 공개하지 않고도 소비자가 기존 Rust와 TypeScript 빌드에서 생성된 선언을 사용할 수 있게 한다.

## 비교 기준

- 기존 CLI가 받는 정상 입력과 거절하는 형식 오류를 같은 fixture로 확인한다.
- Rust와 TypeScript에서 생성한 예외 선언이 현재 선언과 같은 동작을 하는지 정상·실패 입력으로 검증한다.
- #225 또는 #238의 계약 변경을 재현하고, 바꾸는 선언 수와 검증 경로를 비교한다. 문서 및 동작 변경 비용과 생성 도구 유지 비용을 함께 기록한다.
