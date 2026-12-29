# github-readme-solvedac

[solved.ac](https://solved.ac)의 전체 랭킹, 해결한 문제 수, 클래스, 티어와 레이팅을 GitHub README에 표시하는 서비스입니다.

## 사용법

아래 예시에서 `handle`을 자신의 **solved.ac 핸들**로 바꿔 주세요. [백준 핸들과 다를 수 있습니다.](https://solved.ac/notices/v4) 공개 카드 주소를 사용할 때는 API 키가 필요하지 않습니다.

```markdown
![hyp3rflow's solved.ac stats](https://github-readme-solvedac.hyp3rflow.vercel.app/api/?handle=hyperflow)
```

## 예시

![hyp3rflow's solved.ac stats](https://github-readme-solvedac.hyp3rflow.vercel.app/api/?handle=hyperflow)

## 개발 및 배포

[solved.ac API v4](https://backstage.solved.ac/developer/docs)를 사용합니다. 직접 실행하거나 배포하려면 [개발자 콘솔](https://backstage.solved.ac/developer/apps)에서 앱을 등록하고 발급받은 두 값을 서버 환경 변수로 설정하세요.

```dotenv
SOLVEDAC_CLIENT_ID=
SOLVEDAC_CLIENT_SECRET=
```

로컬에서는 저장소 루트의 `.env.local`에, Vercel에서는 프로젝트의 Environment Variables에 설정한 뒤 배포하세요. 키를 Git에 커밋하거나 카드 주소에 넣지 마세요.

```sh
yarn
vercel dev
```

로컬에서 [예시 카드](http://localhost:3000/api/?handle=hyperflow)를 확인할 수 있습니다. 프로필과 전체 랭킹은 따로 조회합니다. 랭킹을 확인할 수 없으면 `-`로 표시하고, 배지를 불러올 수 없으면 생략합니다.

## Contribution

PR을 만들기 전에 아래 명령으로 확인해 주세요. 테스트는 모의 응답을 사용하므로 앱 키 없이 실행할 수 있습니다.

```sh
yarn test
yarn typecheck
yarn lint
```

## License

Rank, Class 등 Image Asset에 대한 저작권은 [solved.ac](https://solved.ac)에 있습니다.
