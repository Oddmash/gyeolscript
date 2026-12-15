# 정식 릴리즈 전 검증

[릴리즈 정책](release-policy.md)에 따라 글 서비스가 포함된 후보는 `v0.3.0-rc.2`다. 이전 후보 기록은 [v0.3.0-rc.1](https://github.com/Oddmash/gyeolscript/releases/tag/v0.3.0-rc.1)에 있다. 정식판 후보의 태그나 커밋을 기준으로 아래 결과를 기록한다. CI 대기나 실행 생략은 통과와 따로 표시한다.

| 검증 대상 | 완료 증거 |
| --- | --- |
| 실행 환경 | Linux, macOS ARM, Windows의 깨끗한 체크아웃에서 Node 24.12.0과 최신 Node 24로 각각 실행한 CI 결과 |
| 기존 사용 경로 | 기존 산술 CLI, 글 목록 파일럿, TypeScript + Zod 비교의 회귀 테스트와 글 등록·조회·재시작 테스트 |
| 소비 프로젝트 | TypeScript 컴파일과 경로 출력, Rust 컴파일과 Serde 입력 거절, 중첩 작업 목록 검사. 공간이 있는 작업 경로 포함 |
| 실패 동작 | 잘못된 계약·JSON·필드가 예상 종료 코드와 위치를 반환하고 stdout에 부분 결과를 출력하지 않는지 확인 |
| 실제 사용처와 복구 | Boundra의 생성 선언을 후보에서 다시 생성해 대조. 기존 선언으로 되돌린 깨끗한 작업본에서 기존 검증을 재실행 |
| 배포 소스 | 후보의 GitHub 소스 아카이브를 새 경로에 풀고 같은 여섯 환경에서 버전, 산술·계약 CLI, 소비 프로젝트 및 기준선을 확인 |
| 릴리즈 기록 | 후보 커밋, 플랫폼과 도구 버전, CI 링크, 알려진 제약, 호환성 정책을 담은 초안 |

소비 프로젝트를 로컬에서 실행하는 방법은 [예제 검증 문서](../examples/verification/README.md)에 있다. 실제 소비 프로젝트의 비교와 복구 절차는 [Boundra 검증](boundra-contract.md)과 [베타 동작](beta-contract.md)에 있다.

후보 태그가 가리키는 커밋으로 체크아웃, GitHub 소스 아카이브, Boundra 검증을 각각 실행한다.

```sh
gh workflow run verify.yml --ref v0.3.0-rc.2
gh workflow run verify.yml --ref v0.3.0-rc.2 -f source_archive=true
gh workflow run boundra-contract.yml --ref v0.3.0-rc.2
```

아카이브 실행은 GitHub가 해당 커밋에서 만든 압축 파일을 공백이 있는 새 경로에 푼다. 테스트는 Git 메타데이터 없이 실행된다. 세 실행의 커밋과 결과를 확인한 뒤 후보의 릴리즈 노트 초안에 링크한다.
