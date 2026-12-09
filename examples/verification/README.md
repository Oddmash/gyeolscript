# 베타 소비 프로젝트 검증

세 프로젝트는 CI에서 각각 새 임시 디렉터리에 복사된다. 계약 CLI를 별도 프로세스로 실행하고, 컴파일과 실행은 그 디렉터리의 생성 파일을 사용한다. 입력은 모두 이 검증에 맞춰 작성한 예제다.

| 프로젝트 | 정상 경로 | 실패 경로 |
| --- | --- | --- |
| 글 카탈로그 | 생성한 TypeScript 타입으로 소비자를 컴파일하고, 한글 제목과 이스케이프한 URL이 들어간 목록을 만든다. | 두 번째 글의 숫자 slug를 정확한 경로로 거절하고, 생성 타입을 어긴 소비 코드도 `tsc`에서 실패한다. |
| 릴리즈 검사기 | 생성한 Rust 레코드와 열거형으로 Cargo 빌드 후 canary와 stable 결정을 각각 출력한다. | 알 수 없는 채널, 누락된 버전, 추가 필드를 GyeolScript와 Rust가 각각 거절한다. Rust는 실패 시 stdout을 비운다. |
| CI 작업 목록 | 플랫폼별 배열과 선택 프로필을 읽고, 프로필 생략 시 소비자가 기본값을 넣은 작업 목록을 만든다. | 잘못된 프로필, 명시적 null, 배열 대신 null, 깨진 JSON을 거절한다. 하이픈이 든 플랫폼 키와 배열 번호를 진단에서 구분한다. |

Node.js 24.12.0 이상, pnpm, Cargo와 Rust 2024를 지원하는 Rust 툴체인이 필요하다.

```sh
pnpm --dir experiments/pilot-zod install --frozen-lockfile
node --test
node --test examples/verification/verify.mts
pnpm --dir experiments/pilot-zod run verify
```

생성 타입과 진단을 서로 다른 소비 코드에서 재현하기 위한 테스트다. 실제 연동 이력과 복구 절차는 [Boundra 비교 기록](../../docs/boundra-contract.md)에 있다.
