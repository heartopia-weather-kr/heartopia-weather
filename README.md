# 두근두근타운 날씨

한국시간(KST) 기준 자체 예보입니다. 오늘을 제외한 다음 7일, 월별 달력, 시간별 날씨와 구간 계산기를 제공합니다.

- 매일 00시부터 23시까지 집계하며 자정은 새 날짜에 포함합니다. 예보가 있는 00·06·12·18시는 날씨가 같아도 정기 변경 1회입니다. 정기와 실제 변화가 겹쳐도 한 번만 셉니다.
- 그 외 시각은 직전 날씨와 비교합니다. 유성우와 오로라는 종류별로 구분하고 화면에서는 각각 한 이름으로 표시합니다.
- 하루 변동률은 변경 횟수를 24로 나눈 백분율입니다. 계산기는 시작 시각을 제외하고 종료 시각을 포함합니다.
- 오늘 복사는 현재 정시부터, 월간 요약은 오늘부터 표시합니다. 같은 날의 비·눈·특수 날씨는 종류별로 발생 시간대를 모두 모읍니다.
- 예정 날씨는 현재 PC 리소스의 월·일 데이터를 바탕으로 제공하며 게임 업데이트에 따라 변경될 수 있습니다. 2027년 2~12월은 예정 날씨입니다.
- 미등록 예보는 물음표로 표시합니다. 로딩 오류는 따로 안내합니다. 확인일은 마지막으로 날씨 원본을 확인한 날짜입니다.

## 실행과 데이터

저장소 루트에서 `python -m http.server 8000`을 실행한 뒤 http://localhost:8000 에 접속합니다.
`data/weather-YYYY.json`에서 연도별 날짜를 읽고 `weather.py`가 변경 여부를 판정합니다. `build_annual_weather.py`가 생성한 `annual-weather.json`에서 브라우저가 오늘부터 9일을 조회합니다. 다른 해의 날씨를 대신 사용하지 않습니다.

원본 확인 후 아래 명령의 날짜를 실제 값으로 바꿔 실행합니다. 시간별 ID가 같으면 기존 기준일을 유지하며 확인일만 갱신합니다.

```sh
python build_annual_weather.py --basis-date 2026-12-15 --checked-date 2026-12-24
python build_annual_weather.py --check
```

## 리딤코드

자동 수집 파일과 [수동 등록 파일](docs/MANUAL_REDEEM_GUIDE.md)을 합쳐 표시합니다. 중복은 수동 등록 우선이며 빈 날짜만 자동 수집값으로 보완합니다. 복사와 사용 완료는 독립적입니다.

## 배포 전 검증

`review/weather-*` 브랜치에서 아래 검사와 GitHub Actions 결과를 확인한 뒤 검증된 커밋을 main에 반영합니다. PR과 main에서도 검사를 실행합니다.

```sh
python -m pip install pillow playwright
python -m playwright install chromium
node --test tests/*.test.cjs
python -m unittest discover -s tests
python tests/browser_annual_weather.py
python tests/browser_data_validation.py
```
