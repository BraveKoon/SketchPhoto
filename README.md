# SketchPhoto

사진을 **쉽게 보정하는 무료 사진 편집기** (라이트룸 같은 기본 보정: 밝기·대비·색온도·필터). Sketch 시리즈 앱 중 하나입니다.

- **iOS 앱** (`mobile/`, Expo/React Native) — GitHub Actions가 빌드해서 TestFlight로 올립니다 (EAS 미사용)
- **Windows `.exe` / macOS `.pkg`** (`desktop/`, Electron) — GitHub Actions가 설치 파일을 만들어 Release에 붙입니다
- **SketchTools 묶음 다운로드용** `sketchtool.json` — 고정된 다운로드 주소를 담은 매니페스트

디자인: Claude 톤의 베이지 배경 + 흰색 카드 + 오렌지 포인트. 사용자 친화적인 UI가 최우선입니다.

## 전부 무료
유료 사진 앱에서 흔히 잠가 두는 기능을 모두 열어 뒀습니다.

| 기능 | SketchPhoto |
|---|---|
| 밝기 · 대비 · 밝은/어두운 영역 | ✅ |
| 색온도 · 색조 · 채도 · 생동감 | ✅ |
| 페이드 · 선명도 · 비네팅 | ✅ |
| 필터 프리셋 11종 (자동 보정, 따뜻한 오후, 필름, 시네마, 흑백…) | ✅ 프리셋 위에서 슬라이더로 더 다듬기 가능 |
| 자르기 (1:1, 4:5, 3:2, 16:9…) · 회전 · 좌우 뒤집기 | ✅ |
| 원본 비교 (누르고 있는 동안) · 되돌리기/다시 실행 | ✅ |
| 여러 장 한 번에: 보정값 복사·붙여넣기, 모든 사진에 적용, 일괄 저장 | ✅ |
| 크기·화질 선택 내보내기 | ✅ 데스크톱은 원본 크기·JPG/PNG/WebP, iOS는 최대 4096px JPG |
| 워터마크 · 광고 · 로그인 · 구독 | 없음 |
| 오프라인 · 개인정보 | 모든 처리는 기기 안에서만. 서버 전송 없음 |

미리보기와 저장 결과는 **같은 코드**(`shared/adjust.js`)로 계산하므로, 화면에서 본 그대로 저장됩니다.

## 구조
```
shared/    보정 계산(순수 픽셀 처리)·프리셋·자르기 계산·내보내기 규칙 — 두 앱이 같은 코드를 씁니다 (원본)
mobile/    iOS 앱 (Expo SDK 58, TypeScript)
desktop/   Windows·macOS 앱 (Electron)
scripts/   sync-shared.sh — shared/ 를 mobile·desktop 으로 복사 (CI 가 동기화 여부를 검사)
docs/      TESTFLIGHT.md · SKETCHTOOLS.md
sketchtool.json   SketchTools 매니페스트 (SketchScan 과 같은 형식)
```

`shared/` 를 고쳤다면 `scripts/sync-shared.sh` 를 실행해 사본을 갱신하세요. 빠뜨리면 CI 가 실패합니다.

## 개발
```bash
# 공유 로직 + 데스크톱
cd desktop && npm install && npm test && npm start

# iOS (macOS + Xcode 필요)
cd mobile && npm install && npm run typecheck && npm run ios
```

## 배포
| 대상 | 방법 | 문서 |
|---|---|---|
| iOS TestFlight | Actions → **TestFlight** → Run workflow (또는 `v*` 태그) | [docs/TESTFLIGHT.md](docs/TESTFLIGHT.md) |
| Windows `.exe` / macOS `.pkg` | Actions → **Desktop installers** (또는 `v*` 태그 → Release 에 자동 첨부) | [docs/SKETCHTOOLS.md](docs/SKETCHTOOLS.md) |

## 알려진 한계
- iOS 앱은 **실기기·시뮬레이터에서 아직 실행해 보지 못했습니다** (개발 환경이 Linux). 타입 검사·JS 번들·`expo prebuild` 까지만 확인했고, 첫 TestFlight 빌드가 첫 실기기 테스트입니다. 데스크톱 화면은 Chromium 에서 동작을 확인했지만 Electron 설치 파일 자체도 아직 실행해 보지 못했습니다.
- iOS 는 보정을 JS 로 계산합니다. 슬라이더를 끄는 동안에는 React 리렌더·JS 호출 없이 UI 스레드(reanimated + gesture-handler)만 움직입니다. 노브·채움은 `transform` 으로, 미리보기는 블렌드 모드 레이어(`opacity`/`backgroundColor` 만 애니메이션)로 GPU 에서 근사해 보여 주고(밝기·대비·채도·색온도·색조 등, 선명도·비네팅은 제외), 손을 떼면 정확한 결과로 바뀝니다(색이 살짝 달라 보일 수 있어요). 더보기 탭의 "성능(FPS) 표시 켜기"로 UI/JS FPS 를 볼 수 있습니다. 저장은 사진 한 장에 수 초 걸릴 수 있고, 저장 크기는 최대 4096px(JPG)까지입니다.
- 자르기는 비율을 고르면 가운데를 기준으로 잘라요. 영역을 직접 끌어 조절하는 기능은 아직 없습니다.
- iPhone 의 HEIC 사진은 iOS 앱에서는 열리지만, 데스크톱 앱은 JPG·PNG·WebP 만 열 수 있습니다.
- RAW 파일, 부분 보정(마스크), 곡선·HSL 도구는 아직 없습니다.
- 데스크톱 설치 파일은 코드 서명이 되어 있지 않아 Windows SmartScreen / macOS Gatekeeper 경고가 뜹니다.
