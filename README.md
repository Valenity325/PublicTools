# PublicTools

브라우저에서 바로 쓰는 도구를 모으는 공개 저장소입니다. 카탈로그와 각 도구는 기기의 언어 우선순위에 따라 한국어 또는 영어로 열립니다. 두 언어가 모두 없으면 영어로 표시합니다. 상단에서 고른 언어는 모든 도구가 공유합니다.

- [도구 카탈로그](https://valenity325.github.io/PublicTools/)
- [메트로놈](https://valenity325.github.io/PublicTools/tools/metronome/) · 탭 템포, 박자표 4종, 박 분할, 시스템 미디어 제어를 지원합니다. 숫자 1–4로 분할을, Q/W/E/R로 박자표를 바꿀 수 있습니다.
- [현악기 튜너](https://valenity325.github.io/PublicTools/tools/tuner/) · 우쿨렐레(High G 또는 Low G), 표준 6현 기타, 바이올린을 조율합니다. **마이크 켜기**를 누르고 개방현을 하나씩 연주하면 줄 번호와 음정 차이(센트)가 표시됩니다. 줄을 직접 선택해 기준음을 들을 수도 있습니다.
- [코드 채보](https://valenity325.github.io/PublicTools/tools/chords/) · Apple Music 공유 링크로 코드표를 찾거나 음원에서 시간별 코드 진행을 분석합니다. 기타와 우쿨렐레 운지법을 보고 코드표를 수정하거나 텍스트로 저장할 수 있습니다.

## 코드 채보 사용하기

- **Apple Music**에서 **노래 공유 → 링크 복사**를 선택하고 링크를 붙여넣은 뒤 **코드표 찾기**를 누르세요. 앨범 링크라면 수록곡을 고른 뒤 한 번 더 누르세요. 마이크나 Apple Music 로그인 없이 절과 후렴 등 구간별 코드를 볼 수 있습니다. 일치하는 자료가 없으면 네이버와 Google에서 곡명과 가수명으로 검색할 수 있습니다.
- **음원 열기**에서 MP3, WAV 등 브라우저가 읽을 수 있는 파일을 선택하세요. 코드표에서 구간을 누르면 그 위치로 이동합니다. 반복 버튼으로 선택한 코드만 연습하거나 재생 속도를 바꿀 수 있습니다.
- **탭 소리 공유**는 PC Chrome에서 사용하세요. 다른 탭에 음악을 준비하고 공유 창에서 그 탭을 선택한 뒤 오디오 공유를 켜세요. 분석을 시작한 뒤 곡을 재생하세요. 공유할 권한이 있는 소리만 사용하세요. 일부 플레이어는 소리 공유를 제한합니다.
- **마이크**는 직접 연주한 소리나 다른 기기의 스피커 소리를 받습니다. 휴대폰의 다른 앱에서 재생 중인 소리는 직접 받을 수 없습니다.

링크 검색에는 인터넷 연결이 필요합니다. 곡 또는 앨범 번호와 국가 코드로 [Apple의 공개 조회 API](https://developer.apple.com/library/archive/documentation/AudioVideo/Conceptual/iTuneSearchAPI/LookupExamples.html)에서 곡 정보를 확인하고, [MIDI Guitar의 공개 색인](https://github.com/avivvax/midi-guitar#chordonomicon-song-index)에서 제목과 아티스트가 일치하는 코드표를 찾습니다. 원곡과 조나 편곡이 다를 수 있으며 재생 시간 정보는 없습니다. [Chordonomicon](https://huggingface.co/datasets/ailsntua/Chordonomicon) 자료([Kantarelis 외, 2024](https://doi.org/10.48550/arXiv.2410.22046))는 [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/)에 따라 비상업적으로만 사용하세요. 구간별로 재구성한 코드표와 저장 파일에 출처를 표시합니다.

소리는 기기 안에서만 분석합니다. 실시간 입력은 녹음하지 않으므로 **분석 종료** 후에는 코드표만 남습니다. 페이지를 닫거나 새 분석을 시작하기 전에 필요한 코드표를 저장하세요. 마이크와 탭 공유에는 HTTPS 또는 localhost가 필요합니다.

장·단화음, 7, maj7, m7을 추정하며 무음이나 화음이 불분명한 구간에는 `N.C.`를 표시합니다. 악기와 보컬이 겹치면 잘못 인식할 수 있습니다. 구간을 선택하고 **수정**으로 코드를 고치세요. 이조하면 코드표와 운지법만 바뀝니다.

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

[공통 언어 코드](catalog/language.js)를 수정한 뒤에는 아래 명령으로 각 도구에 반영합니다. 아이콘까지 내장한 단일 파일은 `python3 scripts/build-standalone.py --tool chords --output chords.html`처럼 내보냅니다.

```sh
python3 scripts/build-standalone.py --tool metronome
python3 scripts/build-standalone.py --tool tuner
python3 scripts/build-standalone.py --tool chords
node --test tests/*.test.mjs
```
