# GyeolScript 파일럿과 TypeScript + Zod 비교

**실제 프로젝트 도입은 보류한다.** P01~P10에서는 두 구현이 같은 출력을 만들고 같은 잘못을 막았다. GyeolScript의 진단은 수정할 호출 전체를 가리키지만 TypeScript도 문제가 된 인자를 직접 가리킨다. 필수 필드 하나를 더할 때 두 구현 모두 코드 파일 한 곳을 바꿨고, 검증과 타입 선언은 Zod 쪽이 덜 중복됐다. 이 사례만으로 별도 언어의 실행과 학습 비용을 감당할 이유가 확인되지 않았다.

## 재현

저장소 루트에서 Node.js 24로 실행한다. 아래 결과는 Node.js 24.14.0과 pnpm 11.25.0에서 확인했다.

```sh
node --test
node src/cli.ts run examples/arithmetic.gyeol
pnpm --dir experiments/pilot-zod install --frozen-lockfile
pnpm --dir experiments/pilot-zod run verify
```

최초 파일럿 비교에서 루트 Node 테스트는 31개 통과(산술 14개, P1 13개, P2 4개)했고 산술 예제는 `7`을 출력했다. 별도 비교 프로젝트는 TypeScript 5.9.3으로 양성 경로를 검사하고 Zod 4.6.7로 런타임 비교 테스트 11개를 통과했다. 비교 테스트 안에서 P09의 음성 TypeScript 파일을 별도 `tsc --noEmit` 실행으로 검사한다. 예상 오류로 실패해야 그 테스트가 통과한다. GyeolScript 루트에 Zod나 TypeScript 의존성을 추가하지 않았다.

비교 테스트는 반환값뿐 아니라 양쪽 경로의 검증·변환 호출도 직접 검사한다. P08은 양쪽 검증기를 호출하지 않고, P09는 GyeolScript 평가기·검증기·변환기를 호출하지 않는다. P10은 성공 시 변환기에 전달된 값까지 비교하고, 필드 오류나 잘못된 JSON에서 양쪽 변환 호출이 0회인지 확인한다.

## 실제 결과

| 사례 | GyeolScript 결과 | TypeScript + Zod 결과 |
| --- | --- | --- |
| P01 | 입력 순서대로 `label`과 `href`만 있는 카드 두 개. 입력 불변 | 같은 카드 두 개. 변환기는 스키마가 추출한 행만 받음 |
| P02 | `[]` | `[]` |
| P03 | `articles`, `missing_field`, 기대 `array` | `articles`. `Invalid input: expected array, received undefined` |
| P04 | `articles`, `type_mismatch`, `array` / `object` | `articles`. `Invalid input: expected array, received object` |
| P05 | `articles[2].title`, `type_mismatch`, `string` / `number`. 변환 0회, 출력 없음 | `articles[2].title`. `Invalid input: expected string, received number`. 변환 0회, 출력 없음 |
| P06 | `articles[0]`, `type_mismatch`, `object` / `null` 또는 `array` | `articles[0]`. `Invalid input: expected object, received null` 또는 `Invalid input: expected object, received array` |
| P07 | `articles[0].url`, `missing_field`, 기대 `string` | `articles[0].url`. `Invalid input: expected string, received undefined` |
| P08 | `invalid_json`, `Input is not valid JSON.` 검증·변환 0회 | 같은 디코딩 진단. Zod 검사·변환 0회 |
| P09 | `cards(input);`의 1:1~1:13(끝 제외). `cards requires validated input. Pass validate(input).` 평가 0회 | `negative/raw-input.ts(4,9)`. `error TS2345: Argument of type 'unknown' is not assignable to parameter of type 'readonly { title: string; url: string; }[]'.` 타입 검사에서 중단되며 실행하지 않음 |
| P10 | 검증한 P01은 같은 카드 두 개. P05는 같은 데이터 오류, 변환 0회 | 같은 카드와 데이터 오류. 음성 입력에서는 변환 0회 |

Zod 원문 진단은 위와 같다. 비교 코드가 Zod의 첫 오류를 파일럿의 `missing_field` 또는 `type_mismatch`로 바꾸되 스키마가 어떤 값을 받는지는 바꾸지 않는다. GyeolScript의 소스 검사는 호스트 진입점에 포함된다. TS 쪽에서 같은 보호를 받으려면 `tsc`가 실패하면 실행하지 않는 작업 흐름이 필요하다. Node의 타입 제거만으로는 P09를 막지 못한다.

## 필수 필드 변경 실험

임시 복사본 양쪽에 필수 문자열 `summary`를 추가하되, 카드는 기존대로 `label`과 `href`만 반환하도록 했다. 원래 P01은 양쪽 모두 `articles[0].summary`에서 `missing_field`를 반환했다. 모든 항목에 `summary`를 채운 P01은 양쪽 모두 이전과 동일한 카드 두 개를 반환했다. TypeScript 양성 검사도 통과했다. 이 변경은 본 계약에 반영하지 않았다.

| 구현 | 변경한 파일 | 실제 수정 |
| --- | --- | --- |
| GyeolScript | `src/pilot/validate-articles.ts` | `Article` 필드, 필수 여부와 타입 검사, 성공 결과에 값을 복사하는 부분을 함께 수정 |
| TS + Zod | `experiments/pilot-zod/baseline.ts` | 객체 스키마에 `summary: z.string()` 한 줄 추가. 검증 후 타입은 스키마에서 추론 |

## 비교하지 않은 것

실제 여백 입력, 프론트 빌드 연동과 되돌리기, 대규모 입력의 성능, 학습 시간, 여러 개의 오류가 동시에 있을 때의 전체 오류 수집은 비교하지 않았다. URL 형식과 링크 안전성도 검증하지 않는다. 도입이 보류됐으므로 실제 입력을 받는 곳에는 적용하지 않는다.
