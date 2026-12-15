# JCloud 배포 가이드

> JCloud 인스턴스 생성·접속 방법(포트, 키 파일, 외부 주소)은 수업에서 안내받은 방식을 따르고,
> 여기서는 **Ubuntu 인스턴스에 nginx 로 빌드 결과물을 올리는 과정**만 정리합니다.

## 1. 로컬에서 빌드

```bash
# .env.local 에 Firebase 값이 들어 있어야 합니다 (빌드 시점에 번들에 포함됨)
npm ci
npm test
npm run build      # → dist/ 폴더 생성
```

## 2. 인스턴스에 nginx 설치 (최초 1회)

```bash
ssh -i <키파일> ubuntu@<JCloud 주소> -p <SSH 포트>

sudo apt update
sudo apt install -y nginx
sudo mkdir -p /var/www/study-planner
sudo chown -R $USER:$USER /var/www/study-planner
```

## 3. 빌드 결과물 업로드

로컬 PC(프로젝트 폴더)에서 실행:

```bash
scp -i <키파일> -P <SSH 포트> -r dist/* ubuntu@<JCloud 주소>:/var/www/study-planner/
scp -i <키파일> -P <SSH 포트> deploy/nginx.conf ubuntu@<JCloud 주소>:/tmp/study-planner.conf
```

업로드 후 인스턴스에서 읽기 권한을 맞춥니다. Windows에서 `scp`로 올리면 `assets` 폴더가 `drwx------`로 만들어져
nginx가 JS·CSS를 읽지 못하고(403) **화면이 하얗게 나옵니다.** (실제 배포 중 겪은 문제)

```bash
chmod 755 /var/www/study-planner /var/www/study-planner/assets
chmod 644 /var/www/study-planner/index.html /var/www/study-planner/assets/*
```

## 4. nginx 설정 적용 (최초 1회)

인스턴스에서 실행:

```bash
sudo mv /tmp/study-planner.conf /etc/nginx/sites-available/study-planner
sudo ln -sf /etc/nginx/sites-available/study-planner /etc/nginx/sites-enabled/study-planner
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```

`try_files ... /index.html` 설정이 있어야 `/plans/abc` 같은 주소에서 새로고침해도 404 가 나지 않습니다.

## 5. Firebase 연결 설정 확인

- 이메일/비밀번호 로그인은 별도 도메인 등록 없이 동작합니다.
- 그래도 Firebase 콘솔 → Authentication → 설정 → **승인된 도메인**에 JCloud 주소(도메인 또는 IP)를 추가해 두면 이후 소셜 로그인 추가 시 문제가 없습니다.
- Firestore 규칙이 배포되었는지 확인: `firebase deploy --only firestore:rules`

## 6. 외부 브라우저에서 확인할 것

- [ ] `http://<JCloud 주소>:<웹 포트>` 접속
- [ ] 회원가입 / 로그인 / 로그아웃
- [ ] 계획 등록·수정·삭제, 기록 추가
- [ ] 상세 페이지에서 새로고침 (404 없이 그대로 표시)
- [ ] 로그아웃 후 재로그인 → 데이터 유지

## 이 프로젝트의 실제 배포 값

| 항목 | 값 |
|------|-----|
| 서비스 주소 | http://s.jedutools.io:22071 |
| SSH | `ssh -i <키파일> -p 12071 ubuntu@s.jedutools.io` |
| 인스턴스 | Ubuntu 24.04, 사양 micro, 내부 IP 10.0.2.71 |
| 포트 규칙 | 내부 IP `10.0.2.71` 기준 SSH는 `1`+`2`+`071` = 12071, 웹(80)은 `2`+`2`+`071` = 22071 |

## 재배포

코드 수정 후에는 1번(빌드)과 3번(업로드, 권한 설정 포함)만 다시 하면 됩니다.
