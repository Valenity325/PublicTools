# PublicTools

브라우저에서 바로 쓰는 도구를 모으는 공개 저장소입니다. 카탈로그와 각 도구는 기기의 언어 우선순위에 따라 한국어 또는 영어로 열립니다. 두 언어가 모두 없으면 영어로 표시합니다. 상단에서 고른 언어는 모든 도구가 공유합니다.

- [도구 카탈로그](https://valenity325.github.io/PublicTools/)
- [메트로놈](https://valenity325.github.io/PublicTools/tools/metronome/) · 탭 템포, 박자표 4종, 박 분할, 시스템 미디어 제어를 지원합니다. 숫자 1–4로 분할을, Q/W/E/R로 박자표를 바꿀 수 있습니다.
- [현악기 튜너](https://valenity325.github.io/PublicTools/tools/tuner/) · 우쿨렐레(High G 또는 Low G), 표준 6현 기타, 바이올린을 조율합니다. **마이크 켜기**를 누르고 개방현을 하나씩 연주하면 줄 번호와 음정 차이(센트)가 표시됩니다. 줄을 직접 선택해 기준음을 들을 수도 있습니다.

## 새 도구 추가

1. `tools/<slug>/index.html`에 실행 페이지를 넣습니다. 표지와 홈 화면용 아이콘은 도구별로 관리합니다. 아이콘을 제공할 때는 도구 HTML의 `apple-touch-icon`과 [웹 앱 매니페스트](tools/metronome/manifest.webmanifest)를 해당 도구 폴더에 연결합니다.
2. [도구 목록](catalog/tools.js)의 배열에 `slug`, `name`, `category`, `description`을 추가합니다. `features`, `keywords`, `cover`는 선택 사항입니다. 영어 이름·분야·설명과 언어별 표지는 같은 항목의 `translations.en`에 넣습니다. 표지 파일명은 해당 도구 폴더를 기준으로 씁니다.
3. 로컬에서 카탈로그 검색, 미리 보기, 도구 열기를 확인하고 `main`에 푸시합니다. 목록에 쓴 분야가 필터에 자동으로 나타납니다.

## 로컬에서 보기

저장소 루트에서 다음 명령을 실행하고 브라우저로 [로컬 카탈로그](http://localhost:8000/)를 엽니다.

```sh
python3 -m http.server 8000
```

메트로놈은 [단일 HTML 파일](tools/metronome/index.html)만 저장해도 오프라인에서 실행할 수 있습니다. 아이폰에서 홈 화면에 추가하려면 Safari로 위 메트로놈 주소를 열고 공유 메뉴에서 **홈 화면에 추가**를 선택하세요.

튜너는 마이크 입력을 기기 안에서 분석합니다. 마이크를 사용하려면 HTTPS 또는 [로컬 튜너](http://localhost:8000/tools/tuner/)에서 마이크 접근을 허용하세요. 기준음은 마이크 없이 들을 수 있습니다. A4는 기본 440 Hz이며 430–450 Hz 범위에서 조정할 수 있습니다.

[공통 언어 코드](catalog/language.js)를 수정한 뒤에는 `python3 scripts/build-standalone.py`와 `python3 scripts/build-standalone.py --tool tuner`로 두 도구에 반영합니다. 아이콘까지 내장한 단일 파일은 `--output metronome.html` 또는 `--tool tuner --output tuner.html`로 내보냅니다.
