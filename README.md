# 수원 하늘 창

노션의 좁은 열에 맞춘 세로형 달 위젯입니다. 수원시청 부근을 기준으로 달의 위상, 밝은 면, 하늘에서의 기울기, 방향과 고도, 다음 월출·월몰을 브라우저에서 계산합니다. 시간은 모두 한국시간입니다.

- `달 확대`는 지평선 아래에 있는 달도 확대해 보여줍니다. 달 모양과 위치는 천문 계산으로 재현하며, 산과 도시는 일러스트입니다.
- `시간 미리보기`는 현재부터 최대 6시간 뒤까지 15분 단위로 움직입니다. 슬라이더를 왼쪽 `지금`으로 되돌리면 현재 상태를 1분마다 갱신합니다.
- 월출·월몰은 표준 대기 굴절을 적용한 수평선 기준입니다. 구름, 주변 건물과 지형에 따른 실제 시야는 달라질 수 있습니다.

## 노션에 넣기

1. [Netlify Drop](https://app.netlify.com/drop)에 `suwon-moon-widget` 폴더 전체를 올립니다. 폴더 최상단의 `index.html`과 함께 `assets/`, `vendor/`, CSS 및 JavaScript 파일이 있어야 합니다.
2. Netlify가 발급한 `https://…netlify.app` 주소를 브라우저에서 먼저 엽니다.
3. 노션에서 기존 달 위젯의 링크를 이 주소로 바꾸거나 같은 위치에 `/embed` 블록을 추가합니다. 오른쪽 열의 폭이 190px 정도라면 높이를 약 300px부터 맞춥니다.

[Netlify 수동 배포 안내](https://docs.netlify.com/deploy/create-deploys/) · [노션 임베드 안내](https://www.notion.com/help/embed-and-connect-other-apps)

## 컴퓨터에서 미리 보기

Node.js가 설치되어 있다면 이 폴더를 터미널에서 열고 아래 명령을 실행합니다. 터미널에 표시된 `localhost` 주소를 브라우저로 엽니다. 배포할 때 별도 빌드 명령은 필요 없습니다.

```powershell
npx --yes serve .
```

## 렌더링과 자료

Canvas 2D에 달을 구체로 투영하고, NASA 색상 지도와 높이 지도로 조명과 분화구 그림자를 계산합니다. 화면 픽셀 밀도에 맞춰 해상도를 정하고 확대 시 다시 그립니다. 높이 PNG는 공개 16비트 고도 지도의 원래 값을 두 색상 채널에 보관합니다.

- 달 표면색과 고도는 NASA Goddard Scientific Visualization Studio의 LROC 및 LOLA 자료를 사용합니다. [NASA CGI Moon Kit](https://science.nasa.gov/svs/cgi-moon-kit/)
- 천문 계산은 Astronomy Engine 2.1.19를 사용합니다. 라이브러리와 MIT 라이선스는 `vendor/`에 있습니다. [Astronomy Engine](https://github.com/cosinekitty/astronomy/tree/v2.1.19)
