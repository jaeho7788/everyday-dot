# Everyday dot

하루에 점 하나로 운동을 기록하는 웹앱입니다. 운동 기록은 이 저장소에 없고, 비공개 저장소 `everyday-dot-data`의 `records.json`에 저장됩니다.

- 사용법: [PDF](manual/everyday-dot-manual.pdf), [웹 페이지](https://jaeho7788.github.io/everyday-dot/manual/). 원본은 `manual/index.html`이고, PDF는 이 페이지를 크롬에서 A4로 인쇄한 것입니다. 그림 속 기록은 예시입니다.
- 시험: `node --test`
- 앱 파일을 고치면 `sw.js`의 `VERSION`을 시험이 알려 주는 값으로 바꿉니다. 그래야 휴대폰이 새 버전을 받습니다.
