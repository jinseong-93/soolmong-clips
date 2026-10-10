# Azure TTS 단어 경계 이벤트의 함정 (2026-10-11)

`microsoft-cognitiveservices-speech-sdk` 1.52.0, 음성 `ko-KR-InJoonNeural`, `koreacentral` 에서 실제 이벤트를 찍어 확인했습니다.

## 1. 단위는 100ns 틱

- `audioOffset` 과 `duration` 모두 100ns 틱입니다. ms 는 `/ 10_000`.
- 근거. "사십" 이 offset 500000(50ms), duration 4479160(448ms) 으로 왔고, 다음 단어가 5083330(508ms) 에 시작합니다.
- `result.audioDuration` 도 틱입니다. 76822500 → 7682ms 이고, WAV 크기((368792 − 44) ÷ 48000바이트/초)와 일치합니다.

## 2. `boundaryType` 은 문자열 enum

- 값이 `"WordBoundary"`, `"PunctuationBoundary"`, `"SentenceBoundary"` 입니다. `SpeechSynthesisBoundaryType[e.boundaryType]` 처럼 숫자 enum 역참조를 하면 `undefined` 가 나옵니다.
- 쉼표·물음표·마침표도 경계 이벤트로 오므로 `=== SpeechSynthesisBoundaryType.Word` 로 거릅니다.

## 3. 이벤트 도착 순서는 보장되지 않음

- `<bookmark mark="1"/>` 이벤트가 그보다 앞에 있는 단어("들어보셨어요")의 이벤트보다 먼저 왔습니다.
- 그래서 단어를 구간에 배정할 때 이벤트 순서를 쓰지 않고, 오프셋을 정렬해 "오프셋이 bookmark 이상인 마지막 구간" 으로 배정합니다.

## 4. 쉼표로 끝나는 구간에서 `duration` 이 구간 끝까지로 옴

- **증상.** 데이터시트 구간("직접 마셔보니 부드러움 사 점,") 의 단어가 모두 같은 시각(13228ms) 에 끝났습니다. 다음 단어 시작보다 최대 2초 늦습니다.
- **원인.** Azure 가 이 구간의 단어 duration 을 구간(쉼표) 끝까지로 보냅니다. 시작 오프셋은 정상입니다. 마침표로 끝나는 구간에서는 재현되지 않았습니다.
- **해결.** `assignSegments` 에서 각 단어의 `endMs` 를 다음 단어 `startMs` 로 자릅니다. 테스트에 실제 값을 넣었습니다(`packages/tts/src/tts.test.ts`).
