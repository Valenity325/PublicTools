# PublicTools

브라우저에서 바로 쓰는 도구를 모으는 공개 저장소입니다. 카탈로그에서 분야별로 찾아보고 도구를 직접 써 볼 수 있습니다.

- [도구 카탈로그](https://valenity325.github.io/PublicTools/)
- [메트로놈](https://valenity325.github.io/PublicTools/tools/metronome/) · 탭 템포, 박자표 4종, 박 분할, 시스템 미디어 제어를 지원합니다. 숫자 1–4로 분할을, Q/W/E/R로 박자표를 바꿀 수 있습니다.

## 새 도구 추가

1. `tools/<slug>/index.html`에 실행 페이지를 넣습니다. 표지와 홈 화면용 아이콘은 도구별로 관리합니다. 아이콘을 제공할 때는 도구 HTML의 `apple-touch-icon`과 [웹 앱 매니페스트](tools/metronome/manifest.webmanifest)를 해당 도구 폴더에 연결합니다.
2. [도구 목록](catalog/tools.js)의 배열에 `slug`, `name`, `category`, `description`을 추가합니다. 필요하면 `features`, `keywords`, `cover`를 지정합니다. 표지 파일명은 해당 도구 폴더를 기준으로 씁니다.
3. 로컬에서 카탈로그 검색, 미리 보기, 도구 열기를 확인하고 `main`에 푸시합니다. 목록에 쓴 분야가 필터에 자동으로 나타납니다.

## 로컬에서 보기

저장소 루트에서 다음 명령을 실행하고 브라우저로 [로컬 카탈로그](http://localhost:8000/)를 엽니다.

```sh
python3 -m http.server 8000
```

메트로놈은 [단일 HTML 파일](tools/metronome/index.html)만 저장해도 오프라인에서 실행할 수 있습니다. 아이폰에서 홈 화면에 추가하려면 Safari로 위 메트로놈 주소를 열고 공유 메뉴에서 **홈 화면에 추가**를 선택하세요.
