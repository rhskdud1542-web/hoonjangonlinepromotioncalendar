# Vercel 배포 방법

## 가장 간단한 방법

1. 이 ZIP 파일의 압축을 풉니다. ZIP 파일 자체를 저장소에 올리면 안 됩니다.
2. `index.html`, `styles.css`, `app.js`, `vercel.json`이 GitHub 저장소의 최상위에 보이도록 올립니다.
3. Vercel에 로그인한 뒤 해당 GitHub 저장소를 새 프로젝트로 연결합니다.
4. Framework Preset은 `Other`, Build Command는 비워 두고 배포합니다.

## 포함 파일

- `index.html`: 메인 화면
- `styles.css`: 화면 디자인
- `app.js`: 행사 등록·중복 검사·저장·엑셀 기능
- `vercel.json`: 첫 화면 연결 설정

## 데이터 저장 안내

행사 데이터는 연결된 Supabase 프로젝트에 공용으로 저장됩니다. 동일한 Vercel 사이트에 접속한 사용자는 같은 행사 데이터를 보고 등록·수정·삭제할 수 있습니다.

현재는 별도 로그인 없이 사이트에 접속한 사람이 데이터를 수정할 수 있으므로, 사이트 주소는 내부 사용자에게만 공유하는 것을 권장합니다.

## 진행상황 기능을 추가로 반영할 때

행사 진행상황(확정·제안중·취소)을 저장하려면 Supabase SQL Editor에서 `SUPABASE_SETUP.sql`을 한 번 더 실행하세요. 기존 행사 데이터는 자동으로 `확정` 상태가 됩니다.

엑셀 기능은 SheetJS CDN을 사용하므로 인터넷 연결이 필요합니다.
